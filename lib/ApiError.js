// An error the API expects and explains: the handler answers with its status and code.
// Anything else that is thrown becomes a 500 with no details.

const DEFAULT_MESSAGES = {
  400: 'The request is not valid.',
  401: 'A volunteer key is required.',
  403: 'You cannot do this yet.',
  404: 'Nothing here.',
  409: 'This conflicts with the current state.',
  429: 'Too many requests, please slow down.',
};

export default class ApiError extends Error {
  /**
   * @param {number} status HTTP status, 4xx
   * @param {string} code stable machine-readable code, e.g. 'MISSION_TAKEN'
   * @param {string} [message] human-readable message; a default one is used when missing
   */
  constructor(status, code, message) {
    super(message ?? DEFAULT_MESSAGES[status] ?? 'Something went wrong.');
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}
