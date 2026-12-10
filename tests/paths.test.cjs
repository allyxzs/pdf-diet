// Testa que todos os caminhos referenciados pelo código existem de verdade
// (a v1.0.0 nasceu com worker.js apontando para vendor/ e engine/, que não
// existiam — a compressão morria com 404 antes de começar).
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.resolve(__dirname, '..');

function read(name) {
  return fs.readFileSync(path.join(REPO, name), 'utf8');
}

describe('caminhos referenciados existem', () => {
  it('worker.js: importScripts e fetch apontam para arquivos reais', () => {
    const worker = read('worker.js');
    for (const m of worker.matchAll(/importScripts\(([^)]+)\)/g)) {
      for (const f of m[1].matchAll(/'([^']+)'/g)) {
        assert.ok(fs.existsSync(path.join(REPO, f[1])), `importScripts referencia arquivo inexistente: ${f[1]}`);
      }
    }
    for (const m of worker.matchAll(/fetch\('([^']+)'\)/g)) {
      assert.ok(fs.existsSync(path.join(REPO, m[1])), `fetch referencia arquivo inexistente: ${m[1]}`);
    }
    assert.doesNotMatch(worker, /vendor\/|engine\//, 'worker.js ainda referencia vendor/ ou engine/');
  });

  it('index.html: CSS e JS referenciados existem', () => {
    const html = read('index.html');
    for (const m of html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)) {
      assert.ok(fs.existsSync(path.join(REPO, m[1])), `index.html referencia arquivo inexistente: ${m[1]}`);
    }
  });

  it('README não cita diretórios que não existem', () => {
    const readme = read('README.md');
    assert.doesNotMatch(readme, /vendor\/|engine\/|licenses\//, 'README ainda cita vendor/, engine/ ou licenses/');
  });

  it('versão do package.json bate com o CHANGELOG', () => {
    const pkg = JSON.parse(read('package.json'));
    const changelog = read('CHANGELOG.md');
    assert.match(changelog, new RegExp(`## ${pkg.version.replace(/\./g, '\\.')}`),
      `CHANGELOG.md não tem entrada para a versão ${pkg.version}`);
  });
});
