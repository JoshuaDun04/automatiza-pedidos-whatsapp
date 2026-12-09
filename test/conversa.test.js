const { test } = require('node:test');
const assert = require('node:assert/strict');
const { processarMensagem, retomarBot, pausarBot, limparCacheDeConversas } = require('../server/whatsapp/conversa');
const { obterPedido } = require('../server/servicos/pedidos');
const { db } = require('../server/db');

let contador = 0;
const novoCliente = () => `55929000${String(++contador).padStart(5, '0')}@s.whatsapp.net`;

// Manda várias mensagens em sequência e devolve as respostas da última.
async function conversar(jid, ...mensagens) {
  let respostas = [];
  for (const texto of mensagens) respostas = await processarMensagem({ jid, texto, nome: 'Ana Souza' });
  return respostas;
}

const textoPara = (respostas, para) => respostas.filter((r) => r.para === para).map((r) => r.texto).join('\n');
const ultimoPedido = () => obterPedido(db.prepare('SELECT MAX(id) AS id FROM pedidos').get().id);

test('primeira mensagem recebe boas-vindas com o cardápio', async () => {
  const jid = novoCliente();
  const [resposta] = await conversar(jid, 'oi');
  assert.equal(resposta.para, jid);
  assert.match(resposta.texto, /Olá, Ana!/);
  assert.match(resposta.texto, /Cardápio/);
  assert.match(resposta.texto, /Marmita de frango grelhado/);
});

test('pedido completo para retirada com Pix', async () => {
  const jid = novoCliente();
  const respostas = await conversar(jid, 'oi', '2x1, 4', 'sim', 'retirada', 'pix');
  const cliente = textoPara(respostas, jid);
  assert.match(cliente, /Pedido \*#\d+\* confirmado/);
  assert.match(cliente, /Chave Pix/);
  assert.match(textoPara(respostas, 'DONO'), /Novo pedido/);

  const pedido = ultimoPedido();
  assert.equal(pedido.canal, 'whatsapp');
  assert.equal(pedido.tipo, 'retirada');
  assert.equal(pedido.forma_pagamento, 'pix');
  assert.equal(pedido.total_centavos, 2 * 2200 + 600);
  assert.equal(pedido.cliente_whatsapp, jid);
});

test('entrega pede endereço e oferece o mesmo na próxima vez', async () => {
  const jid = novoCliente();
  await conversar(jid, 'oi', '1', 'sim', 'entrega', 'Rua das Flores, 123, Centro, perto da praça', 'cartao');
  const primeiro = ultimoPedido();
  assert.equal(primeiro.endereco, 'Rua das Flores, 123, Centro, perto da praça');
  assert.equal(primeiro.total_centavos, 2200 + 500);

  const [oferta] = await conversar(jid, 'oi', '3', 'sim', '2');
  assert.match(oferta.texto, /mesmo endereço da última vez/);
  await conversar(jid, 'sim', '2');
  assert.equal(ultimoPedido().endereco, primeiro.endereco);
});

test('dinheiro pergunta o troco e valida o valor', async () => {
  const jid = novoCliente();
  const [pergunta] = await conversar(jid, 'oi', '1', 'sim', '1', 'dinheiro');
  assert.match(pergunta.texto, /troco/);
  const [recusa] = await conversar(jid, '10');
  assert.match(recusa.texto, /valor maior/);
  await conversar(jid, 'para 50,00');
  const pedido = ultimoPedido();
  assert.equal(pedido.forma_pagamento, 'dinheiro');
  assert.equal(pedido.troco_para_centavos, 5000);
});

test('número fora do cardápio é avisado', async () => {
  const jid = novoCliente();
  const [resposta] = await conversar(jid, 'oi', '42');
  assert.match(resposta.texto, /Não temos item com o número 42/);
  const [aviso] = await conversar(jid, '1, 42');
  assert.match(aviso.texto, /ignorei o número 42/);
});

test('"não" na confirmação volta para o cardápio', async () => {
  const jid = novoCliente();
  const [resposta] = await conversar(jid, 'oi', '1', 'não');
  assert.match(resposta.texto, /remontar/);
  assert.match(resposta.texto, /Cardápio/);
});

test('cancelar recomeça a conversa', async () => {
  const jid = novoCliente();
  const [resposta] = await conversar(jid, 'oi', '1', 'quero cancelar');
  assert.match(resposta.texto, /Pedido cancelado/);
  const [boasVindas] = await conversar(jid, 'oi');
  assert.match(boasVindas.texto, /Bem-vindo/);
});

test('pedir atendente avisa o dono e pausa o robô', async () => {
  const jid = novoCliente();
  const respostas = await conversar(jid, 'oi', 'quero falar com um atendente');
  assert.match(textoPara(respostas, jid), /chamei alguém da equipe/);
  assert.match(textoPara(respostas, 'DONO'), /pediu para falar com um atendente/);
  assert.deepEqual(await conversar(jid, 'oi?'), []);
  retomarBot(jid);
  const [volta] = await conversar(jid, 'oi');
  assert.match(volta.texto, /Cardápio/);
});

test('equipe respondendo pelo celular pausa o robô', async () => {
  const jid = novoCliente();
  await conversar(jid, 'oi');
  assert.equal(pausarBot(jid), true);
  assert.equal(pausarBot(jid), false);
  assert.deepEqual(await conversar(jid, '1'), []);
});

test('endereço com a palavra "atendente" não chama atendente', async () => {
  const jid = novoCliente();
  await conversar(jid, 'oi', '1', 'sim', 'entrega');
  const [resposta] = await conversar(jid, 'Rua do Atendente, 10, Centro');
  assert.match(resposta.texto, /Como vai pagar/);
});

test('conversa continua de onde parou depois de reiniciar o sistema', async () => {
  const jid = novoCliente();
  await conversar(jid, 'oi', '2', 'sim');
  limparCacheDeConversas(); // simula o PC reiniciando: só sobra o que está no banco
  const [resposta] = await conversar(jid, 'retirada');
  assert.match(resposta.texto, /Como vai pagar/);
  await conversar(jid, 'cartão');
  assert.equal(ultimoPedido().itens[0].produto_id, 2);
});

test('item desativado durante a conversa refaz o pedido', async () => {
  const { atualizarProduto } = require('../server/servicos/produtos');
  const jid = novoCliente();
  await conversar(jid, 'oi', '5', 'sim', 'retirada');
  atualizarProduto(5, { ativo: false });
  const [resposta] = await conversar(jid, 'pix');
  atualizarProduto(5, { ativo: true });
  assert.match(resposta.texto, /indisponível/);
  assert.match(resposta.texto, /Cardápio/);
});
