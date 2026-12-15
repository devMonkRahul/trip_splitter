'use strict';
const crypto = require('crypto');
const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  _id: { type: String, default: () => crypto.randomUUID() },
  email: { type: String, required: true, unique: true, maxlength: 254 }, // lowercased before saving
  name: { type: String, required: true, maxlength: 40 },
  passwordHash: { type: String, required: true },
  createdAt: { type: Number, default: () => Date.now() }
}, { collection: 'users', versionKey: false });

// What the page may see about the signed-in person.
userSchema.statics.toPublic = function (u) {
  return { id: u._id, name: u.name, email: u.email };
};

// Map of userId -> name.
userSchema.statics.namesById = async function (ids) {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return new Map();
  const rows = await this.find({ _id: { $in: unique } }, { name: 1 }).lean();
  return new Map(rows.map((u) => [u._id, u.name]));
};

module.exports = mongoose.model('User', userSchema);
