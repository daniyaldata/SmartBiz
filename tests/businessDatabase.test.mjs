import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createBusinessDatabase, OLD_BUSINESS_PREFIX, OLD_INDEX_KEY } from '../src/data/businessDatabase.js';

// ─── Helpers ──────────────────────────────────────────────────────────────────

// The parts of expo-sqlite the app uses, on Node's own SQLite. `fault` can make
// a statement fail, as when the phone runs out of space.
const connect = (path, control = {}) => {
  const raw = new DatabaseSync(path);
  const step = (sql) => {
    control.statements?.push(sql);
    if (control.fault?.(sql)) throw new Error('database or disk is full');
  };
  const db = {
    raw,
    execAsync:     async (sql) => { step(sql); raw.exec(sql); },
    runAsync:      async (sql, params = []) => { step(sql); return raw.prepare(sql).run(...params); },
    getAllAsync:   async (sql, params = []) => { step(sql); return raw.prepare(sql).all(...params).map(row => ({ ...row })); },
    getFirstAsync: async (sql, params = []) => { step(sql); return raw.prepare(sql).get(...params) ?? null; },
    withTransactionAsync: async (task) => {
      try {
        await db.execAsync('BEGIN');
        await task();
        await db.execAsync('COMMIT');
      } catch (e) {
        try { raw.exec('ROLLBACK'); } catch { /* already rolled back */ }
        throw e;
      }
    },
  };
  return db;
};

const oldStorage = (entries = {}) => ({
  entries,
  getAllKeys: async () => Object.keys(entries),
  getItem:    async (key) => entries[key] ?? null,
  removeItem: async (key) => { delete entries[key]; },
});

// A phone whose database file outlives the app being closed
const phone = (t, old = {}) => {
  const folder  = mkdtempSync(join(tmpdir(), 'smartbiz-'));
  const storage = oldStorage(old);
  const control = { statements: [] };
  const connections = [];
  t.after(() => {
    connections.forEach(c => c.raw.close());
    rmSync(folder, { recursive: true, force: true });
  });
  return {
    control, storage,
    start: () => createBusinessDatabase({
      openDatabase: async () => {
        connections.push(connect(join(folder, 'smartbiz.db'), control));
        return connections.at(-1);
      },
      oldStorage: storage,
    }),
    rowsWritten: async (action) => {
      const { raw } = connections.at(-1);
      const count = () => raw.prepare('SELECT total_changes() AS n').get().n;
      const before = count();
      await action();
      return count() - before;
    },
  };
};

const invoice = (id, extra = {}) => ({ id, number: id, total: 100, lines: [{ qty: '1', rate: '100' }], ...extra });
const business = (extra = {}) => ({
  id: 'b1',
  meta: { name: 'Shop', currency: 'PKR', version: 4 },
  settings: { tax: { rates: [18] } },
  customers: [{ id: 'c1', displayName: 'Ali' }],
  salesInvoices: [invoice('1'), invoice('2'), invoice('3')],
  transactions: [],
  ...extra,
});
const oldPhone = (...businesses) => ({
  [OLD_INDEX_KEY]: JSON.stringify(businesses.map(b =>
    ({ id: b.id, name: b.meta?.name, updatedAt: '2026-05-01T10:00:00.000Z' }))),
  ...Object.fromEntries(businesses.map(b => [OLD_BUSINESS_PREFIX + b.id, JSON.stringify(b)])),
});

// ─── Saving and opening ───────────────────────────────────────────────────────

test('a business is the same after closing and opening the app', async (t) => {
  const device = phone(t);
  const saved = business({
    items: [{ id: 'i', name: 'چاول "Basmati" 🍚 \u0000 \\ \' ₨', price: 0.1 + 0.2, note: null }],
    somethingNew: [1, { a: 2 }],
  });
  assert.deepEqual(await device.start().write(saved), saved);
  assert.equal(JSON.stringify(await device.start().read('b1')), JSON.stringify(saved));
});

test('adding, changing, removing and reordering records is kept exactly', async (t) => {
  const device = phone(t);
  const db = device.start();
  let biz = business();
  await db.write(biz);
  const steps = [
    list => [...list, invoice('4')],
    list => list.map(i => (i.id === '2' ? invoice('2', { total: 5 }) : i)),
    list => [...list.filter(i => i.id !== '1'), invoice('1', { total: 9 })], // moved to the end
    list => list.filter(i => i.id !== '3'),
    list => [invoice('0'), ...list],
    list => [...list].reverse(),
    () => [],
  ];
  for (const step of steps) {
    biz = { ...biz, salesInvoices: step(biz.salesInvoices) };
    await db.write(biz);
    assert.deepEqual(await device.start().read('b1'), biz);
  }
});

test('random changes always match what is stored', async (t) => {
  const device = phone(t);
  const db = device.start();
  let seed = 7;
  const random = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; };
  let biz = business();
  for (let i = 0; i < 300; i += 1) {
    const kind = ['salesInvoices', 'transactions', 'customers'][random(3)];
    const list = [...biz[kind]];
    const at = random(list.length + 1);
    if (random(3) === 0) list.splice(at, 1);
    else if (random(2)) list.splice(at, 0, invoice(`n${i}`));
    else if (list[at]) list[at] = { ...list[at], total: i };
    biz = { ...biz, [kind]: list };
    await db.write(biz);
    if (i % 10 === 0) assert.deepEqual(await device.start().read('b1'), biz);
  }
  assert.deepEqual(await device.start().read('b1'), biz);
});

test('records with a missing or repeated id are not lost', async (t) => {
  const device = phone(t);
  const biz = business({
    salesInvoices: [invoice('1'), invoice('1', { total: 7 }), { total: 3 }, { total: 4 }, invoice('#2'), invoice('1#1#2'), null],
  });
  await device.start().write(biz);
  assert.deepEqual(await device.start().read('b1'), biz);
});

test('saving one new invoice in a large business writes only that invoice', async (t) => {
  const device = phone(t);
  const db = device.start();
  const biz = business({ salesInvoices: Array.from({ length: 20000 }, (_, i) => invoice(`s${i}`)) });
  await db.write(biz);
  const rows = await device.rowsWritten(() =>
    db.write({ ...biz, salesInvoices: [...biz.salesInvoices, invoice('new')] }));
  assert.equal(rows, 2); // the invoice, and the business itself
  assert.equal((await device.start().read('b1')).salesInvoices.length, 20001);
});

test('businesses do not mix, and keep their order in the list', async (t) => {
  const db = phone(t).start();
  await db.write(business());
  await db.write(business({ id: 'b2', meta: { name: 'Second' }, salesInvoices: [invoice('1', { total: 2 })] }));
  await db.write(business({ meta: { name: 'Renamed' } }));
  assert.deepEqual((await db.list()).map(b => b.name), ['Renamed', 'Second']);
  assert.equal((await db.read('b2')).salesInvoices[0].total, 2);
  await db.remove('b2');
  assert.equal(await db.read('b2'), null);
  assert.equal((await db.read('b1')).salesInvoices.length, 3);
});

test('replacing a business that was not opened first leaves nothing of the old one', async (t) => {
  const device = phone(t);
  await device.start().write(business());
  const restored = business({ salesInvoices: [invoice('9')], customers: [] });
  await device.start().write(restored);
  assert.deepEqual(await device.start().read('b1'), restored);
});

test('saves made at the same time are stored one after the other', async (t) => {
  const device = phone(t);
  const db = device.start();
  const versions = Array.from({ length: 20 }, (_, i) =>
    business({ salesInvoices: Array.from({ length: i + 1 }, (__, n) => invoice(`${i}-${n}`)) }));
  await Promise.all(versions.map(v => db.write(v)));
  assert.deepEqual(await device.start().read('b1'), versions.at(-1));
});

// ─── When something goes wrong ────────────────────────────────────────────────

test('a save that fails at any step changes nothing, and can be tried again', async (t) => {
  const before = business();
  const after  = business({ salesInvoices: [invoice('1', { total: 1 }), invoice('8')], customers: [] });
  for (const failing of [/^DELETE/, /INTO records/, /INTO businesses/, /^COMMIT/]) {
    const device = phone(t);
    const db = device.start();
    await db.write(before);
    device.control.fault = sql => failing.test(sql.trim());
    await assert.rejects(db.write(after), /full/);
    device.control.fault = null;
    assert.deepEqual(await db.read('b1'), before, `${failing}`);
    await db.write(after);
    assert.deepEqual(await device.start().read('b1'), after);
  }
});

test('if the database cannot be opened it says so, and works once it can', async (t) => {
  const device = phone(t, oldPhone(business()));
  device.control.fault = () => true;
  const db = device.start();
  await assert.rejects(db.list());
  device.control.fault = null;
  assert.equal((await db.list()).length, 1);
});

test('data from a newer version of the app is not touched', async (t) => {
  const newer = connect(':memory:');
  t.after(() => newer.raw.close());
  await newer.execAsync('PRAGMA user_version = 99');
  const db = createBusinessDatabase({ openDatabase: async () => newer, oldStorage: oldStorage() });
  await assert.rejects(db.list(), /newer version/);
  assert.deepEqual(await newer.getAllAsync('SELECT name FROM sqlite_master'), []);
});

// ─── Moving from the old storage ──────────────────────────────────────────────

test('businesses in the old storage are copied exactly, once, and the old copy is kept', async (t) => {
  const old = business({ receipts: [{ id: 'r1', amount: 5 }], meta: { name: 'Shop', version: 1 }, transactions: undefined });
  const original = oldPhone(old, business({ id: 'b2', meta: { name: 'Second' } }));
  const device = phone(t, { ...original, other_setting: 'x' });
  const db = device.start();
  assert.deepEqual(await db.list(), [
    { id: 'b1', name: 'Shop', updatedAt: '2026-05-01T10:00:00.000Z' },
    { id: 'b2', name: 'Second', updatedAt: '2026-05-01T10:00:00.000Z' },
  ]);
  assert.equal(JSON.stringify(await db.read('b1')), JSON.stringify(old));
  assert.deepEqual(device.storage.entries, { ...original, other_setting: 'x' });

  // Later changes must not be undone by copying again
  const changed = business({ salesInvoices: [invoice('new')] });
  await db.write(changed);
  assert.deepEqual(await device.start().read('b1'), changed);
});

test('a business missing from the old index is still found', async (t) => {
  const device = phone(t, { ...oldPhone(business()), [OLD_INDEX_KEY]: '{broken' });
  const db = device.start();
  assert.deepEqual((await db.list()).map(b => b.name), ['Shop']);
});

test('one damaged business does not stop the others, and is reported', async (t) => {
  const old = oldPhone(business(), business({ id: 'b2', meta: { name: 'Second' } }));
  const good = old[`${OLD_BUSINESS_PREFIX}b2`];
  old[`${OLD_BUSINESS_PREFIX}b2`] = good.slice(0, 50);
  const device = phone(t, old);
  const list = await device.start().list();
  assert.deepEqual(list.map(b => [b.name, !!b.unreadable]), [['Shop', false], ['Second', true]]);
  assert.equal(device.storage.entries[`${OLD_BUSINESS_PREFIX}b2`], good.slice(0, 50));

  device.storage.entries[`${OLD_BUSINESS_PREFIX}b2`] = good;
  assert.ok((await device.start().list()).every(b => !b.unreadable));
});

test('a copy that is cut off starts again from the beginning', async (t) => {
  for (const failing of [/INTO records/, /INTO copied_from_old_storage/, /SELECT kind/]) {
    const device = phone(t, oldPhone(business()));
    device.control.fault = sql => failing.test(sql);
    assert.equal((await device.start().list())[0].unreadable, true);
    device.control.fault = null;
    const db = device.start();
    assert.equal((await db.list())[0].unreadable, undefined);
    assert.deepEqual(await db.read('b1'), business());
  }
});

test('the old copy never replaces a business restored from a backup', async (t) => {
  const old = oldPhone(business());
  const text = old[`${OLD_BUSINESS_PREFIX}b1`];
  const device = phone(t, { ...old, [`${OLD_BUSINESS_PREFIX}b1`]: 'damaged' });
  const db = device.start();
  await db.list();
  const restored = business({ salesInvoices: [invoice('restored')] });
  await db.write(restored);
  assert.equal((await db.list()).length, 1);
  device.storage.entries[`${OLD_BUSINESS_PREFIX}b1`] = text;
  assert.deepEqual(await device.start().read('b1'), restored);
});

test('a deleted business does not come back from the old storage', async (t) => {
  const device = phone(t, oldPhone(business()));
  await device.start().remove('b1');
  assert.deepEqual(await device.start().list(), []);
  assert.equal(device.storage.entries[`${OLD_BUSINESS_PREFIX}b1`], undefined);
});
