import type { NextFunction, Request, Response } from 'express';
import { RequestIdMiddleware } from './request-id.middleware.js';

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function run(incoming?: string | string[]) {
  const req = {
    headers: incoming === undefined ? {} : { 'x-request-id': incoming },
  } as unknown as Request;
  const setHeader = vi.fn();
  const res = { headersSent: false, setHeader } as unknown as Response;
  const next = vi.fn() as NextFunction;

  new RequestIdMiddleware().use(req, res, next);

  return { req, setHeader, next };
}

describe('RequestIdMiddleware', () => {
  it('reuses a valid incoming x-request-id', () => {
    const { req, setHeader, next } = run('abc-123.retry_1');

    expect(req.headers['x-request-id']).toBe('abc-123.retry_1');
    expect(setHeader).toHaveBeenCalledWith('x-request-id', 'abc-123.retry_1');
    expect(next).toHaveBeenCalledOnce();
  });

  it('generates a UUID when the header is missing', () => {
    const { req, setHeader, next } = run();

    const id = req.headers['x-request-id'];
    expect(id).toMatch(UUID);
    expect(setHeader).toHaveBeenCalledWith('x-request-id', id);
    expect(next).toHaveBeenCalledOnce();
  });

  it.each([
    ['contains unsafe characters', 'abc\nInjected: yes'],
    ['is too long', 'a'.repeat(129)],
    ['is empty', ''],
    ['is sent more than once', ['a', 'b']],
  ])('replaces the incoming id when it %s', (_case, incoming) => {
    const { req } = run(incoming);

    expect(req.headers['x-request-id']).toMatch(UUID);
  });
});
