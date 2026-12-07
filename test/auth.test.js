const { test } = require('node:test');
const assert = require('node:assert/strict');
const { gerarSenha, minutosBloqueado, registrarFalha, limparFalhas } = require('../server/auth');

test('senha gerada tem 12 caracteres fáceis de ler', () => {
  const senhas = new Set(Array.from({ length: 50 }, gerarSenha));
  assert.equal(senhas.size, 50);
  for (const senha of senhas) assert.match(senha, /^[a-hjkmnp-z2-9]{4}-[a-hjkmnp-z2-9]{4}-[a-hjkmnp-z2-9]{4}$/);
});

test('bloqueia depois de 5 senhas erradas e libera depois de 15 minutos', () => {
  const ip = '10.0.0.9';
  const agora = Date.now();
  for (let i = 0; i < 4; i++) registrarFalha(ip, agora);
  assert.equal(minutosBloqueado(ip, agora), 0);
  registrarFalha(ip, agora);
  assert.equal(minutosBloqueado(ip, agora), 15);
  assert.equal(minutosBloqueado(ip, agora + 15 * 60000 + 1), 0);
  limparFalhas(ip);
});

test('falhas antigas não se acumulam', () => {
  const ip = '10.0.0.10';
  const agora = Date.now();
  for (let i = 0; i < 4; i++) registrarFalha(ip, agora);
  registrarFalha(ip, agora + 16 * 60000);
  assert.equal(minutosBloqueado(ip, agora + 16 * 60000), 0);
});
