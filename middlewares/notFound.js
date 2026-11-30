// Three parameters: a normal middleware. It runs only when no route has answered.
function notFound(req, res, next) {
  res.status(404).json({ code: 'NOT_FOUND', message: `Nothing at ${req.method} ${req.path}.` });
}

export default notFound;
