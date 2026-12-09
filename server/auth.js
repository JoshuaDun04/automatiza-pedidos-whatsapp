const crypto = require('node:crypto');
const fs = require('node:fs');
const { DADOS, ARQUIVO_ENV, ARQUIVO_SENHA } = require('./caminhos');
const DIAS_VALIDADE_TOKEN = 30;

// Sem letras e números que se confundem (0/O, 1/l/I), para o dono conseguir
// digitar a senha no tablet sem errar.
const ALFABETO_SENHA = 'abcdefghjkmnpqrstuvwxyz23456789';

// Senha no formato "abcd-efgh-jkmn": 12 caracteres sorteados (~59 bits),
// forte o bastante e ainda fácil de ler em voz alta.
function gerarSenha() {
  const caracteres = Array.from({ length: 12 }, () => ALFABETO_SENHA[crypto.randomInt(ALFABETO_SENHA.length)]);
  return [0, 4, 8].map((i) => caracteres.slice(i, i + 4).join('')).join('-');
}

// Limite de tentativas de login por endereço (IP): depois de MAX_FALHAS senhas
// erradas, bloqueia por MINUTOS_BLOQUEIO. Impede alguém no Wi-Fi do
// restaurante de testar senhas sem parar.
const MAX_FALHAS = 5;
const MINUTOS_BLOQUEIO = 15;
const falhasPorIp = new Map();

function minutosBloqueado(ip, agora = Date.now()) {
  const registro = falhasPorIp.get(ip);
  if (!registro || registro.bloqueadoAte <= agora) return 0;
  return Math.ceil((registro.bloqueadoAte - agora) / 60000);
}

function registrarFalha(ip, agora = Date.now()) {
  let registro = falhasPorIp.get(ip);
  if (!registro || agora - registro.primeira > MINUTOS_BLOQUEIO * 60000) {
    registro = { falhas: 0, primeira: agora, bloqueadoAte: 0 };
  }
  registro.falhas += 1;
  if (registro.falhas >= MAX_FALHAS) registro.bloqueadoAte = agora + MINUTOS_BLOQUEIO * 60000;
  falhasPorIp.set(ip, registro);
}

function limparFalhas(ip) {
  falhasPorIp.delete(ip);
}

// Na primeira vez que o sistema roda, cria o .env com uma senha para o painel
// e um segredo para assinar os logins. Sem senha, qualquer um no Wi-Fi do
// restaurante (inclusive clientes) poderia abrir o painel.
function carregarConfiguracao() {
  if (fs.existsSync(ARQUIVO_ENV)) process.loadEnvFile(ARQUIVO_ENV);
  const faltando = [];
  if (!process.env.PAINEL_SENHA) {
    process.env.PAINEL_SENHA = gerarSenha();
    faltando.push(`PAINEL_SENHA=${process.env.PAINEL_SENHA}`);
    console.log(`🔑 Senha do painel criada: ${process.env.PAINEL_SENHA} (fica salva em ${ARQUIVO_ENV}; troque lá se quiser)`);
  }
  if (!process.env.SEGREDO_SESSAO) {
    process.env.SEGREDO_SESSAO = crypto.randomBytes(32).toString('hex');
    faltando.push(`SEGREDO_SESSAO=${process.env.SEGREDO_SESSAO}`);
  }
  if (faltando.length) {
    fs.mkdirSync(DADOS, { recursive: true });
    fs.appendFileSync(ARQUIVO_ENV, `${faltando.join('\n')}\n`);
  }
  // No PC do restaurante o sistema roda sem janela de terminal: a senha fica
  // num arquivo que o atalho "Senha do painel" abre.
  if (faltando.some((linha) => linha.startsWith('PAINEL_SENHA='))) {
    fs.writeFileSync(ARQUIVO_SENHA, `Senha do painel AutomatiZA: ${process.env.PAINEL_SENHA}\r\n\r\nPara trocar, edite PAINEL_SENHA no arquivo ${ARQUIVO_ENV} e reinicie o computador.\r\n`);
  }
}

function assinar(texto) {
  return crypto.createHmac('sha256', process.env.SEGREDO_SESSAO).update(texto).digest('base64url');
}

function iguais(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

// Devolve um token "validade.assinatura", ou null se a senha estiver errada.
function login(senha) {
  if (!iguais(senha, process.env.PAINEL_SENHA)) return null;
  const validade = Date.now() + DIAS_VALIDADE_TOKEN * 24 * 60 * 60 * 1000;
  return `${validade}.${assinar(String(validade))}`;
}

function tokenValido(token) {
  const [validade, assinatura] = String(token || '').split('.');
  return !!assinatura && iguais(assinatura, assinar(validade)) && Number(validade) > Date.now();
}

// O token vem no cabeçalho Authorization ou, no caso do canal de eventos
// (EventSource não manda cabeçalhos), em ?token=.
function exigirLogin(req, res, next) {
  const token = req.get('authorization')?.replace(/^Bearer /, '') || req.query.token;
  if (!tokenValido(token)) return res.status(401).json({ erro: 'Faça login novamente' });
  next();
}

module.exports = {
  carregarConfiguracao, gerarSenha, login, exigirLogin, minutosBloqueado, registrarFalha, limparFalhas,
};
