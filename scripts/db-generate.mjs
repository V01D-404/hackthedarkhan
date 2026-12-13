import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { generateDrizzleJson } from 'drizzle-kit/api';

const meta = 'drizzle/meta';
const journalPath = `${meta}/_journal.json`;
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
const journal = () => JSON.parse(readFileSync(journalPath, 'utf8')).entries.at(-1);
const metaName = index => `${String(index).padStart(4, '0')}_snapshot.json`;
const transient = file => /^\d{4}_snapshot\.json$/.test(file) && Number(file.slice(0, 4)) > 9;
const localPath = entry => git('rev-parse', '--git-path', `htd-schema-${entry.tag}.json`).trim();
const current = journal();
const committed = JSON.parse(git('show', 'HEAD:' + journalPath)).entries.at(-1);

// The committed schema code is the baseline for a clean checkout. During an uncommitted migration
// series, keep the generated baseline in Git's local metadata rather than in the tracked tree.
if (readdirSync(meta).some(transient)) throw new Error('Move existing generated snapshots out of drizzle/meta before generating.');
const scratch = mkdtempSync(resolve('.htd-schema-'));
try {
  if (current.idx > 9) {
    let previous;
    if (current.tag === committed.tag && current.when === committed.when) {
      const source = 'src/server/db/';
      for (const file of ['schema.ts', 'os-schema.ts', 'schema-model.ts']) {
        writeFileSync(`${scratch}/${file}`, git('show', 'HEAD:' + source + file));
      }
      const imports = await import(pathToFileURL(resolve(scratch, 'schema-model.ts')).href);
      const baseline = JSON.parse(readFileSync(`${meta}/0009_snapshot.json`, 'utf8'));
      previous = generateDrizzleJson(imports, baseline.id);
    } else if (existsSync(localPath(current))) {
      previous = JSON.parse(readFileSync(localPath(current), 'utf8'));
      previous.prevId = JSON.parse(readFileSync(`${meta}/0009_snapshot.json`, 'utf8')).id;
    } else {
      throw new Error('The working journal differs from Git and its local generation snapshot is missing.');
    }
    writeFileSync(`${meta}/${metaName(current.idx)}`, JSON.stringify(previous, null, 2) + '\n');
  }

  const generated = spawnSync(process.execPath, [resolve('node_modules/drizzle-kit/bin.cjs'), 'generate', ...process.argv.slice(2)],
    { stdio: 'inherit' });
  if (generated.error) throw generated.error;
  if (generated.status !== 0) process.exitCode = generated.status ?? 1;
  if (generated.status === 0) {
    const result = journal();
    if (result.idx > current.idx) {
      writeFileSync(localPath(result), readFileSync(`${meta}/${metaName(result.idx)}`));
    }
  }
} finally {
  for (const file of readdirSync(meta).filter(transient)) rmSync(`${meta}/${file}`);
  rmSync(scratch, { recursive: true, force: true });
}
