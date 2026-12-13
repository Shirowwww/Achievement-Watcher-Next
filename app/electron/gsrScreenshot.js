'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');

/*
  A screenshot through gpu-screen-recorder's ScreenCast portal session on Wayland. Unlike Chromium's
  capture, which asks at every call, it restores the screen the user picked once from the token the
  clip recorder shares (util/portalToken.js). Used only where the Screenshot portal cannot shoot.
*/

const TIMEOUT_MS = 15000;

function createGsrScreenshot({ command, tokenFile, run = execFile, tmpDir = os.tmpdir() }) {
  return async function shoot() {
    const file = path.join(tmpDir, `aw-next-shot-${process.pid}-${Date.now()}.png`);
    const args = ['-w', 'portal', '-restore-portal-session', 'yes', '-portal-session-token-filepath', tokenFile, '-o', file];
    try {
      await new Promise((resolve, reject) => {
        run(command, args, { timeout: TIMEOUT_MS }, (err, _stdout, stderr) => {
          if (!err) return resolve();
          const detail = String(stderr || '').trim().split('\n').pop();
          reject(new Error(`gpu-screen-recorder could not take the screenshot${detail ? `: ${detail}` : ` (${err.message || err})`}`));
        });
      });
      return await fs.promises.readFile(file);
    } finally {
      fs.promises.rm(file, { force: true }).catch(() => {});
    }
  };
}

module.exports = { createGsrScreenshot };
