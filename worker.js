importScripts('pdf-lib.min.js', 'pako_deflate.min.js');
const {PDFDocument,PDFRawStream,PDFName,PDFDict} = PDFLib;
const key = PDFName.of;
const limit = 32 * 1024 * 1024;

function runLength(data, wasm) {
  const {memory, encode} = wasm;
  const needed = data.length * 2 + Math.ceil(data.length / 128) + 4;
  if (memory.buffer.byteLength < needed)
    memory.grow(Math.ceil((needed - memory.buffer.byteLength) / 65536));
  const bytes = new Uint8Array(memory.buffer);
  bytes.set(data);
  const size = encode(data.length, data.length);
  return bytes.slice(data.length, data.length + size);
}

async function inflate(data) {
  const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const {value,done} = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) { await reader.cancel(); return null; }
      chunks.push(value);
    }
  } catch { return null; }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

async function compressJpeg(stream) {
  const d = stream.dict;
  if (String(d.lookup(key('ColorSpace'))) !== '/DeviceRGB' || String(d.get(key('BitsPerComponent'))) !== '8' ||
      ['Decode','DecodeParms','SMaskInData'].some(k => d.has(key(k)))) return null;
  const width = Number(String(d.get(key('Width')))), height = Number(String(d.get(key('Height'))));
  if (!(width*height > 0 && width*height <= 12000000)) return null;
  const image = await createImageBitmap(new Blob([stream.contents],{type:'image/jpeg'}),{imageOrientation:'none'});
  try {
    if (image.width !== width || image.height !== height) return null;
    const canvas = new OffscreenCanvas(width,height);
    canvas.getContext('2d').drawImage(image,0,0);
    return new Uint8Array(await (await canvas.convertToBlob({type:'image/jpeg',quality:0.70})).arrayBuffer());
  } finally { image.close(); }
}

self.onmessage = async ({data:{buffer,photos}}) => {
 try {
  const doc = await PDFDocument.load(buffer,{updateMetadata:false,throwOnInvalidObject:true});
  const entries = doc.context.enumerateIndirectObjects();
  if(entries.some(([,obj]) => obj instanceof PDFDict && (obj.has(key('ByteRange')) || String(obj.get(key('Type'))) === '/Sig')))
    throw Error('Este documento contém assinatura digital. A regravação invalidaria a assinatura.');
  const response = await fetch('compress.wasm');
  if (!response.ok) throw Error('Não foi possível carregar o codificador (compress.wasm).');
  const {instance} = await WebAssembly.instantiate(await response.arrayBuffer());
  for (const [index,[ref,obj]] of entries.entries()) {
    if (index % 32 === 0) postMessage({progress:Math.round(index/entries.length*90)});
    if (!(obj instanceof PDFRawStream) || obj.contents.length > limit || obj.dict.has(key('F'))) continue;
    const d = obj.dict;
    const filter = String(d.get(key('Filter')));
    let bytes, nextFilter;
    if (filter === '/DCTDecode' && photos && String(d.get(key('Subtype'))) === '/Image') {
      try { bytes = await compressJpeg(obj); } catch { continue; }
      nextFilter = filter;
    } else if (filter === 'undefined' || filter === '/FlateDecode') {
      const plain = filter === 'undefined' ? obj.contents : await inflate(obj.contents);
      if (!plain) continue;
      bytes = pako.deflate(plain,{level:9});
      nextFilter = '/FlateDecode';
      if (!d.has(key('DecodeParms'))) {
        const rle = runLength(plain, instance.exports);
        if (rle.length < bytes.length) { bytes=rle; nextFilter='/RunLengthDecode'; }
      }
    }
    if (bytes && bytes.length + 24 < obj.contents.length) {
      const dict = d.clone();
      dict.set(key('Filter'),key(nextFilter.slice(1)));
      doc.context.assign(ref,PDFRawStream.of(dict,bytes));
    }
  }
  const result = await doc.save({useObjectStreams:true,addDefaultPage:false,updateFieldAppearances:false});
  const best = result.length < buffer.byteLength ? result : new Uint8Array(buffer);
  postMessage({result:best.buffer},[best.buffer]);
 } catch(error) {
  let message = 'Não foi possível ler este PDF. Verifique se ele abre no seu leitor.';
  if (/encrypt/i.test(error.message)) message = 'Este PDF está protegido por senha. Selecione uma cópia desbloqueada.';
  if (/assinatura digital/.test(error.message)) message = error.message;
  if (/^Não foi possível carregar/.test(error.message)) message = error.message;
  postMessage({error:message});
 }
};
