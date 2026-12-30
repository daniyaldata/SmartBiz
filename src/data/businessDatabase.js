// Businesses, kept in an SQLite database on the phone.
//
// Every invoice, payment, customer and so on is its own row, so there is no
// limit on how large a business can grow, and saving writes only what changed.
// Each save is one transaction: it is stored completely or not at all.
//
// SmartBiz used to keep each business as one long text in AsyncStorage. Those
// are copied in when the database is first opened. The old copies are left
// where they are, and are never read again once copied.

export const OLD_INDEX_KEY = 'smartbiz_businesses';
export const OLD_BUSINESS_PREFIX = 'smartbiz_biz_';

const SCHEMA_VERSION = 1;
const ROWS_PER_WRITE = 500;

// The lists whose entries are stored as rows. Everything else in a business
// (its name, settings, and anything unrecognised) is stored together.
const LISTS = [
  'bankAccounts', 'incomeAccounts', 'expenseAccounts', 'capitalAccounts',
  'customers', 'suppliers', 'items',
  'salesInvoices', 'purchaseInvoices', 'salesReturns', 'purchaseReturns',
  'salesQuotes', 'salesOrders', 'purchaseQuotes', 'purchaseOrders',
  'transactions', 'journalEntries', 'inventoryWriteOffs',
];

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS businesses (
    id         TEXT PRIMARY KEY NOT NULL,
    name       TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    data       TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS records (
    business_id TEXT NOT NULL,
    kind        TEXT NOT NULL,
    key         TEXT NOT NULL,
    position    INTEGER NOT NULL,
    data        TEXT NOT NULL,
    PRIMARY KEY (business_id, kind, key)
  );
  CREATE TABLE IF NOT EXISTS copied_from_old_storage (
    business_id TEXT PRIMARY KEY NOT NULL
  );
`;

// ─── Business ⇄ rows ──────────────────────────────────────────────────────────

const listsIn = (business) => LISTS.filter(kind => Array.isArray(business[kind]));

// Without the entries of its lists, which are left as [] to show they exist
const getCore = (business) => {
  const core = { ...business };
  listsIn(business).forEach(kind => { core[kind] = []; });
  return JSON.stringify(core);
};

// Rows for a list, by key. Records keep their position unless the order
// changed, so adding or removing one doesn't rewrite the others.
const toRows = (list, savedRows) => {
  const rows = new Map();
  let position = -1;
  list.forEach((record, i) => {
    // Records should have different ids, but none may be lost if they don't
    let key = String(record?.id ?? `#${i}`);
    for (let n = 2; rows.has(key); n += 1) key = `${record?.id ?? '#'}#${i}#${n}`;

    const saved = savedRows?.get(key);
    position = saved && saved.position > position ? saved.position : position + 1;
    const data = JSON.stringify(record) ?? 'null';
    rows.set(key, {
      position,
      data,
      value: saved?.data === data ? saved.value : JSON.parse(data),
    });
  });
  return rows;
};

const toSnapshot = (business, saved) => ({
  id: business.id,
  core: getCore(business),
  lists: new Map(listsIn(business).map(kind =>
    [kind, toRows(business[kind], saved?.lists.get(kind))])),
});

const toBusiness = (snapshot) => {
  const business = JSON.parse(snapshot.core);
  snapshot.lists.forEach((rows, kind) => {
    business[kind] = [...rows.values()].map(row => row.value);
  });
  return business;
};

// ─── Database ─────────────────────────────────────────────────────────────────

const readSnapshot = async (db, id) => {
  const row = await db.getFirstAsync('SELECT data FROM businesses WHERE id = ?', [id]);
  if (!row) return null;
  const lists = new Map(listsIn(JSON.parse(row.data)).map(kind => [kind, new Map()]));
  const records = await db.getAllAsync(
    'SELECT kind, key, position, data FROM records WHERE business_id = ? ORDER BY position', [id]
  );
  records.forEach(({ kind, key, position, data }) => {
    lists.get(kind).set(key, { position, data, value: JSON.parse(data) });
  });
  return { id, core: row.data, lists };
};

const inBatches = async (rows, write) => {
  for (let i = 0; i < rows.length; i += ROWS_PER_WRITE) {
    await write(JSON.stringify(rows.slice(i, i + ROWS_PER_WRITE)));
  }
};

// Writes the difference between two snapshots. Call inside a transaction.
const writeChanges = async (db, saved, next, updatedAt) => {
  const changed = [];
  const removed = [];
  next.lists.forEach((rows, kind) => rows.forEach((row, key) => {
    const old = saved?.lists.get(kind)?.get(key);
    if (old?.data !== row.data || old.position !== row.position) {
      changed.push([kind, key, row.position, row.data]);
    }
  }));
  saved?.lists.forEach((rows, kind) => rows.forEach((row, key) => {
    if (!next.lists.get(kind)?.has(key)) removed.push([kind, key]);
  }));

  await inBatches(removed, batch => db.runAsync(
    `DELETE FROM records WHERE business_id = ? AND (kind, key) IN (
       SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]') FROM json_each(?)
     )`, [next.id, batch]
  ));
  await inBatches(changed, batch => db.runAsync(
    `INSERT OR REPLACE INTO records (business_id, kind, key, position, data)
     SELECT ?, json_extract(value, '$[0]'), json_extract(value, '$[1]'),
               json_extract(value, '$[2]'), json_extract(value, '$[3]')
     FROM json_each(?)`, [next.id, batch]
  ));
  await db.runAsync(
    `INSERT INTO businesses (id, name, updated_at, data) VALUES (?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET
       name = excluded.name, updated_at = excluded.updated_at, data = excluded.data`,
    [next.id, JSON.parse(next.core).meta?.name || 'Business', updatedAt, next.core]
  );
};

const prepare = async (db) => {
  const { user_version: version } = await db.getFirstAsync('PRAGMA user_version');
  if (version > SCHEMA_VERSION) {
    throw new Error('This data was saved by a newer version of SmartBiz. Please update the app.');
  }
  await db.execAsync('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;');
  if (version < SCHEMA_VERSION) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(SCHEMA);
      await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
    });
  }
};

// ─── Copying from the old storage ─────────────────────────────────────────────

const copyBusiness = async (db, oldStorage, id, listed) => {
  const text = await oldStorage.getItem(OLD_BUSINESS_PREFIX + id);
  const business = JSON.parse(text);
  if (!business || typeof business !== 'object') throw new Error('The saved data is empty.');
  business.id = id; // what the app has always opened it by

  await db.withTransactionAsync(async () => {
    const exists = await db.getFirstAsync('SELECT 1 FROM businesses WHERE id = ?', [id]);
    // It can already be here if it was restored from a backup
    if (!exists) {
      await writeChanges(db, null, toSnapshot(business),
        listed?.updatedAt || business.meta?.createdAt || new Date().toISOString());
      // Undone completely unless every detail can be read back
      const copy = toBusiness(await readSnapshot(db, id));
      if (JSON.stringify(copy) !== JSON.stringify(business)) {
        throw new Error('The copy did not match the original.');
      }
    }
    await db.runAsync('INSERT INTO copied_from_old_storage (business_id) VALUES (?)', [id]);
  });
};

// Returns the businesses that couldn't be copied. They are left untouched and
// tried again the next time the app starts.
const copyFromOldStorage = async (db, oldStorage) => {
  const done = new Set((await db.getAllAsync('SELECT business_id FROM copied_from_old_storage'))
    .map(row => row.business_id));
  // Looks for the businesses themselves, in case one is missing from the index
  const ids = (await oldStorage.getAllKeys())
    .filter(key => key.startsWith(OLD_BUSINESS_PREFIX))
    .map(key => key.slice(OLD_BUSINESS_PREFIX.length))
    .filter(id => !done.has(id));
  if (!ids.length) return [];

  let index = [];
  try {
    index = JSON.parse(await oldStorage.getItem(OLD_INDEX_KEY)) || [];
  } catch { /* only used for names and dates */ }

  const failed = [];
  for (const id of ids) {
    const listed = index.find(b => String(b.id) === id);
    try {
      await copyBusiness(db, oldStorage, id, listed);
    } catch (e) {
      console.log('Could not copy business from old storage:', e);
      failed.push({
        id, name: listed?.name || 'Business', updatedAt: listed?.updatedAt || null, unreadable: true,
      });
    }
  }
  return failed;
};

// ─── Access ───────────────────────────────────────────────────────────────────

export const createBusinessDatabase = ({ openDatabase, oldStorage }) => {
  let opening = null;
  let saved   = null; // what the database holds for the business last used
  let last    = Promise.resolve();

  const open = async () => {
    const db = await openDatabase();
    await prepare(db);
    return { db, failed: await copyFromOldStorage(db, oldStorage) };
  };

  // One at a time, so that nothing else runs in the middle of a transaction
  const inTurn = (task) => {
    const run = last.then(async () => {
      if (!opening) opening = open();
      try {
        await opening;
      } catch (e) {
        opening = null; // so it can be tried again
        throw e;
      }
      return task(await opening);
    });
    last = run.catch(() => {});
    return run;
  };

  return {
    list: () => inTurn(async ({ db, failed }) => {
      const rows = await db.getAllAsync(
        'SELECT id, name, updated_at AS updatedAt FROM businesses ORDER BY rowid'
      );
      return [...rows, ...failed.filter(f => !rows.some(r => r.id === f.id))];
    }),

    read: (id) => inTurn(async ({ db }) => {
      saved = await readSnapshot(db, id);
      return saved && toBusiness(saved);
    }),

    // Returns the business exactly as it was stored
    write: (business) => inTurn(async ({ db }) => {
      if (typeof business.id !== 'string' || !business.id) throw new Error('This business has no id.');
      const before = saved?.id === business.id ? saved : await readSnapshot(db, business.id);
      const next   = toSnapshot(business, before);
      saved = null; // unknown until this succeeds
      await db.withTransactionAsync(() => writeChanges(db, before, next, new Date().toISOString()));
      saved = next;
      return toBusiness(next);
    }),

    remove: (id) => inTurn(async ({ db }) => {
      saved = null;
      await db.withTransactionAsync(async () => {
        await db.runAsync('DELETE FROM records WHERE business_id = ?', [id]);
        await db.runAsync('DELETE FROM businesses WHERE id = ?', [id]);
      });
      await oldStorage.removeItem(OLD_BUSINESS_PREFIX + id);
    }),
  };
};
