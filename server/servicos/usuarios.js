const { db, transacao, RESTAURANTE_ID } = require('../db');
const {
  gerarHash, conferirHash, gerarCodigoRecuperacao, normalizarCodigoRecuperacao, gerarCodigoNumerico,
} = require('../auth');
const { ErroValidacao, ErroCredencial, NaoEncontrado } = require('./erros');

const TAMANHO_MINIMO_SENHA = 8;
const MINUTOS_VALIDADE_CODIGO = 10;
const MAX_TENTATIVAS_CODIGO = 5;
const MAX_CODIGOS_POR_HORA = 5;

// ---- Normalização e validação ----

function normalizarEmail(email) {
  const valor = String(email || '').trim().toLowerCase();
  if (!valor) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor)) throw new ErroValidacao('E-mail inválido');
  return valor;
}

// Guarda só os dígitos, com o 55 do Brasil: "(92) 99999-0000" vira
// "5592999990000".
function normalizarWhatsapp(numero) {
  let digitos = String(numero || '').replace(/\D/g, '');
  if (!digitos) return null;
  if (digitos.length === 10 || digitos.length === 11) digitos = `55${digitos}`;
  if (digitos.length < 12 || digitos.length > 15) throw new ErroValidacao('WhatsApp inválido. Use DDD e número, ex: (92) 99999-0000');
  return digitos;
}

function validarSenha(senha) {
  if (typeof senha !== 'string' || senha.length < TAMANHO_MINIMO_SENHA) {
    throw new ErroValidacao(`A senha precisa ter pelo menos ${TAMANHO_MINIMO_SENHA} caracteres`);
  }
}

function validarDados({ nome, email, whatsapp }) {
  const dados = {
    nome: String(nome || '').trim(),
    email: normalizarEmail(email),
    whatsapp: normalizarWhatsapp(whatsapp),
  };
  if (!dados.nome) throw new ErroValidacao('Informe o nome');
  if (!dados.email && !dados.whatsapp) throw new ErroValidacao('Informe o WhatsApp ou o e-mail, para entrar e recuperar a senha');
  return dados;
}

// O que pode sair do servidor sobre um usuário (sem hashes).
function publico(usuario) {
  if (!usuario) return null;
  const { id, nome, email, whatsapp, papel, criado_em: criadoEm } = usuario;
  return { id, nome, email, whatsapp, papel, criado_em: criadoEm };
}

function lancarSeDuplicado(erro) {
  if (/UNIQUE constraint failed:.*usuarios\.email/.test(erro.message)) throw new ErroValidacao('Já existe uma conta com esse e-mail');
  if (/UNIQUE constraint failed:.*usuarios\.whatsapp/.test(erro.message)) throw new ErroValidacao('Já existe uma conta com esse WhatsApp');
  throw erro;
}

// ---- Consultas ----

function precisaConfigurar() {
  return !db.prepare('SELECT 1 FROM usuarios WHERE restaurante_id = ? LIMIT 1').get(RESTAURANTE_ID);
}

function obterUsuario(id) {
  return db.prepare('SELECT * FROM usuarios WHERE id = ? AND restaurante_id = ? AND ativo = 1').get(id, RESTAURANTE_ID) || null;
}

// Acha a conta pelo e-mail (se tiver @) ou pelo WhatsApp.
function buscarPorIdentificador(identificador) {
  const texto = String(identificador || '').trim();
  if (!texto) return null;
  try {
    if (texto.includes('@')) {
      return db.prepare('SELECT * FROM usuarios WHERE restaurante_id = ? AND email = ? AND ativo = 1').get(RESTAURANTE_ID, normalizarEmail(texto)) || null;
    }
    return db.prepare('SELECT * FROM usuarios WHERE restaurante_id = ? AND whatsapp = ? AND ativo = 1').get(RESTAURANTE_ID, normalizarWhatsapp(texto)) || null;
  } catch (erro) {
    if (erro instanceof ErroValidacao) return null;
    throw erro;
  }
}

function listarEquipe() {
  return db.prepare("SELECT * FROM usuarios WHERE restaurante_id = ? AND ativo = 1 ORDER BY papel = 'dono' DESC, nome")
    .all(RESTAURANTE_ID).map(publico);
}

// ---- Cadastro ----

function inserirUsuario({ nome, email, whatsapp, papel, senha, recuperacaoHash = null }) {
  try {
    const { lastInsertRowid } = db.prepare(`
      INSERT INTO usuarios (restaurante_id, nome, email, whatsapp, papel, senha_hash, recuperacao_hash)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).run(RESTAURANTE_ID, nome, email, whatsapp, papel, gerarHash(senha), recuperacaoHash);
    return Number(lastInsertRowid);
  } catch (erro) {
    return lancarSeDuplicado(erro);
  }
}

// Primeiro acesso: cria a conta do dono. Só funciona enquanto não houver
// nenhuma conta. Devolve o código de recuperação, que só é mostrado agora.
function criarPrimeiraConta({ nome, email, whatsapp, senha }) {
  const dados = validarDados({ nome, email, whatsapp });
  validarSenha(senha);
  const codigoRecuperacao = gerarCodigoRecuperacao();
  const id = transacao(() => {
    if (!precisaConfigurar()) throw new ErroValidacao('O sistema já tem uma conta. Entre com ela.');
    const novoId = inserirUsuario({
      ...dados, papel: 'dono', senha, recuperacaoHash: gerarHash(normalizarCodigoRecuperacao(codigoRecuperacao)),
    });
    // O WhatsApp do dono também recebe a cópia dos pedidos, se ainda não houver um configurado.
    if (dados.whatsapp) {
      db.prepare("UPDATE restaurantes SET numero_dono = ? WHERE id = ? AND numero_dono = ''").run(dados.whatsapp, RESTAURANTE_ID);
    }
    return novoId;
  });
  return { usuario: obterUsuario(id), codigoRecuperacao };
}

function cadastrarFuncionario({ nome, email, whatsapp, senha }) {
  const dados = validarDados({ nome, email, whatsapp });
  validarSenha(senha);
  return publico(obterUsuario(inserirUsuario({ ...dados, papel: 'funcionario', senha })));
}

function removerUsuario(id, quemRemove) {
  const usuario = obterUsuario(id);
  if (!usuario) throw new NaoEncontrado('Pessoa não encontrada');
  if (usuario.id === quemRemove.id) throw new ErroValidacao('Você não pode remover a sua própria conta');
  if (usuario.papel === 'dono') throw new ErroValidacao('A conta do dono não pode ser removida');
  db.prepare('DELETE FROM usuarios WHERE id = ?').run(id);
}

function atualizarPerfil(usuario, { nome, email, whatsapp }) {
  const dados = validarDados({
    nome: nome ?? usuario.nome, email: email ?? usuario.email, whatsapp: whatsapp ?? usuario.whatsapp,
  });
  try {
    db.prepare('UPDATE usuarios SET nome = ?, email = ?, whatsapp = ? WHERE id = ?').run(dados.nome, dados.email, dados.whatsapp, usuario.id);
  } catch (erro) {
    lancarSeDuplicado(erro);
  }
  return publico(obterUsuario(usuario.id));
}

// ---- Senhas ----

// Hash de uma senha qualquer, conferido quando a conta não existe: assim a
// resposta demora o mesmo tanto e não revela quais contas existem.
let hashFalso = null;

function autenticar(identificador, senha) {
  const usuario = buscarPorIdentificador(identificador);
  if (!usuario) {
    hashFalso ??= gerarHash('conta-inexistente');
    conferirHash(senha, hashFalso);
    return null;
  }
  return conferirHash(senha, usuario.senha_hash) ? usuario : null;
}

// Grava a senha nova e muda a versão da sessão: os logins abertos em outros
// aparelhos caem. Devolve o usuário atualizado (para criar o token novo).
function gravarSenha(usuarioId, novaSenha) {
  validarSenha(novaSenha);
  db.prepare('UPDATE usuarios SET senha_hash = ?, versao_sessao = versao_sessao + 1 WHERE id = ?').run(gerarHash(novaSenha), usuarioId);
  db.prepare('DELETE FROM codigos_senha WHERE usuario_id = ?').run(usuarioId);
  return obterUsuario(usuarioId);
}

function trocarSenha(usuario, senhaAtual, novaSenha) {
  if (!conferirHash(senhaAtual, usuario.senha_hash)) throw new ErroCredencial('A senha atual está errada');
  return gravarSenha(usuario.id, novaSenha);
}

// O dono pode definir uma senha nova para alguém da equipe que esqueceu.
function redefinirSenhaDeFuncionario(id, novaSenha) {
  const usuario = obterUsuario(id);
  if (!usuario) throw new NaoEncontrado('Pessoa não encontrada');
  if (usuario.papel === 'dono') throw new ErroValidacao('Use "Minha conta" para trocar a senha do dono');
  return publico(gravarSenha(id, novaSenha));
}

// Cria um código de 6 dígitos para "esqueci a senha". Devolve null se não
// houver conta (quem chama não deve contar isso a quem pediu).
function criarCodigoDeSenha(usuario) {
  const recentes = db.prepare(`SELECT COUNT(*) AS n FROM codigos_senha
    WHERE usuario_id = ? AND criado_em >= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 hour')`).get(usuario.id).n;
  if (recentes >= MAX_CODIGOS_POR_HORA) throw new ErroValidacao('Muitos códigos pedidos. Tente de novo daqui a uma hora ou use o código de recuperação.');
  const codigo = gerarCodigoNumerico();
  db.prepare(`INSERT INTO codigos_senha (usuario_id, codigo_hash, expira_em)
              VALUES (?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', ?))`).run(usuario.id, gerarHash(codigo), `+${MINUTOS_VALIDADE_CODIGO} minutes`);
  return codigo;
}

// Confere o código mais recente ainda válido. Cada erro conta uma tentativa;
// depois de 5, o código deixa de valer.
function redefinirComCodigo(identificador, codigo, novaSenha) {
  validarSenha(novaSenha);
  const usuario = buscarPorIdentificador(identificador);
  const registro = usuario && db.prepare(`SELECT * FROM codigos_senha
    WHERE usuario_id = ? AND expira_em > strftime('%Y-%m-%dT%H:%M:%fZ', 'now') AND tentativas < ?
    ORDER BY id DESC LIMIT 1`).get(usuario.id, MAX_TENTATIVAS_CODIGO);
  if (!registro) throw new ErroCredencial('Código inválido ou vencido. Peça um novo.');
  if (!conferirHash(String(codigo || '').replace(/\D/g, ''), registro.codigo_hash)) {
    db.prepare('UPDATE codigos_senha SET tentativas = tentativas + 1 WHERE id = ?').run(registro.id);
    throw new ErroCredencial('Código incorreto');
  }
  return gravarSenha(usuario.id, novaSenha);
}

// Com o código de recuperação anotado no cadastro. O código usado deixa de
// valer e um novo é gerado (mostrado uma vez, para anotar de novo).
function redefinirComRecuperacao(identificador, codigoRecuperacao, novaSenha) {
  validarSenha(novaSenha);
  const usuario = buscarPorIdentificador(identificador);
  if (!usuario?.recuperacao_hash || !conferirHash(normalizarCodigoRecuperacao(codigoRecuperacao), usuario.recuperacao_hash)) {
    throw new ErroCredencial('Código de recuperação incorreto');
  }
  const novoCodigo = gerarCodigoRecuperacao();
  db.prepare('UPDATE usuarios SET recuperacao_hash = ? WHERE id = ?').run(gerarHash(normalizarCodigoRecuperacao(novoCodigo)), usuario.id);
  return { usuario: gravarSenha(usuario.id, novaSenha), codigoRecuperacao: novoCodigo };
}

// Gera um código de recuperação novo (o antigo deixa de valer).
function novoCodigoRecuperacao(usuario) {
  const codigo = gerarCodigoRecuperacao();
  db.prepare('UPDATE usuarios SET recuperacao_hash = ? WHERE id = ?').run(gerarHash(normalizarCodigoRecuperacao(codigo)), usuario.id);
  return codigo;
}

module.exports = {
  normalizarWhatsapp,
  normalizarEmail,
  publico,
  precisaConfigurar,
  obterUsuario,
  buscarPorIdentificador,
  listarEquipe,
  criarPrimeiraConta,
  cadastrarFuncionario,
  removerUsuario,
  atualizarPerfil,
  autenticar,
  trocarSenha,
  redefinirSenhaDeFuncionario,
  criarCodigoDeSenha,
  redefinirComCodigo,
  redefinirComRecuperacao,
  novoCodigoRecuperacao,
};
