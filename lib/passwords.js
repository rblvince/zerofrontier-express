// The optional recovery password (SPEC §2): only its bcrypt hash is stored.
import bcrypt from 'bcrypt';
import { BCRYPT_COST } from './constants.js';

// Compared against when there is no hash, so a missing nickname takes as long as a wrong password.
// Made once at start-up: the first login pays no extra hash, and a failure stops the server loudly.
const dummyHash = await bcrypt.hash('zero-frontier-no-password', BCRYPT_COST);

/** @param {string} password @returns {Promise<string>} */
export const hashPassword = (password) => bcrypt.hash(password, BCRYPT_COST);

/**
 * @param {string} password
 * @param {string | null | undefined} hash
 * @returns {Promise<boolean>} false when there is no hash, after the same amount of work
 */
export async function checkPassword(password, hash) {
  const isMatch = await bcrypt.compare(password, hash ?? dummyHash);
  return Boolean(hash) && isMatch;
}
