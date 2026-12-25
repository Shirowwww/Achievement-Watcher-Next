'use strict';

/*
  The process util/localTranslator.js starts: Mozilla's Bergamot engine (vendor/bergamot, the one
  Firefox translates pages with) on one thread, at the lowest priority so a game never feels it.
  One message { models, texts } gives one answer { texts } or { error }; two models translate
  through English.
*/

const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');

// This file ships unpacked from the asar and the engine stays in it, as in parser/scanWorker.js.
const appRoot = path.join(__dirname, '..', path.sep).replace(`${path.sep}app.asar.unpacked${path.sep}`, `${path.sep}app.asar${path.sep}`);
const ENGINE_DIR = path.join(appRoot, 'vendor', 'bergamot');
const MODEL_CONFIG = [
  'beam-size: 1',
  'normalize: 1.0',
  'word-penalty: 0',
  'cpu-threads: 0',
  'gemm-precision: int8shiftAlphaAll',
  'skip-cost: true',
  'alignment: soft',
  'quiet: true',
  'quiet-translation: true',
  'max-length-break: 128',
  'mini-batch-words: 1024',
  'workspace: 128',
  'max-length-factor: 2.0',
  '',
].join('\n');
// The integer kernels the engine imports, under the names it exports its own fallbacks.
const KERNELS = {
  int8_prepare_a: 'int8PrepareAFallback',
  int8_prepare_b: 'int8PrepareBFallback',
  int8_prepare_b_from_transposed: 'int8PrepareBFromTransposedFallback',
  int8_prepare_b_from_quantized_transposed: 'int8PrepareBFromQuantizedTransposedFallback',
  int8_prepare_bias: 'int8PrepareBiasFallback',
  int8_multiply_and_add_bias: 'int8MultiplyAndAddBiasFallback',
  int8_select_columns_of_b: 'int8SelectColumnsOfBFallback',
};
const BATCH = 8;

function loadEngine() {
  return new Promise((resolve, reject) => {
    const engine = {
      instantiateWasm: (imports, accept) => {
        const kernels = Object.fromEntries(Object.entries(KERNELS).map(([name, own]) => [name, (...args) => engine.asm[own](...args)]));
        WebAssembly.instantiate(fs.readFileSync(path.join(ENGINE_DIR, 'bergamot-translator-worker.wasm')), { ...imports, wasm_gemm: kernels })
          .then(({ instance }) => accept(instance))
          .catch(reject);
        return {};
      },
      onRuntimeInitialized: () => resolve(engine),
      onAbort: (reason) => reject(new Error(String(reason))),
    };
    // Emscripten's script reads and fills the global of that name.
    globalThis.Module = engine;
    vm.runInThisContext(fs.readFileSync(path.join(ENGINE_DIR, 'bergamot-translator-worker.js'), 'utf8'));
  });
}

function alignedMemory(engine, file, alignment) {
  const bytes = fs.readFileSync(file);
  const memory = new engine.AlignedMemory(bytes.length, alignment);
  memory.getByteArrayView().set(new Int8Array(bytes.buffer, bytes.byteOffset, bytes.length));
  return memory;
}

function loadModel(engine, files) {
  const vocabs = new engine.AlignedMemoryList();
  for (const file of files.vocabs) vocabs.push_back(alignedMemory(engine, file, 64));
  return new engine.TranslationModel(MODEL_CONFIG, alignedMemory(engine, files.model, 256), alignedMemory(engine, files.shortlist, 64), vocabs, null);
}

function translateBatch(engine, service, models, texts) {
  const input = new engine.VectorString();
  const options = new engine.VectorResponseOptions();
  for (const text of texts) {
    input.push_back(text);
    options.push_back({ alignment: false, html: false, qualityScores: false });
  }
  const answers = models.length > 1 ? service.translateViaPivoting(...models, input, options) : service.translate(...models, input, options);
  const out = texts.map((_, i) => answers.get(i).getTranslatedText());
  for (const native of [input, options, answers]) native.delete();
  return out;
}

let ready = null;
const loaded = new Map();

async function translate({ models, texts }) {
  if (!ready) ready = loadEngine().then((engine) => ({ engine, service: new engine.BlockingService({ cacheSize: 0 }) }));
  const { engine, service } = await ready;
  const used = models.map((files) => {
    if (!loaded.has(files.model)) loaded.set(files.model, loadModel(engine, files));
    return loaded.get(files.model);
  });
  const out = [];
  for (let i = 0; i < texts.length; i += BATCH) out.push(...translateBatch(engine, service, used, texts.slice(i, i + BATCH)));
  return out;
}

try {
  os.setPriority(os.constants.priority.PRIORITY_LOW);
} catch {
  /* Refused by the system: it runs at the usual priority. */
}

process.on('message', (request) => {
  translate(request).then(
    (texts) => process.send({ texts }),
    (err) => process.send({ error: String((err && err.message) || err) })
  );
});
process.on('disconnect', () => process.exit(0));
