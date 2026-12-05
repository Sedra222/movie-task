import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import type { Observable } from 'rxjs';
import { REQUEST_ID_HEADER } from '../middleware/request-id.js';

/**
 * Logs one line per request: method, url, final status, duration and request id.
 *
 * It waits for the response's "finish" event instead of the handler's
 * result, so the logged status is the real one, including errors that an
 * exception filter turned into a response.
 * Requests rejected by a guard never reach interceptors and are not logged here.
 */
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const startedAt = performance.now();

    res.once('finish', () => {
      const durationMs = Math.round(performance.now() - startedAt);
      const requestId = String(req.headers[REQUEST_ID_HEADER] ?? '-');
      this.logger.log(
        `${req.method} ${req.originalUrl} ${res.statusCode} ${durationMs}ms requestId=${requestId}`,
      );
    });

    return next.handle();
  }
}
