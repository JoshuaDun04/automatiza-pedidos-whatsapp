const path = require('node:path');
const fs = require('node:fs');
const express = require('express');
const rotas = require('./rotas');

const PASTA_PAINEL = path.join(__dirname, '..', 'web', 'dist');

// Cabeçalhos que dizem ao navegador para não deixar outro site embutir o
// painel nem rodar scripts de fora. O QR code do WhatsApp é uma imagem data:.
const POLITICA_CONTEUDO = [
  "default-src 'self'",
  "img-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

function cabecalhosDeSeguranca(req, res, next) {
  res.set({
    'Content-Security-Policy': POLITICA_CONTEUDO,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
  });
  next();
}

// Monta o app sem abrir a porta, para os testes usarem o mesmo código.
function criarApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(cabecalhosDeSeguranca);
  app.use('/api', rotas);

  // Painel web (gerado por `npm run build`). Qualquer rota que não seja da API
  // devolve o index.html, e o próprio painel decide qual tela mostrar.
  if (fs.existsSync(PASTA_PAINEL)) {
    app.use(express.static(PASTA_PAINEL));
    app.get('/{*caminho}', (req, res) => res.sendFile(path.join(PASTA_PAINEL, 'index.html')));
  } else {
    app.get('/', (req, res) => res.send('Painel ainda não foi gerado. Rode <code>npm run build</code> e reinicie.'));
  }
  return app;
}

module.exports = { criarApp };
