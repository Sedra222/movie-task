import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';

export const REQUEST_ID_HEADER = 'x-request-id';

// An incoming id ends up in logs and response headers, so accept only short,
// plain values (letters, digits, "_", "-", "."). Anything else is replaced.
const SAFE_REQUEST_ID = /^[\w.-]{1,128}$/;

/**
 * Returns the request's id, creating one if needed, and makes sure it is on
 * both the request headers and the response headers.
 *
 * The middleware calls this for every request. Exception filters call it too,
 * because some errors (e.g. a body that is too large) happen before the
 * middleware runs.
 */
export function ensureRequestId(req: Request, res: Response): string {
  const incoming = req.headers[REQUEST_ID_HEADER];
  const id =
    typeof incoming === 'string' && SAFE_REQUEST_ID.test(incoming)
      ? incoming
      : randomUUID();

  req.headers[REQUEST_ID_HEADER] = id;
  if (!res.headersSent) {
    res.setHeader(REQUEST_ID_HEADER, id);
  }
  return id;
}
