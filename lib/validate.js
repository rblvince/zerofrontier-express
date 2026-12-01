// Validation of request bodies (SPEC §5). Each parser picks fields one by one,
// so protected fields (status, captainId, isPublished, trustLevel…) can never slip in.
import ApiError from './ApiError.js';
import {
  ROLES, SIZES, LICENSES, LANGUAGES, PITCH_MAX, MIN_MISSIONS,
  TITLE_MAX, TOOLS_MAX, NOTE_MAX, REVIEW_DECISIONS, PASSWORD_MIN, PASSWORD_MAX_BYTES, LOGIN_PASSWORD_MAX,
} from './constants.js';

const NICKNAME = /^[A-Za-z0-9_-]{2,24}$/;

const invalid = (field, rule) => new ApiError(400, 'INVALID_FIELD', `${field}: ${rule}.`);

/** A string with something in it once trimmed, and not longer than `max`. */
export const isStringValid = (value, max = Infinity) => (
  typeof value === 'string' && value.trim().length > 0 && value.trim().length <= max
);

function requiredString(value, field, max) {
  if (!isStringValid(value, max)) {
    throw invalid(field, max === Infinity ? 'required text' : `required text, at most ${max} characters`);
  }
  return value.trim();
}

function oneOf(value, list, field) {
  if (!list.includes(value)) throw invalid(field, `one of ${list.join(', ')}`);
  return value;
}

function httpsUrl(value, field) {
  const text = requiredString(value, field);
  let url;
  try {
    url = new URL(text);
  } catch {
    throw invalid(field, 'a valid https:// url');
  }
  if (url.protocol !== 'https:') throw invalid(field, 'a valid https:// url');
  return text;
}

const optional = (value, parse) => (value === undefined || value === null || value === '' ? null : parse(value));

/** @returns {{ nickname: string, nicknameKey: string }} */
export function parseNickname(raw) {
  const nickname = typeof raw === 'string' ? raw.trim() : '';
  if (!NICKNAME.test(nickname)) {
    throw new ApiError(400, 'INVALID_NICKNAME', 'A nickname is 2 to 24 letters, digits, - or _.');
  }
  return { nickname, nicknameKey: nickname.toLowerCase() };
}

/** The recovery password, kept exactly as typed (spaces count). @returns {string} */
export function parsePassword(raw) {
  const isValid = typeof raw === 'string'
    && raw.length >= PASSWORD_MIN
    && Buffer.byteLength(raw, 'utf8') <= PASSWORD_MAX_BYTES;
  if (!isValid) {
    throw new ApiError(400, 'INVALID_PASSWORD', `A password is ${PASSWORD_MIN} to ${PASSWORD_MAX_BYTES} characters (accented letters count as two).`);
  }
  return raw;
}

// One answer for every failed login, so nobody learns which nicknames exist or have a password.
export const invalidLogin = () => new ApiError(401, 'INVALID_LOGIN', 'This nickname and password do not match.');

/** POST /login: both fields as text; whether they match is the controller's business. */
export function parseLogin(body) {
  const { nickname, password } = body ?? {};
  if (typeof nickname !== 'string' || typeof password !== 'string') {
    throw invalid('nickname and password', 'required text');
  }
  if (password.length > LOGIN_PASSWORD_MAX) throw invalidLogin();
  return { nicknameKey: nickname.trim().toLowerCase(), password };
}

/** @returns {{ title: string, brief: string, role: string, size: 'S'|'M'|'L' }} */
export function parseMission(body) {
  const { title, brief, role, size } = body ?? {};
  return {
    title: requiredString(title, 'title', TITLE_MAX),
    brief: requiredString(brief, 'brief'),
    role: oneOf(role, ROLES, 'role'),
    size: oneOf(size, SIZES, 'size'),
  };
}

/** At least half of the missions must be S, so newcomers always find a way in. */
export const hasEnoughSmall = (sizes) => sizes.filter((size) => size === 'S').length * 2 >= sizes.length;

function parseMissions(list) {
  if (!Array.isArray(list)) throw invalid('missions', 'a list of missions');
  const missions = list.map(parseMission);
  if (missions.length < MIN_MISSIONS || !hasEnoughSmall(missions.map((m) => m.size))) {
    throw new ApiError(400, 'TOO_FEW_SMALL', `A project starts with at least ${MIN_MISSIONS} missions, half of them S.`);
  }
  return missions;
}

function parseCategoryId(value) {
  if (!Number.isInteger(value) || value < 1) throw invalid('categoryId', 'a positive integer');
  return value;
}

function parseDataRules(handlesPersonalData = false, dataPolicy = undefined) {
  if (typeof handlesPersonalData !== 'boolean') throw invalid('handlesPersonalData', 'true or false');
  if (!handlesPersonalData) return { handlesPersonalData, dataPolicy: null };
  if (!isStringValid(dataPolicy)) {
    throw new ApiError(400, 'DATA_POLICY_REQUIRED', 'A project that handles personal data needs a data policy.');
  }
  return { handlesPersonalData, dataPolicy: dataPolicy.trim() };
}

/** @returns {{ project: object, missions: object[] }} data ready for prisma.project.create */
export function parseProposal(body) {
  const {
    title, pitch, description, language = 'en', license, homeUrl, communityUrl, demoUrl,
    categoryId, handlesPersonalData, dataPolicy, missions,
  } = body ?? {};
  const project = {
    title: requiredString(title, 'title', TITLE_MAX),
    pitch: requiredString(pitch, 'pitch', PITCH_MAX),
    description: requiredString(description, 'description'),
    language: oneOf(language, LANGUAGES, 'language'),
    license: oneOf(license, LICENSES, 'license'),
    homeUrl: httpsUrl(homeUrl, 'homeUrl'),
    communityUrl: optional(communityUrl, (v) => httpsUrl(v, 'communityUrl')),
    demoUrl: optional(demoUrl, (v) => httpsUrl(v, 'demoUrl')),
    categoryId: parseCategoryId(categoryId),
    ...parseDataRules(handlesPersonalData, dataPolicy),
  };
  return { project, missions: parseMissions(missions) };
}

/** True when `url` is the project's home or a path under it: `…/repo-fork` is not `…/repo`. */
export function isInsideHome(url, homeUrl) {
  const home = homeUrl.replace(/\/+$/, '');
  return url === home || url.startsWith(`${home}/`);
}

/** @returns {{ deliveryUrl: string, toolsUsed: string }} */
export function parseDelivery(body, homeUrl) {
  const { deliveryUrl, toolsUsed, original } = body ?? {};
  const url = httpsUrl(deliveryUrl, 'deliveryUrl');
  if (!isInsideHome(url, homeUrl)) {
    throw new ApiError(400, 'OUTSIDE_HOME', "Deliver inside the project's home, so the work stays with the project.");
  }
  const tools = requiredString(toolsUsed, 'toolsUsed', TOOLS_MAX);
  if (original !== true) {
    throw new ApiError(400, 'ORIGINALITY_REQUIRED', 'Confirm that the work is yours to give under the licence.');
  }
  return { deliveryUrl: url, toolsUsed: tools };
}

/** @returns {{ decision: 'approve'|'reopen', note: string|null }} */
export function parseReview(body) {
  const { decision, note } = body ?? {};
  oneOf(decision, REVIEW_DECISIONS, 'decision');
  const hasNote = typeof note === 'string' && note.trim().length > 0;
  if (decision === 'reopen' && !hasNote) {
    throw new ApiError(400, 'NOTE_REQUIRED', 'Say what is missing, so the volunteer knows what to fix.');
  }
  return { decision, note: hasNote ? requiredString(note, 'note', NOTE_MAX) : null };
}

// What the captain may change, each with its own check. Anything else in the body is ignored.
const EDITABLE = {
  title: (v) => requiredString(v, 'title', TITLE_MAX),
  pitch: (v) => requiredString(v, 'pitch', PITCH_MAX),
  description: (v) => requiredString(v, 'description'),
  language: (v) => oneOf(v, LANGUAGES, 'language'),
  license: (v) => oneOf(v, LICENSES, 'license'),
  homeUrl: (v) => httpsUrl(v, 'homeUrl'),
  communityUrl: (v) => optional(v, (url) => httpsUrl(url, 'communityUrl')),
  demoUrl: (v) => optional(v, (url) => httpsUrl(url, 'demoUrl')),
  categoryId: parseCategoryId,
};

/**
 * A partial update: only the fields that were sent, each validated.
 * Personal-data rules are checked on the project as it will be after the edit.
 * @param {object} body
 * @param {{ handlesPersonalData: boolean, dataPolicy: string|null, demoUrl: string|null }} current
 * @returns {object} data ready for prisma.project.update
 */
export function parseProjectEdit(body, current) {
  const sent = body ?? {};
  const fields = Object.entries(EDITABLE)
    .filter(([field]) => sent[field] !== undefined)
    .map(([field, parse]) => [field, parse(sent[field])]);
  const edit = Object.fromEntries(fields);

  const touchesData = sent.handlesPersonalData !== undefined || sent.dataPolicy !== undefined;
  const dataRules = touchesData ? parseDataRules(
    sent.handlesPersonalData ?? current.handlesPersonalData,
    sent.dataPolicy !== undefined ? sent.dataPolicy : current.dataPolicy,
  ) : {};
  // A new demo has not been seen by the curator yet.
  const demoChanged = 'demoUrl' in edit && edit.demoUrl !== current.demoUrl;
  return { ...edit, ...dataRules, ...(demoChanged && { demoVerified: false }) };
}

const MODERATION_FLAGS = ['isPublished', 'isPinned', 'demoVerified'];

/** @returns {{ isPublished?: boolean, isPinned?: boolean, demoVerified?: boolean }} at least one */
export function parseModeration(body) {
  const sent = MODERATION_FLAGS.filter((flag) => body?.[flag] !== undefined);
  if (sent.length === 0) throw invalid(MODERATION_FLAGS.join(', '), 'send at least one');
  return Object.fromEntries(sent.map((flag) => {
    if (typeof body[flag] !== 'boolean') throw invalid(flag, 'true or false');
    return [flag, body[flag]];
  }));
}
