import type { Request, Response, NextFunction } from 'express';
import { ZodError, type ZodSchema } from 'zod';

export const ok = (res: Response, data: unknown, status = 200) =>
  res.status(status).json({ success: true, data });

export function validate(schema: ZodSchema) {
  return (req: Request, res: Response, next: NextFunction) => {
    try { req.body = schema.parse(req.body); next(); }
    catch (error) {
      if (error instanceof ZodError) return res.status(400).json({ success: false, error: 'Validation failed', details: error.flatten() });
      next(error);
    }
  };
}

export const slugify = (text: string) => text.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 180);
export const asyncRoute = (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => { void fn(req, res, next).catch(next); };

export function numericIdParam(req: Request, res: Response, next: NextFunction, value: string) {
  const parsed = Number(value);
  if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(parsed)) {
    return res.status(400).json({ success: false, error: 'ID must be a positive integer' });
  }
  return next();
}
