'use strict';
const crypto = require('crypto');
const Trip = require('../models/Trip');
const Member = require('../models/Member');
const Expense = require('../models/Expense');
const User = require('../models/User');
const { bad, NO_TRIP } = require('../utils/http');

// The page works with `id`; MongoDB stores it as `_id`.
const withId = ({ _id, ...rest }) => ({ id: _id, ...rest });

// A trip as the page sees it: not the owner's account id, but whether the trip is yours
// and the name of whoever started it.
function describe({ ownerId, ...trip }, user, owners) {
  return { ...withId(trip), mine: ownerId === user._id, ownerName: owners.get(ownerId) || '' };
}

exports.list = async (req, res) => {
  const trips = await Trip.visibleTo(req.user);
  const ids = trips.map((t) => t._id);
  const [people, totals, owners] = await Promise.all([
    Member.countByTrip(ids),
    Expense.totalsByTrip(ids),
    User.namesById(trips.map((t) => t.ownerId))
  ]);
  res.set('Cache-Control', 'no-store');
  res.json({
    trips: trips.map((t) => ({
      ...describe(t, req.user, owners),
      people: people.get(t._id) || 0,
      expenses: totals.get(t._id)?.count || 0,
      spent: totals.get(t._id)?.spent || 0
    }))
  });
};

exports.show = async (req, res) => {
  const { trip } = req;
  const [members, expenses, owners] = await Promise.all([
    Member.findInTrip(trip._id),
    Expense.findInTrip(trip._id),
    User.namesById([trip.ownerId])
  ]);
  res.set('Cache-Control', 'no-store');
  res.json({ trip: describe(trip, req.user, owners), members: members.map(withId), expenses: expenses.map(withId) });
};

// Creates the trip on its first save (the person creating it becomes its owner and its first
// member); later saves change only the name and currency.
exports.put = async (req, res) => {
  const { tripId } = req.params;
  const trip = await Trip.findById(tripId).lean();
  if (trip) {
    if (!(await Trip.roleOf(trip, req.user))) return bad(res, NO_TRIP, 404);
    await Trip.saveSettings(tripId, req.body);
    return res.status(204).end();
  }
  if (!(await Trip.start(tripId, req.body, req.user))) return bad(res, 'That id is already in use.', 409);
  const me = Member.clean({ name: req.user.name, email: req.user.email, createdAt: Date.now() });
  await Member.putInTrip(tripId, crypto.randomUUID(), me);
  res.status(204).end();
};

// Only the owner can delete. The trip goes last, so if this fails part-way the trip is still
// listed and can be deleted again. A trip that is already gone counts as deleted.
exports.remove = async (req, res) => {
  const { tripId } = req.params;
  const trip = await Trip.findById(tripId).lean();
  if (!trip) return res.status(204).end();
  const role = await Trip.roleOf(trip, req.user);
  if (!role) return bad(res, NO_TRIP, 404);
  if (role !== 'owner') return bad(res, 'Only the person who started this trip can delete it.', 403);
  await Promise.all([Member.deleteMany({ tripId }), Expense.deleteMany({ tripId })]);
  await Trip.deleteOne({ _id: tripId });
  res.status(204).end();
};
