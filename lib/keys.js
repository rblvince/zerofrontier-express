import { createHash, randomBytes } from 'node:crypto';

const KEY_BYTES = 32;

/** A random volunteer key, shown once and never stored. @returns {string} */
export const createKey = () => randomBytes(KEY_BYTES).toString('base64url');

/** What the database keeps instead of the key. @param {string} key @returns {string} */
export const hashKey = (key) => createHash('sha256').update(key).digest('hex');
