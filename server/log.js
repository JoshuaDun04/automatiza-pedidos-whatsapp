const fs = require('node:fs');
const path = require('node:path');
const pino = require('pino');

// Registro técnico em dados/logs/sistema.log (JSON, uma linha por evento).
// O terminal continua com as mensagens amigáveis para o dono do restaurante;
// este arquivo serve para o suporte entender o que aconteceu no PC do cliente.
const PASTA_LOGS = process.env.PASTA_LOGS || path.join(__dirname, '..', 'dados', 'logs');

function criarLog() {
  if (process.env.LOG === 'desligado') return pino({ enabled: false });
  fs.mkdirSync(PASTA_LOGS, { recursive: true });
  return pino(
    { level: process.env.NIVEL_LOG || 'info', base: undefined },
    pino.destination({ dest: path.join(PASTA_LOGS, 'sistema.log'), sync: true, mkdir: true }),
  );
}

module.exports = criarLog();
