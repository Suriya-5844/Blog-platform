import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { ZodError } from 'zod';
import { config } from './config.js';
import { pool } from './db.js';

export type Role = 'admin' | 'author' | 'reader';
export interface AuthUser { id: number; role: Role; email: string; username: string; token_version?: number }
declare global {
  namespace Express { interface Request { user?: AuthUser } }
}

export async function authenticate(req: Request, res: Response, next: NextFunction) {
  const token = req.cookies?.blogsphere_token || req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ success: false, error: 'Authentication required' });
  let claims: AuthUser;
  try {
    claims = jwt.verify(token, config.jwtSecret) as AuthUser;
  } catch {
    return res.status(401).json({ success: false, error: 'Session expired or invalid' });
  }
  try {
    const [rows] = await pool.execute('SELECT id,role,email,username,is_active,token_version FROM users WHERE id=? LIMIT 1', [claims.id]);
    const user = (rows as Array<AuthUser & { is_active: number; token_version: number }>)[0];
    if (!user || !user.is_active) return res.status(401).json({ success: false, error: 'Account is unavailable' });
    if ((claims.token_version || 0) !== user.token_version) return res.status(401).json({ success: false, error: 'Session expired or invalid' });
    req.user = { id: user.id, role: user.role, email: user.email, username: user.username, token_version: user.token_version };
    return next();
  } catch (error) { return next(error); }
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const token = req.cookies?.blogsphere_token;
  if (token) {
    try {
      const claims = jwt.verify(token, config.jwtSecret) as AuthUser;
      const [rows] = await pool.execute('SELECT id,role,email,username,is_active,token_version FROM users WHERE id=? LIMIT 1', [claims.id]);
      const user = (rows as Array<AuthUser & { is_active: number; token_version: number }>)[0];
      if (user?.is_active && (claims.token_version || 0) === user.token_version) {
        req.user = { id: user.id, role: user.role, email: user.email, username: user.username, token_version: user.token_version };
      }
    } catch (error) {
      if (!(error instanceof jwt.JsonWebTokenError)) return next(error);
    }
  }
  return next();
}

export function roles(...allowed: Role[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user || !allowed.includes(req.user.role)) return res.status(403).json({ success: false, error: 'Insufficient permissions' });
    next();
  };
}

export function errorHandler(error: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (error instanceof ZodError) {
    return res.status(400).json({ success: false, error: 'Validation failed', details: error.flatten() });
  }
  const code = (error as { code?: string }).code;
  const status = (error as { status?: number; statusCode?: number }).status || (error as { statusCode?: number }).statusCode
    || (code === 'LIMIT_FILE_SIZE' ? 413 : (error as Error).name === 'MulterError' ? 400 : code === 'ER_DUP_ENTRY' ? 409 : code === 'ER_NO_REFERENCED_ROW_2' ? 400 : 500);
  const message = status >= 500 ? 'An unexpected server error occurred' : (error as Error).message;
  if (status >= 500) console.error(error);
  return res.status(status).json({ success: false, error: message });
}
