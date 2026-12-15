'use strict';
const User = require('../models/User');
const Trip = require('../models/Trip');
const { str, email, isEmail } = require('../utils/validate');
const { passwordProblem, hashPassword, verifyPassword } = require('../utils/password');
const { signIn, signOut, currentUser } = require('../utils/session');
const { bad } = require('../utils/http');

// The page asks this on load. Answers { user: null } rather than 401 when nobody is signed in.
exports.me = async (req, res) => {
  const user = await currentUser(req, res);
  res.set('Cache-Control', 'no-store');
  res.json({ user: user ? User.toPublic(user) : null });
};

exports.signup = async (req, res) => {
  const b = req.body || {};
  const name = str(b.name, 40).replace(/\s+/g, ' ');
  const address = email(b.email);
  if (!name) return bad(res, 'Add your name.');
  if (!isEmail(address)) return bad(res, 'Enter a valid email address.');
  const problem = passwordProblem(b.password);
  if (problem) return bad(res, problem);

  const first = (await User.estimatedDocumentCount()) === 0;
  let user;
  try {
    user = await User.create({ email: address, name, passwordHash: await hashPassword(b.password) });
  } catch (err) {
    if (err.code === 11000) return bad(res, 'There’s already an account with that email. Sign in instead.', 409);
    throw err;
  }
  if (first) {
    const { modifiedCount } = await Trip.claimUnowned(user);
    if (modifiedCount) console.log(`The first account (${address}) now owns the ${modifiedCount} trip(s) made before sign-in existed.`);
  }
  await signIn(req, res, user._id);
  res.status(201).json({ user: User.toPublic(user) });
};

exports.login = async (req, res) => {
  const b = req.body || {};
  const address = email(b.email);
  const user = address ? await User.findOne({ email: address }).lean() : null;
  const ok = await verifyPassword(String(b.password || ''), user && user.passwordHash);
  if (!user || !ok) return bad(res, 'That email and password don’t match an account.', 401);
  await signIn(req, res, user._id);
  res.json({ user: User.toPublic(user) });
};

exports.logout = async (req, res) => {
  await signOut(req, res);
  res.status(204).end();
};
