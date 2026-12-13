'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { createDelivery, SUBMIT_DEADLINE_MS, HANDOUT_MS, LEASE_MS } = require('../decky/delivery.js');

const SESSION = 'frontend-session-1';

// A clock and timers the test moves by hand.
function harness(overrides = {}) {
  let clock = 1_000_000;
  const timers = [];
  const delivery = createDelivery({
    now: () => clock,
    setTimer: (fn, ms) => {
      const timer = { at: clock + ms, fn, live: true };
      timers.push(timer);
      return timer;
    },
    clearTimer: (timer) => timer && (timer.live = false),
    ...overrides,
  });
  const advance = (ms) => {
    clock += ms;
    for (const timer of timers) if (timer.live && timer.at <= clock) {
      timer.live = false;
      timer.fn();
    }
  };
  return { delivery, advance };
}

function ready(overrides) {
  const h = harness(overrides);
  h.delivery.heartbeat({ session: SESSION });
  return h;
}

test('no lease, no hand-off: the caller keeps its own popup', () => {
  const { delivery } = harness();
  assert.equal(delivery.ready(), false);
  assert.equal(delivery.show({ title: 'Lab Rat' }), false);
});

test('the lease runs out when the frontend stops beating', () => {
  const { delivery, advance } = ready();
  assert.equal(delivery.ready(), true);
  advance(LEASE_MS + 1);
  assert.equal(delivery.ready(), false);
});

test('a second Steam UI cannot take a live lease, so no toast shows twice', () => {
  const { delivery, advance } = ready();
  assert.throws(() => delivery.heartbeat({ session: 'frontend-session-2' }), /another-frontend/);
  advance(LEASE_MS + 1);
  assert.deepEqual(delivery.heartbeat({ session: 'frontend-session-2' }), { ready: true });
});

test('a notice nobody collected falls back to the popup at the deadline, not before', () => {
  const { delivery, advance } = ready();
  const reasons = [];
  delivery.show({ title: 'Lab Rat' }, { fallback: (reason) => reasons.push(reason) });
  advance(SUBMIT_DEADLINE_MS - 1);
  assert.deepEqual(reasons, []);
  advance(1);
  assert.deepEqual(reasons, ['never collected']);
});

test('a collected notice Steam was never handed falls back once at the deadline', () => {
  const { delivery, advance } = ready();
  const reasons = [];
  delivery.show({ title: 'Lab Rat' }, { fallback: (reason) => reasons.push(reason) });
  assert.equal(delivery.poll({ session: SESSION }).length, 1);
  advance(SUBMIT_DEADLINE_MS * 3);
  assert.deepEqual(reasons, ['not submitted in time']);
});

test('once submitted there is no fallback, and AW plays its own sound then', () => {
  const { delivery, advance } = ready();
  let fallbacks = 0;
  let sounds = 0;
  delivery.show({ title: 'Lab Rat' }, { fallback: () => fallbacks++, onSubmitted: () => sounds++ });
  const [notice] = delivery.poll({ session: SESSION });
  assert.deepEqual(delivery.acknowledge({ session: SESSION, id: notice.id, stage: 'submitted' }), { accepted: true });
  advance(SUBMIT_DEADLINE_MS * 3);
  assert.equal(fallbacks, 0);
  assert.equal(sounds, 1);
});

test('a definite failure falls back at once, and a late report cannot add a second one', () => {
  const { delivery, advance } = ready();
  let fallbacks = 0;
  delivery.show({ title: 'Lab Rat' }, { fallback: () => fallbacks++ });
  const [notice] = delivery.poll({ session: SESSION });
  delivery.acknowledge({ session: SESSION, id: notice.id, stage: 'failed' });
  assert.equal(fallbacks, 1);
  assert.deepEqual(delivery.acknowledge({ session: SESSION, id: notice.id, stage: 'submitted' }), { accepted: false });
  advance(SUBMIT_DEADLINE_MS * 3);
  assert.equal(fallbacks, 1);
});

test('a notice is not handed out after its hand-out window, so it cannot race the fallback', () => {
  const { delivery, advance } = ready();
  delivery.show({ title: 'Lab Rat' });
  advance(HANDOUT_MS + 1);
  delivery.heartbeat({ session: SESSION });
  assert.deepEqual(delivery.poll({ session: SESSION }), []);
});

test('only the lease holder collects, and each notice once, with its event time', () => {
  const { delivery } = ready();
  delivery.show({ title: 'Lab Rat' });
  assert.deepEqual(delivery.poll({ session: 'someone-else-1' }), []);
  const batch = delivery.poll({ session: SESSION });
  assert.equal(batch.length, 1);
  assert.equal(typeof batch[0].id, 'string');
  assert.equal(batch[0].eventAt, 1_000_000);
  assert.deepEqual(delivery.poll({ session: SESSION }), []);
});

test('a batch stays under 1 MiB: the next big notice waits for the next poll', () => {
  const { delivery } = ready();
  const big = 'x'.repeat(600 * 1024);
  delivery.show({ title: 'one', icon: big });
  delivery.show({ title: 'two', icon: big });
  assert.equal(delivery.poll({ session: SESSION }).length, 1);
  assert.equal(delivery.poll({ session: SESSION }).length, 1);
});

test('a click on a submitted toast opens its game once', () => {
  const opened = [];
  const { delivery } = ready({ onClick: (target) => opened.push(target) });
  delivery.show({ title: 'Lab Rat' }, { target: { appid: '400', achievement: 'LAB_RAT' } });
  const [notice] = delivery.poll({ session: SESSION });
  delivery.acknowledge({ session: SESSION, id: notice.id, stage: 'submitted' });
  delivery.acknowledge({ session: SESSION, id: notice.id, stage: 'clicked' });
  delivery.acknowledge({ session: SESSION, id: notice.id, stage: 'clicked' });
  assert.deepEqual(opened, [{ appid: '400', achievement: 'LAB_RAT' }]);
});

test('reports with an unknown stage or a bad session are refused', () => {
  const { delivery } = ready();
  assert.throws(() => delivery.acknowledge({ session: SESSION, id: 'x', stage: 'shown' }), /invalid-stage/);
  assert.throws(() => delivery.heartbeat({ session: 'bad session!' }), /invalid-session/);
});
