import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPinLock } from '../src/data/pinLock.js';

const SECOND = 1000;
const MINUTE = 60 * SECOND;

const phone = (entries = {}) => {
  const clock = { now: 1_800_000_000_000 };
  const storage = {
    getItemAsync:    async (key) => entries[key] ?? null,
    setItemAsync:    async (key, value) => { entries[key] = value; },
    deleteItemAsync: async (key) => { delete entries[key]; },
  };
  return { entries, storage, clock, start: () => createPinLock(storage, () => clock.now) };
};
const existing = { smartbiz_pin: '1234', smartbiz_pin_enabled: 'true' };

test('a PIN set before this version still works', async () => {
  const lock = phone({ ...existing }).start();
  assert.equal(await lock.load(), true);
  assert.equal((await lock.check('1234')).ok, true);
  assert.equal((await lock.check('4321')).ok, false);
});

test('turning the PIN on and off is remembered', async () => {
  const device = phone();
  const lock = device.start();
  assert.equal(await lock.load(), false);
  await lock.set('1111');
  assert.equal(lock.isOn(), true);
  assert.equal(await device.start().load(), true);
  await lock.remove();
  assert.equal(lock.isOn(), false);
  assert.deepEqual(device.entries, {});
});

test('five wrong tries start a wait that gets longer', async () => {
  const device = phone({ ...existing });
  const lock = device.start();
  const tries = [];
  for (let i = 0; i < 11; i += 1) {
    const { ok, wait, triesLeft } = await lock.check('0000');
    assert.equal(ok, false);
    tries.push([wait / SECOND, triesLeft]);
    device.clock.now += wait;
  }
  assert.deepEqual(tries, [
    [0, 4], [0, 3], [0, 2], [0, 1], [30, 0], [60, 0], [300, 0], [900, 0], [3600, 0], [3600, 0], [3600, 0],
  ]);
});

test('even the right PIN is refused during the wait, also after restarting', async () => {
  const device = phone({ ...existing });
  for (let i = 0; i < 5; i += 1) await device.start().check('0000');
  device.clock.now += 29 * SECOND;
  assert.deepEqual(await device.start().check('1234'), { ok: false, wait: SECOND, triesLeft: 0 });
  device.clock.now += SECOND;
  assert.equal((await device.start().check('1234')).ok, true);
  assert.equal((await device.start().check('0000')).triesLeft, 4); // starts over
});

test('trying during the wait does not make it longer', async () => {
  const device = phone({ ...existing });
  const lock = device.start();
  for (let i = 0; i < 5; i += 1) await lock.check('0000');
  for (let i = 0; i < 50; i += 1) await lock.check('0000');
  assert.equal(await lock.getWait(), 30 * SECOND);
});

test('turning the clock back never makes the wait longer than it was', async () => {
  const device = phone({ ...existing });
  const lock = device.start();
  for (let i = 0; i < 5; i += 1) await lock.check('0000');
  device.clock.now -= 365 * 24 * 60 * MINUTE;
  assert.equal(await lock.getWait(), 30 * SECOND);
  device.clock.now += 30 * SECOND;
  assert.equal((await lock.check('1234')).ok, true);
});

test('a try is counted before the PIN is compared', async () => {
  const device = phone({ ...existing });
  const { getItemAsync } = device.storage;
  device.storage.getItemAsync = async (key) => {
    if (key === 'smartbiz_pin') throw new Error('app closed');
    return getItemAsync(key);
  };
  await assert.rejects(device.start().check('0000'));
  device.storage.getItemAsync = getItemAsync;
  assert.equal((await device.start().check('0000')).triesLeft, 3);
});

test('if the secure storage cannot be read, the app is not opened as if there were no PIN', async () => {
  const device = phone({ ...existing });
  device.storage.getItemAsync = async () => { throw new Error('unavailable'); };
  await assert.rejects(device.start().load());
});
