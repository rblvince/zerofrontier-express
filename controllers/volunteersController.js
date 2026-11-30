// Volunteers sign up with a nickname only (SPEC §5): no email, no password, a key shown once.
import prisma from '../lib/prismaClient.js';
import ApiError from '../lib/ApiError.js';
import { createKey, hashKey } from '../lib/keys.js';
import { parseNickname } from '../lib/validate.js';

const UNIQUE_VIOLATION = 'P2002';
const nicknameTaken = () => new ApiError(409, 'NICKNAME_TAKEN', 'This nickname is already taken.');

/** POST /volunteers: a newcomer at trust level 0. Only the key's hash is kept. */
export async function store(req, res) {
  const { nickname, nicknameKey } = parseNickname(req.body?.nickname);
  if (await prisma.volunteer.findUnique({ where: { nicknameKey } })) throw nicknameTaken();

  const key = createKey();
  try {
    const volunteer = await prisma.volunteer.create({
      data: { nickname, nicknameKey, keyHash: hashKey(key) },
      select: { id: true, nickname: true, trustLevel: true, createdAt: true },
    });
    res.status(201).json({ ...volunteer, key });
  } catch (err) {
    // Two sign-ups with the same nickname at the same instant: the database decides.
    if (err.code === UNIQUE_VIOLATION) throw nicknameTaken();
    throw err;
  }
}
