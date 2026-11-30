// Who is calling: the volunteer whose key hash matches the X-Volunteer-Key header.
import prisma from '../lib/prismaClient.js';
import ApiError from '../lib/ApiError.js';
import { hashKey } from '../lib/keys.js';

const HEADER = 'x-volunteer-key';
const SELECT = { id: true, nickname: true, trustLevel: true, isCurator: true };

const findByKey = (key) => prisma.volunteer.findFirst({ where: { keyHash: hashKey(key) }, select: SELECT });

/** For writes: 401 KEY_REQUIRED without a key, 403 INVALID_KEY with a wrong one. */
export async function requireVolunteer(req, res, next) {
  const key = req.get(HEADER);
  if (!key) throw new ApiError(401, 'KEY_REQUIRED');
  const volunteer = await findByKey(key);
  if (!volunteer) throw new ApiError(403, 'INVALID_KEY', 'This volunteer key is not valid.');
  req.volunteer = volunteer;
  next();
}

/** For reads that show more to the right person: a missing or wrong key just means anonymous. */
export async function identifyVolunteer(req, res, next) {
  const key = req.get(HEADER);
  req.volunteer = key ? await findByKey(key) : null;
  next();
}

/** After requireVolunteer: only a curator goes on. */
export function requireCurator(req, res, next) {
  if (!req.volunteer.isCurator) throw new ApiError(403, 'NOT_ALLOWED', 'Only a curator can do this.');
  next();
}
