const { carregarConfiguracao } = require('./auth');

carregarConfiguracao();

const os = require('node:os');
const { criarApp } = require('./app');
const whatsapp = require('./whatsapp/conexao');
const log = require('./log');

const PORTA = Number(process.env.PORTA) || 3000;

// Endereços para abrir o painel em outros aparelhos da mesma rede (tablet da
// cozinha, celular do dono).
function enderecosNaRede() {
  return Object.values(os.networkInterfaces()).flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => `http://${i.address}:${PORTA}`);
}

criarApp().listen(PORTA, '0.0.0.0', () => {
  log.info({ porta: PORTA }, 'sistema iniciado');
  console.log(`\n🍽️  Sistema no ar: http://localhost:${PORTA}`);
  enderecosNaRede().forEach((e) => console.log(`   Na rede do restaurante: ${e}`));
  console.log('');
});

if (process.env.WHATSAPP !== 'desligado') {
  whatsapp.conectar().catch((erro) => {
    log.error({ err: erro }, 'erro ao iniciar o WhatsApp');
    console.error('Erro ao iniciar o WhatsApp:', erro);
  });
}

process.on('uncaughtException', (erro) => {
  log.fatal({ err: erro }, 'erro não tratado');
  console.error(erro);
  process.exit(1);
});
process.on('unhandledRejection', (erro) => log.error({ err: erro }, 'promessa rejeitada sem tratamento'));
