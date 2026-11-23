// Assemble the PDF RunLengthEncode kernel. Input starts at byte zero and
// output starts at the offset supplied by the caller. No build dependencies.
import { writeFileSync } from 'node:fs';
const uint = n => n < 128 ? [n] : [(n & 127) | 128, ...uint(n >>> 7)];
const name = s => [...uint(s.length), ...Buffer.from(s)];
const section = (id, data) => [id, ...uint(data.length), ...data];
const get = i => [0x20,i], set = i => [0x21,i];
const c = n => n < 64 ? [0x41,n] : [0x41,(n & 127)|128,n >> 7];
const add=0x6a, sub=0x6b, equal=0x46, ge=0x4f;
const load=[0x2d,0,0], store=[0x3a,0,0];
const stopIf=(...condition)=>[...condition,0x0d,1];
const repeat=(...body)=>[0x02,0x40,0x03,0x40,...body,0x0c,0,0x0b,0x0b];
const inc=i=>[...get(i),...c(1),add,...set(i)];
// Parameters: length and output offset. Locals: cursor, output cursor,
// run length, literal header position and literal count.
const [len,dest,pos,out,run,header,count]=[0,1,2,3,4,5,6];
const flush=[...get(count),0x04,0x40,...get(header),...get(count),...c(1),sub,...store,...c(0),...set(count),0x0b];
const body=[1,5,0x7f,...get(dest),...set(out),
 ...repeat(...stopIf(...get(pos),...get(len),ge),
  ...c(1),...set(run),
  ...repeat(...stopIf(...get(run),...c(128),ge),
    ...stopIf(...get(pos),...get(run),add,...get(len),ge),
    ...stopIf(...get(pos),...load,...get(pos),...get(run),add,...load,0x47),
    ...inc(run)),
  ...get(run),...c(3),ge,0x04,0x40,
   ...flush,...get(out),...c(257),...get(run),sub,...store,...inc(out),
   ...get(out),...get(pos),...load,...store,...inc(out),
   ...get(pos),...get(run),add,...set(pos),
  0x05,
   ...get(count),0x45,0x04,0x40,...get(out),...set(header),...inc(out),0x0b,
   ...get(out),...get(pos),...load,...store,...inc(out),...inc(pos),...inc(count),
   ...get(count),...c(128),equal,0x04,0x40,...flush,0x0b,
  0x0b),
 ...flush,...get(out),...c(128),...store,...get(out),...c(1),add,...get(dest),sub,0x0b];
const bytes=[0,97,115,109,1,0,0,0,
 ...section(1,[1,0x60,2,0x7f,0x7f,1,0x7f]),...section(3,[1,0]),
 ...section(5,[1,0,1]),...section(7,[2,...name('memory'),2,0,...name('encode'),0,0]),
 ...section(10,[1,...uint(body.length),...body])];
writeFileSync(new URL('compress.wasm',import.meta.url),Uint8Array.from(bytes));
