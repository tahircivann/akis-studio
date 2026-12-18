import { activeTicks } from './coverage'
import runtime from '../node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.wasm?url'
import { env, pipeline } from '@huggingface/transformers'

// Resolve both model and runtime against the app's base, including Pages subpaths.
self.onmessage = async ({
  data,
}: {
  data: { base: string; language: 'turkish' | 'english'; samples: Float32Array }
}) => {
  try {
    env.allowRemoteModels = false
    env.allowLocalModels = true
    env.localModelPath = new URL('models/', data.base).href
    env.useBrowserCache = false
    const wasm = env.backends.onnx.wasm!
    wasm.numThreads = 1
    wasm.wasmPaths = { wasm: new URL(runtime, self.location.href).href }
    const run = await pipeline('automatic-speech-recognition', 'whisper-tiny', {
      device: 'wasm',
      dtype: 'q8',
      local_files_only: true,
    })
    self.postMessage({ working: true })
    const result = await run(data.samples, {
      language: data.language,
      task: 'transcribe',
      return_timestamps: true,
      chunk_length_s: 25,
      stride_length_s: 4,
    })
    self.postMessage({
      active: activeTicks(data.samples),
      result: Array.isArray(result) ? result[0] : result,
    })
  } catch (e) {
    self.postMessage({ error: String(e) })
  }
}
