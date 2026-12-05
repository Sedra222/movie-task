import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { ensureRequestId } from './request-id.js';

/**
 * Gives every request an id: the caller's `x-request-id` if it is safe,
 * otherwise a new UUID. The id is sent back in the `x-request-id` response
 * header and used in logs and error bodies, so one request can be traced.
 */
@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction): void {
    ensureRequestId(req, res);
    next();
  }
}
