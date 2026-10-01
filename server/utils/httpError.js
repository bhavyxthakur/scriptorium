/**
 * An error with an HTTP status whose message is safe to show to the client.
 *
 * Controllers throw these for expected failures (validation, not found, …);
 * the central error handler (middlewares/errorHandler.js) turns them into
 * `{ message }` JSON responses. Any other error becomes a generic 500.
 */
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

export const badRequest = (message) => new HttpError(400, message);
export const notFound = (message = "Not found") => new HttpError(404, message);
