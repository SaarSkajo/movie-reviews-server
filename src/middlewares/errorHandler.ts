import type { NextFunction, Request, Response } from 'express';

const readProperty = (error: unknown, name: 'status' | 'type'): unknown =>
  typeof error === 'object' && error !== null ? (error as Record<string, unknown>)[name] : null;

// Handles errors that no controller caught, such as a body that express.json() can't parse.
// Express recognises an error handler by its 4 parameters. A1.11 moves the controllers' error handling here too.
export const errorHandler = (
  error: unknown,
  _req: Request,
  res: Response,
  next: NextFunction,
): void => {
  if (res.headersSent) {
    next(error); // too late for our own response, so Express closes the connection
    return;
  }
  if (readProperty(error, 'type') === 'entity.parse.failed') {
    res.status(400).json({ message: 'Malformed JSON' });
    return;
  }
  // Other mistakes by the client that Express detects, such as a body that is too large (413).
  const status = readProperty(error, 'status');
  if (typeof status === 'number' && status >= 400 && status < 500) {
    res.status(status).json({ message: 'Invalid request' });
    return;
  }
  // Only the stack: the error object itself can carry the request body, and with it a password.
  console.error('Unexpected error', error instanceof Error ? error.stack : 'not an Error object');
  res.status(500).json({ message: 'Internal server error' });
};
