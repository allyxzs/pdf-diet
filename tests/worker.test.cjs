// Testa o worker.js REAL (o mesmo arquivo que o navegador carrega) dentro
// de uma VM do Node, com importScripts/fetch substituídos por leitura de
// arquivo local. Sem dependências externas: só node:test + node:vm.
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const REPO = path.resolve(__dirname, '..');
const { buildTestPdfs } = require('./fixtures.cjs');
const os = require('node:os');
const { before } = require('node:test');

let TEST_PDFS;
before(() => {
  TEST_PDFS = fs.mkdtempSync(path.join(os.tmpdir(), 'pdf-diet-fixtures-'));
  buildTestPdfs(TEST_PDFS);
});

function makeWorker() {
  const messages = [];
  const sandbox = {
    console,
    Blob,
    DecompressionStream,
    TextEncoder,
    TextDecoder,
    Uint8Array,
    ArrayBuffer,
    // fetch só é usado para o compress.wasm
    fetch: async (url) => {
      const file = path.join(REPO, String(url));
      const buf = fs.readFileSync(file);
      return {
        ok: true,
        status: 200,
        arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
      };
    },
    postMessage: (data) => messages.push(data),
  };
  sandbox.self = sandbox;
  sandbox.importScripts = (...files) => {
    for (const f of files) {
      vm.runInContext(fs.readFileSync(path.join(REPO, f), 'utf8'), sandbox, { filename: f });
    }
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(REPO, 'worker.js'), 'utf8'), sandbox, { filename: 'worker.js' });
  return { sandbox, messages };
}

function runWorker(buffer, photos = false) {
  const { sandbox, messages } = makeWorker();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('worker não respondeu em 30s')), 30000);
    const check = setInterval(() => {
      const last = messages[messages.length - 1];
      if (last && (last.result || last.error)) {
        clearTimeout(timer);
        clearInterval(check);
        resolve(last);
      }
    }, 25);
    // ArrayBuffer transferível: copia o buffer para a VM
    const ab = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
    sandbox.onmessage({ data: { buffer: ab, photos } });
  });
}

function pdfInfo(sandbox, bytes) {
  return vm.runInContext(
    `(async () => {
      const doc = await PDFLib.PDFDocument.load(new Uint8Array(${JSON.stringify([...bytes])}));
      return { pages: doc.getPageCount() };
    })()`,
    sandbox,
  );
}

describe('worker (compressão de verdade)', () => {
  it('comprime um PDF de texto sem compressão e devolve um PDF válido', async () => {
    const original = fs.readFileSync(path.join(TEST_PDFS, 'teste-texto.pdf'));
    const out = await runWorker(original);
    assert.equal(out.error, undefined, `worker devolveu erro: ${out.error}`);
    assert.ok(out.result, 'worker não devolveu resultado');
    const result = Buffer.from(out.result);
    assert.ok(result.length < original.length,
      `resultado (${result.length}) não é menor que o original (${original.length})`);
    assert.equal(result.subarray(0, 5).toString(), '%PDF-');
    const { sandbox } = makeWorker();
    const info = await pdfInfo(sandbox, result);
    assert.equal(info.pages, 3, 'PDF comprimido perdeu páginas');
    // taxa real medida (registrada na saída; o limite evita regressão silenciosa)
    const ratio = result.length / original.length;
    assert.ok(ratio < 0.1, `taxa de compressão pior que o esperado: ${(ratio * 100).toFixed(1)}% do original`);
    console.log(`    compressão medida: ${original.length} -> ${result.length} bytes (${(100 * (1 - ratio)).toFixed(1)}% menor)`);
  });

  it('nunca devolve nada maior que o original (PDF já otimizado)', async () => {
    const original = fs.readFileSync(path.join(TEST_PDFS, 'teste-ja-otimo.pdf'));
    const out = await runWorker(original);
    assert.equal(out.error, undefined, `worker devolveu erro: ${out.error}`);
    const result = Buffer.from(out.result);
    // A regravação da pdf-lib (object streams) pode enxugar até a estrutura
    // de um PDF já otimizado — medido: 2.242 -> 1.928 bytes. A garantia é
    // "nunca maior que o original", não "byte a byte igual".
    assert.ok(result.length <= original.length,
      `resultado (${result.length}) maior que o original (${original.length})`);
    assert.equal(result.subarray(0, 5).toString(), '%PDF-');
    const { sandbox } = makeWorker();
    const info = await pdfInfo(sandbox, result);
    assert.equal(info.pages, 3, 'PDF já otimizado perdeu páginas');
    console.log(`    PDF já ótimo: ${original.length} -> ${result.length} bytes`);
  });

  it('devolve erro legível para bytes que não são PDF', async () => {
    const out = await runWorker(Buffer.from('isto não é um pdf'));
    assert.ok(out.error, 'bytes inválidos deveriam gerar erro');
    assert.match(out.error, /Não foi possível ler este PDF/);
  });
});
