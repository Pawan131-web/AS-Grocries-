import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.env') });

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKUP_DIR = path.resolve(__dirname, '../backups');
const RETENTION_DAYS = 14;

async function run() {
  await fs.mkdir(BACKUP_DIR, { recursive: true });
  const host = process.env.DB_HOST || '127.0.0.1';
  const port = String(process.env.DB_PORT || 3306);
  const database = process.env.DB_NAME || 'annapurna_suppliers';
  const user = process.env.MIGRATION_DB_USER || process.env.DB_USER || 'root';
  const password = process.env.MIGRATION_DB_PASSWORD ?? process.env.DB_PASSWORD ?? '';
  const mysqldumpBin = process.env.MYSQLDUMP_PATH || 'mysqldump';

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const outPath = path.join(BACKUP_DIR, `${database}-${stamp}.sql.gz`);

  const args = [
    `--host=${host}`,
    `--port=${port}`,
    `--user=${user}`,
    '--single-transaction',
    '--routines',
    '--triggers',
    database
  ];

  const env = { ...process.env };
  if (password) env.MYSQL_PWD = password;

  const chunks = [];
  await new Promise((resolve, reject) => {
    const proc = spawn(mysqldumpBin, args, { env });
    proc.stdout.on('data', chunk => chunks.push(chunk));
    let errText = '';
    proc.stderr.on('data', chunk => { errText += chunk.toString(); });
    proc.on('error', reject);
    proc.on('close', code => {
      if (code === 0) resolve();
      else reject(new Error(errText || `mysqldump exited with code ${code}`));
    });
  });

  const gz = zlib.gzipSync(Buffer.concat(chunks));
  await fs.writeFile(outPath, gz);
  console.log(`Backup saved: ${outPath}`);

  const cutoff = Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000;
  const files = await fs.readdir(BACKUP_DIR);
  for (const f of files) {
    if (!f.endsWith('.sql.gz')) continue;
    const fp = path.join(BACKUP_DIR, f);
    const stat = await fs.stat(fp);
    if (stat.mtimeMs < cutoff) {
      await fs.unlink(fp);
      console.log(`Removed old backup (> ${RETENTION_DAYS}d): ${f}`);
    }
  }
}

run().catch(err => {
  console.error('Backup failed:', err.message);
  process.exit(1);
});
