const path = require('node:path');

// Onde o sistema guarda o que é do restaurante (banco, sessão do WhatsApp,
// configuração, registros e backups).
//
// Rodando pelo código-fonte, fica em ./dados, como sempre foi. Instalado pelo
// instalador do Windows, a variável PASTA_DADOS aponta para
// %LOCALAPPDATA%\AutomatiZA\dados, fora da pasta do programa: assim uma
// atualização ou desinstalação não apaga os pedidos.
const RAIZ = path.join(__dirname, '..');
const DADOS = process.env.PASTA_DADOS ? path.resolve(process.env.PASTA_DADOS) : path.join(RAIZ, 'dados');

module.exports = {
  RAIZ,
  DADOS,
  // Mantém o .env na raiz do projeto para quem já usa assim pelo código-fonte.
  ARQUIVO_ENV: process.env.PASTA_DADOS ? path.join(DADOS, 'configuracao.env') : path.join(RAIZ, '.env'),
  ARQUIVO_SENHA: path.join(DADOS, 'senha-do-painel.txt'),
  BANCO: process.env.ARQUIVO_BANCO || path.join(DADOS, 'sistema.db'),
  SESSAO_WHATSAPP: path.join(DADOS, 'whatsapp_sessao'),
  LOGS: process.env.PASTA_LOGS || path.join(DADOS, 'logs'),
  BACKUPS: path.join(DADOS, 'backups'),
  PAINEL: path.join(RAIZ, 'web', 'dist'),
};
