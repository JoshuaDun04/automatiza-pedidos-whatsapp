const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { fazerBackup } = require('../server/backup');

const pastaTemporaria = () => fs.mkdtempSync(path.join(os.tmpdir(), 'automatiza-backup-'));

test('cria um backup por dia com os dados do banco', () => {
  const pasta = pastaTemporaria();
  const hoje = new Date(2026, 11, 9, 12);
  const primeiro = fazerBackup({ pasta, hoje });
  assert.equal(primeiro.criado, true);
  assert.equal(path.basename(primeiro.arquivo), 'sistema-2026-12-09.db');

  const copia = new DatabaseSync(primeiro.arquivo, { readOnly: true });
  assert.ok(copia.prepare('SELECT COUNT(*) AS n FROM produtos').get().n > 0);
  copia.close();

  assert.equal(fazerBackup({ pasta, hoje }).criado, false);
  fs.rmSync(pasta, { recursive: true });
});

test('guarda só os últimos dias e não mexe em outros arquivos', () => {
  const pasta = pastaTemporaria();
  for (let dia = 1; dia <= 5; dia++) fazerBackup({ pasta, hoje: new Date(2026, 11, dia, 12), dias: 3 });
  fs.writeFileSync(path.join(pasta, 'anotacoes.txt'), 'não apagar');
  const { apagados } = fazerBackup({ pasta, hoje: new Date(2026, 11, 6, 12), dias: 3 });
  assert.deepEqual(apagados, ['sistema-2026-12-03.db']);
  assert.deepEqual(fs.readdirSync(pasta).sort(), [
    'anotacoes.txt', 'sistema-2026-12-04.db', 'sistema-2026-12-05.db', 'sistema-2026-12-06.db',
  ]);
  fs.rmSync(pasta, { recursive: true });
});
