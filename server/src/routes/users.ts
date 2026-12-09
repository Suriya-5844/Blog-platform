import { Router } from 'express';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { pool } from '../db.js';
import { config } from '../config.js';
import { authenticate } from '../middleware.js';
import { asyncRoute, numericIdParam, ok, validate } from '../utils.js';

const router = Router();
router.param('id', numericIdParam);
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });
const profileSchema = z.object({ username: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9_]+$/).optional(), bio: z.string().max(500).optional(), avatar_url: z.string().max(500).nullable().optional() });

router.get('/:id', asyncRoute(async (req, res) => {
  const [users] = await pool.execute(
    `SELECT id,username,bio,avatar_url,created_at FROM users WHERE id=? AND is_active=1`, [req.params.id]
  );
  const user = (users as Array<Record<string, unknown>>)[0];
  if (!user) return res.status(404).json({ success: false, error: 'User not found' });
  const [posts] = await pool.execute(
    `SELECT p.id,p.title,p.slug,p.description,p.cover_image,p.published_at,c.name AS category
     FROM posts p LEFT JOIN categories c ON c.id=p.category_id
     WHERE p.author_id=? AND p.status='published' ORDER BY p.published_at DESC`, [req.params.id]
  );
  return ok(res, { ...user, posts, total_articles: (posts as unknown[]).length });
}));

router.put('/profile', authenticate, validate(profileSchema), asyncRoute(async (req, res) => {
  const data = req.body as z.infer<typeof profileSchema>;
  const [result] = await pool.execute(
    `UPDATE users SET username=COALESCE(?,username),bio=COALESCE(?,bio),avatar_url=COALESCE(?,avatar_url) WHERE id=?`,
    [data.username ?? null, data.bio ?? null, data.avatar_url === undefined ? null : data.avatar_url, req.user!.id]
  );
  if (!(result as { affectedRows: number }).affectedRows) return res.status(404).json({ success: false, error: 'User not found' });
  return ok(res, { message: 'Profile updated' });
}));

router.post('/upload', authenticate, upload.single('image'), asyncRoute(async (req, res) => {
  const file = req.file;
  if (!file) return res.status(400).json({ success: false, error: 'Select an image to upload' });
  const bytes = file.buffer;
  let extension: string | null = null;
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) extension = '.png';
  else if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) extension = '.jpg';
  else if (bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') extension = '.webp';
  if (!extension) return res.status(400).json({ success: false, error: 'Only valid JPEG, PNG, or WebP images are allowed' });
  const filename = `${randomUUID()}${extension}`;
  await writeFile(path.join(config.uploadDir, filename), bytes, { flag: 'wx' });
  return ok(res, { url: `/uploads/${filename}` }, 201);
}));

export default router;
