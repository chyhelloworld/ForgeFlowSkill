import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { decodePayload } from '../../../bin/payload.mjs';
import { fileURLToPath } from 'node:url';
import { regularFiles, sha } from '../files.mjs';
function tar(entries) {
 const chunks = [];
 for (const [name, bytes, type = '0'] of entries) {
  const data = Buffer.from(bytes); const h = Buffer.alloc(512);
  h.write(name); h.write(data.length.toString(8).padStart(11,'0'),124); h.write(type,156); h.write('ustar',257); h.fill(32,148,156); h.write(h.reduce((a,b)=>a+b,0).toString(8).padStart(6,'0')+'\0 ',148);
  chunks.push(h, data, Buffer.alloc((512 - data.length % 512) % 512));
 }
 return gzipSync(Buffer.concat([...chunks, Buffer.alloc(1024)]));
}
function valid(extra = []) {
 const data = Buffer.from('hello');
 return tar([['MANIFEST.json', JSON.stringify({files:{'a.txt':sha(data)}})], ['a.txt',data], ...extra]);
}
test('strict decoder accepts complete manifest payload', () => {
 assert.equal(decodePayload(valid()).get('a.txt').toString(),'hello');
});
test('frozen payload matches its external manifest and excludes maintenance directories', () => {
 const payload = fs.readFileSync(new URL('../../../forgeflow-payload.tgz',import.meta.url));
 const files = decodePayload(payload);
 const source = fileURLToPath(new URL('../../../', import.meta.url));
 const expected = regularFiles(source).filter(name => !['forgeflow-payload.tgz', 'forgeflow-payload.sha256'].includes(name));
 assert.deepEqual([...files.keys()].sort(), expected);
 for (const required of ['provenance/sources.json', 'tools/openspec/upstream.json', 'tools/installer/state.mjs', 'tools/review/ff-reviewer.mjs', 'dsh-plugin/ARCH-GROWER-LICENSE.txt']) assert.ok(files.has(required), required);
 assert.deepEqual(files.get('MANIFEST.json'), fs.readFileSync(new URL('../../../MANIFEST.json', import.meta.url)), 'embedded payload must match current source manifest');
 assert.equal(sha(payload), fs.readFileSync(new URL('../../../forgeflow-payload.sha256', import.meta.url), 'utf8').trim());
 assert.deepEqual([...files.keys()].filter(name => /^(?:\.githooks|\.github|iterations|validation)(?:\/|$)/.test(name)), []);
});
test('strict decoder rejects traversal, absolute paths, links, special files', () => {
 for(const name of ['../escape','/escape','a/../../escape','a\\escape']) assert.throws(()=>decodePayload(tar([[name,'x']])));
 for(const type of ['1','2','3','4','5','6']) assert.throws(()=>decodePayload(tar([['a','x',type]])),/regular files/);
});
test('strict decoder rejects missing, extra, duplicate and corrupt members', () => {
 assert.throws(()=>decodePayload(valid([['extra','x']])),/membership/);
 assert.throws(()=>decodePayload(valid([['a.txt','x']])),/Duplicate/);
 assert.throws(()=>decodePayload(tar([['MANIFEST.json','{"files":{"missing":"x"}}']])),/membership/);
 assert.throws(()=>decodePayload(tar([['MANIFEST.json','{"files":{"a":"wrong"}}'],['a','x']])),/integrity/);
 assert.throws(()=>decodePayload(Buffer.from('not gzip')));
});

test('strict decoder rejects missing terminators and nonzero trailers', () => {
 const bytes = gunzipSync(valid());
 assert.throws(() => decodePayload(gzipSync(bytes.subarray(0,-1024))), /terminator/);
 assert.throws(() => decodePayload(gzipSync(bytes.subarray(0,-512))), /terminator/);
 assert.throws(() => decodePayload(gzipSync(Buffer.concat([bytes,Buffer.from('bad')]))), /Trailing/);
 const bad = Buffer.from(bytes); bad[0] ^= 1;
 assert.throws(() => decodePayload(gzipSync(bad)), /checksum/);
});
