import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { createBackupFiles } from '../src/data/backupFile.js';

const hashHex = (text) => createHash('sha256').update(text, 'utf8').digest('hex');

// What the phone's encryption does: nonce, then encrypted data, then tag
const phoneCrypto = {
  randomBytes: async (n) => new Uint8Array(randomBytes(n)),
  sha256:      async (bytes) => new Uint8Array(createHash('sha256').update(bytes).digest()),
  sha256Hex:   async (text) => hashHex(text),
  encrypt: async (bytes, key) => {
    const nonce = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, nonce);
    return Buffer.concat([nonce, cipher.update(bytes), cipher.final(), cipher.getAuthTag()]).toString('base64');
  },
  decrypt: async (base64, key) => {
    const data = Buffer.from(base64, 'base64');
    const cipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12));
    cipher.setAuthTag(data.subarray(-16));
    return new Uint8Array(Buffer.concat([cipher.update(data.subarray(12, -16)), cipher.final()]));
  },
};
const { make, read } = createBackupFiles(phoneCrypto);
const fails = (reason) => (e) => e.reason === reason;

const PASSWORD = 'mango-tree 42';
const business = {
  id: 'b1',
  meta: { name: 'دانیال اسٹور', currency: 'PKR', logo: null },
  items: [{ id: 'i', name: '₨ 1,500 – 50% 😀', note: '' }],
};

test('a backup comes back exactly, including Urdu, symbols and empty values', async () => {
  const file = await make(business, PASSWORD);
  assert.deepEqual(await read(file, PASSWORD), business);
  assert.deepEqual(await read(`${file}\n`, PASSWORD), business);
});

test('nothing from the business can be read in the file', async () => {
  const file = await make({ ...business, meta: { name: 'Ahmed Traders' } }, PASSWORD);
  assert.deepEqual(Object.keys(JSON.parse(file)), ['app', 'format', 'salt', 'data']);
  assert.ok(!Buffer.from(JSON.parse(file).data, 'base64').toString('latin1').includes('Ahmed'));
});

test('the same backup is encrypted differently every time', async () => {
  const [a, b] = await Promise.all([make(business, PASSWORD), make(business, PASSWORD)]);
  assert.notEqual(JSON.parse(a).salt, JSON.parse(b).salt);
  assert.notEqual(JSON.parse(a).data, JSON.parse(b).data);
});

test('the wrong password never opens a backup', async () => {
  const file = await make(business, PASSWORD);
  for (const wrong of ['', 'mango-tree 43', 'Mango-tree 42', `${PASSWORD} `]) {
    await assert.rejects(read(file, wrong), fails('password'));
  }
});

test('a changed or shortened file is refused', async () => {
  const file = JSON.parse(await make(business, PASSWORD));
  const data = Buffer.from(file.data, 'base64');
  for (const at of [0, 20, data.length - 1]) {
    const changed = Buffer.from(data);
    changed[at] ^= 1;
    await assert.rejects(read(JSON.stringify({ ...file, data: changed.toString('base64') }), PASSWORD), fails('password'));
  }
  await assert.rejects(read(JSON.stringify(file).slice(0, -20), PASSWORD), fails('damaged'));
  await assert.rejects(read(JSON.stringify({ ...file, salt: '' }), PASSWORD), fails('damaged'));
  await assert.rejects(read(JSON.stringify({ ...file, format: 5 }), PASSWORD), fails('newer'));
  await assert.rejects(read('', PASSWORD));
});

test('the key is made as RFC 9580 describes', async () => {
  let key;
  const { make: makeOne } = createBackupFiles({
    ...phoneCrypto,
    encrypt: (bytes, k) => { key = k; return phoneCrypto.encrypt(bytes, k); },
  });
  const { salt } = JSON.parse(await makeOne(business, PASSWORD));
  // Salt and password, over and over, cut off at exactly 65,011,712 bytes
  const once = Buffer.concat([Buffer.from(salt, 'base64'), Buffer.from(PASSWORD)]);
  const block = Buffer.concat(Array(10000).fill(once));
  const hash = createHash('sha256');
  let left = 65011712;
  for (; left >= block.length; left -= block.length) hash.update(block);
  hash.update(block.subarray(0, left));
  assert.deepEqual(Buffer.from(key), hash.digest());
});

test('a password with accents works however the phone types it', async () => {
  const file = await make(business, 'caf\u00e9 lahore');
  assert.deepEqual(await read(file, 'cafe\u0301 lahore'), business);
});

// ─── Older backups ────────────────────────────────────────────────────────────

const oldFile = (biz, password, { base64, checksum } = {}) => {
  const data = JSON.stringify(biz);
  const text = JSON.stringify({ version: 3, checksum: checksum || hashHex(data), data });
  const key  = hashHex(password);
  return Array.from(base64 ? Buffer.from(text).toString('base64') : text, (c, i) =>
    (c.charCodeAt(0) ^ key.charCodeAt(i % key.length)).toString(16).padStart(2, '0')).join('');
};

test('backups made by both earlier versions still open, with short passwords too', async () => {
  const english = { id: 'b1', meta: { name: 'Shop' }, items: [] };
  assert.deepEqual(await read(oldFile(english, 'abcd'), 'abcd'), english);
  assert.deepEqual(await read(oldFile(business, 'abcd', { base64: true }), 'abcd'), business);
});

test('older backups are still refused if damaged or the password is wrong', async () => {
  const file = oldFile(business, 'abcd', { base64: true });
  await assert.rejects(read(file, 'abce'), fails('password'));
  await assert.rejects(read(oldFile(business, 'abcd', { base64: true, checksum: 'x' }), 'abcd'), fails('damaged'));
});
