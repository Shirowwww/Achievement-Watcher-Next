'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const { HttpExecutor, CancellationToken } = require('../../app/node_modules/builder-util-runtime');
const { giveRequestsATimeout } = require('../../app/util/updaterTimeout.js');

// Electron's net.request: no 'socket' event, so electron-updater's own timeout never starts.
function executorWith(answer) {
  const executor = new HttpExecutor();
  executor.aborted = 0;
  executor.createRequest = (_options, callback) => {
    const request = new EventEmitter();
    request.abort = () => {
      executor.aborted += 1;
      request.emit('abort');
    };
    // As in Electron, 'close' says the request was sent, not that it was answered.
    request.end = () => {
      request.emit('close');
      answer(request);
    };
    request.on('response', callback);
    return request;
  };
  giveRequestsATimeout(executor);
  return executor;
}

const respond = (request) => {
  const response = Object.assign(new PassThrough(), { statusCode: 200, headers: {} });
  request.emit('response', response);
  return response;
};
const ask = (executor, timeout) => executor.request({ hostname: 'example.invalid', path: '/latest.yml', timeout }, new CancellationToken());

test('an update check whose server never answers fails instead of waiting forever', { timeout: 5000 }, async () => {
  const executor = executorWith(() => {});
  await assert.rejects(ask(executor, 50), /timed out/);
  assert.equal(executor.aborted, 1);
});

test('an answer that stops halfway fails too', { timeout: 5000 }, async () => {
  const executor = executorWith((request) => respond(request).write('version: 9'));
  await assert.rejects(ask(executor, 50), /timed out/);
});

test('a slow answer that keeps arriving is read to its end', { timeout: 5000 }, async () => {
  const executor = executorWith((request) => {
    const response = respond(request);
    let sent = 0;
    const timer = setInterval(() => {
      response.write('x');
      if (++sent < 6) return;
      clearInterval(timer);
      response.end();
    }, 60);
  });
  assert.equal(await ask(executor, 200), 'xxxxxx');
  assert.equal(executor.aborted, 0);
});
