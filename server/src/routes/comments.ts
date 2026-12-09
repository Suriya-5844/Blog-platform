import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db.js';
import { authenticate, optionalAuth, roles } from '../middleware.js';
import { asyncRoute, numericIdParam, ok, validate } from '../utils.js';

const router = Router();
router.param('id', numericIdParam);
const commentSchema = z.object({ content: z.string().trim().min(1).max(5000) });
const reportSchema = z.object({ reason: z.string().trim().min(5).max(500) });

router.get('/posts/:id/comments', optionalAuth, asyncRoute(async (req, res) => {
  const [posts] = await pool.execute('SELECT id,author_id,status FROM posts WHERE id=?', [req.params.id]);
  const post = (posts as Array<{ id: number; author_id: number; status: string }>)[0];
  if (!post || (post.status !== 'published' && post.author_id !== req.user?.id && req.user?.role !== 'admin')) {
    return res.status(404).json({ success: false, error: 'Post not found' });
  }
  const [rows] = await pool.execute(
    `SELECT c.id,c.post_id,c.parent_id,c.content,c.created_at,c.updated_at,u.id AS user_id,u.username,u.avatar_url
     FROM comments c JOIN users u ON u.id=c.user_id
     WHERE c.post_id=? AND c.status='visible' ORDER BY c.created_at ASC`,
    [req.params.id]
  );
  return ok(res, rows);
}));

router.post('/posts/:id/comments', authenticate, validate(commentSchema), asyncRoute(async (req, res) => {
  const { content } = req.body as z.infer<typeof commentSchema>;
  const [posts] = await pool.execute('SELECT id FROM posts WHERE id=? AND status=?', [req.params.id, 'published']);
  if (!(posts as unknown[]).length) return res.status(404).json({ success: false, error: 'Post not found' });
  const [result] = await pool.execute('INSERT INTO comments (post_id,user_id,content) VALUES (?,?,?)', [req.params.id, req.user!.id, content]);
  return ok(res, { id: (result as { insertId: number }).insertId }, 201);
}));

router.post('/comments/:id/replies', authenticate, validate(commentSchema), asyncRoute(async (req, res) => {
  const { content } = req.body as z.infer<typeof commentSchema>;
  const [parents] = await pool.execute('SELECT id,post_id FROM comments WHERE id=? AND status=?', [req.params.id, 'visible']);
  const parent = (parents as Array<{ id: number; post_id: number }>)[0];
  if (!parent) return res.status(404).json({ success: false, error: 'Comment not found' });
  const [posts] = await pool.execute('SELECT id FROM posts WHERE id=? AND status=?', [parent.post_id, 'published']);
  if (!(posts as unknown[]).length) return res.status(404).json({ success: false, error: 'Post not found' });
  const [result] = await pool.execute(
    'INSERT INTO comments (post_id,user_id,parent_id,content) VALUES (?,?,?,?)',
    [parent.post_id, req.user!.id, parent.id, content]
  );
  return ok(res, { id: (result as { insertId: number }).insertId, parent_id: parent.id }, 201);
}));

router.put('/comments/:id', authenticate, validate(commentSchema), asyncRoute(async (req, res) => {
  const { content } = req.body as z.infer<typeof commentSchema>;
  const [result] = await pool.execute(
    'UPDATE comments SET content=? WHERE id=? AND user_id=? AND status=?',
    [content, req.params.id, req.user!.id, 'visible']
  );
  if (!(result as { affectedRows: number }).affectedRows) return res.status(404).json({ success: false, error: 'Comment not found or not permitted' });
  return ok(res, { message: 'Comment updated' });
}));

router.delete('/comments/:id', authenticate, asyncRoute(async (req, res) => {
  const sql = req.user!.role === 'admin'
    ? 'DELETE FROM comments WHERE id=?'
    : 'DELETE FROM comments WHERE id=? AND user_id=?';
  const params = req.user!.role === 'admin' ? [req.params.id] : [req.params.id, req.user!.id];
  const [result] = await pool.execute(sql, params);
  if (!(result as { affectedRows: number }).affectedRows) return res.status(404).json({ success: false, error: 'Comment not found or not permitted' });
  return ok(res, { message: 'Comment deleted' });
}));

router.post('/comments/:id/report', authenticate, validate(reportSchema), asyncRoute(async (req, res) => {
  const { reason } = req.body as z.infer<typeof reportSchema>;
  await pool.execute(
    'INSERT INTO comment_reports (comment_id,reporter_id,reason) VALUES (?,?,?) ON DUPLICATE KEY UPDATE reason=VALUES(reason),status=?',
    [req.params.id, req.user!.id, reason, 'pending']
  );
  return ok(res, { message: 'Report submitted for moderation' }, 201);
}));

router.get('/admin/comments', authenticate, roles('admin'), asyncRoute(async (req, res) => {
  const status = ['visible', 'hidden'].includes(String(req.query.status)) ? String(req.query.status) : null;
  const [rows] = await pool.execute(
    `SELECT c.*,u.username,p.title AS post_title,
      (SELECT COUNT(*) FROM comment_reports r WHERE r.comment_id=c.id AND r.status='pending') AS report_count
     FROM comments c JOIN users u ON u.id=c.user_id JOIN posts p ON p.id=c.post_id
     WHERE (? IS NULL OR c.status=?) ORDER BY c.created_at DESC LIMIT 200`,
    [status, status]
  );
  return ok(res, rows);
}));

router.put('/admin/comments/:id/moderate', authenticate, roles('admin'), asyncRoute(async (req, res) => {
  const body = z.object({ status: z.enum(['visible', 'hidden']) }).parse(req.body);
  const [result] = await pool.execute('UPDATE comments SET status=? WHERE id=?', [body.status, req.params.id]);
  if (!(result as { affectedRows: number }).affectedRows) return res.status(404).json({ success: false, error: 'Comment not found' });
  return ok(res, { message: 'Comment moderation updated' });
}));

router.get('/admin/reports', authenticate, roles('admin'), asyncRoute(async (_req, res) => {
  const [rows] = await pool.execute(
    `SELECT r.id,r.reason,r.status,r.created_at,c.id AS comment_id,c.content,u.username AS reporter
     FROM comment_reports r JOIN comments c ON c.id=r.comment_id JOIN users u ON u.id=r.reporter_id
     WHERE r.status='pending' ORDER BY r.created_at ASC`
  );
  return ok(res, rows);
}));

router.put('/admin/reports/:id', authenticate, roles('admin'), asyncRoute(async (req, res) => {
  const body = z.object({ status: z.enum(['reviewed', 'dismissed']) }).parse(req.body);
  const [result] = await pool.execute('UPDATE comment_reports SET status=? WHERE id=?', [body.status, req.params.id]);
  if (!(result as { affectedRows: number }).affectedRows) return res.status(404).json({ success: false, error: 'Report not found' });
  return ok(res, { message: 'Report updated' });
}));

export default router;
