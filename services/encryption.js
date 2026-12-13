const crypto = require('crypto');

function getEncryptionKey() {
  const keyHex = process.env.FIELD_ENCRYPTION_KEY || '';
  if (!/^[\da-f]{64}$/i.test(keyHex)) {
    throw new Error('FIELD_ENCRYPTION_KEY must be a 64-character hexadecimal AES-256 key.');
  }
  return Buffer.from(keyHex, 'hex');
}

function encrypt(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return JSON.stringify({
    iv: iv.toString('hex'),
    authTag: cipher.getAuthTag().toString('hex'),
    ciphertext: ciphertext.toString('hex'),
  });
}

function decrypt(value) {
  const { iv, authTag, ciphertext } = JSON.parse(value);
  const decipher = crypto.createDecipheriv('aes-256-gcm', getEncryptionKey(), Buffer.from(iv, 'hex'));
  decipher.setAuthTag(Buffer.from(authTag, 'hex'));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertext, 'hex')),
    decipher.final(),
  ]).toString('utf8');
}

module.exports = { encrypt, decrypt };
