'use strict';

const path = require('path');
const { t } = require(path.join(__dirname, '../locale/t.js'));

// Stores turn some VPN addresses away with the very answer a refused account gets, so the message says both.
const withVpnHint = (text) =>
  `${text} ${t('account-vpn-hint', 'If you use a VPN, it may be the cause: try again without it.', 'Si tu utilises un VPN, ça peut venir de là : réessaie sans.')}`;

module.exports = { withVpnHint };
