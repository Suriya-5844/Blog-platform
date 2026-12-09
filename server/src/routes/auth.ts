import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomBytes, createHash } from 'node:crypto';
import { z } from 'zod';
import { pool } from '../db.js';
import { authenticate } from '../middleware.js';
import { config } from '../config.js';
import { asyncRoute, ok, validate } from '../utils.js';

const router = Router();
const passwordSchema = z.string().min(10).max(72).refine((value) => Buffer.byteLength(value, 'utf8') <= 72);
const registerSchema = z.object({
  username: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9_]+$/),
  email: z.string().trim().email().max(254),
  password: passwordSchema.regex(/[A-Za-z]/).regex(/[0-9]/)
});
const loginSchema = z.object({ email: z.string().trim().email(), password: z.string().min(1) });
const resetSchema = z.object({ token: z.string().min(32), password: passwordSchema.regex(/[A-Za-z]/).regex(/[0-9]/) });
const cookieOptions = { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' as const, maxAge: 7 * 24 * 60 * 60 * 1000, path: '/' };
const issueToken = (user: { id: number; role: string; email: string; username: string; token_version?: number }) =>
  jwt.sign(user, config.jwtSecret, { expiresIn: '7d' });

router.post('/register', validate(registerSchema), asyncRoute(async (req, res) => {
  const { username, email, password } = req.body as z.infer<typeof registerSchema>;
  const [existing] = await pool.execute('SELECT id FROM users WHERE email = ? OR username = ?', [email, username]);
  if ((existing as unknown[]).length) return res.status(409).json({ success: false, error: 'Email or username is already in use' });
  const hash = await bcrypt.hash(password, 12);
  const [result] = await pool.execute(
    'INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, ?)',
    [username, email, hash, 'reader']
  );
  const id = (result as { insertId: number }).insertId;
  const user = { id, role: 'reader', email, username, token_version: 0 };
  res.cookie('blogsphere_token', issueToken(user), cookieOptions);
  return ok(res, { user }, 201);
}));

router.post('/login', validate(loginSchema), asyncRoute(async (req, res) => {
  const { email, password } = req.body as z.infer<typeof loginSchema>;
  const [rows] = await pool.execute('SELECT id, username, email, password_hash, role, is_active, token_version FROM users WHERE email = ? LIMIT 1', [email]);
  const user = (rows as Array<{ id: number; username: string; email: string; password_hash: string; role: string; is_active: number; token_version: number }>)[0];
  if (!user || !user.is_active || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ success: false, error: 'Invalid email or password' });
  }
  const safeUser = { id: user.id, username: user.username, email: user.email, role: user.role, token_version: user.token_version };
  res.cookie('blogsphere_token', issueToken(safeUser), cookieOptions);
  return ok(res, { user: safeUser });
}));

router.post('/logout', (_req, res) => {
  res.clearCookie('blogsphere_token', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/' });
  return ok(res, { message: 'Logged out' });
});

router.get('/me', authenticate, asyncRoute(async (req, res) => {
  const [rows] = await pool.execute(
    'SELECT id, username, email, role, bio, avatar_url, created_at FROM users WHERE id = ? AND is_active = 1',
    [req.user!.id]
  );
  return ok(res, (rows as unknown[])[0] || null);
}));

router.post('/forgot-password', validate(z.object({ email: z.string().email() })), asyncRoute(async (req, res) => {
  const { email } = req.body as { email: string };
  const [rows] = await pool.execute('SELECT id FROM users WHERE email = ? AND is_active = 1', [email]);
  const user = (rows as Array<{ id: number }>)[0];
  if (user) {
    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');
    await pool.execute('DELETE FROM password_reset_tokens WHERE user_id = ?', [user.id]);
    await pool.execute(
      'INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 30 MINUTE))',
      [user.id, tokenHash]
    );
    const link = `${config.clientUrl}/reset-password?token=${rawToken}`;
    if (!process.env.SMTP_HOST || !process.env.SMTP_FROM) {
      console.warn('Password reset requested but SMTP_HOST/SMTP_FROM are not configured.');
    } else {
      const nodemailer = await import('nodemailer');
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: process.env.SMTP_SECURE === 'true',
        auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } : undefined,
        disableFileAccess: true,
        disableUrlAccess: true
      });
      await transporter.sendMail({ from: process.env.SMTP_FROM, to: email, subject: 'Reset your BlogSphere password', text: `This link expires in 30 minutes: ${link}` });
    }
  }
  return ok(res, { message: 'If that email is registered, password reset instructions will be sent.' });
}));

router.post('/reset-password', validate(resetSchema), asyncRoute(async (req, res) => {
  const { token, password } = req.body as z.infer<typeof resetSchema>;
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const [rows] = await pool.execute(
    'SELECT user_id FROM password_reset_tokens WHERE token_hash = ? AND expires_at > UTC_TIMESTAMP() LIMIT 1', [tokenHash]
  );
  const reset = (rows as Array<{ user_id: number }>)[0];
  if (!reset) return res.status(400).json({ success: false, error: 'Reset link is invalid or expired' });
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?', [await bcrypt.hash(password, 12), reset.user_id]);
    await connection.execute('DELETE FROM password_reset_tokens WHERE user_id = ?', [reset.user_id]);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
  return ok(res, { message: 'Password has been reset. Please sign in.' });
}));

export default router;
