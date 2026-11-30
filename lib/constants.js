// Fixed lists and numbers from SPEC §2. Requests are validated against these.

export const ROLES = ['code', 'art', 'audio', 'writing', 'design', 'curation'];

// How long a volunteer has to deliver, by mission size.
export const DUE_HOURS = { S: 48, M: 7 * 24, L: 14 * 24 };

export const FOUNDER_TRUST_LEVEL = 3;

export const SIZES = ['S', 'M', 'L'];

export const LICENSES = ['MIT', 'APACHE_2', 'CC_BY_4', 'CC_BY_SA_4'];

// Project content is written in its author's language: ISO 639-1 codes we accept today.
export const LANGUAGES = ['en', 'it', 'es', 'fr', 'de', 'pt'];

export const PITCH_MAX = 160;

// A proposal needs at least this many missions, and at least half of them S.
export const MIN_MISSIONS = 3;
