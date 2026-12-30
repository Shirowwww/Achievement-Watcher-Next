'use strict';

/*
  electron-updater times its requests out through the socket Node hands over, which Electron's net
  never does: a server gone silent left the check, and every later one, waiting until AW restarted.
*/
const STALL_MS = 60 * 1000;

/**
 * Makes every request of the updater fail once nothing has arrived for `timeout` ms.
 * @param {{ addTimeOutHandler: Function }} executor electron-updater's HTTP executor
 */
function giveRequestsATimeout(executor) {
  executor.addTimeOutHandler = (request, callback, timeout = STALL_MS) => {
    const timer = setTimeout(() => {
      request.abort();
      callback(new Error('Request timed out'));
    }, timeout);
    const stop = () => clearTimeout(timer);
    // Registered after the updater's own 'response' listener, so the body is already being read.
    request.on('response', (response) => {
      timer.refresh();
      response.on('data', () => timer.refresh());
      for (const event of ['end', 'error', 'aborted', 'close']) response.on(event, stop);
    });
    // A followed redirect waits on a request of its own; the differential download keeps this one.
    // Not on 'close': Electron emits it as soon as the request is sent.
    for (const event of ['abort', 'error']) request.on(event, stop);
  };
}

module.exports = { giveRequestsATimeout, STALL_MS };
