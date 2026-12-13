const test = require('node:test');
const assert = require('node:assert/strict');
const { encrypt, decrypt } = require('../services/encryption');

const originalKey = process.env.FIELD_ENCRYPTION_KEY;

test('AES-256-GCM encrypts and restores contact data', () => {
  process.env.FIELD_ENCRYPTION_KEY = '2'.repeat(64);
  const plaintext = JSON.stringify({ email: 'hana@example.test', phone: '+1 555 0101' });
  const ciphertext = encrypt(plaintext);

  assert.notEqual(ciphertext, plaintext);
  assert.equal(decrypt(ciphertext), plaintext);
});

test('AES-256-GCM rejects altered ciphertext', () => {
  process.env.FIELD_ENCRYPTION_KEY = '3'.repeat(64);
  const encrypted = JSON.parse(encrypt('private contact'));
  const firstHexDigit = encrypted.ciphertext[0] === '0' ? '1' : '0';
  encrypted.ciphertext = `${firstHexDigit}${encrypted.ciphertext.slice(1)}`;

  assert.throws(() => decrypt(JSON.stringify(encrypted)));
});

test('AES-256 key must be configured as 64 hexadecimal characters', () => {
  process.env.FIELD_ENCRYPTION_KEY = 'not-a-key';
  assert.throws(() => encrypt('contact'), /64-character hexadecimal/);
});

test.after(() => {
  if (originalKey === undefined) delete process.env.FIELD_ENCRYPTION_KEY;
  else process.env.FIELD_ENCRYPTION_KEY = originalKey;
});
