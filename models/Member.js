'use strict';
const mongoose = require('mongoose');
const tripScoped = require('./plugins/tripScoped');
const { str, email } = require('../utils/validate');

const memberSchema = new mongoose.Schema({
  _id: String,
  name: { type: String, required: true, maxlength: 40 },
  // Optional and lowercased. Whoever signs in with this email can see the trip.
  email: { type: String, maxlength: 254 },
  createdAt: Number
}, { collection: 'members', versionKey: false });

memberSchema.plugin(tripScoped);
memberSchema.index({ email: 1 }, { sparse: true });

// Leaves `email` out when there isn't one, so saving a person without an email clears it.
memberSchema.statics.clean = function (body) {
  const b = body || {};
  const out = {
    name: str(b.name, 40).replace(/\s+/g, ' '),
    createdAt: Number(b.createdAt) || Date.now()
  };
  const e = email(b.email);
  if (e) out.email = e;
  return out;
};

// Collation strength 2 ignores case, so "rahul" counts as the same name as "Rahul".
memberSchema.statics.nameTaken = function (tripId, name, exceptId) {
  return this.exists({ tripId, _id: { $ne: exceptId }, name }).collation({ locale: 'en', strength: 2 });
};

memberSchema.statics.emailTaken = function (tripId, address, exceptId) {
  return this.exists({ tripId, _id: { $ne: exceptId }, email: address });
};

// Map of tripId -> number of people, for the given trips.
memberSchema.statics.countByTrip = async function (tripIds) {
  const rows = await this.aggregate([
    { $match: { tripId: { $in: tripIds } } },
    { $group: { _id: '$tripId', people: { $sum: 1 } } }
  ]);
  return new Map(rows.map((r) => [r._id, r.people]));
};

module.exports = mongoose.model('Member', memberSchema);
