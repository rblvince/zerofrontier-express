// How missions look from outside (SPEC §3 "Mission life"):
// drafts are hidden, and a taken mission past its due date counts as open again.

const PUBLIC_STATUSES = ['OPEN', 'TAKEN', 'IN_REVIEW', 'DONE'];

/**
 * @param {{ status: string, dueAt: Date | null }} mission
 * @param {Date} now
 * @returns {string} the status the board shows
 */
export function publicStatus({ status, dueAt }, now) {
  if (status === 'TAKEN' && dueAt && dueAt < now) return 'OPEN';
  return status;
}

/**
 * Prisma `where` for missions anyone can take, overdue ones included.
 * @param {Date} now
 */
export const openMissionWhere = (now) => ({
  OR: [{ status: 'OPEN' }, { status: 'TAKEN', dueAt: { lt: now } }],
});

/**
 * @param {Array<{ status: string, dueAt: Date | null }>} missions
 * @param {Date} now
 * @returns {Record<string, number>} counts by public status, drafts left out
 */
export function countByStatus(missions, now) {
  const zero = Object.fromEntries(PUBLIC_STATUSES.map((s) => [s, 0]));
  return missions
    .map((m) => publicStatus(m, now))
    .filter((status) => status !== 'DRAFT')
    .reduce((counts, status) => ({ ...counts, [status]: counts[status] + 1 }), zero);
}

/**
 * @param {Array<{ role: string, volunteer: { nickname: string } }>} doneMissions
 * @returns {Record<string, string[]>} nicknames by role, each once, both sorted
 */
export function groupCredits(doneMissions) {
  const roles = [...new Set(doneMissions.map((m) => m.role))].sort();
  return Object.fromEntries(roles.map((role) => {
    const names = doneMissions.filter((m) => m.role === role).map((m) => m.volunteer.nickname);
    return [role, [...new Set(names)].sort()];
  }));
}

/**
 * @param {Array<{ status: string, submittedAt: Date | null }>} missions
 * @returns {Date | null} when the oldest delivery still waiting for review was submitted
 */
export function oldestWaiting(missions) {
  const waiting = missions
    .filter((m) => m.status === 'IN_REVIEW' && m.submittedAt)
    .map((m) => m.submittedAt);
  if (waiting.length === 0) return null;
  return waiting.reduce((oldest, date) => (date < oldest ? date : oldest));
}
