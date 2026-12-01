// Key recovery (SPEC §2, f12): nickname + password → a new key, the old one stops working.
import prisma from '../lib/prismaClient.js';
import { createKey, hashKey } from '../lib/keys.js';
import { checkPassword } from '../lib/passwords.js';
import { parseLogin, invalidLogin } from '../lib/validate.js';

/** POST /login */
export async function login(req, res) {
  const { nicknameKey, password } = parseLogin(req.body);
  const volunteer = await prisma.volunteer.findUnique({
    where: { nicknameKey },
    select: { id: true, passwordHash: true },
  });
  if (!(await checkPassword(password, volunteer?.passwordHash))) throw invalidLogin();

  const key = createKey();
  await prisma.volunteer.update({ where: { id: volunteer.id }, data: { keyHash: hashKey(key) } });
  res.json({ key });
}
