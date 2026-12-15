'use strict';
const mongoose = require('mongoose');
const Member = require('./Member');
const { str } = require('../utils/validate');

const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'THB', 'SGD'];

const tripSchema = new mongoose.Schema({
  _id: String,
  name: { type: String, default: '', maxlength: 80 },
  currency: { type: String, enum: CURRENCIES, default: 'INR' },
  ownerId: { type: String, index: true }, // the account that started the trip
  createdAt: Number
}, { collection: 'trips', versionKey: false });

tripSchema.statics.clean = function (body) {
  const b = body || {};
  return {
    name: str(b.name, 80),
    currency: CURRENCIES.includes(b.currency) ? b.currency : 'INR'
  };
};

// Creates a trip owned by `user`. Resolves to false when the id is already taken.
tripSchema.statics.start = async function (id, body, user) {
  try {
    await this.create({ _id: id, ...this.clean(body), ownerId: user._id, createdAt: Date.now() });
    return true;
  } catch (err) {
    if (err.code === 11000) return false;
    throw err;
  }
};

// Changes only the name and currency.
tripSchema.statics.saveSettings = function (id, body) {
  return this.updateOne({ _id: id }, { $set: this.clean(body) });
};

// A person sees a trip if they started it, or if their account's email is on one of its
// people. Matching on the email each time means it works whether they signed up before or
// after being added. Answers 'owner', 'member' or null.
tripSchema.statics.roleOf = async function (trip, user) {
  if (trip.ownerId && trip.ownerId === user._id) return 'owner';
  if (await Member.exists({ tripId: trip._id, email: user.email })) return 'member';
  return null;
};

// Every trip the user can see, newest first.
tripSchema.statics.visibleTo = async function (user) {
  const memberOf = await Member.distinct('tripId', { email: user.email });
  return this.find({ $or: [{ ownerId: user._id }, { _id: { $in: memberOf } }] }).sort({ createdAt: -1 }).lean();
};

// Trips from before accounts existed have no owner. The first account takes them over.
tripSchema.statics.claimUnowned = function (user) {
  return this.updateMany({ ownerId: null }, { $set: { ownerId: user._id } });
};

module.exports = mongoose.model('Trip', tripSchema);
