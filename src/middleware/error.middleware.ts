import type { NextFunction, Request, Response } from 'express';
import { env } from '../config';
import { HTTP_STATUS, MESSAGES } from '../constants';
import { ApiError } from '../utils';

export function notFoundHandler(_req: Request, _res: Response, next: NextFunction): void {
  next(new ApiError(HTTP_STATUS.NOT_FOUND, MESSAGES.COMMON.ROUTE_NOT_FOUND));
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): Response {
  let statusCode: number = HTTP_STATUS.INTERNAL_SERVER_ERROR;
  let message: string = MESSAGES.COMMON.INTERNAL_ERROR;
  let errors: unknown;

  if (err instanceof ApiError) {
    statusCode = err.statusCode;
    message = err.message;
    errors = err.errors;
  } else if (err instanceof Error) {
    message = err.message || message;

    // Mongoose duplicate key error
    const mongoErr = err as Error & { code?: number; keyValue?: Record<string, unknown> };
    if (mongoErr.code === 11000 && mongoErr.keyValue) {
      statusCode = HTTP_STATUS.CONFLICT;
      const field = Object.keys(mongoErr.keyValue)[0];
      message = `${field} already exists`;
    } else if (err.name === 'CastError') {
      statusCode = HTTP_STATUS.BAD_REQUEST;
      message = 'Invalid identifier format';
    } else if (err.name === 'ValidationError') {
      statusCode = HTTP_STATUS.BAD_REQUEST;
    }
  }

  if (env.NODE_ENV === 'development' && statusCode >= 500) {
    console.error('❌ Error:', err);
  }

  return res.status(statusCode).json({
    success: false,
    message,
    ...(errors !== undefined ? { errors } : {}),
    ...(env.NODE_ENV === 'development' && err instanceof Error ? { stack: err.stack } : {}),
  });
}
