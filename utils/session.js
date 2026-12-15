'use strict';
const Session = require('../models/Session');
const User = require('../models/User');

const COOKIE = 'trip_session';
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/; // 32 random bytes, base64url

function readToken(req) {
  for (const part of String(req.headers.cookie || '').split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === COOKIE) {
      const token = part.slice(eq + 1).trim();
      return TOKEN_RE.test(token) ? token : '';
    }
  }
  return '';
}

// HttpOnly keeps the token away from page scripts. SameSite=Lax means other sites can't
// make requests that carry it, and Secure is set whenever the request came over HTTPS.
function cookieOptions(req) {
  return { httpOnly: true, sameSite: 'lax', secure: req.secure, path: '/' };
}

async function signIn(req, res, userId) {
  const token = await Session.start(userId);
  res.cookie(COOKIE, token, { ...cookieOptions(req), maxAge: Session.LIFETIME_MS });
}

async function signOut(req, res) {
  const token = readToken(req);
  if (token) await Session.end(token);
  res.clearCookie(COOKIE, cookieOptions(req));
}

// The signed-in user for this request, or null. A session past half its lifetime is
// renewed, so people who keep using the app stay signed in.
async function currentUser(req, res) {
  const token = readToken(req);
  if (!token) return null;
  const session = await Session.lookup(token);
  const user = session && (await User.findById(session.userId).lean());
  if (!user) {
    res.clearCookie(COOKIE, cookieOptions(req));
    return null;
  }
  if (session.expiresAt - Date.now() < Session.LIFETIME_MS / 2) {
    await Session.renew(token);
    res.cookie(COOKIE, token, { ...cookieOptions(req), maxAge: Session.LIFETIME_MS });
  }
  return user;
}

module.exports = { signIn, signOut, currentUser };
