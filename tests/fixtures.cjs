// Gera os PDFs de teste em tempo de execução (sem binários no repo):
// - teste-texto.pdf: 3 páginas de texto repetido em stream SEM compressão
//   (183.402 bytes, altamente compressível).
// - teste-ja-otimo.pdf: mesmo conteúdo com stream FlateDecode nível 9
//   (2.098 bytes, já é a menor versão).
const zlib = require('node:zlib');
const fs = require('node:fs');
const path = require('node:path');

function buildPdf(streamBytes, compressed) {
  const objs = [];
  objs.push(Buffer.from('<< /Type /Catalog /Pages 2 0 R >>'));
  objs.push(Buffer.from('<< /Type /Pages /Kids [3 0 R 4 0 R 5 0 R] /Count 3 >>'));
  for (const i of [3, 4, 5]) {
    objs.push(Buffer.from(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] ` +
      `/Resources << /Font << /F1 6 0 R >> >> /Contents ${i + 4} 0 R >>`));
  }
  objs.push(Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'));
  for (let n = 0; n < 3; n++) {
    const data = compressed ? zlib.deflateSync(streamBytes, { level: 9 }) : streamBytes;
    const filt = compressed ? ' /Filter /FlateDecode' : '';
    objs.push(Buffer.concat([
      Buffer.from(`<< /Length ${data.length}${filt} >>\nstream\n`),
      data,
      Buffer.from('\nendstream'),
    ]));
  }
  const out = [Buffer.from('%PDF-1.4\n')];
  const offsets = [];
  let len = out[0].length;
  objs.forEach((body, i) => {
    offsets.push(len);
    const chunk = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), body, Buffer.from('\nendobj\n')]);
    out.push(chunk);
    len += chunk.length;
  });
  const xrefPos = len;
  let xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) xref += `${String(off).padStart(10, '0')} 00000 n \n`;
  xref += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  out.push(Buffer.from(xref));
  return Buffer.concat(out);
}

function buildTestPdfs(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const line = Buffer.from(
    'BT /F1 12 Tf 40 740 Td (Lorem ipsum dolor sit amet, consectetur adipiscing elit. ' +
    'Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.) Tj ET\n');
  const stream = Buffer.concat(Array(400).fill(line));
  const files = {
    'teste-texto.pdf': buildPdf(stream, false),
    'teste-ja-otimo.pdf': buildPdf(stream, true),
  };
  for (const [name, data] of Object.entries(files)) {
    fs.writeFileSync(path.join(dir, name), data);
  }
  return files;
}

module.exports = { buildTestPdfs };
