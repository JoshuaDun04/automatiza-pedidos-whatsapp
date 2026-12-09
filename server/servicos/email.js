const nodemailer = require('nodemailer');

// Envio de e-mail por SMTP: funciona com Brevo, Resend, Gmail (senha de app)
// ou o provedor que for. Configurado no arquivo de configuração (.env):
//
//   SMTP_HOST=smtp-relay.brevo.com
//   SMTP_PORTA=587
//   SMTP_USUARIO=...
//   SMTP_SENHA=...
//   EMAIL_REMETENTE=AutomatiZA <nao-responda@seudominio.com.br>
//
// Sem SMTP_HOST, o e-mail fica desligado e a recuperação de senha usa só o
// WhatsApp e o código de recuperação.
let transporte = null;
let enviarParaTeste = null;

function emailConfigurado() {
  return !!enviarParaTeste || !!process.env.SMTP_HOST;
}

function obterTransporte() {
  if (!transporte) {
    const porta = Number(process.env.SMTP_PORTA) || 587;
    transporte = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: porta,
      secure: porta === 465,
      auth: process.env.SMTP_USUARIO ? { user: process.env.SMTP_USUARIO, pass: process.env.SMTP_SENHA } : undefined,
    });
  }
  return transporte;
}

async function enviarEmail({ para, assunto, texto }) {
  if (enviarParaTeste) return enviarParaTeste({ para, assunto, texto });
  if (!emailConfigurado()) throw new Error('E-mail não configurado');
  await obterTransporte().sendMail({
    from: process.env.EMAIL_REMETENTE || process.env.SMTP_USUARIO,
    to: para,
    subject: assunto,
    text: texto,
  });
}

// Só para testes: troca o envio real por uma função.
function simularEnvio(fn) {
  enviarParaTeste = fn;
}

module.exports = { emailConfigurado, enviarEmail, simularEnvio };
