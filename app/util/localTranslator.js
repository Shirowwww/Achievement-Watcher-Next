'use strict';

/*
  Translation on this computer: Firefox's models, downloaded once per language (about 20 to 60 MB)
  into cache/translation_models, run by util/localTranslatorWorker.js. That process lives only while
  there is something to translate: a loaded model holds a few hundred megabytes.
*/

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { promisify } = require('util');
const { forkNode, unpackedPath } = require('./nodeProcess.js');
const { LANGUAGES } = require('./machineTranslation.js');
const { writeFileAtomicSync } = require('./replaceFile.js');

const gunzip = promisify(zlib.gunzip);
const STORE = 'https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data';
const MODEL_PATH = /^models\/[\w-]+(?:\/[\w-][\w.-]*)+$/;
const WORKER_FILE = unpackedPath(path.join(__dirname, 'localTranslatorWorker.js'));
const IDLE_MS = 20000;
const DOWNLOAD_TIMEOUT_MS = 10 * 60 * 1000;
const TRANSLATE_TIMEOUT_MS = 5 * 60 * 1000;
const MAX_MODEL_BYTES = 200 * 1024 * 1024;

const failure = (code, detail) => Object.assign(new Error(`${code}: ${detail}`), { code });

async function download(url, fetchImpl) {
  try {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  } catch (err) {
    throw failure('busy', `model download: ${err.message || err}`);
  }
}

// Of a pair's models, the one Firefox gives a computer; the Android and unreleased ones come after.
function chooseModel(models) {
  const rank = (model) => {
    const status = String((model && model.releaseStatus) || '');
    if (!status.startsWith('Release')) return 2;
    return status.includes('Android') ? 1 : 0;
  };
  return [...(Array.isArray(models) ? models : [])].sort((a, b) => rank(a) - rank(b))[0] || null;
}

function createLocalTranslator({ userDataPath, fetchImpl = fetch, workerFile = WORKER_FILE, log = () => {}, idleMs = IDLE_MS }) {
  const root = path.join(userDataPath, 'cache', 'translation_models');
  let registry = null;
  let child = null;
  let idle = null;

  function savedModel(dir) {
    try {
      const files = JSON.parse(fs.readFileSync(path.join(dir, 'model.json'), 'utf8'));
      const full = { model: path.join(dir, files.model), shortlist: path.join(dir, files.shortlist), vocabs: files.vocabs.map((name) => path.join(dir, name)) };
      return [full.model, full.shortlist, ...full.vocabs].every((file) => fs.existsSync(file)) ? full : null;
    } catch {
      return null;
    }
  }

  async function fetchFile(dir, info) {
    const source = String((info && info.path) || '');
    if (!MODEL_PATH.test(source)) throw failure('busy', 'unexpected model path');
    const packed = await download(`${STORE}/${source}`, fetchImpl);
    const isGzip = packed[0] === 0x1f && packed[1] === 0x8b;
    const bytes = isGzip ? await gunzip(packed, { maxOutputLength: MAX_MODEL_BYTES }) : packed;
    if (info.uncompressedHash && crypto.createHash('sha256').update(bytes).digest('hex') !== info.uncompressedHash) throw failure('busy', 'a damaged model download');
    const name = path.posix.basename(source).replace(/\.gz$/, '');
    writeFileAtomicSync(path.join(dir, name), bytes);
    return name;
  }

  async function modelFor(from, to) {
    const dir = path.join(root, `${from}-${to}`);
    const saved = savedModel(dir);
    if (saved) return saved;
    if (!registry) registry = JSON.parse((await download(`${STORE}/db/models.json`, fetchImpl)).toString('utf8'));
    const chosen = chooseModel(registry.models && registry.models[`${from}-${to}`]);
    if (!chosen) throw failure('unsupported', `${from}-${to}`);
    log(`downloading the ${from}-${to} model`);
    fs.mkdirSync(dir, { recursive: true });
    const { files } = chosen;
    const vocabs = files.vocab ? [files.vocab] : [files.srcVocab, files.trgVocab];
    const [model, shortlist, ...vocabNames] = await Promise.all([files.model, files.lexicalShortlist, ...vocabs].map((info) => fetchFile(dir, info)));
    // Written last: a folder without it is a download cut short, made again.
    writeFileAtomicSync(path.join(dir, 'model.json'), JSON.stringify({ model, shortlist, vocabs: vocabNames }));
    return savedModel(dir);
  }

  function stop() {
    clearTimeout(idle);
    if (child) child.kill();
    child = null;
  }

  function run(request) {
    clearTimeout(idle);
    if (!child) child = forkNode(workerFile);
    const host = child;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => finish(failure('busy', 'the engine did not answer')), TRANSLATE_TIMEOUT_MS);
      const onMessage = (answer) => (answer && Array.isArray(answer.texts) ? finish(null, answer.texts) : finish(failure('busy', String(answer && answer.error))));
      const onGone = () => finish(failure('busy', 'the engine stopped'));
      function finish(err, texts) {
        clearTimeout(timer);
        host.off('message', onMessage);
        host.off('exit', onGone);
        host.off('error', onGone);
        if (err) {
          if (child === host) stop();
          reject(err);
          return;
        }
        idle = setTimeout(stop, idleMs);
        idle.unref();
        resolve(texts);
      }
      host.on('message', onMessage);
      host.on('exit', onGone);
      host.on('error', onGone);
      host.send(request);
    });
  }

  async function translate({ lang, from, items }) {
    const source = LANGUAGES[from].local;
    const target = LANGUAGES[lang].local;
    if (!source || !target || source === target) throw failure('unsupported', `${from}-${lang}`);
    const pairs = source === 'en' || target === 'en' ? [[source, target]] : [[source, 'en'], ['en', target]];
    const models = [];
    for (const [a, b] of pairs) models.push(await modelFor(a, b));
    return run({ models, texts: items.map((item) => item.text) });
  }

  return { translate, stop };
}

module.exports = { createLocalTranslator, chooseModel };
