const { test } = require('node:test');
const assert = require('node:assert/strict');
const { criarPedido, mudarStatus, obterPedido } = require('../server/servicos/pedidos');
const { atualizarProduto } = require('../server/servicos/produtos');
const { ErroValidacao } = require('../server/servicos/erros');
const eventos = require('../server/eventos');

// Cardápio de exemplo: 1 frango R$ 22, 2 carne R$ 25, 3 vegetariana R$ 20,
// 4 suco R$ 6, 5 refrigerante R$ 6. Taxa de entrega R$ 5.
const base = { canal: 'balcao', tipo: 'retirada', forma_pagamento: 'pix', itens: [{ produto_id: 1, quantidade: 2 }] };

test('calcula subtotal e total com os preços do banco', () => {
  const pedido = criarPedido({ ...base, itens: [{ produto_id: 1, quantidade: 2 }, { produto_id: 4, quantidade: 1 }] });
  assert.equal(pedido.subtotal_centavos, 2 * 2200 + 600);
  assert.equal(pedido.taxa_entrega_centavos, 0);
  assert.equal(pedido.total_centavos, 5000);
  assert.equal(pedido.status, 'recebido');
  assert.equal(pedido.itens.length, 2);
});

test('ignora preço mandado por quem chama', () => {
  const pedido = criarPedido({ ...base, itens: [{ produto_id: 1, quantidade: 1, preco_unitario_centavos: 1 }] });
  assert.equal(pedido.itens[0].preco_unitario_centavos, 2200);
});

test('entrega soma a taxa e exige endereço', () => {
  assert.throws(() => criarPedido({ ...base, tipo: 'entrega' }), ErroValidacao);
  const pedido = criarPedido({ ...base, tipo: 'entrega', endereco: 'Rua A, 10, Centro' });
  assert.equal(pedido.taxa_entrega_centavos, 500);
  assert.equal(pedido.total_centavos, 4400 + 500);
});

test('troco precisa ser maior que o total e só vale para dinheiro', () => {
  assert.throws(() => criarPedido({ ...base, forma_pagamento: 'dinheiro', troco_para_centavos: 1000 }), /troco/);
  const comTroco = criarPedido({ ...base, forma_pagamento: 'dinheiro', troco_para_centavos: 5000 });
  assert.equal(comTroco.troco_para_centavos, 5000);
  const pix = criarPedido({ ...base, troco_para_centavos: 5000 });
  assert.equal(pix.troco_para_centavos, null);
});

test('recusa dados inválidos', () => {
  assert.throws(() => criarPedido({ ...base, itens: [] }), ErroValidacao);
  assert.throws(() => criarPedido({ ...base, itens: [{ produto_id: 1, quantidade: 0 }] }), ErroValidacao);
  assert.throws(() => criarPedido({ ...base, itens: [{ produto_id: 999, quantidade: 1 }] }), ErroValidacao);
  assert.throws(() => criarPedido({ ...base, tipo: 'drone' }), ErroValidacao);
  assert.throws(() => criarPedido({ ...base, forma_pagamento: 'fiado' }), ErroValidacao);
});

test('recusa item desativado no cardápio', () => {
  atualizarProduto(3, { ativo: false });
  assert.throws(() => criarPedido({ ...base, itens: [{ produto_id: 3, quantidade: 1 }] }), /indisponível/);
  atualizarProduto(3, { ativo: true });
});

test('mudar o preço no cardápio não altera pedidos antigos', () => {
  const pedido = criarPedido({ ...base, itens: [{ produto_id: 2, quantidade: 1 }] });
  atualizarProduto(2, { preco_centavos: 9900 });
  assert.equal(obterPedido(pedido.id).itens[0].preco_unitario_centavos, 2500);
  atualizarProduto(2, { preco_centavos: 2500 });
});

test('números de pedido são sequenciais', () => {
  const a = criarPedido(base);
  const b = criarPedido(base);
  assert.equal(b.numero, a.numero + 1);
});

test('retirada vai de pronto direto para concluído', () => {
  const pedido = criarPedido(base);
  mudarStatus(pedido.id, 'em_preparo');
  const pronto = mudarStatus(pedido.id, 'pronto');
  assert.deepEqual(pronto.proximos_status, ['concluido', 'cancelado']);
  assert.throws(() => mudarStatus(pedido.id, 'saiu_entrega'), ErroValidacao);
  assert.equal(mudarStatus(pedido.id, 'concluido').status, 'concluido');
});

test('entrega precisa sair para entrega antes de concluir', () => {
  const pedido = criarPedido({ ...base, tipo: 'entrega', endereco: 'Rua B, 20, Centro' });
  mudarStatus(pedido.id, 'em_preparo');
  mudarStatus(pedido.id, 'pronto');
  assert.throws(() => mudarStatus(pedido.id, 'concluido'), ErroValidacao);
  mudarStatus(pedido.id, 'saiu_entrega');
  assert.equal(mudarStatus(pedido.id, 'concluido').status, 'concluido');
});

test('não dá para pular etapas nem mexer em pedido finalizado', () => {
  const pedido = criarPedido(base);
  assert.throws(() => mudarStatus(pedido.id, 'pronto'), ErroValidacao);
  mudarStatus(pedido.id, 'cancelado');
  assert.throws(() => mudarStatus(pedido.id, 'em_preparo'), ErroValidacao);
});

test('avisa o painel quando um pedido é criado ou muda de status', () => {
  const recebidos = [];
  const ouvir = (e) => recebidos.push(e.acao);
  eventos.on('pedido', ouvir);
  const pedido = criarPedido(base);
  mudarStatus(pedido.id, 'em_preparo');
  eventos.off('pedido', ouvir);
  assert.deepEqual(recebidos, ['criado', 'status']);
});
