'use strict';

/*
  Settings > General > Automatic translation: the translator, its key and the line that says whether
  the key works. Filled and read by ui/settings.js with the rest of the panel.
*/

const { ipcRenderer } = require('electron');
const { localeText } = require('../locale/t.js');

const KEY_PAGES = { deepl: 'https://www.deepl.com/your-account/keys', gemini: 'https://aistudio.google.com/apikey' };
const NOTES = { local: 'noteLocal', deepl: 'noteDeepl', gemini: 'noteGemini' };
const CHECK_DELAY_MS = 600;

function createTranslationSettings($, { openExternal, supports, formatNumber }) {
  const card = $('#options-translation');
  const select = $('#translation-provider');
  const timers = {};
  const text = (name) => localeText(`settings.general.translation.${name}`);
  const keyField = (provider) => $(`#translation-key-${provider}`);

  function paintProvider() {
    const provider = select.val();
    $('#translation-note').text(NOTES[provider] ? text(NOTES[provider]) : '').prop('hidden', !NOTES[provider]);
    card.find('.translation-key').each(function () {
      $(this).prop('hidden', $(this).attr('data-provider') !== provider);
    });
    $('#translation-names').closest('li').prop('hidden', provider === 'off');
  }

  function answerText(answer) {
    if (answer.ok) return Number.isFinite(answer.left) ? text('keyLeft').replace('{count}', formatNumber(answer.left)) : text('keyOk');
    // A spent quota still proves the key.
    if (answer.code === 'quota') return text('keyLeft').replace('{count}', '0');
    return text(answer.code === 'key' ? 'keyRefused' : 'keyUnreachable');
  }

  async function checkKey(provider) {
    const key = String(keyField(provider).val() || '').trim();
    const status = $(`#translation-key-${provider}-status`).text('').removeClass('error');
    if (!key) return;
    const answer = await ipcRenderer.invoke('translation:check-key', provider, key).catch(() => ({ ok: false, code: 'busy' }));
    // Typed further meanwhile: that check answers for itself.
    if (String(keyField(provider).val() || '').trim() !== key) return;
    status.text(answerText(answer)).toggleClass('error', !answer.ok);
  }

  const checkShownKey = () => {
    const provider = select.val();
    if (KEY_PAGES[provider]) checkKey(provider);
  };

  select.on('change', () => {
    paintProvider();
    checkShownKey();
  });
  document.addEventListener('locale-labels-changed', paintProvider);
  card.on('input', '.translation-key input', function () {
    const provider = $(this).closest('.translation-key').attr('data-provider');
    clearTimeout(timers[provider]);
    timers[provider] = setTimeout(() => checkKey(provider), CHECK_DELAY_MS);
  });
  card.on('click', '.translation-get-key', function (event) {
    event.preventDefault();
    openExternal(KEY_PAGES[$(this).closest('.translation-key').attr('data-provider')]);
  });

  function fill(saved, lang) {
    select.find("option[value='local']").prop('disabled', !supports('local', lang)).prop('hidden', !supports('local', lang));
    keyField('deepl').val(saved.deeplKey);
    keyField('gemini').val(saved.geminiKey);
    $('#translation-names').val(String(saved.names)).change();
    select.val(saved.provider).change();
  }

  const read = () => ({
    // Not .val(): jQuery reads a disabled option as none, and the choice would be saved as off.
    provider: select.prop('value') || 'off',
    names: $('#translation-names').val() === 'true',
    deeplKey: String(keyField('deepl').val() || '').trim(),
    geminiKey: String(keyField('gemini').val() || '').trim(),
  });

  return { fill, read };
}

module.exports = { createTranslationSettings };
