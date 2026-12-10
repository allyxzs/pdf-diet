// Testa o codificador RunLength (compress.wasm) e a reprodutibilidade do build.
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

const REPO = path.resolve(__dirname, '..');

// Decodificador RunLength (PDF spec) em JS, só para conferir o round-trip.
function rleDecode(bytes) {
  const out = [];
  let i = 0;
  while (i < bytes.length) {
    const n = bytes[i++];
    if (n === 128) break; // EOD
    if (n < 128) {
      const count = n + 1;
      for (let k = 0; k < count; k++) out.push(bytes[i++]);
    } else {
      const count = 257 - n;
      const b = bytes[i++];
      for (let k = 0; k < count; k++) out.push(b);
    }
  }
  return Uint8Array.from(out);
}

async function loadWasm() {
  const buf = fs.readFileSync(path.join(REPO, 'compress.wasm'));
  const { instance } = await WebAssembly.instantiate(buf);
  return instance.exports;
}

function encode(exports, data) {
  const { memory, encode: enc } = exports;
  const needed = data.length * 2 + Math.ceil(data.length / 128) + 4;
  if (memory.buffer.byteLength < needed) {
    memory.grow(Math.ceil((needed - memory.buffer.byteLength) / 65536));
  }
  const bytes = new Uint8Array(memory.buffer);
  bytes.set(data);
  const size = enc(data.length, data.length);
  return bytes.slice(data.length, data.length + size);
}

describe('codificador RunLength (WebAssembly)', () => {
  it('comprime 300 bytes iguais em 7 bytes (3 runs + EOD)', async () => {
    const wasm = await loadWasm();
    const out = encode(wasm, new Uint8Array(300).fill(65));
    assert.deepEqual([...out], [129, 65, 129, 65, 213, 65, 128]);
  });

  it('codifica 200 bytes distintos como literais (203 bytes)', async () => {
    const wasm = await loadWasm();
    const data = Uint8Array.from({ length: 200 }, (_, i) => i % 251);
    const out = encode(wasm, data);
    assert.equal(out.length, 203);
    assert.deepEqual([...rleDecode(out)], [...data]);
  });

  it('round-trip exato em dados mistos (runs + literais)', async () => {
    const wasm = await loadWasm();
    const data = Uint8Array.from([
      ...new Uint8Array(50).fill(7), 1, 2, 3, 4, 5,
      ...new Uint8Array(200).fill(9), ...Array.from({ length: 130 }, (_, i) => i % 256),
    ]);
    const out = encode(wasm, data);
    assert.ok(out.length < data.length, 'RLE deveria comprimir estes dados');
    assert.deepEqual([...rleDecode(out)], [...data]);
  });

  it('build.mjs regenera o mesmo compress.wasm (build reproduzível)', () => {
    const before = crypto.createHash('md5').update(fs.readFileSync(path.join(REPO, 'compress.wasm'))).digest('hex');
    execFileSync(process.execPath, ['build.mjs'], { cwd: REPO });
    const after = crypto.createHash('md5').update(fs.readFileSync(path.join(REPO, 'compress.wasm'))).digest('hex');
    assert.equal(after, before, 'node build.mjs mudou o compress.wasm — o binário não bate com o fonte');
    console.log(`    compress.wasm MD5: ${after}`);
  });
});
