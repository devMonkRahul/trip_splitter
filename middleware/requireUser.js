'use strict';
const { currentUser } = require('../utils/session');

// For routes that need someone signed in: answers 401 otherwise, and sets req.user.
module.exports = async function requireUser(req, res, next) {
  try {
    const user = await currentUser(req, res);
    if (!user) return res.status(401).json({ error: 'Sign in to continue.', code: 'signin' });
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
};
