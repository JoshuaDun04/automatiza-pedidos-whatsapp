const express = require('express');
const eventos = require('./eventos');
const {
  criarToken, lerToken, tokenDaRequisicao, ehLocal, minutosBloqueado, registrarFalha, limparFalhas, conferirHash,
} = require('./auth');
const { ErroValidacao, ErroCredencial, NaoEncontrado } = require('./servicos/erros');
const { obterRestaurante, atualizarRestaurante } = require('./servicos/restaurante');
const { listarProdutos, criarProduto, atualizarProduto } = require('./servicos/produtos');
const { criarPedido, obterPedido, listarPedidos, mudarStatus } = require('./servicos/pedidos');
const usuarios = require('./servicos/usuarios');
const email = require('./servicos/email');
const whatsapp = require('./whatsapp/conexao');
const log = require('./log');
const { version: versao } = require('../package.json');

const rotas = express.Router();
rotas.use(express.json());

// Bloqueia o endereço depois de várias senhas ou códigos errados.
function limitarTentativas(req, res, next) {
  const bloqueio = minutosBloqueado(req.ip);
  if (bloqueio) {
    return res.status(429).json({ erro: `Muitas tentativas erradas. Tente de novo em ${bloqueio} min.` });
  }
  next();
}

// Executa a ação; se a senha ou o código estiver errado, conta uma falha
// para o limite de tentativas.
function contandoFalhas(req, acao) {
  try {
    const resultado = acao();
    limparFalhas(req.ip);
    return resultado;
  } catch (erro) {
    if (erro instanceof ErroCredencial) registrarFalha(req.ip);
    throw erro;
  }
}

const respostaDeLogin = (usuario) => ({ token: criarToken(usuario), usuario: usuarios.publico(usuario) });

// ---- Rotas sem login ----

// Para conferir se o sistema está no ar (suporte, atalho do Windows).
rotas.get('/saude', (req, res) => {
  res.json({ ok: true, versao, whatsapp: whatsapp.obterStatus().estado, segundosNoAr: Math.round(process.uptime()) });
});

// O que a tela de entrada precisa saber: se ainda não há conta (primeiro
// acesso) e por onde dá para receber o código de "esqueci a senha".
rotas.get('/conta/estado', (req, res) => {
  res.json({
    precisaConfigurar: usuarios.precisaConfigurar(),
    podeConfigurarAqui: ehLocal(req),
    envio: { whatsapp: whatsapp.whatsappConectado(), email: email.emailConfigurado() },
  });
});

// Primeiro acesso: cria a conta do dono. Só no computador do restaurante,
// para ninguém no Wi-Fi criar a conta antes do dono.
rotas.post('/conta/primeiro-acesso', (req, res) => {
  if (!ehLocal(req)) {
    return res.status(403).json({ erro: 'A primeira conta só pode ser criada no computador onde o AutomatiZA está instalado.' });
  }
  const { usuario, codigoRecuperacao } = usuarios.criarPrimeiraConta(req.body || {});
  log.info({ usuario: usuario.id }, 'conta do dono criada');
  res.status(201).json({ ...respostaDeLogin(usuario), codigoRecuperacao });
});

rotas.post('/login', limitarTentativas, (req, res) => {
  const { identificador, senha } = req.body || {};
  const usuario = usuarios.autenticar(identificador, senha);
  if (!usuario) {
    registrarFalha(req.ip);
    log.warn({ ip: req.ip }, 'login recusado');
    return res.status(401).json({ erro: 'E-mail, WhatsApp ou senha incorretos' });
  }
  limparFalhas(req.ip);
  res.json(respostaDeLogin(usuario));
});

function mensagemDoCodigo(codigo) {
  return `Código para trocar a senha do painel AutomatiZA: ${codigo}\n\nVale por 10 minutos. Se não foi você que pediu, ignore esta mensagem.`;
}

// "Esqueci a senha": manda um código de 6 dígitos pelo WhatsApp e pelo
// e-mail da conta. A resposta é a mesma exista a conta ou não.
rotas.post('/conta/esqueci', limitarTentativas, (req, res) => {
  const envio = { whatsapp: whatsapp.whatsappConectado(), email: email.emailConfigurado() };
  if (!envio.whatsapp && !envio.email) {
    throw new ErroValidacao('O WhatsApp do sistema está desconectado e o e-mail não está configurado. Use o código de recuperação.');
  }
  const usuario = usuarios.buscarPorIdentificador(req.body?.identificador);
  if (usuario) {
    const codigo = usuarios.criarCodigoDeSenha(usuario);
    const texto = mensagemDoCodigo(codigo);
    const envios = [];
    if (envio.whatsapp && usuario.whatsapp) envios.push(whatsapp.enviarParaNumero(usuario.whatsapp, `🔐 ${texto}`));
    if (envio.email && usuario.email) envios.push(email.enviarEmail({ para: usuario.email, assunto: 'Código para trocar a senha', texto }));
    // Não espera o envio: a resposta não pode demorar mais quando a conta existe.
    Promise.allSettled(envios).then((resultados) => resultados
      .filter((r) => r.status === 'rejected')
      .forEach((r) => log.error({ err: r.reason, usuario: usuario.id }, 'falha ao enviar código de senha')));
  }
  res.json({ ok: true, envio });
});

rotas.post('/conta/redefinir', limitarTentativas, (req, res) => {
  const { identificador, codigo, senha } = req.body || {};
  const usuario = contandoFalhas(req, () => usuarios.redefinirComCodigo(identificador, codigo, senha));
  log.info({ usuario: usuario.id }, 'senha redefinida por código');
  res.json(respostaDeLogin(usuario));
});

rotas.post('/conta/recuperar', limitarTentativas, (req, res) => {
  const { identificador, codigoRecuperacao, senha } = req.body || {};
  const { usuario, codigoRecuperacao: novo } = contandoFalhas(req, () => usuarios.redefinirComRecuperacao(identificador, codigoRecuperacao, senha));
  log.info({ usuario: usuario.id }, 'senha redefinida por código de recuperação');
  res.json({ ...respostaDeLogin(usuario), codigoRecuperacao: novo });
});

// ---- Daqui para baixo, só com login ----

rotas.use((req, res, next) => {
  const dados = lerToken(tokenDaRequisicao(req));
  const usuario = dados && usuarios.obterUsuario(dados.usuarioId);
  if (!usuario || usuario.versao_sessao !== dados.versao) return res.status(401).json({ erro: 'Faça login novamente' });
  req.usuario = usuario;
  next();
});

function somenteDono(req, res, next) {
  if (req.usuario.papel !== 'dono') return res.status(403).json({ erro: 'Só o dono pode fazer isso' });
  next();
}

rotas.get('/conta/eu', (req, res) => res.json(usuarios.publico(req.usuario)));
rotas.patch('/conta/eu', (req, res) => res.json(usuarios.atualizarPerfil(req.usuario, req.body || {})));

// Troca a senha e devolve um login novo (os outros aparelhos saem).
rotas.post('/conta/senha', limitarTentativas, (req, res) => {
  const { atual, nova } = req.body || {};
  const usuario = contandoFalhas(req, () => usuarios.trocarSenha(req.usuario, atual, nova));
  res.json(respostaDeLogin(usuario));
});

rotas.post('/conta/codigo-recuperacao', limitarTentativas, somenteDono, (req, res) => {
  contandoFalhas(req, () => {
    if (!conferirHash(req.body?.senha, req.usuario.senha_hash)) throw new ErroCredencial('Senha incorreta');
  });
  res.json({ codigoRecuperacao: usuarios.novoCodigoRecuperacao(req.usuario) });
});

rotas.get('/equipe', somenteDono, (req, res) => res.json(usuarios.listarEquipe()));
rotas.post('/equipe', somenteDono, (req, res) => res.status(201).json(usuarios.cadastrarFuncionario(req.body || {})));
rotas.delete('/equipe/:id', somenteDono, (req, res) => {
  usuarios.removerUsuario(Number(req.params.id), req.usuario);
  res.json({ ok: true });
});
rotas.post('/equipe/:id/senha', somenteDono, (req, res) => {
  res.json(usuarios.redefinirSenhaDeFuncionario(Number(req.params.id), req.body?.senha));
});

rotas.get('/restaurante', (req, res) => res.json(obterRestaurante()));
rotas.put('/restaurante', somenteDono, (req, res) => res.json(atualizarRestaurante(req.body || {})));

rotas.get('/produtos', (req, res) => res.json(listarProdutos({ somenteAtivos: req.query.ativos === '1' })));
rotas.post('/produtos', (req, res) => res.status(201).json(criarProduto(req.body || {})));
rotas.patch('/produtos/:id', (req, res) => res.json(atualizarProduto(Number(req.params.id), req.body || {})));

rotas.get('/pedidos', (req, res) => {
  const desde = req.query.desde || new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  res.json(listarPedidos({ desde }));
});
rotas.get('/pedidos/:id', (req, res) => res.json(obterPedido(Number(req.params.id))));
// Pedidos lançados pelo painel (balcão/telefone).
rotas.post('/pedidos', (req, res) => res.status(201).json(criarPedido({ ...req.body, canal: 'balcao' })));
rotas.post('/pedidos/:id/status', (req, res) => res.json(mudarStatus(Number(req.params.id), req.body?.status)));

rotas.get('/whatsapp', (req, res) => res.json(whatsapp.obterStatus()));
rotas.post('/whatsapp/desconectar', somenteDono, async (req, res) => {
  await whatsapp.desconectar();
  res.json({ ok: true });
});

// Canal de eventos em tempo real (Server-Sent Events) para o painel:
// pedidos novos, mudanças de status e estado do WhatsApp.
rotas.get('/eventos', (req, res) => {
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  res.flushHeaders();
  const enviar = (tipo) => (dados) => res.write(`event: ${tipo}\ndata: ${JSON.stringify(dados)}\n\n`);
  const ouvintes = { pedido: enviar('pedido'), whatsapp: enviar('whatsapp') };
  Object.entries(ouvintes).forEach(([tipo, fn]) => eventos.on(tipo, fn));
  // Comentário periódico para a conexão não ser fechada por inatividade.
  const pulso = setInterval(() => res.write(': pulso\n\n'), 25000);
  req.on('close', () => {
    clearInterval(pulso);
    Object.entries(ouvintes).forEach(([tipo, fn]) => eventos.off(tipo, fn));
  });
});

rotas.use((req, res) => res.status(404).json({ erro: 'Rota não encontrada' }));

// Express 5 repassa erros de rotas (inclusive async) para cá.
rotas.use((erro, req, res, next) => {
  if (erro instanceof ErroValidacao) return res.status(400).json({ erro: erro.message });
  if (erro instanceof NaoEncontrado) return res.status(404).json({ erro: erro.message });
  if (erro.type === 'entity.parse.failed') return res.status(400).json({ erro: 'JSON inválido' });
  log.error({ err: erro, metodo: req.method, caminho: req.baseUrl + req.path }, 'erro interno na API');
  console.error(erro);
  res.status(500).json({ erro: 'Erro interno no servidor' });
});

module.exports = rotas;
