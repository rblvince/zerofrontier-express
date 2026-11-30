// Who may review a delivery (SPEC §5, "Who can review"). Every role has a fallback,
// so a delivery never waits forever for a captain who vanished.
import { TRUSTED_LEVEL, REVIEW_FALLBACK_DAYS } from './constants.js';

const DAY = 24 * 60 * 60 * 1000;

/**
 * @param {object} args
 * @param {{ id: number, trustLevel: number, isCurator: boolean }} args.me the caller
 * @param {{ volunteerId: number, submittedAt: Date }} args.mission a mission in review
 * @param {number} args.captainId the project's captain
 * @param {number} args.approvedHere the caller's approved missions in this project
 * @param {Date} args.now
 * @returns {boolean}
 */
export function canReview({ me, mission, captainId, approvedHere, now }) {
  const isOwnMission = mission.volunteerId === me.id;
  const isCaptain = captainId === me.id;
  const waitedAWeek = now - mission.submittedAt > REVIEW_FALLBACK_DAYS * DAY;
  const trustedHere = me.trustLevel >= TRUSTED_LEVEL && approvedHere > 0;

  if (isOwnMission) return false; //                                   nobody reviews themselves
  if (isCaptain) return true; //                                       someone else's mission
  if (trustedHere && (waitedAWeek || mission.volunteerId === captainId)) return true;
  return me.isCurator; //                                              last fallback
}
