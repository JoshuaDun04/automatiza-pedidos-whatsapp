const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  gerarHash, conferirHash, gerarCodigoRecuperacao, normalizarCodigoRecuperacao, gerarCodigoNumerico,
  criarToken, lerToken, ehLocal, minutosBloqueado, registrarFalha, limparFalhas,
} = require('../server/auth');

test('hash de senha confere só com a senha certa', () => {
  const hash = gerarHash('minha senha forte');
  assert.match(hash, /^scrypt\$/);
  assert.notEqual(hash, gerarHash('minha senha forte')); // sal diferente a cada vez
  assert.equal(conferirHash('minha senha forte', hash), true);
  assert.equal(conferirHash('outra senha', hash), false);
  assert.equal(conferirHash('qualquer', 'lixo'), false);
});

test('código de recuperação é legível e aceita digitação solta', () => {
  const codigo = gerarCodigoRecuperacao();
  assert.match(codigo, /^[a-hjkmnp-z2-9]{4}(-[a-hjkmnp-z2-9]{4}){3}$/);
  assert.equal(normalizarCodigoRecuperacao(` ${codigo.toUpperCase().replaceAll('-', ' ')} `), codigo.replaceAll('-', ''));
});

test('código numérico tem 6 dígitos', () => {
  for (let i = 0; i < 50; i++) assert.match(gerarCodigoNumerico(), /^\d{6}$/);
});

test('token guarda usuário e versão, e vence', () => {
  const agora = Date.now();
  const token = criarToken({ id: 7, versao_sessao: 3 }, agora);
  assert.deepEqual(lerToken(token, agora), { usuarioId: 7, versao: 3 });
  assert.equal(lerToken(token, agora + 31 * 24 * 60 * 60 * 1000), null);
  assert.equal(lerToken(token.replace(/^7\./, '8.'), agora), null); // assinatura não confere
  assert.equal(lerToken('lixo', agora), null);
});

test('só o próprio computador conta como local', () => {
  const req = (endereco) => ({ socket: { remoteAddress: endereco } });
  assert.equal(ehLocal(req('127.0.0.1')), true);
  assert.equal(ehLocal(req('::1')), true);
  assert.equal(ehLocal(req('::ffff:127.0.0.1')), true);
  assert.equal(ehLocal(req('192.168.0.15')), false);
  assert.equal(ehLocal(req('::ffff:192.168.0.15')), false);
});

test('bloqueia depois de 5 erros e libera depois de 15 minutos', () => {
  const ip = '10.0.0.9';
  const agora = Date.now();
  for (let i = 0; i < 4; i++) registrarFalha(ip, agora);
  assert.equal(minutosBloqueado(ip, agora), 0);
  registrarFalha(ip, agora);
  assert.equal(minutosBloqueado(ip, agora), 15);
  assert.equal(minutosBloqueado(ip, agora + 15 * 60000 + 1), 0);
  limparFalhas(ip);
});

test('erros antigos não se acumulam', () => {
  const ip = '10.0.0.10';
  const agora = Date.now();
  for (let i = 0; i < 4; i++) registrarFalha(ip, agora);
  registrarFalha(ip, agora + 16 * 60000);
  assert.equal(minutosBloqueado(ip, agora + 16 * 60000), 0);
});
