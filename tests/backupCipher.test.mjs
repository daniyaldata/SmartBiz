import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encrypt, decrypt } from '../src/data/backupCipher.js';

const KEY = '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08';
const WRONG_KEY = '60303ae22b998861bce3b28f33eec1be758a213c86c93c076dbe9f558c11c752';

test('a backup with Urdu, symbols and emoji comes back unchanged', () => {
  const text = JSON.stringify({ name: 'دانیال اسٹور', price: '₨ 1,500 – 50% 😀', note: 'a\nb' });
  assert.equal(decrypt(encrypt(text, KEY), KEY), text);
});

test('backups made before the format changed can still be opened', () => {
  const text = JSON.stringify({ version: 3, data: 'Pen '.repeat(100) });
  const old  = Array.from(text, (c, i) =>
    (c.charCodeAt(0) ^ KEY.charCodeAt(i % KEY.length)).toString(16).padStart(2, '0')).join('');
  assert.equal(decrypt(old, KEY), text);
});

test('the wrong password never opens a backup', () => {
  assert.throws(() => JSON.parse(decrypt(encrypt('{"a":1}', KEY), WRONG_KEY)));
  assert.throws(() => JSON.parse(decrypt('', KEY)));
});
