# BlogSphere

BlogSphere is a locally hosted full-stack blogging platform. The client is React, TypeScript, Vite, Tailwind CSS, and Lucide React. The API is Express/TypeScript with MySQL via `mysql2`; XAMPP MySQL is supported. It uses no cloud database.

## Requirements

- Node.js 20+ and npm
- XAMPP with MySQL running (Apache is optional; phpMyAdmin can be used to import the schema)

## Local setup (Windows / XAMPP)

1. Start **MySQL** in the XAMPP Control Panel.
2. Open phpMyAdmin at `http://localhost/phpmyadmin`, import [`database.sql`](./database.sql), and confirm the `blogsphere_db` database exists. The script creates the tables and starter categories; it does not drop existing tables or records. If you imported an earlier BlogSphere schema before the `token_version` field was added, apply [`001_add_token_version.sql`](./server/migrations/001_add_token_version.sql) once.
3. Copy `.env.example` to `server/.env`. Set a long, unique `JWT_SECRET`. Match `DB_USER` and `DB_PASSWORD` to your XAMPP MySQL account. Default XAMPP settings are `root` with an empty password.
4. From the project root, install each package set:

   ```powershell
   npm install
   npm --prefix server install
   npm --prefix client install
   ```

5. Start both development servers:

   ```powershell
   npm run dev
   ```

   The frontend is at `http://localhost:5173`; the API is at `http://localhost:4000`. Check `http://localhost:4000/api/health` for API/database status.

For production builds, run `npm run build`. Start the compiled API with `npm --prefix server start`; host the generated `client/dist` directory with a static web server and set the matching `CLIENT_URL`.

## First administrator

Registration always creates a `reader`, and the registration endpoint ignores any submitted role. To grant the initial administrator, first register the account normally, then execute this one-time statement in phpMyAdmin:

```sql
USE blogsphere_db;
UPDATE users SET role = 'admin' WHERE email = 'your-admin@example.com';
```

Sign out and back in to refresh the role in the session. Administrators can promote readers to authors or admins in the dashboard. Do not expose the database or use the default XAMPP root account outside local development.

## Password recovery

Password reset tokens are random, stored only as SHA-256 hashes, and expire after 30 minutes. To deliver reset links, configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM`. If SMTP is not configured, the API still responds generically and logs a server warning; it does not print the token or link.

## Features

- Cookie-based JWT sessions, bcrypt password hashes, registration/login/logout, email validation, password reset, and protected author/admin operations.
- Public feed with search, category filtering, popular/latest ordering, pagination, featured story, author profiles, and markdown article rendering.
- Draft/publish/archive workflows, author-only post editing/deletion, tags, category management, reading-time estimates, and image uploads (JPEG/PNG/WebP signature checked, max 5 MB).
- Authenticated comments and nested replies, owner-only comment editing/deletion, reports, and admin moderation.
- Admin overview, user role management/deactivation, category management, comment reports/moderation, and post listing.
- Responsive layouts, light/dark theme, loading states, and mobile navigation.

## Security notes

- API SQL uses parameterized `mysql2` statements; dynamic sort clauses and owner/admin query shapes are selected from fixed values.
- JWTs are in HttpOnly cookies; authorization re-reads current active status and role from MySQL on protected requests.
- Passwords use bcrypt cost 12. Reset tokens are hashed in storage.
- Express uses Helmet, credentialed CORS with a configured origin, JSON size limits, and auth rate limiting.
- Uploaded images are size-limited, signature-checked, saved with random names, and never use client-provided filenames.
- The markdown renderer does not enable raw HTML.

## API reference

All successful responses use `{ "success": true, "data": ... }`. Errors use `{ "success": false, "error": "..." }`; validation errors may include a `details` object. Authentication uses the HttpOnly `blogsphere_token` cookie (or a Bearer token for API clients). JSON request bodies use `Content-Type: application/json`, except multipart image upload.

| Method and path | Access | Purpose |
|---|---|---|
| `GET /api/health` | Public | API and MySQL health |
| `POST /api/auth/register` | Public | Create reader; body `username`, `email`, `password` |
| `POST /api/auth/login` | Public | Login; body `email`, `password` |
| `POST /api/auth/logout` | Public | Clear session cookie |
| `GET /api/auth/me` | Signed in | Current profile |
| `POST /api/auth/forgot-password` | Public | Request reset email; body `email` |
| `POST /api/auth/reset-password` | Public | Reset with emailed `token` and new `password` |
| `GET /api/posts?page=1&limit=9&search=&category=&tag=&sort=latest\|popular` | Public | Paginated published feed |
| `GET /api/posts/:slug` | Public / owner / admin | Read article (drafts are owner/admin only) |
| `GET /api/posts/mine` | Author / admin | Manage own posts (admin sees all) |
| `POST /api/posts` | Author / admin | Create draft/published/archived article |
| `PUT /api/posts/:id` | Owner / admin | Update article and tags |
| `DELETE /api/posts/:id` | Owner / admin | Delete article |
| `POST /api/posts/:id/like` | Signed in | Toggle an article like |
| `GET /api/posts/:id/comments` | Public | List visible comments and replies |
| `POST /api/posts/:id/comments` | Signed in | Add comment; body `content` |
| `POST /api/comments/:id/replies` | Signed in | Reply to comment; body `content` |
| `PUT /api/comments/:id` | Comment owner | Edit comment; body `content` |
| `DELETE /api/comments/:id` | Comment owner / admin | Delete comment |
| `POST /api/comments/:id/report` | Signed in | Report comment; body `reason` |
| `GET /api/categories` | Public | List categories and published counts |
| `POST /api/categories` | Admin | Create category; body `name`, optional `description` |
| `PUT /api/categories/:id` | Admin | Update category |
| `DELETE /api/categories/:id` | Admin | Delete category; existing posts become uncategorized |
| `GET /api/users/:id` | Public | Public profile and published articles |
| `PUT /api/users/profile` | Signed in | Update own `username`, `bio`, `avatar_url` |
| `POST /api/users/upload` | Signed in | Upload a multipart image field named `image` |
| `GET /api/admin/dashboard` | Admin | Platform metrics |
| `GET /api/admin/users` | Admin | List users |
| `PUT /api/admin/users/:id` | Admin | Set `role` and/or boolean `is_active` |
| `DELETE /api/admin/users/:id` | Admin | Deactivate user |
| `GET /api/admin/posts` | Admin | List all posts |
| `GET /api/admin/comments` | Admin | List comments for moderation |
| `PUT /api/admin/comments/:id/moderate` | Admin | Set `status` to `visible` or `hidden` |
| `GET /api/admin/reports` | Admin | List pending reports |
| `PUT /api/admin/reports/:id` | Admin | Set report to `reviewed` or `dismissed` |
| `GET /api/admin/activity` | Admin | Recent post/comment activity |

Post body fields: `title`, `description`, `content` (Markdown), optional `cover_image`, `category_id`, `tags` array, and `status`. The API assigns slugs. Passwords must be at least 10 characters and contain a letter and a number.

## Validation

```powershell
npm run typecheck
npm run build
```

## Testing report

Verified locally against XAMPP MySQL: API/database health, default-reader registration, author promotion, reader post denial, draft visibility, publishing and feed search, author post deletion, profile updates, category create/update/delete, comment creation/editing/nested replies, reporting and moderation, admin dashboard statistics, cookie-based login/logout, malformed-ID rejection, and image upload acceptance/rejection. `npm run typecheck`, `npm run build`, and production dependency audits also pass.

Password reset email delivery requires SMTP credentials and was not verified without an SMTP server. Test users and uploaded test files were removed after the checks. The schema is designed for repeatable initial import (`CREATE TABLE IF NOT EXISTS`, seeded categories use `INSERT IGNORE`); no existing database rows are cleared.
