import ApiError from './ApiError.js';

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;
const POSITIVE_INTEGER = /^[1-9]\d*$/;

/**
 * @param {string} raw route param
 * @returns {number} a positive integer id
 */
export function parseId(raw) {
  if (!POSITIVE_INTEGER.test(raw)) throw new ApiError(400, 'INVALID_ID', 'The id must be a positive integer.');
  return Number(raw);
}

const positiveOr = (raw, fallback) => {
  if (raw === undefined) return fallback;
  if (!POSITIVE_INTEGER.test(raw)) {
    throw new ApiError(400, 'INVALID_PAGE', 'page and limit must be positive integers.');
  }
  return Number(raw);
};

/**
 * @param {{ page?: string, limit?: string }} query
 * @returns {{ page: number, limit: number, skip: number }} limit capped at 50
 */
export function parsePage({ page, limit }) {
  const pageNumber = positiveOr(page, 1);
  const size = Math.min(positiveOr(limit, DEFAULT_LIMIT), MAX_LIMIT);
  return { page: pageNumber, limit: size, skip: (pageNumber - 1) * size };
}
