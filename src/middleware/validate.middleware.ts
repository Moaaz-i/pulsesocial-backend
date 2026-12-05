import type { NextFunction, Request, Response } from 'express';
import { type AnyZodObject, ZodError } from 'zod';
import { HTTP_STATUS, MESSAGES } from '../constants';
import { ApiError } from '../utils';

export function validate(schema: AnyZodObject) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = await schema.parseAsync({
        body: req.body,
        query: req.query,
        params: req.params,
      });

      if (parsed.body !== undefined) req.body = parsed.body;
      if (parsed.query !== undefined) req.query = parsed.query;
      if (parsed.params !== undefined) req.params = parsed.params;

      next();
    } catch (error) {
      if (error instanceof ZodError) {
        const formattedErrors = error.errors.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        }));
        next(
          new ApiError(
            HTTP_STATUS.UNPROCESSABLE_ENTITY,
            MESSAGES.COMMON.VALIDATION_ERROR,
            formattedErrors
          )
        );
        return;
      }
      next(error);
    }
  };
}
