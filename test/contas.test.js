// Contas de acesso: primeiro acesso, login, equipe e "esqueci a senha".
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { criarApp } = require('../server/app');
const whatsapp = require('../server/whatsapp/conexao');
const email = require('../server/servicos/email');

let servidor;
let base;
const whatsappsEnviados = [];
const emailsEnviados = [];

before(async () => {
  whatsapp.simularEnvio(async (numero, texto) => { whatsappsEnviados.push({ numero, texto }); return true; });
  email.simularEnvio(async (mensagem) => { emailsEnviados.push(mensagem); });
  servidor = criarApp().listen(0);
  await new Promise((ok) => servidor.once('listening', ok));
  base = `http://127.0.0.1:${servidor.address().port}/api`;
});
after(() => servidor.close());

async function chamar(metodo, caminho, corpo, token) {
  const resposta = await fetch(base + caminho, {
    method: metodo,
    headers: {
      ...(corpo !== undefined && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
  });
  return { status: resposta.status, dados: await resposta.json().catch(() => null) };
}

// Espera os envios em segundo plano terminarem.
const esperarEnvios = () => new Promise((ok) => setTimeout(ok, 50));
const ultimoCodigo = (lista) => lista.at(-1).texto.match(/\d{6}/)[0];

const dono = { nome: 'Dona Maria', whatsapp: '92 98888-7777', email: 'Maria@Restaurante.com', senha: 'senha-do-dono' };
let tokenDono;
let codigoRecuperacao;

test('primeiro acesso valida os dados', async () => {
  assert.equal((await chamar('POST', '/conta/primeiro-acesso', { ...dono, senha: 'curta' })).status, 400);
  assert.equal((await chamar('POST', '/conta/primeiro-acesso', { ...dono, nome: '' })).status, 400);
  assert.equal((await chamar('POST', '/conta/primeiro-acesso', { nome: 'X', senha: 'senha-longa' })).status, 400);
  assert.equal((await chamar('POST', '/conta/primeiro-acesso', { ...dono, email: 'sem-arroba' })).status, 400);
  assert.equal((await chamar('POST', '/conta/primeiro-acesso', { ...dono, whatsapp: '123' })).status, 400);
});

test('primeiro acesso cria o dono uma única vez', async () => {
  const { status, dados } = await chamar('POST', '/conta/primeiro-acesso', dono);
  assert.equal(status, 201);
  assert.equal(dados.usuario.email, 'maria@restaurante.com');
  assert.equal(dados.usuario.whatsapp, '5592988887777');
  assert.equal(dados.usuario.senha_hash, undefined);
  tokenDono = dados.token;
  codigoRecuperacao = dados.codigoRecuperacao;

  const repetido = await chamar('POST', '/conta/primeiro-acesso', { ...dono, email: 'outra@x.com', whatsapp: '' });
  assert.equal(repetido.status, 400);
  assert.equal((await chamar('GET', '/conta/estado')).dados.precisaConfigurar, false);
});

test('entra com e-mail (sem diferença de maiúsculas) ou WhatsApp', async () => {
  assert.equal((await chamar('POST', '/login', { identificador: 'MARIA@restaurante.com ', senha: dono.senha })).status, 200);
  assert.equal((await chamar('POST', '/login', { identificador: '+55 (92) 98888-7777', senha: dono.senha })).status, 200);
  assert.equal((await chamar('POST', '/login', { identificador: 'ninguem@x.com', senha: dono.senha })).status, 401);
});

test('dono cadastra e remove alguém da equipe', async () => {
  const novo = await chamar('POST', '/equipe', { nome: 'João', email: 'joao@x.com', senha: 'senha-do-joao' }, tokenDono);
  assert.equal(novo.status, 201);
  assert.equal(novo.dados.papel, 'funcionario');
  assert.equal((await chamar('POST', '/equipe', { nome: 'Outro', email: 'joao@x.com', senha: 'outra-senha' }, tokenDono)).status, 400);

  const login = await chamar('POST', '/login', { identificador: 'joao@x.com', senha: 'senha-do-joao' });
  const tokenJoao = login.dados.token;
  assert.equal((await chamar('GET', '/pedidos', undefined, tokenJoao)).status, 200);
  assert.equal((await chamar('GET', '/equipe', undefined, tokenJoao)).status, 403);
  assert.equal((await chamar('PUT', '/restaurante', { nome: 'X' }, tokenJoao)).status, 403);

  const equipe = await chamar('GET', '/equipe', undefined, tokenDono);
  assert.deepEqual(equipe.dados.map((u) => u.nome), ['Dona Maria', 'João']);

  assert.equal((await chamar('DELETE', `/equipe/${equipe.dados[0].id}`, undefined, tokenDono)).status, 400);
  assert.equal((await chamar('DELETE', `/equipe/${novo.dados.id}`, undefined, tokenDono)).status, 200);
  // O login de quem saiu da equipe para de valer na hora.
  assert.equal((await chamar('GET', '/pedidos', undefined, tokenJoao)).status, 401);
});

test('dono define senha nova para funcionário', async () => {
  const novo = await chamar('POST', '/equipe', { nome: 'Ana', whatsapp: '92977776666', senha: 'senha-da-ana' }, tokenDono);
  const tokenAna = (await chamar('POST', '/login', { identificador: '92977776666', senha: 'senha-da-ana' })).dados.token;
  assert.equal((await chamar('POST', `/equipe/${novo.dados.id}/senha`, { senha: 'nova-da-ana' }, tokenDono)).status, 200);
  assert.equal((await chamar('GET', '/pedidos', undefined, tokenAna)).status, 401);
  assert.equal((await chamar('POST', '/login', { identificador: '92977776666', senha: 'nova-da-ana' })).status, 200);
});

test('trocar a senha derruba os outros logins', async () => {
  const outroAparelho = (await chamar('POST', '/login', { identificador: 'maria@restaurante.com', senha: dono.senha })).dados.token;
  assert.equal((await chamar('POST', '/conta/senha', { atual: 'errada', nova: 'nova-senha-1' }, tokenDono)).status, 400);
  const trocada = await chamar('POST', '/conta/senha', { atual: dono.senha, nova: 'nova-senha-1' }, tokenDono);
  assert.equal(trocada.status, 200);
  tokenDono = trocada.dados.token;
  dono.senha = 'nova-senha-1';
  assert.equal((await chamar('GET', '/pedidos', undefined, outroAparelho)).status, 401);
  assert.equal((await chamar('GET', '/pedidos', undefined, tokenDono)).status, 200);
});

test('esqueci a senha: código chega por WhatsApp e e-mail', async () => {
  const pedido = await chamar('POST', '/conta/esqueci', { identificador: 'maria@restaurante.com' });
  assert.deepEqual(pedido.dados, { ok: true, envio: { whatsapp: true, email: true } });
  await esperarEnvios();
  assert.equal(whatsappsEnviados.at(-1).numero, '5592988887777');
  assert.equal(emailsEnviados.at(-1).para, 'maria@restaurante.com');
  const codigo = ultimoCodigo(whatsappsEnviados);
  assert.equal(ultimoCodigo(emailsEnviados), codigo);

  assert.equal((await chamar('POST', '/conta/redefinir', { identificador: '92988887777', codigo: '000000', senha: 'nova-senha-2' })).status, 400);
  const ok = await chamar('POST', '/conta/redefinir', { identificador: '92988887777', codigo, senha: 'nova-senha-2' });
  assert.equal(ok.status, 200);
  assert.ok(ok.dados.token);
  // O código só vale uma vez.
  assert.equal((await chamar('POST', '/conta/redefinir', { identificador: '92988887777', codigo, senha: 'nova-senha-3' })).status, 400);
  assert.equal((await chamar('POST', '/login', { identificador: '92988887777', senha: 'nova-senha-2' })).status, 200);
  tokenDono = ok.dados.token;
});

test('esqueci a senha não revela se a conta existe', async () => {
  const antes = whatsappsEnviados.length;
  const resposta = await chamar('POST', '/conta/esqueci', { identificador: 'ninguem@x.com' });
  assert.deepEqual(resposta.dados, { ok: true, envio: { whatsapp: true, email: true } });
  await esperarEnvios();
  assert.equal(whatsappsEnviados.length, antes);
});

test('código errado 5 vezes invalida o código', async () => {
  await chamar('POST', '/conta/esqueci', { identificador: 'maria@restaurante.com' });
  await esperarEnvios();
  const codigo = ultimoCodigo(emailsEnviados);
  const errado = codigo === '111111' ? '222222' : '111111';
  for (let i = 0; i < 4; i++) {
    await chamar('POST', '/conta/redefinir', { identificador: 'maria@restaurante.com', codigo: errado, senha: 'qualquer-senha' });
  }
  // Na 5ª falha o endereço também é bloqueado; libera para seguir o teste.
  require('../server/auth').limparFalhas('::ffff:127.0.0.1');
  require('../server/auth').limparFalhas('127.0.0.1');
  await chamar('POST', '/conta/redefinir', { identificador: 'maria@restaurante.com', codigo: errado, senha: 'qualquer-senha' });
  require('../server/auth').limparFalhas('::ffff:127.0.0.1');
  require('../server/auth').limparFalhas('127.0.0.1');
  const depois = await chamar('POST', '/conta/redefinir', { identificador: 'maria@restaurante.com', codigo, senha: 'qualquer-senha' });
  assert.equal(depois.status, 400);
  assert.match(depois.dados.erro, /vencido/);
});

test('código de recuperação troca a senha e é renovado', async () => {
  assert.equal((await chamar('POST', '/conta/recuperar', {
    identificador: 'maria@restaurante.com', codigoRecuperacao: 'aaaa-bbbb-cccc-dddd', senha: 'nova-senha-4',
  })).status, 400);
  const ok = await chamar('POST', '/conta/recuperar', {
    identificador: 'maria@restaurante.com', codigoRecuperacao: codigoRecuperacao.toUpperCase(), senha: 'nova-senha-4',
  });
  assert.equal(ok.status, 200);
  assert.notEqual(ok.dados.codigoRecuperacao, codigoRecuperacao);
  // O código antigo não vale mais; o novo vale.
  assert.equal((await chamar('POST', '/conta/recuperar', {
    identificador: 'maria@restaurante.com', codigoRecuperacao, senha: 'nova-senha-5',
  })).status, 400);
  assert.equal((await chamar('POST', '/conta/recuperar', {
    identificador: 'maria@restaurante.com', codigoRecuperacao: ok.dados.codigoRecuperacao, senha: 'nova-senha-5',
  })).status, 200);
});

test('sem WhatsApp nem e-mail, esqueci a senha orienta usar o código de recuperação', async () => {
  whatsapp.simularEnvio(null);
  email.simularEnvio(null);
  const resposta = await chamar('POST', '/conta/esqueci', { identificador: 'maria@restaurante.com' });
  assert.equal(resposta.status, 400);
  assert.match(resposta.dados.erro, /código de recuperação/);
});
