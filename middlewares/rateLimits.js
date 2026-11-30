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
