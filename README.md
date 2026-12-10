# PDF Diet v1.0.0

[![CI](https://github.com/allyxzs/pdf-diet/actions/workflows/ci.yml/badge.svg)](https://github.com/allyxzs/pdf-diet/actions)
[![Node 20 | 22](https://img.shields.io/badge/node-20%20%7C%2022-blue.svg)](https://nodejs.org/)
[![Version 1.0.0](https://img.shields.io/badge/version-1.0.0-brightgreen.svg)](CHANGELOG.md)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Compressor estático de PDF em português. Escolha um arquivo, informe o limite aceito pelo portal ou e-mail em MB e clique em **Comprimir PDF**. O medidor mostra quanto desse limite o documento ocupa antes e depois. A meta serve para conferir o resultado. O ganho depende do conteúdo.

> **v1.0.0 é a primeira versão numerada** (código sem versão desde 2026-11-23). O que mudou de verdade — tudo verificado rodando o código, nada afirmado sem medir — está no [CHANGELOG.md](CHANGELOG.md). Resumo: a compressão **não funcionava** (o worker apontava para pastas que não existiam) e agora funciona; testes de verdade e CI.

![Demonstração](assets/demo.gif)

## Exemplo medido

PDF de teste com 3 páginas de texto sem compressão, comprimido no Chromium headless em 2026-12-10:

| | Tamanho |
|---|---|
| Antes | 183,4 kB |
| Depois | 1,78 kB |
| Economia | 181,62 kB (99,03%) |

O mesmo PDF já otimizado (2,1 kB, streams Flate nível 9) foi comprimido para 1,78 kB (14,97% a menos — a regravação enxuga até a estrutura). Os testes em `tests/` reproduzem esses números com `npm test`.

## Executar no computador

Na pasta que contém `index.html`, execute:

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Abra http://localhost:8000 em um navegador moderno. Em hospedagem estática, sirva a mesma pasta por HTTPS. As dependências e o módulo WebAssembly já estão incluídos (na raiz do repositório). A aplicação lê o arquivo em memória, usa um Web Worker e oferece o resultado por uma URL de objeto local.

> Abrir o `index.html` direto com `file://` não funciona: o worker precisa de HTTP local ou HTTPS.

## Motor de compressão

- A PDF-lib lê o documento e agrupa objetos na gravação. O worker compara os fluxos elegíveis com novas versões Flate (pako) e RunLength (WebAssembly) e adota as substituições menores.
- **Compactar também fotos JPEG** permite recodificar fotos RGB compatíveis em qualidade 70%, mantendo as dimensões. A opção vem desmarcada.
- O resultado final nunca supera o tamanho do original. Documentos protegidos por senha e assinaturas digitais detectadas geram um aviso. PDFs de texto já otimizados e digitalizações com codecs especializados podem ter pouca ou nenhuma redução.
- Cada fluxo candidato é limitado a 32 MiB, inclusive na descompressão. Fotos de até 12 megapixels são elegíveis. A memória disponível no dispositivo determina o tamanho de documento viável.
- Um MB corresponde a 1.000.000 bytes. O centro do medidor marca 100% da meta e a extremidade direita representa 200% ou mais.

## Código

- `app.js` controla a interface e os downloads. `worker.js` processa o PDF.
- `build.mjs` é o código-fonte do codificador RunLength. Para regenerar o binário, execute `node build.mjs` — ele reescreve `compress.wasm` na mesma pasta (o build é reproduzível byte a byte, MD5 `3da83d9ec27d2db97e9e35fdf19116a5`).
- As bibliotecas distribuídas (`pdf-lib.min.js`, `pako_deflate.min.js`) estão na raiz do repositório, junto com o `compress.wasm`. As licenças delas estão nos arquivos `pdf-lib.md`, `standard-fonts.md`, `tslib.txt`, `pako.txt` e `upng.txt`, também na raiz.
- `package.json` traz a versão (`1.0.0`) e os scripts `npm test` e `npm run build`. Zero dependências.

## Testes

```sh
npm test        # 11 testes, runner nativo do Node, zero dependências
npm run build   # regenera compress.wasm
```

Os testes rodam o `worker.js` real numa VM do Node e comprimem PDFs de teste gerados na hora; testam o codificador RunLength com vetores exatos e round-trip; e verificam que nenhum arquivo referenciado pelo código ou pelo README deixa de existir. O CI (`.github/workflows/ci.yml`, Node 20 e 22) roda os testes, confere o build reproduzível e faz smoke test HTTP dos arquivos servidos.

## Limites honestos

- A compressão depende do conteúdo: PDFs de texto já otimizados e digitalizações com codecs especializados podem ter pouca ou nenhuma redução — nesses casos o download mantém o arquivo original (ou a versão reescrita, quando ela for menor).
- PDFs protegidos por senha e com assinatura digital são recusados (a regravação invalidaria a assinatura).
- A opção de fotos JPEG só recodifica imagens RGB 8 bits de até 12 megapixels, em qualidade 70%, e só quando marcada.
- Cada fluxo candidato é limitado a 32 MiB, inclusive na descompressão; o tamanho viável de documento depende da memória do dispositivo.
- O `Filter` de um fluxo precisa ser ausente ou `/FlateDecode` (ou `/DCTDecode` com a opção de fotos) — fluxos com outros filtros ou com `DecodeParms` (ex.: preditor) não são recomprimidos.
- Tudo acontece no seu navegador: nenhum byte do PDF sai do dispositivo.
