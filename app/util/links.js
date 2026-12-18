'use strict';

/*
  Every Achievement Watcher Next address the app can send a user to, in one place - scattered
  literals drift, and the repo has already been renamed once. `test/core/links.test.js` asserts no
  UI file builds one by hand and every docs slug below is a real page under docs/ (GitHub Pages
  serving docs/, so a slug is its Markdown file name with .html - keep DOCS in step with that folder).
*/

const REPO = 'https://github.com/Shirowwww/Achievement-Watcher-Next';
const SITE = 'https://shirowwww.github.io/Achievement-Watcher-Next';

/*
  Slug -> the docs/<slug>.md that backs it. The site root is the project home page
  (docs/index.html), not a guide, so `home` means docs/README.md served at README.html - where the
  app's Documentation button goes. `docs/_config.yml` disables jekyll-readme-index for the same reason.
*/
const DOCS = {
  home: 'README',
  gettingStarted: 'getting-started',
  sources: 'sources',
  notifications: 'notifications',
  presets: 'presets',
  overlay: 'overlay',
  controller: 'controller',
  gameHealth: 'game-health',
  troubleshooting: 'troubleshooting',
  faq: 'faq',
  advanced: 'advanced',
  emulatorSetup: 'emulator-setup',
  goldbergGbe: 'goldberg-gbe',
  uplayR2: 'uplay-r2',
  comparison: 'comparison',
  architecture: 'architecture',
  communityGalleries: 'community-galleries',
};

/*
  The guides are translated into the site's own languages, each in a folder named by its code
  (docs/fr/getting-started.md is served at /fr/getting-started.html). App locale id -> folder; an
  app language with no entry reads the English guides. Portuguese (Portugal) and Latin American
  Spanish read the closest translation rather than English. docs/_data/ui/ has one file per code.
*/
const DOC_LANGUAGES = {
  french: 'fr',
  german: 'de',
  spanish: 'es',
  latam: 'es',
  italian: 'it',
  portuguese: 'pt-br',
  brazilian: 'pt-br',
  polish: 'pl',
  russian: 'ru',
  japanese: 'ja',
  schinese: 'zh-cn',
};

// The contributor guides stay in English; every other DOCS slug has a translation in each folder.
const ENGLISH_ONLY = new Set(['architecture', 'goldbergGbe']);

// data-aw-link keys that name a guide, and the DOCS key each one stands for.
const GUIDE_LINKS = {
  documentation: 'home',
  gettingStarted: 'gettingStarted',
  troubleshooting: 'troubleshooting',
  presets: 'presets',
  notifications: 'notifications',
  overlay: 'overlay',
  controller: 'controller',
  sources: 'sources',
  gameHealth: 'gameHealth',
  faq: 'faq',
  presetGalleryGuide: 'communityGalleries',
};

// A page of the documentation site, by the keys above, in the reader's language when the guides
// are translated into it. Unknown names fall back to its home page rather than to a 404.
function docs(page = 'home', appLanguage) {
  const slug = Object.prototype.hasOwnProperty.call(DOCS, page) ? DOCS[page] : DOCS.home;
  const translated = Object.prototype.hasOwnProperty.call(DOC_LANGUAGES, appLanguage) && !ENGLISH_ONLY.has(page);
  return slug ? `${SITE}/${translated ? `${DOC_LANGUAGES[appLanguage]}/` : ''}${slug}.html` : `${SITE}/`;
}

// The address behind a data-aw-link key for this app language: a guide in its translation, anything
// else as registered. Undefined when the registry has no such key.
function resolve(key, appLanguage) {
  if (Object.prototype.hasOwnProperty.call(GUIDE_LINKS, key)) return docs(GUIDE_LINKS[key], appLanguage);
  const value = String(key)
    .split('.')
    .reduce((node, part) => (node && typeof node === 'object' ? node[part] : undefined), links);
  return typeof value === 'string' && value ? value : undefined;
}

// A tracked file at the repository root, for the documents the site does not publish.
function repoFile(name) {
  return `${REPO}/blob/main/${name}`;
}

/*
  The release page of one version - where its notes live. Releases are tagged v<version>, and a
  version the updater did not supply (or one that is not a plain version number) falls back to the
  releases index rather than to a 404.
*/
function releaseTag(version) {
  const clean = String(version || '').trim().replace(/^v/i, '');
  return /^[0-9]+(\.[0-9]+)*(-[0-9A-Za-z.]+)?$/.test(clean) ? `${REPO}/releases/tag/v${clean}` : `${REPO}/releases`;
}

const links = {
  REPO,
  SITE,
  DOCS,
  DOC_LANGUAGES,
  docs,
  resolve,
  repoFile,
  releaseTag,

  home: REPO,
  website: `${SITE}/`,
  // The gallery is a folder with its own index.html, so it has no .md and is not a DOCS slug.
  presetGallery: `${SITE}/gallery/`,
  themeGallery: `${SITE}/gallery/themes/`,
  stepsGallery: `${SITE}/gallery/steps/`,
  releases: `${REPO}/releases`,
  download: `${REPO}/releases/latest`,
  issues: `${REPO}/issues`,
  newIssue: `${REPO}/issues/new/choose`,
  discussions: `${REPO}/discussions`,
  changelog: `${REPO}/blob/main/CHANGELOG.md`,
  // The changelog as dev has it, plain text: its Unreleased section is what the nightlies carry.
  devChangelogRaw: `${REPO}/raw/dev/CHANGELOG.md`,
  security: `${REPO}/blob/main/SECURITY.md`,
  contributing: `${REPO}/blob/main/CONTRIBUTING.md`,
  license: `${REPO}/blob/main/LICENSE`,

  documentation: docs('home'),
  gettingStarted: docs('gettingStarted'),
  troubleshooting: docs('troubleshooting'),
  presets: docs('presets'),
  notifications: docs('notifications'),
  overlay: docs('overlay'),
  controller: docs('controller'),
  sources: docs('sources'),
  gameHealth: docs('gameHealth'),
  faq: docs('faq'),
  presetGalleryGuide: docs('communityGalleries'),

  /*
    Where the project is discussed outside GitHub. Its own release thread on the cs.rin.ru forum,
    which predates the GitHub issue tracker and is still where most reports arrive; kept here with
    every other address the app can send somebody to rather than written into a page by hand.
  */
  community: {
    forum: 'https://cs.rin.ru/forum/viewtopic.php?f=20&t=161187',
    // The project's own Discord server: help forum, ideas, presets and release news.
    discord: 'https://discord.gg/DjTMrDsXTh',
    // The gallery service behind the website's submission forms; the app reads steps from it and publishes to it.
    galleryService: 'https://aw-gallery.shirow.dedyn.io',
  },

  // Other people's projects. Everything else here belongs to this one.
  upstream: {
    // The projects AW Next descends from, shown in the About and Advanced panels.
    fork: 'https://github.com/darktakayanagi/Achievement-Watcher',
    original: 'https://github.com/xan105/Achievement-Watcher',
    // The emulator AW Next downloads and installs. Shown when an antivirus blocks its package, so
    // somebody can see for themselves where the file comes from before allowing it.
    gseFork: 'https://github.com/Detanup01/gbe_fork',
  },
};

module.exports = links;
