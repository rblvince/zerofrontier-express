// Validation of request bodies (SPEC §5). Each parser picks fields one by one,
// so protected fields (status, captainId, isPublished, trustLevel…) can never slip in.
import ApiError from './ApiError.js';
import {
  ROLES, SIZES, LICENSES, LANGUAGES, PITCH_MAX, MIN_MISSIONS,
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

/** @returns {{ title: string, brief: string, role: string, size: 'S'|'M'|'L' }} */
export function parseMission(body) {
  const { title, brief, role, size } = body ?? {};
  return {
    title: requiredString(title, 'title', 120),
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
    title: requiredString(title, 'title', 120),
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
