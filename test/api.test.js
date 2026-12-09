const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { criarApp } = require('../server/app');

let servidor;
let base;
let token;

before(async () => {
  servidor = criarApp().listen(0);
  await new Promise((ok) => servidor.once('listening', ok));
  base = `http://127.0.0.1:${servidor.address().port}/api`;
});
after(() => servidor.close());

async function chamar(metodo, caminho, corpo, comToken = true) {
  const resposta = await fetch(base + caminho, {
    method: metodo,
    headers: {
      ...(corpo !== undefined && { 'Content-Type': 'application/json' }),
      ...(comToken && token && { Authorization: `Bearer ${token}` }),
    },
    body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
  });
  return { status: resposta.status, cabecalhos: resposta.headers, dados: await resposta.json().catch(() => null) };
}

test('saúde responde sem login', async () => {
  const { status, dados } = await chamar('GET', '/saude', undefined, false);
  assert.equal(status, 200);
  assert.equal(dados.ok, true);
  assert.equal(typeof dados.versao, 'string');
});

test('rotas exigem login', async () => {
  const { status } = await chamar('GET', '/pedidos', undefined, false);
  assert.equal(status, 401);
  const falso = await fetch(`${base}/pedidos`, { headers: { Authorization: 'Bearer 9999999999999.abc' } });
  assert.equal(falso.status, 401);
});

test('respostas têm cabeçalhos de segurança', async () => {
  const { cabecalhos } = await chamar('GET', '/saude', undefined, false);
  assert.equal(cabecalhos.get('x-frame-options'), 'DENY');
  assert.equal(cabecalhos.get('x-content-type-options'), 'nosniff');
  assert.match(cabecalhos.get('content-security-policy'), /default-src 'self'/);
  assert.equal(cabecalhos.get('x-powered-by'), null);
});

test('primeiro acesso cria a conta do dono e já entra', async () => {
  const estado = await chamar('GET', '/conta/estado', undefined, false);
  assert.equal(estado.dados.precisaConfigurar, true);
  assert.equal(estado.dados.podeConfigurarAqui, true);

  const { status, dados } = await chamar('POST', '/conta/primeiro-acesso', {
    nome: 'Dona Maria', whatsapp: '(92) 98888-7777', senha: 'senha-do-dono',
  }, false);
  assert.equal(status, 201);
  assert.equal(dados.usuario.papel, 'dono');
  assert.ok(dados.codigoRecuperacao);
  token = dados.token;
});

test('login com WhatsApp e senha devolve token', async () => {
  const { status, dados } = await chamar('POST', '/login', { identificador: '92988887777', senha: 'senha-do-dono' }, false);
  assert.equal(status, 200);
  assert.equal(dados.usuario.nome, 'Dona Maria');
  assert.ok(dados.token);
});

test('cria pedido de balcão e muda o status', async () => {
  const criado = await chamar('POST', '/pedidos', {
    tipo: 'local', forma_pagamento: 'cartao', cliente: { nome: 'Mesa 2' }, itens: [{ produto_id: 1, quantidade: 1 }],
  });
  assert.equal(criado.status, 201);
  assert.equal(criado.dados.canal, 'balcao');
  assert.equal(criado.dados.total_centavos, 2200);

  const invalido = await chamar('POST', `/pedidos/${criado.dados.id}/status`, { status: 'concluido' });
  assert.equal(invalido.status, 400);
  const ok = await chamar('POST', `/pedidos/${criado.dados.id}/status`, { status: 'em_preparo' });
  assert.equal(ok.dados.status, 'em_preparo');

  const lista = await chamar('GET', '/pedidos');
  assert.ok(lista.dados.some((p) => p.id === criado.dados.id));
});

test('erros de validação e de rota viram 400 e 404', async () => {
  assert.equal((await chamar('POST', '/pedidos', { tipo: 'local', forma_pagamento: 'pix', itens: [] })).status, 400);
  assert.equal((await chamar('GET', '/pedidos/99999')).status, 404);
  assert.equal((await chamar('GET', '/nao-existe')).status, 404);
  const jsonQuebrado = await fetch(`${base}/produtos`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: '{',
  });
  assert.equal(jsonQuebrado.status, 400);
});

test('cardápio: criar, editar e desativar produto', async () => {
  const criado = await chamar('POST', '/produtos', { nome: 'Pudim', preco_centavos: 800 });
  assert.equal(criado.status, 201);
  const editado = await chamar('PATCH', `/produtos/${criado.dados.id}`, { ativo: false });
  assert.equal(editado.dados.ativo, false);
  const ativos = await chamar('GET', '/produtos?ativos=1');
  assert.ok(!ativos.dados.some((p) => p.id === criado.dados.id));
  assert.equal((await chamar('POST', '/produtos', { nome: 'X', preco_centavos: -1 })).status, 400);
});

test('configurações do restaurante', async () => {
  // O WhatsApp do dono, informado no primeiro acesso, vira o número que recebe os pedidos.
  assert.equal((await chamar('GET', '/restaurante')).dados.numero_dono, '5592988887777');
  const { dados } = await chamar('PUT', '/restaurante', { taxa_entrega_centavos: 700, numero_dono: '(92) 99999-0000' });
  assert.equal(dados.taxa_entrega_centavos, 700);
  assert.equal(dados.numero_dono, '92999990000');
  assert.equal((await chamar('PUT', '/restaurante', { taxa_entrega_centavos: 'sete' })).status, 400);
});

// Por último, porque bloqueia o IP de teste.
test('bloqueia o login depois de 5 senhas erradas', async () => {
  for (let i = 0; i < 5; i++) {
    assert.equal((await chamar('POST', '/login', { identificador: '92988887777', senha: 'errada' }, false)).status, 401);
  }
  const bloqueado = await chamar('POST', '/login', { identificador: '92988887777', senha: 'senha-do-dono' }, false);
  assert.equal(bloqueado.status, 429);
  assert.match(bloqueado.dados.erro, /Tente de novo em 15 min/);
});
