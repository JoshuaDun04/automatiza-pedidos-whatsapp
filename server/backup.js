const fs = require('node:fs');
const path = require('node:path');
const { db } = require('./db');
const caminhos = require('./caminhos');
const log = require('./log');

const DIAS_GUARDADOS = 30;
const PREFIXO = 'sistema-';

// Um arquivo por dia (sistema-2026-12-09.db), feito com VACUUM INTO: é uma
// cópia consistente do banco mesmo com o sistema recebendo pedidos.
// Guarda os últimos 30 dias e apaga os mais antigos.
function fazerBackup({ pasta = caminhos.BACKUPS, hoje = new Date(), dias = DIAS_GUARDADOS } = {}) {
  fs.mkdirSync(pasta, { recursive: true });
  const data = hoje.toLocaleDateString('sv-SE'); // AAAA-MM-DD no fuso do PC
  const arquivo = path.join(pasta, `${PREFIXO}${data}.db`);
  let criado = false;
  if (!fs.existsSync(arquivo)) {
    db.prepare('VACUUM INTO ?').run(arquivo);
    criado = true;
  }
  const antigos = fs.readdirSync(pasta)
    .filter((nome) => /^sistema-\d{4}-\d{2}-\d{2}\.db$/.test(nome))
    .sort()
    .slice(0, -dias);
  antigos.forEach((nome) => fs.rmSync(path.join(pasta, nome)));
  return { arquivo, criado, apagados: antigos };
}

// Faz o backup do dia ao iniciar e confere de hora em hora (o PC do
// restaurante pode ficar ligado vários dias seguidos).
function agendarBackups() {
  const executar = () => {
    try {
      const { arquivo, criado } = fazerBackup();
      if (criado) log.info({ arquivo }, 'backup do banco criado');
    } catch (erro) {
      log.error({ err: erro }, 'erro ao fazer backup do banco');
      console.error('Erro ao fazer backup do banco:', erro.message);
    }
  };
  executar();
  setInterval(executar, 60 * 60 * 1000).unref();
}

module.exports = { fazerBackup, agendarBackups };
