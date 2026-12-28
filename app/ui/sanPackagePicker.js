'use strict';

/*
  The dialog that asks which themes of a SAN theme package to import (util/sanPackage.js lists
  them). Resolves with the ids picked, or null when the user cancels.
*/

const { t } = require('../locale/t.js');
const { pickFromList } = require('./pickList.js');

function themeRow(group) {
  const card = (group.cards || [])[0] || '';
  const own = (group.brought || []).includes(card);
  const detail = own
    ? t('import-san-package-own-card', 'Its own card: {card}', 'Sa propre carte : {card}', { card })
    : t('import-san-package-san-card', 'SAN card: {card}', 'Carte de SAN : {card}', { card: card || 'default' });
  return { id: group.id, name: group.label, detail: `${group.module ? group.module + ' · ' : ''}${detail}` };
}

function pickSanThemes({ groups = [], scripts = 0, fileName = '' } = {}) {
  return pickFromList({
    title: t('import-san-package-title', 'Pick the themes to import', 'Choisis les thèmes à importer'),
    subtitle: fileName,
    intro: [
      t('import-san-package-intro', 'This file holds {count} themes. Each one you pick becomes a preset of its own.', 'Ce fichier contient {count} thèmes. Chaque thème choisi devient un preset à part.', {
        count: groups.length,
      }),
    ],
    rows: groups.map(themeRow),
    note: scripts
      ? {
          icon: 'fa-shield-alt',
          text: t('import-san-package-scripts', '{count} script(s) in this file were not run. AW Next draws the cards itself.', '{count} script(s) de ce fichier n’ont pas été lancés. AW Next dessine les cartes lui-même.', {
            count: scripts,
          }),
        }
      : null,
    okText: t('import-san-package-import', 'Import', 'Importer'),
  });
}

module.exports = { pickSanThemes };
