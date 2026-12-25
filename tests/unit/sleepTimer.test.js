import test from 'node:test';
import assert from 'node:assert/strict';
import { createSleepTimer, SLEEP_MINUTES } from '../../src/services/sleepTimer.js';

function harness(startAt = 1_000) {
  let now = startAt;
  let expireScheduled;
  let expired = 0;
  let changes = 0;
  const timer = createSleepTimer({
    now: () => now,
    setTimeoutFn: (callback) => { expireScheduled = callback; return 1; },
    clearTimeoutFn: () => {},
    setIntervalFn: () => 2,
    clearIntervalFn: () => {},
    onExpire: () => { expired += 1; },
    onChange: () => { changes += 1; },
  });
  return {
    timer,
    fire: () => expireScheduled(),
    advanceTo: (value) => { now = value; },
    expired: () => expired,
    changes: () => changes,
  };
}

test('el temporizador admite exactamente 15, 30, 45 y 60 minutos', () => {
  assert.deepEqual(SLEEP_MINUTES, [15, 30, 45, 60]);
  for (const minutes of SLEEP_MINUTES) {
    const h = harness();
    h.timer.start(minutes);
    assert.equal(h.timer.deadline, 1_000 + minutes * 60_000);
    assert.equal(h.timer.active, true);
    h.advanceTo(h.timer.deadline);
    h.fire();
    assert.equal(h.timer.active, false);
    assert.equal(h.expired(), 1);
  }
  assert.throws(() => harness().timer.start(5), RangeError);
});

test('cancelar desactiva la cuenta atrás e impide el apagado posterior', () => {
  const h = harness();
  h.timer.start(15);
  h.timer.cancel();
  h.advanceTo(h.timer.deadline + 900_000);
  h.fire();
  assert.equal(h.timer.remaining(), 0);
  assert.equal(h.timer.active, false);
  assert.equal(h.expired(), 0);
});

test('restaurar conserva una hora futura y ejecuta una ya vencida', () => {
  const future = harness();
  future.timer.restore(31_000);
  assert.equal(future.timer.remaining(), 30_000);
  assert.equal(future.expired(), 0);

  const expired = harness();
  expired.timer.restore(500);
  assert.equal(expired.timer.active, false);
  assert.equal(expired.expired(), 1);
});
