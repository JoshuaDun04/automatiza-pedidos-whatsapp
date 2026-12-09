const crypto = require('node:crypto');
const fs = require('node:fs');
const { DADOS, ARQUIVO_ENV } = require('./caminhos');

const DIAS_VALIDADE_TOKEN = 30;

// ---- Configuração ----

// Na primeira vez que o sistema roda, cria o arquivo de configuração com o
// segredo que assina os logins. As contas de acesso ficam no banco.
function carregarConfiguracao() {
  if (fs.existsSync(ARQUIVO_ENV)) process.loadEnvFile(ARQUIVO_ENV);
  if (!process.env.SEGREDO_SESSAO) {
    process.env.SEGREDO_SESSAO = crypto.randomBytes(32).toString('hex');
    fs.mkdirSync(DADOS, { recursive: true });
    fs.appendFileSync(ARQUIVO_ENV, `SEGREDO_SESSAO=${process.env.SEGREDO_SESSAO}\n`);
  }
}

// ---- Senhas e códigos ----

// Senhas guardadas com scrypt (lento de propósito, com sal próprio): mesmo
// quem copiar o banco não descobre as senhas.
function gerarHash(texto) {
  const sal = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(texto), sal, 32);
  return `scrypt$${sal.toString('base64url')}$${hash.toString('base64url')}`;
}

function conferirHash(texto, guardado) {
  const [tipo, sal, hash] = String(guardado || '').split('$');
  if (tipo !== 'scrypt' || !sal || !hash) return false;
  const calculado = crypto.scryptSync(String(texto), Buffer.from(sal, 'base64url'), 32);
  return crypto.timingSafeEqual(calculado, Buffer.from(hash, 'base64url'));
}

// Sem letras e números que se confundem (0/O, 1/l/I).
const ALFABETO = 'abcdefghjkmnpqrstuvwxyz23456789';

// Código de recuperação "abcd-efgh-jkmn-pqrs" (~79 bits), mostrado uma vez
// no cadastro para o dono anotar. Serve quando WhatsApp e e-mail falham.
function gerarCodigoRecuperacao() {
  const caracteres = Array.from({ length: 16 }, () => ALFABETO[crypto.randomInt(ALFABETO.length)]);
  return [0, 4, 8, 12].map((i) => caracteres.slice(i, i + 4).join('')).join('-');
}

function normalizarCodigoRecuperacao(codigo) {
  return String(codigo || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

// Código de 6 dígitos enviado por WhatsApp ou e-mail para trocar a senha.
function gerarCodigoNumerico() {
  return String(crypto.randomInt(0, 1000000)).padStart(6, '0');
}

// ---- Limite de tentativas ----

// Por endereço (IP): depois de MAX_FALHAS erros (senha, código), bloqueia por
// MINUTOS_BLOQUEIO. Impede alguém no Wi-Fi do restaurante de chutar senhas.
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

// ---- Tokens de login ----

function assinar(texto) {
  return crypto.createHmac('sha256', process.env.SEGREDO_SESSAO).update(texto).digest('base64url');
}

function iguais(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

// Token "usuario.versao.validade.assinatura". A versão é a versao_sessao do
// usuário: trocar a senha muda a versão e derruba os logins antigos.
function criarToken(usuario, agora = Date.now()) {
  const validade = agora + DIAS_VALIDADE_TOKEN * 24 * 60 * 60 * 1000;
  const corpo = `${usuario.id}.${usuario.versao_sessao}.${validade}`;
  return `${corpo}.${assinar(corpo)}`;
}

// Devolve { usuarioId, versao } se o token for válido e não tiver vencido.
function lerToken(token, agora = Date.now()) {
  const partes = String(token || '').split('.');
  if (partes.length !== 4) return null;
  const [usuarioId, versao, validade, assinatura] = partes;
  if (!iguais(assinatura, assinar(`${usuarioId}.${versao}.${validade}`))) return null;
  if (!(Number(validade) > agora)) return null;
  return { usuarioId: Number(usuarioId), versao: Number(versao) };
}

// O token vem no cabeçalho Authorization ou, no caso do canal de eventos
// (EventSource não manda cabeçalhos), em ?token=.
function tokenDaRequisicao(req) {
  return req.get('authorization')?.replace(/^Bearer /, '') || req.query.token;
}

// Endereço do próprio computador (o PC do restaurante). Algumas ações, como
// criar a primeira conta, só podem ser feitas nele.
function ehLocal(req) {
  const endereco = req.socket?.remoteAddress || '';
  return ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(endereco);
}

module.exports = {
  carregarConfiguracao,
  gerarHash,
  conferirHash,
  gerarCodigoRecuperacao,
  normalizarCodigoRecuperacao,
  gerarCodigoNumerico,
  minutosBloqueado,
  registrarFalha,
  limparFalhas,
  criarToken,
  lerToken,
  tokenDaRequisicao,
  ehLocal,
};
