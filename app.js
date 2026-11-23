'use strict';
const el = id => document.getElementById(id);
const number = new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2});
function size(bytes) {
  if (bytes < 1000) return bytes + ' B';
  if (bytes < 1000000) return number.format(bytes/1000) + ' kB';
  return number.format(bytes/1000000) + ' MB';
}
let file, result, url, worker, generation = 0;
function clearResult() {
  generation++;
  worker?.terminate();
  worker = null;
  if (url) URL.revokeObjectURL(url);
  result = url = null;
  el('download').hidden = true;
  el('download').removeAttribute('href');
  el('status').textContent = '';
}
function render() {
  const mb = el('goal').valueAsNumber;
  const valid = el('goal').validity.valid && Number.isFinite(mb) && mb > 0;
  el('run').disabled = !file || !valid || Boolean(worker);
  el('before').textContent = file ? size(file.size) : '—';
  el('after').textContent = result ? size(result.size) : '—';
  const saved = result ? file.size - result.size : 0;
  el('saved').textContent = result ? size(saved) + ' (' + number.format(100*saved/file.size) + '%)' : '—';
  const bytes = result?.size ?? file?.size;
  const ratio = bytes / (mb * 1000000);
  el('needle').style.transform = 'rotate(' + (valid && file ? Math.min(2,ratio)*89-89 : -89) + 'deg)';
  el('reading').textContent = file && valid ? number.format(ratio*100) + '%' : '—';
  el('meterlabel').textContent = !file ? 'Aguardando arquivo' : !valid ? 'Informe uma meta válida' :
    ratio <= 1 ? 'Dentro da meta de ' + number.format(mb) + ' MB' : size(bytes-mb*1000000) + ' acima da meta';
}
function choose(selected) {
  if (!selected) return;
  clearResult();
  file = selected;
  el('filename').textContent = file.name;
  el('detail').textContent = size(file.size);
  el('pick').textContent = 'Trocar PDF';
  render();
}
el('pick').onclick = () => el('file').click();
el('file').onchange = e => {choose(e.target.files[0]); e.target.value='';};
const drop = el('drop');
drop.ondragover = e => {e.preventDefault(); drop.classList.add('active');};
drop.ondragleave = () => drop.classList.remove('active');
drop.ondrop = e => {e.preventDefault(); drop.classList.remove('active'); choose(e.dataTransfer.files[0]);};
el('goal').oninput = render;
el('photos').onchange = () => {clearResult(); render();};
el('run').onclick = async () => {
  clearResult();
  const token = generation;
  const fail = message => {
    if (token !== generation) return;
    clearResult(); el('status').textContent = message; render();
  };
  try {
    worker = new Worker('worker.js');
    render();
    el('status').textContent = 'Lendo o PDF…';
    worker.onerror = () => fail('O compressor foi interrompido. Verifique a memória disponível e tente novamente.');
    worker.onmessage = ({data}) => {
      if (token !== generation) return;
      if (data.error) return fail(data.error);
      if (!data.result) {
        el('status').textContent = 'Comprimindo… ' + data.progress + '%';
        return;
      }
      result = new Blob([data.result],{type:'application/pdf'});
      url = URL.createObjectURL(result);
      const link = el('download');
      link.href = url;
      link.download = file.name.replace(/\.pdf$/i,'') + '-diet.pdf';
      link.hidden = false;
      el('status').textContent = result.size < file.size ? 'Compressão concluída.' : 'O original já é a menor versão. Seu download mantém esse arquivo.';
      worker.terminate(); worker = null; render();
    };
    const buffer = await file.arrayBuffer();
    if (token === generation) worker.postMessage({buffer,photos:el('photos').checked},[buffer]);
  } catch { fail('Não foi possível iniciar. Abra o aplicativo via HTTP local ou HTTPS em um navegador atualizado.'); }
};
render();
