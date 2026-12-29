'use strict';

/*
  The controls of the Settings page whose value goes straight into options.ini. Each names its key
  in the markup (data-setting="achievement_source.xenia"), so a row can move to another card or tab
  without its value being lost, and a new one needs no line in ui/settings.js.
*/

const keyOf = (control) => control.getAttribute('data-setting').split('.');

function controlsIn($, scope) {
  return $(scope).find('[data-setting]').toArray();
}

// Shows the stored values, then tells the page about each, as if the user had picked them.
function fill($, config, scope = '#settings') {
  const controls = controlsIn($, scope);
  for (const control of controls) {
    const [section, key] = keyOf(control);
    const value = String(config[section][key]);
    if (control.type === 'range' || [...control.options].some((option) => option.value === value)) control.value = value;
  }
  for (const control of controls) $(control).trigger('change');
}

// Takes the values on screen. A list not filled yet has none, and the stored one stays.
function read($, config, scope = '#settings') {
  for (const control of controlsIn($, scope)) {
    const [section, key] = keyOf(control);
    if (control.value) config[section][key] = control.value === 'true' ? true : control.value === 'false' ? false : control.value;
  }
}

module.exports = { fill, read };
