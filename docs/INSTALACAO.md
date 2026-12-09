# Instalação no computador do restaurante

Guia para instalar o **AutomatiZA** no PC do restaurante. Leva uns 10 minutos.

## O que você precisa

- Um computador com **Windows 10 ou 11** (64 bits), ligado à internet
- O celular com o **WhatsApp do restaurante** (de preferência um número só para o robô)
- O arquivo `AutomatiZA-Instalador-<versão>.exe`

Não precisa instalar mais nada: o instalador já traz tudo.

## 1. Instalar

1. Dê dois cliques em `AutomatiZA-Instalador-<versão>.exe`.
2. Se o Windows mostrar **"O Windows protegeu o computador"**, clique em
   **Mais informações** e depois em **Executar assim mesmo**. Esse aviso
   aparece porque o instalador ainda não tem assinatura digital.
3. Clique em **Avançar** até o fim e deixe marcado **Abrir o AutomatiZA agora**.
4. Se o Windows perguntar sobre o **Firewall** para *automatiza-servidor*,
   marque **Redes privadas** e clique em **Permitir acesso**. É isso que deixa
   o tablet da cozinha e o celular do dono abrirem o painel.

Não é preciso senha de administrador.

## 2. Entrar no painel

O navegador abre sozinho em `http://localhost:3000`.

A senha do painel foi criada na instalação. Para ver: **Menu Iniciar →
AutomatiZA → Senha do painel**. Anote em um lugar seguro.

## 3. Conectar o WhatsApp

1. No painel, clique em **WhatsApp**. Aparece um QR code.
2. No celular do restaurante: **WhatsApp → Configurações → Aparelhos
   conectados → Conectar aparelho**, e aponte para o QR code.
3. Quando aparecer **Conectado**, mande um "oi" de outro celular para testar.

## 4. Configurar o restaurante

Em **Configurações**, preencha o nome do restaurante, o WhatsApp do dono
(recebe uma cópia de cada pedido), a chave Pix, a taxa de entrega e o tempo
estimado. Em **Cardápio**, cadastre os pratos e os preços.

## No dia a dia

- **O sistema liga sozinho** junto com o Windows. Não aparece janela: ele
  fica rodando em segundo plano.
- Para abrir o painel, use o atalho **AutomatiZA** na área de trabalho.
- **Tablet ou celular na cozinha:** conectados ao mesmo Wi-Fi, abra no
  navegador o endereço `http://<IP do computador>:3000`. Para descobrir o IP,
  no computador abra o Prompt de Comando e digite `ipconfig` (veja
  "Endereço IPv4", algo como `192.168.0.10`).
- **Deixe o computador ligado** durante o expediente. Com ele desligado, o
  robô não responde no WhatsApp.
- Desative a suspensão automática do Windows em **Configurações → Sistema →
  Energia** ("Suspender" → **Nunca** quando conectado na tomada).

## Onde ficam os dados

Tudo fica em `%LOCALAPPDATA%\AutomatiZA\dados` (atalho: **Menu Iniciar →
AutomatiZA → Pasta de dados e backups**):

| Arquivo ou pasta | O que é |
| --- | --- |
| `sistema.db` | Banco com pedidos, cardápio e clientes |
| `backups\` | Uma cópia do banco por dia, dos últimos 30 dias |
| `configuracao.env` | Senha do painel e outras configurações |
| `senha-do-painel.txt` | A senha criada na instalação |
| `logs\sistema.log` | Registro técnico, para o suporte |
| `whatsapp_sessao\` | Conexão do WhatsApp (evita escanear o QR de novo) |

Atualizar ou desinstalar o programa **não apaga** essa pasta. Para levar os
dados para outro computador, copie a pasta inteira com o sistema fechado.

**Recomendação:** copie a pasta `backups` para um pen drive ou para a nuvem
(Google Drive, OneDrive) uma vez por semana.

## Atualizar

Rode o instalador da versão nova por cima. Ele fecha o sistema, atualiza e
mantém pedidos, cardápio, senha e conexão do WhatsApp.

## Problemas comuns

| Problema | O que fazer |
| --- | --- |
| O atalho mostra "O AutomatiZA não conseguiu iniciar" | Reinicie o computador e tente de novo. Se continuar, envie `logs\sistema.log` para o suporte. |
| Tablet não abre o painel | Confira se está no mesmo Wi-Fi e se o Firewall permitiu o *automatiza-servidor* em redes privadas. |
| Robô parou de responder | Abra o painel em **WhatsApp**. Se pedir QR code, conecte de novo. |
| Esqueci a senha | Menu Iniciar → AutomatiZA → **Senha do painel**. |
| Trocar a senha | Edite `PAINEL_SENHA` em `configuracao.env` e reinicie o computador. |
| Painel diz "Muitas tentativas erradas" | Espere 15 minutos. |
| Mudar a porta 3000 | Acrescente `PORTA=3001` em `configuracao.env`. O atalho da área de trabalho continua abrindo a 3000, então abra o novo endereço direto no navegador. |

## Desinstalar

**Configurações → Aplicativos → AutomatiZA → Desinstalar.** A pasta de dados
continua no computador; apague-a manualmente se quiser remover tudo.
