'use strict';
const Trip = require('../models/Trip');
const { bad, NO_TRIP } = require('../utils/http');

// For routes inside a trip: answers 404 if the trip is gone or the signed-in person can't
// see it (the same answer, so ids of other people's trips reveal nothing). Otherwise sets
// req.trip and req.role ('owner' or 'member').
module.exports = async function loadTrip(req, res, next) {
  try {
    const trip = await Trip.findById(req.params.tripId).lean();
    const role = trip && (await Trip.roleOf(trip, req.user));
    if (!role) return bad(res, NO_TRIP, 404);
    req.trip = trip;
    req.role = role;
    next();
  } catch (err) {
    next(err);
  }
};
