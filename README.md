# PDF Diet

Compressor estático de PDF em português. Escolha um arquivo, informe o limite aceito pelo portal ou e-mail em MB e clique em **Comprimir PDF**. O medidor mostra quanto desse limite o documento ocupa antes e depois. A meta serve para conferir o resultado. O ganho depende do conteúdo.

## Executar no computador

Na pasta que contém `index.html`, execute:

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Abra http://localhost:8000 em um navegador moderno. Em hospedagem estática, sirva a mesma pasta por HTTPS. As dependências e o módulo WebAssembly já estão incluídos. A aplicação lê o arquivo em memória, usa um Web Worker e oferece o resultado por uma URL de objeto local.

## Motor de compressão

- A PDF-lib lê o documento e agrupa objetos na gravação. O worker compara os fluxos elegíveis com novas versões Flate (pako) e RunLength (WebAssembly) e adota as substituições menores.
- **Compactar também fotos JPEG** permite recodificar fotos RGB compatíveis em qualidade 70%, mantendo as dimensões. A opção vem desmarcada.
- O resultado final nunca supera o tamanho do original. Documentos protegidos por senha e assinaturas digitais detectadas geram um aviso. PDFs de texto já otimizados e digitalizações com codecs especializados podem ter pouca ou nenhuma redução.
- Cada fluxo candidato é limitado a 32 MiB, inclusive na descompressão. Fotos de até 12 megapixels são elegíveis. A memória disponível no dispositivo determina o tamanho de documento viável.
- Um MB corresponde a 1.000.000 bytes. O centro do medidor marca 100% da meta e a extremidade direita representa 200% ou mais.

## Código

`app.js` controla a interface e os downloads. `worker.js` processa o PDF. O código-fonte do codificador RunLength está em `engine/build.mjs`. Para regenerar o binário, execute `node engine/build.mjs`. As bibliotecas distribuídas estão em `vendor/` e suas licenças em `licenses/`.
