import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db.js';
import { authenticate, roles } from '../middleware.js';
import { asyncRoute, numericIdParam, ok, slugify, validate } from '../utils.js';

const router = Router();
router.param('id', numericIdParam);
const categorySchema = z.object({ name: z.string().trim().min(2).max(80), description: z.string().max(300).default('') });
router.get('/', asyncRoute(async (_req, res) => {
  const [rows] = await pool.execute(
    `SELECT c.id,c.name,c.slug,c.description,COUNT(p.id) AS post_count
     FROM categories c LEFT JOIN posts p ON p.category_id=c.id AND p.status='published'
     GROUP BY c.id ORDER BY c.name`
  );
  return ok(res, rows);
}));
router.post('/', authenticate, roles('admin'), validate(categorySchema), asyncRoute(async (req, res) => {
  const data = req.body as z.infer<typeof categorySchema>;
  const [result] = await pool.execute('INSERT INTO categories (name,slug,description) VALUES (?,?,?)', [data.name, slugify(data.name), data.description]);
  return ok(res, { id: (result as { insertId: number }).insertId }, 201);
}));
router.put('/:id', authenticate, roles('admin'), validate(categorySchema), asyncRoute(async (req, res) => {
  const data = req.body as z.infer<typeof categorySchema>;
  const [result] = await pool.execute('UPDATE categories SET name=?,slug=?,description=? WHERE id=?', [data.name, slugify(data.name), data.description, req.params.id]);
  if (!(result as { affectedRows: number }).affectedRows) return res.status(404).json({ success: false, error: 'Category not found' });
  return ok(res, { message: 'Category updated' });
}));
router.delete('/:id', authenticate, roles('admin'), asyncRoute(async (req, res) => {
  const [result] = await pool.execute('DELETE FROM categories WHERE id=?', [req.params.id]);
  if (!(result as { affectedRows: number }).affectedRows) return res.status(404).json({ success: false, error: 'Category not found' });
  return ok(res, { message: 'Category deleted' });
}));
export default router;
