import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db.js';
import { authenticate, roles } from '../middleware.js';
import { asyncRoute, numericIdParam, ok } from '../utils.js';

const router = Router();
router.param('id', numericIdParam);
router.use(authenticate, roles('admin'));

router.get('/dashboard', asyncRoute(async (_req, res) => {
  const [rows] = await pool.execute(
    `SELECT
      (SELECT COUNT(*) FROM users WHERE is_active=1) AS total_users,
      (SELECT COUNT(*) FROM posts) AS total_posts,
      (SELECT COUNT(*) FROM posts WHERE status='published') AS published_posts,
      (SELECT COUNT(*) FROM posts WHERE status='draft') AS draft_posts,
      (SELECT COUNT(*) FROM comments) AS total_comments,
      (SELECT COUNT(*) FROM comment_reports WHERE status='pending') AS pending_reports`
  );
  return ok(res, (rows as unknown[])[0]);
}));

router.get('/users', asyncRoute(async (_req, res) => {
  const [rows] = await pool.execute(
    `SELECT u.id,u.username,u.email,u.role,u.is_active,u.created_at,COUNT(DISTINCT p.id) AS post_count
     FROM users u LEFT JOIN posts p ON p.author_id=u.id GROUP BY u.id ORDER BY u.created_at DESC LIMIT 300`
  );
  return ok(res, rows);
}));

router.put('/users/:id', asyncRoute(async (req, res) => {
  const body = z.object({ role: z.enum(['admin', 'author', 'reader']).optional(), is_active: z.boolean().optional() })
    .refine((value) => Object.keys(value).length > 0).parse(req.body);
  if (Number(req.params.id) === req.user!.id && body.is_active === false) {
    return res.status(400).json({ success: false, error: 'You cannot deactivate your own account' });
  }
  const [result] = await pool.execute(
    'UPDATE users SET role=COALESCE(?,role),is_active=COALESCE(?,is_active) WHERE id=?',
    [body.role ?? null, body.is_active === undefined ? null : Number(body.is_active), req.params.id]
  );
  if (!(result as { affectedRows: number }).affectedRows) return res.status(404).json({ success: false, error: 'User not found' });
  return ok(res, { message: 'User updated' });
}));

router.delete('/users/:id', asyncRoute(async (req, res) => {
  if (Number(req.params.id) === req.user!.id) return res.status(400).json({ success: false, error: 'You cannot delete your own account' });
  const [result] = await pool.execute('UPDATE users SET is_active=0 WHERE id=?', [req.params.id]);
  if (!(result as { affectedRows: number }).affectedRows) return res.status(404).json({ success: false, error: 'User not found' });
  return ok(res, { message: 'User deactivated' });
}));

router.get('/posts', asyncRoute(async (_req, res) => {
  const [rows] = await pool.execute(
    `SELECT p.id,p.title,p.slug,p.status,p.created_at,p.updated_at,u.username AS author,c.name AS category
     FROM posts p JOIN users u ON u.id=p.author_id LEFT JOIN categories c ON c.id=p.category_id
     ORDER BY p.updated_at DESC LIMIT 300`
  );
  return ok(res, rows);
}));

router.get('/activity', asyncRoute(async (_req, res) => {
  const [rows] = await pool.execute(
    `SELECT 'post' AS type,p.id,p.title AS description,p.created_at,u.username
     FROM posts p JOIN users u ON u.id=p.author_id
     UNION ALL SELECT 'comment',c.id,LEFT(c.content,180),c.created_at,u.username
     FROM comments c JOIN users u ON u.id=c.user_id
     ORDER BY created_at DESC LIMIT 50`
  );
  return ok(res, rows);
}));

export default router;
