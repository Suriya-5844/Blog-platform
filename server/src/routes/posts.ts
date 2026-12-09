import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db.js';
import { authenticate, optionalAuth, roles } from '../middleware.js';
import { asyncRoute, numericIdParam, ok, slugify, validate } from '../utils.js';

const router = Router();
router.param('id', numericIdParam);
const postSchema = z.object({
  title: z.string().trim().min(3).max(180),
  description: z.string().trim().max(500).default(''),
  content: z.string().min(1).max(200000),
  cover_image: z.string().max(500).nullable().optional(),
  category_id: z.number().int().positive().nullable().optional(),
  status: z.enum(['draft', 'published', 'archived']).default('draft'),
  tags: z.array(z.string().trim().min(1).max(40)).max(10).default([])
});

router.get('/', optionalAuth, asyncRoute(async (req, res) => {
  const parsedPage = Number(req.query.page);
  const parsedLimit = Number(req.query.limit);
  const page = Number.isSafeInteger(parsedPage) && parsedPage > 0 ? Math.min(parsedPage, 1000000) : 1;
  const limit = Number.isSafeInteger(parsedLimit) && parsedLimit > 0 ? Math.min(parsedLimit, 24) : 9;
  const offset = (page - 1) * limit;
  const search = String(req.query.search || '').trim().slice(0, 100);
  const parsedCategory = Number(req.query.category);
  const category = Number.isSafeInteger(parsedCategory) && parsedCategory > 0 ? parsedCategory : null;
  const tag = String(req.query.tag || '').trim().slice(0, 40);
  const sort = req.query.sort === 'popular' ? 'p.view_count DESC, p.published_at DESC' : 'p.published_at DESC';
  const where = ['p.status = ?'];
  const params: (string | number | null)[] = ['published'];
  if (search) {
    where.push('(p.title LIKE ? OR p.description LIKE ? OR p.content LIKE ? OR u.username LIKE ?)');
    const needle = `%${search}%`;
    params.push(needle, needle, needle, needle);
  }
  if (category) { where.push('p.category_id = ?'); params.push(category); }
  if (tag) { where.push('EXISTS (SELECT 1 FROM post_tags pt JOIN tags t ON t.id = pt.tag_id WHERE pt.post_id = p.id AND t.name = ?)'); params.push(tag); }
  const filter = where.join(' AND ');
  const [rows] = await pool.execute(
    `SELECT p.id, p.title, p.slug, p.description, p.cover_image, p.status, p.published_at, p.created_at, p.view_count,
      u.id AS author_id, u.username AS author_name, u.avatar_url AS author_avatar,
      c.name AS category, c.slug AS category_slug,
      (SELECT COUNT(*) FROM comments cm WHERE cm.post_id = p.id AND cm.status = 'visible') AS comment_count,
      (SELECT GROUP_CONCAT(t.name ORDER BY t.name SEPARATOR ',') FROM post_tags pt JOIN tags t ON t.id=pt.tag_id WHERE pt.post_id=p.id) AS tags,
      CEIL(CHAR_LENGTH(p.content)/1100) AS reading_minutes
     FROM posts p JOIN users u ON u.id=p.author_id LEFT JOIN categories c ON c.id=p.category_id
     WHERE ${filter} ORDER BY ${sort} LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  const [count] = await pool.execute(
    `SELECT COUNT(*) AS total FROM posts p JOIN users u ON u.id=p.author_id WHERE ${filter}`, params
  );
  return ok(res, { posts: rows, pagination: { page, limit, total: (count as Array<{ total: number }>)[0].total } });
}));

router.get('/mine', authenticate, roles('author', 'admin'), asyncRoute(async (req, res) => {
  const [rows] = await pool.execute(
    `SELECT p.*, c.name AS category, (SELECT COUNT(*) FROM comments cm WHERE cm.post_id=p.id AND cm.status='visible') AS comment_count,
      (SELECT GROUP_CONCAT(t.name ORDER BY t.name SEPARATOR ',') FROM post_tags pt JOIN tags t ON t.id=pt.tag_id WHERE pt.post_id=p.id) AS tags
     FROM posts p LEFT JOIN categories c ON c.id=p.category_id WHERE (? = 'admin' OR p.author_id = ?) ORDER BY p.updated_at DESC`,
    [req.user!.role, req.user!.id]
  );
  return ok(res, rows);
}));

router.get('/:slug', optionalAuth, asyncRoute(async (req, res) => {
  const [rows] = await pool.execute(
    `SELECT p.id,p.title,p.slug,p.description,p.content,p.cover_image,p.status,p.published_at,p.created_at,p.updated_at,p.view_count,
      p.author_id,u.username AS author_name,u.bio AS author_bio,u.avatar_url AS author_avatar,c.name AS category,c.slug AS category_slug,
      (SELECT COUNT(*) FROM likes l WHERE l.post_id=p.id) AS like_count,
      (SELECT COUNT(*) FROM likes l WHERE l.post_id=p.id AND l.user_id=?) AS liked_by_me
     FROM posts p JOIN users u ON u.id=p.author_id LEFT JOIN categories c ON c.id=p.category_id WHERE p.slug=? LIMIT 1`,
    [req.user?.id || 0, req.params.slug]
  );
  const post = (rows as Array<{ id: number; status: string; author_id: number; slug: string; [key: string]: unknown }>)[0];
  if (!post || (post.status !== 'published' && post.author_id !== req.user?.id && req.user?.role !== 'admin')) {
    return res.status(404).json({ success: false, error: 'Post not found' });
  }
  if (post.status === 'published') await pool.execute('UPDATE posts SET view_count=view_count+1 WHERE id=?', [post.id]);
  const [tags] = await pool.execute('SELECT t.name FROM tags t JOIN post_tags pt ON pt.tag_id=t.id WHERE pt.post_id=?', [post.id]);
  return ok(res, { ...post, tags: (tags as Array<{ name: string }>).map((tag) => tag.name) });
}));

router.post('/', authenticate, roles('author', 'admin'), validate(postSchema), asyncRoute(async (req, res) => {
  const data = req.body as z.infer<typeof postSchema>;
  const slugBase = slugify(data.title) || 'post';
  const slug = `${slugBase}-${Date.now().toString(36)}`;
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [result] = await connection.execute(
      `INSERT INTO posts (author_id,category_id,title,slug,description,content,cover_image,status,published_at)
       VALUES (?,?,?,?,?,?,?,?,IF(?='published',UTC_TIMESTAMP(),NULL))`,
      [req.user!.id, data.category_id || null, data.title, slug, data.description, data.content, data.cover_image || null, data.status, data.status]
    );
    const postId = (result as { insertId: number }).insertId;
    await saveTags(connection, postId, data.tags);
    await connection.commit();
    return ok(res, { id: postId, slug }, 201);
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
}));

router.put('/:id', authenticate, roles('author', 'admin'), validate(postSchema), asyncRoute(async (req, res) => {
  const data = req.body as z.infer<typeof postSchema>;
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute('SELECT id,author_id,status FROM posts WHERE id=? FOR UPDATE', [req.params.id]);
    const post = (rows as Array<{ id: number; author_id: number; status: string }>)[0];
    if (!post) { await connection.rollback(); return res.status(404).json({ success: false, error: 'Post not found' }); }
    if (post.author_id !== req.user!.id && req.user!.role !== 'admin') {
      await connection.rollback(); return res.status(403).json({ success: false, error: 'You cannot modify another author’s post' });
    }
    await connection.execute(
      `UPDATE posts SET category_id=?,title=?,description=?,content=?,cover_image=?,status=?,
       published_at=IF(?='published',COALESCE(published_at,UTC_TIMESTAMP()),NULL) WHERE id=?`,
      [data.category_id || null, data.title, data.description, data.content, data.cover_image || null, data.status, data.status, req.params.id]
    );
    await saveTags(connection, Number(req.params.id), data.tags);
    const [updated] = await connection.execute('SELECT slug FROM posts WHERE id=?', [req.params.id]);
    await connection.commit();
    return ok(res, { message: 'Post updated', slug: (updated as Array<{ slug: string }>)[0]?.slug });
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
}));

router.delete('/:id', authenticate, roles('author', 'admin'), asyncRoute(async (req, res) => {
  const sql = req.user!.role === 'admin' ? 'DELETE FROM posts WHERE id=?' : 'DELETE FROM posts WHERE id=? AND author_id=?';
  const params = req.user!.role === 'admin' ? [req.params.id] : [req.params.id, req.user!.id];
  const [result] = await pool.execute(sql, params);
  if (!(result as { affectedRows: number }).affectedRows) return res.status(404).json({ success: false, error: 'Post not found or not permitted' });
  return ok(res, { message: 'Post deleted' });
}));

router.post('/:id/like', authenticate, asyncRoute(async (req, res) => {
  const [posts] = await pool.execute('SELECT id FROM posts WHERE id=? AND status=?', [req.params.id, 'published']);
  if (!(posts as unknown[]).length) return res.status(404).json({ success: false, error: 'Post not found' });
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [insert] = await connection.execute('INSERT IGNORE INTO likes (user_id,post_id) VALUES (?,?)', [req.user!.id, req.params.id]);
    const liked = (insert as { affectedRows: number }).affectedRows === 1;
    if (!liked) await connection.execute('DELETE FROM likes WHERE user_id=? AND post_id=?', [req.user!.id, req.params.id]);
    const [count] = await connection.execute('SELECT COUNT(*) AS total FROM likes WHERE post_id=?', [req.params.id]);
    await connection.commit();
    return ok(res, { liked, count: (count as Array<{ total: number }>)[0].total });
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
}));

async function saveTags(connection: import('mysql2/promise').PoolConnection, postId: number, tagNames: string[]) {
  await connection.execute('DELETE FROM post_tags WHERE post_id=?', [postId]);
  for (const rawName of [...new Set(tagNames.map((name) => name.toLowerCase()))]) {
    await connection.execute('INSERT INTO tags (name,slug) VALUES (?,?) ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id)', [rawName, slugify(rawName)]);
    const [tag] = await connection.execute('SELECT id FROM tags WHERE slug=?', [slugify(rawName)]);
    await connection.execute('INSERT INTO post_tags (post_id,tag_id) VALUES (?,?)', [postId, (tag as Array<{ id: number }>)[0].id]);
  }
}

export default router;
