'use strict';

/*
  Every account that can be connected, once. The profile backup leaves `file` out and says the account
  has to be signed in to again, under `name`; `main` is the file of electron/ that answers for the
  account, for those outside accounts.js: it is registered there, and followed by the refresh pass when
  it has a refreshInBackground.
*/
const STORE_ACCOUNTS = Object.freeze([
  { id: 'epic', name: 'Epic Games', file: 'epic_tokens.enc', secret: 'Epic sign-in (DPAPI, machine-bound)' },
  { id: 'steam', name: 'Steam', file: 'steam_session.enc', secret: 'Steam sign-in' },
  { id: 'xbox', name: 'Xbox', file: 'cfg/xbox-auth.json', secret: 'Xbox session' },
  { id: 'retroachievements', name: 'RetroAchievements', file: 'cfg/retroachievements-auth.json', secret: 'RetroAchievements API key' },
  { id: 'psn', name: 'PlayStation', file: 'cfg/psn-auth.json', secret: 'PlayStation session' },
  { id: 'rockstar', name: 'Rockstar Games', file: 'cfg/rockstar-auth.json', secret: 'Rockstar cookies', main: 'rockstarAccount.js' },
  { id: 'ea', name: 'EA', file: 'cfg/ea-auth.json', secret: 'EA cookies', main: 'eaAccount.js' },
  { id: 'ubisoft', name: 'Ubisoft', file: 'cfg/ubisoft-auth.json', secret: 'Ubisoft session', main: 'ubisoftAccount.js' },
  { id: 'gog', name: 'GOG', file: 'cfg/gog-auth.json', secret: 'GOG session', main: 'gogAccount.js' },
]);

module.exports = { STORE_ACCOUNTS };
