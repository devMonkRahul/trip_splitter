'use strict';
const crypto = require('crypto');
const { promisify } = require('util');

const scrypt = promisify(crypto.scrypt);
const KEY_LENGTH = 64;
const MIN_LENGTH = 8;
const MAX_LENGTH = 200; // scrypt gets slow on very long input

// Returns a message fit to show a person, or '' when the password is acceptable.
function passwordProblem(password) {
  if (typeof password !== 'string' || password.length < MIN_LENGTH) return `Use at least ${MIN_LENGTH} characters for your password.`;
  if (password.length > MAX_LENGTH) return 'That password is too long.';
  return '';
}

// Stored as "scrypt$<salt>$<key>", both base64.
async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, KEY_LENGTH);
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}

async function matches(password, stored) {
  const [scheme, salt, key] = String(stored).split('$');
  if (scheme !== 'scrypt' || !salt || !key) return false;
  const expected = Buffer.from(key, 'base64');
  const actual = await scrypt(String(password).slice(0, MAX_LENGTH), Buffer.from(salt, 'base64'), expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

// With no stored hash (no such account) this still does the same work and answers false,
// so how long sign-in takes doesn't reveal which emails have accounts.
let dummyHash = null;
async function verifyPassword(password, stored) {
  if (stored) return matches(password, stored);
  dummyHash = dummyHash || hashPassword(crypto.randomUUID());
  await matches(password, await dummyHash);
  return false;
}

module.exports = { passwordProblem, hashPassword, verifyPassword };
