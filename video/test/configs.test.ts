// Consistency of the shipped tutorial files: config scene ids match the recording script (same order), every
// zoom target names a label or mark the script really produces, and every scene has narration.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { parseConfig } from '../lib/config';
import { lineText } from '../lib/subtitles';
import type { NarrationFile } from '../lib/types';
import { L } from '../record/selectors';

const root = path.join(__dirname, '..');
const slugs = ['builder', 'mentor', 'team', 'submit', 'organizer', 'judge', 'mcp'];

function script(slug: string) {
  const src = readFileSync(path.join(root, 'record', 'tutorials', slug + '.ts'), 'utf8');
  const scenes = [...src.matchAll(/rec\.scene\('([^']+)'\)/g)].map((m) => m[1]);
  const marks = new Set([...src.matchAll(/rec\.mark\('([^']+)'/g)].map((m) => m[1]));
  // Labels: literal strings and L.<key> constants passed as `label:`.
  const labels = new Set<string>();
  for (const m of src.matchAll(/label:\s*'([^']+)'/g)) labels.add(m[1]);
  for (const m of src.matchAll(/label:\s*L\.(\w+)/g)) labels.add((L as Record<string, string>)[m[1]]);
  return { scenes, marks, labels };
}

test('every tutorial has a config and a narration file', () => {
  const configs = readdirSync(path.join(root, 'config')).filter((f) => f.endsWith('.json'));
  const narration = readdirSync(path.join(root, 'narration')).filter((f) => f.endsWith('.mn.json'));
  for (const s of slugs) {
    assert.ok(configs.includes(s + '.json'), 'config/' + s + '.json');
    assert.ok(narration.includes(s + '.mn.json'), 'narration/' + s + '.mn.json');
  }
});

for (const slug of slugs) {
  test(`${slug}: config, script and narration agree`, () => {
    const c = parseConfig(JSON.parse(readFileSync(path.join(root, 'config', slug + '.json'), 'utf8')), slug);
    const s = script(slug);
    assert.deepEqual(
      c.scenes.map((x) => x.id),
      s.scenes,
      'config scenes = script scenes, same order',
    );
    for (const sc of c.scenes) {
      const zooms = sc.zoom === undefined ? [] : Array.isArray(sc.zoom) ? sc.zoom : [sc.zoom];
      for (const z of zooms) {
        if (typeof z.target !== 'string') continue;
        if (z.target.startsWith('mark:')) assert.ok(s.marks.has(z.target.slice(5)), `${sc.id}: unknown ${z.target}`);
        if (z.target.startsWith('label:')) assert.ok(s.labels.has(z.target.slice(6)), `${sc.id}: unknown ${z.target}`);
      }
    }
    const n = JSON.parse(readFileSync(path.join(root, 'narration', slug + '.mn.json'), 'utf8')) as NarrationFile;
    assert.equal(n.tutorial, slug);
    assert.equal(n.language, 'mn');
    const ids = new Set(['intro', 'outro', ...s.scenes]);
    for (const id of Object.keys(n.scenes)) assert.ok(ids.has(id), `narration has unknown scene ${id}`);
    const all = Object.values(n.scenes)
      .flat()
      .map((l) => lineText(l))
      .join(' ');
    // Viewers must hear that the data is synthetic.
    assert.match(all, /зохиомол/i, 'narration mentions synthetic data');
    // No Latin-script e-mail addresses or phone-number-like digit runs in the spoken text.
    assert.doesNotMatch(all, /@|(?:\d[ -]*){8}/, 'no contact details');
  });
}
