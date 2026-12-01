// Rate limits of SPEC §5, kept in memory (one server, EXAM scope).
import { rateLimit } from 'express-rate-limit';
import ApiError from '../lib/ApiError.js';

const MINUTE = 60 * 1000;
const READ_METHODS = ['GET', 'HEAD', 'OPTIONS'];

const failWith = (code, message) => (req, res, next) => next(new ApiError(429, code, message));

/** Every write: 30 requests per 15 minutes per IP. */
export const writeLimit = rateLimit({
  windowMs: 15 * MINUTE,
  limit: 30,
  skip: (req) => READ_METHODS.includes(req.method),
  handler: failWith('TOO_MANY_REQUESTS'),
});

/** New volunteers: 3 nicknames per IP per day; refused sign-ups do not count. */
export const nicknameLimit = rateLimit({
  windowMs: 24 * 60 * MINUTE,
  limit: 3,
  skipFailedRequests: true,
  handler: failWith('TOO_MANY_NICKNAMES', 'Three new nicknames a day from here, no more.'),
});

/** The nickname a login aims at, as the database compares it. */
export const loginTarget = (req) => {
  const nickname = req.body?.nickname;
  return `nickname:${typeof nickname === 'string' ? nickname.trim().toLowerCase() : ''}`;
};

/** Recovering a key: 5 failed logins per 15 minutes per IP; a successful one does not count. */
export const loginLimit = rateLimit({
  windowMs: 15 * MINUTE,
  limit: 5,
  skipSuccessfulRequests: true,
  handler: failWith('TOO_MANY_LOGINS', 'Too many tries. Wait a quarter of an hour, then try again.'),
});

/** And 10 failed logins per hour on one nickname, from any number of IPs. */
export const nicknameLoginLimit = rateLimit({
  windowMs: 60 * MINUTE,
  limit: 10,
  skipSuccessfulRequests: true,
  keyGenerator: loginTarget,
  handler: failWith('TOO_MANY_LOGINS', 'Too many tries on this nickname. Wait an hour, then try again.'),
});
