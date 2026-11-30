import express from 'express';
import prisma from '../lib/prismaClient.js';
import ApiError from '../lib/ApiError.js';
import { createKey, hashKey } from '../lib/keys.js';
import { parseNickname } from '../lib/validate.js';
import { nicknameLimit } from '../middlewares/rateLimits.js';

const router = express.Router();

const UNIQUE_VIOLATION = 'P2002';
const nicknameTaken = () => new ApiError(409, 'NICKNAME_TAKEN', 'This nickname is already taken.');

// store: a newcomer at trust level 0. The key is shown once; only its hash is kept.
router.post('/', nicknameLimit, async (req, res) => {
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
});

export default router;
