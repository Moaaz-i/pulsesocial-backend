import type { Response } from 'express';
import { HTTP_STATUS, type HttpStatusCode } from '../constants';

export interface ApiResponsePayload<T> {
  success: boolean;
  message: string;
  data?: T;
  meta?: Record<string, unknown>;
}

export class ApiResponse {
  static send<T>(
    res: Response,
    statusCode: HttpStatusCode,
    message: string,
    data?: T,
    meta?: Record<string, unknown>
  ): Response {
    const payload: ApiResponsePayload<T> = {
      success: statusCode < 400,
      message,
    };

    if (data !== undefined) {
      payload.data = data;
    }

    if (meta !== undefined) {
      payload.meta = meta;
    }

    return res.status(statusCode).json(payload);
  }

  static ok<T>(
    res: Response,
    message: string,
    data?: T,
    meta?: Record<string, unknown>
  ): Response {
    return this.send(res, HTTP_STATUS.OK, message, data, meta);
  }

  static created<T>(
    res: Response,
    message: string,
    data?: T,
    meta?: Record<string, unknown>
  ): Response {
    return this.send(res, HTTP_STATUS.CREATED, message, data, meta);
  }
}
