import { readFileSync, readdirSync, statSync } from 'node:fs'
import { strict as assert } from 'node:assert'
const files = readdirSync('dist', { recursive: true })
  .map((f) => f.replaceAll('\\', '/'))
  .filter((f) => !statSync('dist/' + f).isDirectory())
const app =
  /^(?:index\.html|mark\.svg|NOTICE\.txt|assets\/[\w.-]+\.(?:css|js|woff2|wasm)|models\/whisper-tiny\/(?:config|generation_config|preprocessor_config|tokenizer|tokenizer_config)\.json|models\/whisper-tiny\/onnx\/(?:decoder_model_merged|encoder_model)_quantized\.onnx)$/
for (const f of files) assert.ok(app.test(f), 'Unexpected deployment file: ' + f)
const html = readFileSync('dist/index.html', 'utf8')
for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
  const path = match[1]
  assert.ok(path.startsWith('./') && files.includes(path.slice(2)), path)
}
assert.equal(files.filter((f) => f.endsWith('.onnx')).length, 2)
assert.equal(files.filter((f) => f.endsWith('.wasm')).length, 1)
console.log(files.length + ' files match the static site manifest')
