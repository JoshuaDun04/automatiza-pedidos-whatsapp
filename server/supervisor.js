// Mantém o sistema no ar no PC do restaurante: inicia o servidor e, se ele
// cair por qualquer erro, reinicia sozinho. É o que o atalho de inicialização
// do Windows chama (sem janela de terminal).
//
// Código de saída 0 = parada intencional (por exemplo, o sistema já estava
// aberto). Qualquer outro código = queda, e o servidor volta em alguns
// segundos. Se ficar caindo logo ao iniciar, a espera aumenta até 1 minuto,
// para não travar o computador.
const { spawn } = require('node:child_process');
const path = require('node:path');

const SERVIDOR = path.join(__dirname, 'index.js');
const ESPERA_INICIAL_MS = 2000;
const ESPERA_MAXIMA_MS = 60000;
const TEMPO_ESTAVEL_MS = 60000;

function iniciar(espera = ESPERA_INICIAL_MS) {
  const inicio = Date.now();
  const filho = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', SERVIDOR], { stdio: 'inherit' });
  filho.on('exit', (codigo, sinal) => {
    if (codigo === 0) process.exit(0);
    // Ficou no ar um bom tempo antes de cair: volta a esperar pouco.
    const proximaEspera = Date.now() - inicio > TEMPO_ESTAVEL_MS ? ESPERA_INICIAL_MS : Math.min(espera * 2, ESPERA_MAXIMA_MS);
    console.error(`Servidor parou (${sinal || `código ${codigo}`}). Reiniciando em ${Math.round(espera / 1000)} s...`);
    setTimeout(() => iniciar(proximaEspera), espera);
  });
  // Encerrar o supervisor (desligar o PC, desinstalar) encerra o servidor junto.
  ['SIGINT', 'SIGTERM'].forEach((s) => process.on(s, () => filho.kill(s)));
}

iniciar();
