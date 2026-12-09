const { carregarConfiguracao } = require('./auth');

carregarConfiguracao();

const os = require('node:os');
const { criarApp } = require('./app');
const whatsapp = require('./whatsapp/conexao');
const log = require('./log');
const { agendarBackups } = require('./backup');

const PORTA = Number(process.env.PORTA) || 3000;

// Endereços para abrir o painel em outros aparelhos da mesma rede (tablet da
// cozinha, celular do dono).
function enderecosNaRede() {
  return Object.values(os.networkInterfaces()).flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => `http://${i.address}:${PORTA}`);
}

const servidor = criarApp().listen(PORTA, '0.0.0.0', () => {
  log.info({ porta: PORTA }, 'sistema iniciado');
  console.log(`\n🍽️  Sistema no ar: http://localhost:${PORTA}`);
  enderecosNaRede().forEach((e) => console.log(`   Na rede do restaurante: ${e}`));
  console.log('');
  iniciarTarefas();
});

// Porta ocupada quase sempre quer dizer que o sistema já está aberto (o dono
// clicou no atalho de novo). Sai sem erro, para o supervisor não insistir.
servidor.on('error', (erro) => {
  if (erro.code !== 'EADDRINUSE') throw erro;
  console.log(`A porta ${PORTA} já está em uso: o sistema provavelmente já está aberto em http://localhost:${PORTA}`);
  log.warn({ porta: PORTA }, 'porta em uso, encerrando');
  process.exit(0);
});

// Só depois de abrir a porta: se já houver outra cópia rodando, esta sai sem
// conectar uma segunda vez no WhatsApp.
function iniciarTarefas() {
  agendarBackups();
  if (process.env.WHATSAPP !== 'desligado') {
    whatsapp.conectar().catch((erro) => {
      log.error({ err: erro }, 'erro ao iniciar o WhatsApp');
      console.error('Erro ao iniciar o WhatsApp:', erro);
    });
  }
}

process.on('uncaughtException', (erro) => {
  log.fatal({ err: erro }, 'erro não tratado');
  console.error(erro);
  process.exit(1);
});
process.on('unhandledRejection', (erro) => log.error({ err: erro }, 'promessa rejeitada sem tratamento'));
