'use strict';

/*
  Requiring this before the parsers gives them a machine with no fixed drive to look through: the
  real query starts PowerShell and then scans the drives of whoever runs the test.
*/
const file = require.resolve('../../app/util/listDrive.js');

require.cache[file] = { id: file, filename: file, loaded: true, exports: async () => [] };
