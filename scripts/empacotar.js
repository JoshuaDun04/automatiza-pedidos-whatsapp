// Gera o instalador do Windows: npm run instalador
//
// 1. Gera o painel (web/dist).
// 2. Monta dist-instalador/app com o servidor, o painel, as dependências de
//    produção para Windows x64 e o Node.js embutido (renomeado para
//    automatiza-servidor.exe, para aparecer com esse nome no Gerenciador de
//    Tarefas e no aviso do Firewall).
// 3. No Windows, compila o instalador com o Inno Setup (ISCC). Em outros
//    sistemas para no passo 2, o que serve para conferir o pacote.
//
// Variáveis opcionais: NODE_WINDOWS (ex: v24.11.0; padrão: o LTS 24 mais
// recente) e ISCC (caminho do compilador do Inno Setup).
const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..');
const SAIDA = path.join(RAIZ, 'dist-instalador');
const APP = path.join(SAIDA, 'app');
const CACHE = path.join(SAIDA, 'cache');
const { version: VERSAO } = require('../package.json');
const RODANDO_NO_WINDOWS = process.platform === 'win32';
const NPM = RODANDO_NO_WINDOWS ? 'npm.cmd' : 'npm';

function passo(texto) {
  console.log(`\n▶ ${texto}`);
}

function rodar(comando, args, opcoes = {}) {
  execFileSync(comando, args, { stdio: 'inherit', cwd: RAIZ, shell: RODANDO_NO_WINDOWS && comando.endsWith('.cmd'), ...opcoes });
}

async function baixar(url) {
  const resposta = await fetch(url);
  if (!resposta.ok) throw new Error(`Falha ao baixar ${url}: HTTP ${resposta.status}`);
  return Buffer.from(await resposta.arrayBuffer());
}

async function versaoDoNode() {
  if (process.env.NODE_WINDOWS) return process.env.NODE_WINDOWS;
  const lista = JSON.parse((await baixar('https://nodejs.org/dist/index.json')).toString());
  const lts = lista.find((v) => v.version.startsWith('v24.') && v.lts);
  if (!lts) throw new Error('Não encontrei uma versão LTS 24 do Node.js');
  return lts.version;
}

// Baixa o Node para Windows (com conferência do SHA-256 publicado pelo
// projeto Node.js) e devolve o caminho do node.exe extraído.
async function nodeParaWindows() {
  const versao = await versaoDoNode();
  const nome = `node-${versao}-win-x64`;
  const zip = path.join(CACHE, `${nome}.zip`);
  const exe = path.join(CACHE, nome, 'node.exe');
  if (fs.existsSync(exe)) return { exe, versao };

  fs.mkdirSync(CACHE, { recursive: true });
  const base = `https://nodejs.org/dist/${versao}`;
  const somas = (await baixar(`${base}/SHASUMS256.txt`)).toString();
  const esperado = somas.split('\n').find((l) => l.endsWith(`  ${nome}.zip`))?.split(' ')[0];
  if (!esperado) throw new Error(`${nome}.zip não está em SHASUMS256.txt`);
  const conteudo = await baixar(`${base}/${nome}.zip`);
  const obtido = crypto.createHash('sha256').update(conteudo).digest('hex');
  if (obtido !== esperado) throw new Error(`SHA-256 do Node não confere (${obtido} ≠ ${esperado})`);
  fs.writeFileSync(zip, conteudo);

  // O Windows 10+ tem tar com suporte a zip; no Linux/macOS, unzip.
  if (RODANDO_NO_WINDOWS) rodar('tar', ['-xf', zip, '-C', CACHE, `${nome}/node.exe`]);
  else rodar('unzip', ['-q', '-o', zip, `${nome}/node.exe`, '-d', CACHE]);
  return { exe, versao };
}

function copiar(origem, destino) {
  fs.cpSync(path.join(RAIZ, origem), path.join(APP, destino ?? origem), { recursive: true });
}

function compilarInstalador() {
  const candidatos = [
    process.env.ISCC,
    'C:\\Program Files (x86)\\Inno Setup 6\\ISCC.exe',
    'C:\\Program Files\\Inno Setup 6\\ISCC.exe',
  ].filter(Boolean);
  const iscc = candidatos.find((c) => fs.existsSync(c));
  if (!iscc) throw new Error('Inno Setup 6 não encontrado. Instale (https://jrsoftware.org/isdl.php) ou informe ISCC=caminho\\ISCC.exe');
  rodar(iscc, [`/DVersao=${VERSAO}`, path.join(RAIZ, 'instalador', 'automatiza.iss')]);
}

async function main() {
  passo('Gerando o painel');
  rodar(NPM, ['run', 'build']);

  passo('Montando a pasta do programa');
  fs.rmSync(APP, { recursive: true, force: true });
  fs.mkdirSync(APP, { recursive: true });
  copiar('server');
  copiar('web/dist');
  copiar('package.json');
  copiar('package-lock.json');
  copiar('LICENSE');
  for (const arquivo of ['iniciar.vbs', 'abrir.vbs', 'icone.ico']) copiar(`instalador/${arquivo}`, arquivo);

  passo('Instalando dependências de produção para Windows x64');
  // --os/--cpu escolhem os binários do Windows mesmo montando em outro
  // sistema. --ignore-scripts: nenhuma dependência precisa compilar nada.
  rodar(NPM, ['ci', '--omit=dev', '--ignore-scripts', '--os=win32', '--cpu=x64', '--no-audit', '--no-fund'], { cwd: APP });
  fs.rmSync(path.join(APP, 'package-lock.json'));

  passo('Baixando o Node.js para Windows');
  const { exe, versao } = await nodeParaWindows();
  fs.mkdirSync(path.join(APP, 'runtime'), { recursive: true });
  fs.copyFileSync(exe, path.join(APP, 'runtime', 'automatiza-servidor.exe'));
  console.log(`Node.js ${versao}`);

  if (!RODANDO_NO_WINDOWS) {
    console.log(`\nPasta pronta em ${APP}. O instalador .exe só é compilado no Windows.`);
    return;
  }
  passo('Compilando o instalador (Inno Setup)');
  compilarInstalador();
  console.log(`\n✅ Instalador: ${path.join(SAIDA, `AutomatiZA-Instalador-${VERSAO}.exe`)}`);
}

main().catch((erro) => {
  console.error(`\n❌ ${erro.message}`);
  process.exit(1);
});
