const isProd = process.env.NODE_ENV === 'production';

// Centralized error handler — never leaks stack traces in production
const errorHandler = (err, req, res, next) => {
  let status = err.status || err.statusCode || 500;

  // Turn common, expected errors into clear 4xx replies instead of 500s
  if (err.name === 'CastError') { status = 400; err.message = 'Invalid id'; }
  else if (err.name === 'ValidationError') { status = 400; }
  else if (err.code === 11000) { status = 409; err.message = 'That record already exists'; }
  else if (err.name === 'MulterError') { status = 400; err.message = err.code === 'LIMIT_FILE_SIZE' ? 'Image must be 5 MB or smaller' : err.message; }
  else if (err.message === 'Not allowed by CORS') { status = 403; }
  else if (err.type === 'entity.parse.failed') { status = 400; err.message = 'Request body is not valid JSON'; }
  else if (err.type === 'entity.too.large') { status = 413; err.message = 'Request body is too large'; }
  else if (/Only JPEG, PNG, GIF, and WebP/.test(err.message || '')) { status = 400; }

  // Log full error server-side always
  console.error(`[ERROR] ${req.method} ${req.path} →`, err.message);

  // Only expose message details in development
  const message = isProd && status === 500
    ? 'An unexpected error occurred'
    : err.message || 'An unexpected error occurred';

  res.status(status).json({ message });
};

// Wrap async route handlers so thrown errors reach the error handler
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

// JSON 404 for unknown API routes (instead of Express's HTML page)
const notFound = (req, res) => res.status(404).json({ message: 'Not found' });

module.exports = { errorHandler, asyncHandler, notFound };
