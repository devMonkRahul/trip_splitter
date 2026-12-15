'use strict';
const crypto = require('crypto');
const mongoose = require('mongoose');

const LIFETIME_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

// The cookie holds a random token and only its SHA-256 hash is stored, so someone with a
// copy of the database still can't sign in as anyone.
const hash = (token) => crypto.createHash('sha256').update(token).digest('hex');

const sessionSchema = new mongoose.Schema({
  _id: String, // hash of the token
  userId: { type: String, required: true },
  expiresAt: { type: Date, required: true }
}, { collection: 'sessions', versionKey: false });

// MongoDB removes sessions by itself shortly after they expire.
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const expiry = () => new Date(Date.now() + LIFETIME_MS);

sessionSchema.statics.LIFETIME_MS = LIFETIME_MS;

// Starts a session and returns the token for the cookie.
sessionSchema.statics.start = async function (userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  await this.create({ _id: hash(token), userId, expiresAt: expiry() });
  return token;
};

// The live session for a token, or null. The query checks the expiry itself because the
// TTL cleanup can run up to a minute late.
sessionSchema.statics.lookup = function (token) {
  return this.findOne({ _id: hash(token), expiresAt: { $gt: new Date() } }).lean();
};

sessionSchema.statics.renew = function (token) {
  return this.updateOne({ _id: hash(token) }, { $set: { expiresAt: expiry() } });
};

sessionSchema.statics.end = function (token) {
  return this.deleteOne({ _id: hash(token) });
};

module.exports = mongoose.model('Session', sessionSchema);
