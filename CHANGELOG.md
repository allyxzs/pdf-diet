# CHANGELOG — PDF Diet

## 1.0.0 — 2026-12-10

Primeira versão numerada. O repositório existia desde 2026-11-23 sem versão,
sem testes e sem CI. Tudo abaixo foi medido rodando o código; nada foi
afirmado sem medir.

### Corrigido

- **Compressão não funcionava (bug fatal).** O `worker.js` carregava
  `vendor/pdf-lib.min.js`, `vendor/pako_deflate.min.js` e buscava
  `engine/compress.wasm` — nenhum desses caminhos existia (os arquivos
  estão na raiz do repositório). Medido ao vivo no Chromium headless:
  `HTTP 404: vendor/pdf-lib.min.js`, o worker morria e a interface mostrava
  "O compressor foi interrompido. Verifique a memória disponível e tente
  novamente." para qualquer PDF. Os três caminhos agora apontam para os
  arquivos reais (`pdf-lib.min.js`, `pako_deflate.min.js`, `compress.wasm`).
- **Falha ao carregar o codificador era engolida.** Se o `fetch` do
  `compress.wasm` falhasse, o erro caía no `catch` genérico ("Não foi
  possível ler este PDF"). Agora o `fetch` verifica `response.ok` e a
  mensagem específica ("Não foi possível carregar o codificador
  (compress.wasm).") chega até a interface.
- **README com caminhos inventados.** Citava `engine/build.mjs`,
  `node engine/build.mjs`, `vendor/` e `licenses/` — nenhum existe.
  Reescrito com os caminhos reais e o exemplo medido abaixo.

### Adicionado

- `package.json` (versão 1.0.0, `npm test` e `npm run build`, zero
  dependências).
- Suíte de testes com o runner nativo do Node (`node --test tests/`,
  zero dependências): o `worker.js` real roda numa VM e comprime PDFs de
  teste gerados na hora; o codificador RunLength (WASM) é testado com
  vetores exatos e round-trip; e um teste de caminhos impede que
  `worker.js`, `index.html` e README voltem a citar arquivos inexistentes.
- CI em `.github/workflows/ci.yml` (Node 20 e 22): testes, build
  reproduzível do `compress.wasm` e smoke test HTTP dos arquivos servidos.

### Medido (não fabricado)

- `node build.mjs` regenera `compress.wasm` byte a byte (MD5
  `3da83d9ec27d2db97e9e35fdf19116a5` antes e depois).
- Codificador RunLength: 300 bytes iguais → 7 bytes
  (`129,65,129,65,213,65,128`); 200 bytes distintos → 203 bytes.
- pako `deflate` nível 9: 1.000 bytes iguais → 17 bytes.
- Compressão de ponta a ponta (teste `tests/worker.test.cjs`, Node + VM):
  PDF de texto sem compressão, 187.002 bytes → 1.931 bytes (99,0% menor),
  com as 3 páginas intactas; PDF já otimizado, 2.242 bytes → 1.928 bytes
  (a regravação da pdf-lib com object streams enxuga até a estrutura —
  a garantia é "nunca maior que o original", não "byte a byte igual").

### Limites honestos

- A compressão depende do conteúdo: PDFs de texto já otimizados e
  digitalizações com codecs especializados podem ter pouca ou nenhuma
  redução — nesses casos o download mantém o arquivo original.
- PDFs protegidos por senha e com assinatura digital são recusados
  (a regravação invalidaria a assinatura).
- A opção de fotos JPEG só recodifica imagens RGB 8 bits de até
  12 megapixels, em qualidade 70%, e só quando marcada.
- Cada fluxo candidato é limitado a 32 MiB, inclusive na descompressão;
  o tamanho viável de documento depende da memória do dispositivo.
- O `Filter` de um fluxo precisa ser ausente ou `/FlateDecode` (ou
  `/DCTDecode` com a opção de fotos) — fluxos com outros filtros ou com
  `DecodeParms` (ex.: preditor) não são recomprimidos.
- O app é 100% local, mas precisa ser servido por HTTP local ou HTTPS:
  abrir o `index.html` direto com `file://` não inicia o worker.
