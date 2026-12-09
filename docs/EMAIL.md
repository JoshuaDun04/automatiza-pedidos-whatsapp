# Envio de e-mail (recuperação de senha)

O AutomatiZA manda o código de "esqueci a senha" pelo **WhatsApp do
restaurante** e, se configurado, também por **e-mail**. Sem e-mail
configurado, tudo continua funcionando com WhatsApp e o código de
recuperação.

O envio usa SMTP, então serve qualquer provedor. A configuração fica no
arquivo `configuracao.env` da pasta de dados
(`%LOCALAPPDATA%\AutomatiZA\dados`). Pelo código-fonte, é o `.env` na raiz.

```ini
SMTP_HOST=smtp-relay.brevo.com
SMTP_PORTA=587
SMTP_USUARIO=seu-login-smtp
SMTP_SENHA=sua-chave-smtp
EMAIL_REMETENTE=AutomatiZA <nao-responda@seudominio.com.br>
```

Depois de salvar, reinicie o computador (ou feche o `automatiza-servidor`
no Gerenciador de Tarefas e abra o atalho AutomatiZA).

## Opção 1: Brevo (recomendado para a AutomatiZA)

Plano gratuito com 300 e-mails por dia, suficiente para vários restaurantes.

1. Crie uma conta em [brevo.com](https://www.brevo.com/free-smtp-server/).
2. Em **Senders, Domains & Dedicated IPs**, cadastre e confirme o e-mail
   remetente (ou, melhor, autentique o domínio da AutomatiZA).
3. Em **SMTP & API → SMTP**
   ([app.brevo.com/settings/keys/smtp](https://app.brevo.com/settings/keys/smtp)),
   copie o **login** e gere uma **chave SMTP**. Use a chave SMTP, não a
   chave de API.
4. Preencha `SMTP_USUARIO` com o login, `SMTP_SENHA` com a chave e
   `EMAIL_REMETENTE` com o remetente confirmado.

A mesma conta Brevo pode ser usada em todos os restaurantes clientes.

## Opção 2: Gmail

Bom para testar. Precisa da verificação em duas etapas ativa na conta Google.

1. Gere uma **senha de app** em [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords).
2. Configure:

```ini
SMTP_HOST=smtp.gmail.com
SMTP_PORTA=465
SMTP_USUARIO=seuemail@gmail.com
SMTP_SENHA=a-senha-de-app-de-16-letras
EMAIL_REMETENTE=AutomatiZA <seuemail@gmail.com>
```

## Conferir se funcionou

Na tela de entrada, clique em **Esqueci minha senha**: o texto deve dizer
que o código vai "por WhatsApp e e-mail" (ou só "e-mail", se o WhatsApp
estiver desconectado). Peça um código para uma conta que tenha e-mail. Se
não chegar, veja a pasta de spam e o arquivo `logs\sistema.log`.

**Atenção:** a `SMTP_SENHA` dá acesso à conta de envio. Não compartilhe o
`configuracao.env` e não coloque essas chaves no GitHub.
