import fs from 'node:fs';
import path from 'node:path';
import { read, json, relative } from '../files.mjs';

// Mutable upgrade fixtures need the install inputs, not another tar or a
// checkout of the evidence archive. Keep the original hashes for every copy.
export function copyInstallSource(source, target) {
  const manifest = read(path.join(source, 'MANIFEST.json'));
  for (const name of Object.keys(manifest.files)) {
    if (!/^(?:skills\/|tools\/(?:openspec|installer|rsi|review)\/|dsh-plugin\/|skill-versions\.json$)/.test(name)) {
      delete manifest.files[name];
      continue;
    }
    const out = path.join(target, relative(name));
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.copyFileSync(path.join(source, name), out);
  }
  json(path.join(target, 'MANIFEST.json'), manifest);
}
