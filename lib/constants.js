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

export const TITLE_MAX = 120;
export const TOOLS_MAX = 200;
export const NOTE_MAX = 280;

export const REVIEW_DECISIONS = ['approve', 'reopen'];

// A volunteer must be at least this level to captain a project handed over by the curator.
export const TRUSTED_LEVEL = 2;

// After this many days in review, a delivery no longer waits for its captain (SPEC §5, "Who can review").
export const REVIEW_FALLBACK_DAYS = 7;

// f12 recovery password: bcrypt reads at most 72 bytes, so longer passwords are refused, never cut.
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX_BYTES = 72;
export const BCRYPT_COST = 12;
// A login password longer than this cannot match (bcrypt reads 72 bytes): refused before any hashing.
export const LOGIN_PASSWORD_MAX = 256;
