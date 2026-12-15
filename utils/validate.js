'use strict';

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isId(id) { return typeof id === 'string' && ID_RE.test(id); }
function str(v, max) { return String(v == null ? '' : v).trim().slice(0, max); }

// Emails are stored lowercased so "Asha@Mail.com" and "asha@mail.com" are the same person.
function email(v) { return str(v, 254).toLowerCase(); }
function isEmail(v) { return typeof v === 'string' && v.length <= 254 && EMAIL_RE.test(v); }

module.exports = { isId, str, email, isEmail };
