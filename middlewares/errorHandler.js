import ApiError from '../lib/ApiError.js';

const BAD_JSON = 'entity.parse.failed';

// Four parameters: this is how Express knows it handles errors.
// Express 5 also sends here the errors thrown inside async routes.
function errorHandler(err, req, res, next) {
  if (err instanceof ApiError) {
    return res.status(err.status).json({ code: err.code, message: err.message });
  }
  if (err.type === BAD_JSON) {
    return res.status(400).json({ code: 'INVALID_JSON', message: 'The request body is not valid JSON.' });
  }
  // Unexpected: log the details on the server, never send them to the client.
  console.error(err);
  return res.status(500).json({ code: 'INTERNAL_ERROR', message: 'Something went wrong on our side.' });
}

export default errorHandler;
