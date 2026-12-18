// Download model weights only at build time. Speech never leaves the browser.
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
const sha = '5332fcc35e32a33b86612b9a57a89be7906102b1'
const root = 'public/models/whisper-tiny/'
const manifest = {
  'config.json': '2b2e4e519084e0ea028b19b153f95202735a971870d6844aa26e559edd292e94',
  'generation_config.json': '68ac791fcb4999461a313472125042934656240ba1cba7d1c2627fcbb19ac24c',
  'preprocessor_config.json': 'a6a76d28c93edb273669eb9e0b0636a2bddbb1272c3261e47b7ca6dfdbac1b8d',
  'tokenizer.json': '27fc476bfe7f17299480be2273fc0608e4d5a99aba2ab5dec5374b4482d1a566',
  'tokenizer_config.json': '2a4c4281cf9f51ac6ccc406fdc711a087afe6530f671fa7b80953edc498275ce',
  'onnx/encoder_model_quantized.onnx':
    'fd9d995b9dcb0520f0dbf6cf68651af639fc385f594d9d876e69ca2802dc438e',
  'onnx/decoder_model_merged_quantized.onnx':
    '6c0c125986b007d2e3734bec84c18bda0152071b90b87fadac6d7764499927a0',
}
const hash = (data) => createHash('sha256').update(data).digest('hex')
await mkdir(root + 'onnx', { recursive: true })
for (const [file, expected] of Object.entries(manifest)) {
  const local = await readFile(root + file).catch(() => null)
  if (local && hash(local) === expected) continue
  console.log('Whisper Tiny · ' + file)
  const url = 'https://huggingface.co/Xenova/whisper-tiny/resolve/' + sha + '/' + file
  const data = execFileSync('curl', ['-fsSL', '--retry', '3', url], { maxBuffer: 48 * 1024 * 1024 })
  if (hash(data) !== expected) throw Error('Whisper SHA256: ' + file)
  await writeFile(root + file, data)
}
