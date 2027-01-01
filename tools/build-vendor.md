# Libraries in public/vendor

Both files are built from npm packages, without changes:

```bash
npm install hash-wasm@4.13.0 zxing-wasm@3.1.9 esbuild
echo "export { createSHA256, argon2id } from 'hash-wasm';" > hash.src.js
echo "export { readBarcodes, prepareZXingModule } from 'zxing-wasm/reader';" > read.src.js
npx esbuild hash.src.js --bundle --minify --format=esm --outfile=public/vendor/hash.js
npx esbuild read.src.js --bundle --minify --format=esm --outfile=public/vendor/zxing.js
cp node_modules/zxing-wasm/dist/reader/zxing_reader.wasm public/vendor/
```
