// Trust levels of SPEC §2: what a volunteer may take and how many missions at once.

const TIERS = {
  0: { sizes: ['S'], maxActive: 1 },
  1: { sizes: ['S', 'M'], maxActive: 2 },
  2: { sizes: ['S', 'M', 'L'], maxActive: 2 },
  3: { sizes: ['S', 'M', 'L'], maxActive: 3 },
};

// An unknown level never grants more than a newcomer has.
const tierOf = (level) => TIERS[level] ?? TIERS[0];

/**
 * @param {number} level volunteer trust level
 * @param {'S'|'M'|'L'} size mission size
 * @returns {boolean}
 */
export const canTake = (level, size) => tierOf(level).sizes.includes(size);

/**
 * @param {number} level volunteer trust level
 * @returns {number} how many TAKEN, not overdue missions the volunteer may hold
 */
export const maxActive = (level) => tierOf(level).maxActive;
