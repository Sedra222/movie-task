import { STATUS_CODES } from 'node:http';
import type { ArgumentsHost } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ensureRequestId } from '../middleware/request-id.js';

/** The one error body every failed request gets (PLAN §6). */
export interface ErrorResponseBody {
  statusCode: number;
  /** Standard HTTP reason phrase, e.g. "Not Found". */
  error: string;
  /** Stable machine-readable code, e.g. "TICKET_ALREADY_USED". */
  code: string;
  /** Human-readable text; a list for validation errors. */
  message: string | string[];
  path: string;
  timestamp: string;
  requestId: string;
}

export interface ErrorDetails {
  statusCode: number;
  code: string;
  message: string | string[];
}

/** "Not Found" for 404, "Unprocessable Entity" for 422, ... */
export function reasonPhrase(statusCode: number): string {
  return STATUS_CODES[statusCode] ?? 'Error';
}

/** Writes the uniform error body. Shared by all exception filters. */
export function sendErrorResponse(
  host: ArgumentsHost,
  details: ErrorDetails,
): void {
  const http = host.switchToHttp();
  const req = http.getRequest<Request>();
  const res = http.getResponse<Response>();

  const body: ErrorResponseBody = {
    statusCode: details.statusCode,
    error: reasonPhrase(details.statusCode),
    code: details.code,
    message: details.message,
    path: req.originalUrl ?? req.url,
    timestamp: new Date().toISOString(),
    requestId: ensureRequestId(req, res),
  };

  res.status(details.statusCode).json(body);
}
