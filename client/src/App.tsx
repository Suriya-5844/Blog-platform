import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, Route, Routes, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, Bookmark, Check, ChevronDown, Clock3, Eye,
  FileText, Heart, LogOut, Menu, MessageCircle, Moon, Plus, Search, Settings, Shield, Sparkles,
  Sun, Trash2, Upload, UserRound, X
} from 'lucide-react';
import { api, imageUrl } from './api';
import { useAuth } from './auth';
import type { Category, Comment, Post, User } from './types';

const dateLabel = (value?: string | null) => value ? new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Just now';
const timestampLabel = (value?: string | null) => value ? new Date(value).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Just now';
const readingTime = (content?: string, minutes?: number) => `${minutes || Math.max(1, Math.ceil((content || '').trim().split(/\s+/).length / 220))} min read`;
const initials = (name = 'B') => name.slice(0, 1).toUpperCase();

function App() {
  const [dark, setDark] = useState(localStorage.getItem('blogsphere-theme') === 'dark');
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('blogsphere-theme', dark ? 'dark' : 'light');
  }, [dark]);
  return <div className="app-shell"><Header dark={dark} toggleTheme={() => setDark(!dark)} />
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/post/:slug" element={<PostPage />} />
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/register" element={<AuthPage mode="register" />} />
      <Route path="/forgot-password" element={<ResetRequestPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/write" element={<Guard roles={['author', 'admin']}><EditorPage /></Guard>} />
      <Route path="/write/:id" element={<Guard roles={['author', 'admin']}><EditorPage /></Guard>} />
      <Route path="/profile/:id" element={<ProfilePage />} />
      <Route path="/settings" element={<Guard><SettingsPage /></Guard>} />
      <Route path="/admin" element={<Guard roles={['admin']}><AdminPage /></Guard>} />
      <Route path="*" element={<NotFound />} />
    </Routes>
    <Footer />
  </div>;
}

function Header({ dark, toggleTheme }: { dark: boolean; toggleTheme: () => void }) {
  const { user, logout } = useAuth();
  const [mobile, setMobile] = useState(false);
  const navigate = useNavigate();
  const signOut = async () => { await logout(); navigate('/'); setMobile(false); };
  return <header className="site-header">
    <div className="nav-wrap">
      <Link to="/" className="brand"><span className="brand-mark">b.</span><span>Blog<span className="brand-light">Sphere</span></span></Link>
      <nav className={`nav-links ${mobile ? 'nav-open' : ''}`}>
        <Link to="/" onClick={() => setMobile(false)}>Discover</Link>
        <a href="/#topics" onClick={() => setMobile(false)}>Topics</a>
        {user && ['author', 'admin'].includes(user.role) && <Link to="/write" className="nav-write"><Plus size={16} /> Write</Link>}
        {user?.role === 'admin' && <Link to="/admin"><Shield size={15} /> Studio</Link>}
        <button className="icon-btn theme-toggle" aria-label="Toggle theme" onClick={toggleTheme}>{dark ? <Sun size={18} /> : <Moon size={18} />}</button>
        {user ? <div className="user-nav">
          <Link className="avatar avatar-small" to={`/profile/${user.id}`}>{user.avatar_url ? <img src={imageUrl(user.avatar_url)} /> : initials(user.username)}</Link>
          <button className="nav-user-name" onClick={() => navigate('/settings')}>{user.username}<ChevronDown size={14} /></button>
          <button className="icon-btn" title="Sign out" onClick={() => void signOut()}><LogOut size={17} /></button>
        </div> : <div className="nav-auth"><Link to="/login" className="nav-login">Log in</Link><Link to="/register" className="button button-dark button-small">Get started <ArrowUpRight size={14} /></Link></div>}
      </nav>
      <button className="mobile-menu icon-btn" aria-label="Open menu" onClick={() => setMobile(!mobile)}>{mobile ? <X /> : <Menu />}</button>
    </div>
  </header>;
}

function Footer() {
  return <footer className="footer"><div className="footer-inner">
    <Link to="/" className="brand"><span className="brand-mark">b.</span><span>Blog<span className="brand-light">Sphere</span></span></Link>
    <p>A home for ideas worth sharing.</p><span className="footer-copy">© {new Date().getFullYear()} BlogSphere</span>
  </div></footer>;
}

function HomePage() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [trending, setTrending] = useState<Post[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [tag, setTag] = useState(() => new URLSearchParams(window.location.search).get('tag') || '');
  const [sort, setSort] = useState('latest');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    void api<Category[]>('/categories').then(setCategories).catch(() => setCategories([]));
    void api<{ posts: Post[] }>('/posts?sort=popular&limit=3').then((result) => setTrending(result.posts)).catch(() => setTrending([]));
  }, []);
  useEffect(() => {
    setLoading(true); setError('');
    const params = new URLSearchParams({ page: String(page), limit: '9', sort });
    if (search) params.set('search', search);
    if (category) params.set('category', category);
    if (tag) params.set('tag', tag);
    api<{ posts: Post[]; pagination: { total: number } }>(`/posts?${params}`)
      .then((result) => { setPosts(result.posts); setTotal(result.pagination.total); })
      .catch((cause: Error) => setError(cause.message))
      .finally(() => setLoading(false));
  }, [page, search, category, sort]);
  const featured = posts[0];
  const submitSearch = (event: FormEvent) => { event.preventDefault(); setPage(1); setSearch(query.trim()); };
  const filterCategory = (id: string) => { setCategory(id); setPage(1); };
  return <main>
    <section className="hero">
      <div className="hero-content">
        <div className="eyebrow"><span className="eyebrow-line" /> A place for curious minds</div>
        <h1>Ideas have a<br /><em>place to grow.</em></h1>
        <p>Thoughtful stories, practical wisdom, and fresh perspectives from people who love what they do.</p>
        <div className="hero-actions"><a className="button button-dark" href="#latest">Explore stories <ArrowDown size={16} /></a><Link className="text-link" to="/register">Start writing <ArrowUpRight size={15} /></Link></div>
        <div className="hero-note"><span className="mini-avatars"><i>J</i><i>A</i><i>M</i></span><span>Made for people who <b>think a little deeper.</b></span></div>
      </div>
      <div className="hero-art" aria-label="Abstract editorial illustration">
        <div className="art-sun" /><div className="art-circle"><span>Ideas<br />in motion</span></div>
        <div className="art-grid" /><div className="art-caption"><Sparkles size={14} /> STORIES THAT STAY WITH YOU</div>
        <div className="art-stamp">BS<br /><span>EST. 2024</span></div>
      </div>
    </section>

    <section className="content-section" id="latest">
      <div className="section-heading">
        <div><span className="section-kicker">THE READING ROOM</span><h2>Stories to <em>stay curious.</em></h2></div>
        <div className="feed-controls"><form className="search-field" onSubmit={submitSearch}><Search size={17} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search stories..." /><button aria-label="Search"><ArrowRight size={16} /></button></form>
          <select value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }} aria-label="Sort posts"><option value="latest">Latest</option><option value="popular">Popular</option></select></div>
      </div>
      <div className="category-row" id="topics">
        <button className={!category ? 'topic-chip active' : 'topic-chip'} onClick={() => filterCategory('')}>Everything</button>
        {categories.map((item) => <button key={item.id} className={category === String(item.id) ? 'topic-chip active' : 'topic-chip'} onClick={() => filterCategory(String(item.id))}>{item.name}</button>)}
        {tag && <button className="topic-chip active tag-filter-chip" onClick={() => { setTag(''); setPage(1); }}>#{tag} <X size={12} /> Clear tag</button>}
      </div>
      {error && <div className="alert alert-error">{error}</div>}
      {loading ? <div className="post-grid">{[1, 2, 3].map((n) => <div className="skeleton-card" key={n}><div className="skeleton skeleton-image" /><div className="skeleton skeleton-line" /><div className="skeleton skeleton-line short" /></div>)}</div>
        : posts.length ? <>
          {featured && page === 1 && !search && !category && <FeaturedPost post={featured} />}
          {trending.length > 0 && page === 1 && !search && !category && !tag && <section className="trending-section"><div className="trending-title"><span className="section-kicker">READER FAVORITES</span><h2>Trending <em>right now.</em></h2></div><div className="trending-list">{trending.map((post, index) => <Link className="trending-item" to={`/post/${post.slug}`} key={post.id}><span className="trending-rank">0{index + 1}</span><span className="trending-copy"><b>{post.title}</b><small>{post.author_name} <i>·</i> {post.category || 'Stories'}</small></span><ArrowUpRight size={15} /></Link>)}</div></section>}
          <div className="grid-label"><span>{search ? `RESULTS FOR “${search}”` : category ? 'TOPIC STORIES' : 'THE LATEST'} <i>({total})</i></span><span>SCROLL, DISCOVER, REPEAT</span></div>
          <div className="post-grid">{posts.slice(featured && page === 1 && !search && !category ? 1 : 0).map((post) => <PostCard post={post} key={post.id} />)}</div>
          <div className="pagination">
            <button disabled={page <= 1} onClick={() => { setPage(page - 1); document.getElementById('latest')?.scrollIntoView(); }}><ArrowLeft size={16} /> Previous</button>
            <span>Page {page} <i>of</i> {Math.max(1, Math.ceil(total / 9))}</span>
            <button disabled={page >= Math.ceil(total / 9)} onClick={() => { setPage(page + 1); document.getElementById('latest')?.scrollIntoView(); }}>Next <ArrowRight size={16} /></button>
          </div>
        </> : <EmptyState title="Nothing here just yet" text={search ? 'Try another search phrase or explore a different topic.' : 'The best stories are still being written. Check back soon.'} />}
      <div className="newsletter">
        <div className="newsletter-icon"><Bookmark size={20} /></div><div><span className="section-kicker">A GOOD READ, DELIVERED</span><h3>Make room for <em>great ideas.</em></h3><p>Join a community of curious readers and creators.</p></div><Link to="/register" className="button button-dark">Join BlogSphere <ArrowUpRight size={15} /></Link>
      </div>
    </section>
  </main>;
}

function Cover({ post, large = false }: { post: Post; large?: boolean }) {
  return <div className={`cover ${large ? 'cover-large' : ''}`}>
    {post.cover_image ? <img src={imageUrl(post.cover_image)} alt="" /> : <div className={`cover-art cover-tone-${(post.id || 0) % 4}`}><span>{post.category || 'Stories'}</span><b>{post.title.slice(0, 1)}</b><small>AN IDEA IN FULL BLOOM</small></div>}
    {post.category && <span className="cover-tag">{post.category}</span>}
  </div>;
}

function FeaturedPost({ post }: { post: Post }) {
  return <Link to={`/post/${post.slug}`} className="featured-post">
    <Cover post={post} large />
    <div className="featured-copy"><div className="featured-meta"><span className="section-kicker">EDITOR'S PICK</span><span className="dot-separator" />{readingTime(post.content, post.reading_minutes)}</div>
      <h3>{post.title}</h3><p>{post.description}</p>
      <div className="byline"><span className="avatar">{post.author_avatar ? <img src={imageUrl(post.author_avatar)} /> : initials(post.author_name)}</span>
        <span><b>{post.author_name}</b><small>{dateLabel(post.published_at)}</small></span><span className="featured-arrow"><ArrowUpRight /></span></div>
    </div>
  </Link>;
}

function PostCard({ post }: { post: Post }) {
  return <article className="post-card"><Link to={`/post/${post.slug}`} className="card-cover-link"><Cover post={post} /></Link>
    <div className="card-body"><div className="card-meta"><span>{post.category || 'Perspective'}</span><span>{dateLabel(post.published_at)}</span></div>
      <h3><Link to={`/post/${post.slug}`}>{post.title}</Link></h3><p>{post.description || 'A fresh perspective on the things that matter.'}</p>
      <div className="card-footer"><Link to={`/profile/${post.author_id}`} className="card-author"><span className="avatar avatar-tiny">{post.author_avatar ? <img src={imageUrl(post.author_avatar)} /> : initials(post.author_name)}</span>{post.author_name}</Link>
        <span className="read-time"><Clock3 size={13} /> {readingTime(post.content, post.reading_minutes)}</span></div>
    </div>
  </article>;
}

function PostPage() {
  const { slug = '' } = useParams();
  const { user } = useAuth();
  const [post, setPost] = useState<Post | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [comment, setComment] = useState('');
  const [replying, setReplying] = useState<number | null>(null);
  const [reply, setReply] = useState('');
  const [message, setMessage] = useState('');
  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(0);
  useEffect(() => { void api<Post>(`/posts/${encodeURIComponent(slug)}`).then((p) => { setPost(p); setLikeCount(p.like_count || 0); setLiked(Boolean(p.liked_by_me)); return api<Comment[]>(`/posts/${p.id}/comments`); }).then(setComments).catch((e: Error) => setMessage(e.message)); }, [slug]);
  const refreshComments = async (id: number) => setComments(await api<Comment[]>(`/posts/${id}/comments`));
  if (!post) return <main className="page-wrap">{message ? <EmptyState title="Story unavailable" text={message} /> : <div className="loading-block">Loading story…</div>}</main>;
  const submitComment = async (event: FormEvent) => {
    event.preventDefault();
    try { await api(`/posts/${post.id}/comments`, { method: 'POST', body: JSON.stringify({ content: comment }) }); setComment(''); await refreshComments(post.id); }
    catch (e) { setMessage((e as Error).message); }
  };
  const submitReply = async (event: FormEvent) => {
    event.preventDefault(); if (!replying) return;
    try { await api(`/comments/${replying}/replies`, { method: 'POST', body: JSON.stringify({ content: reply }) }); setReply(''); setReplying(null); await refreshComments(post.id); }
    catch (e) { setMessage((e as Error).message); }
  };
  const toggleLike = async () => {
    if (!user) { setMessage('Sign in to appreciate this story.'); return; }
    try { const result = await api<{ liked: boolean; count: number }>(`/posts/${post.id}/like`, { method: 'POST' }); setLiked(result.liked); setLikeCount(result.count); }
    catch (e) { setMessage((e as Error).message); }
  };
  const canEdit = user && (user.id === post.author_id || user.role === 'admin');
  return <main className="article-page">
    <div className="article-topline"><Link to="/" className="back-link"><ArrowLeft size={16} /> Back to stories</Link>{canEdit && <Link to={`/write/${post.id}`} className="button button-outline button-small"><Settings size={14} /> Edit story</Link>}</div>
    <header className="article-header"><div className="article-category">{post.category || 'PERSPECTIVE'} <span>·</span> {readingTime(post.content, post.reading_minutes)}</div>
      <h1>{post.title}</h1><p className="article-deck">{post.description}</p>
      <div className="article-byline"><Link to={`/profile/${post.author_id}`} className="avatar avatar-large">{post.author_avatar ? <img src={imageUrl(post.author_avatar)} /> : initials(post.author_name)}</Link>
        <div><Link to={`/profile/${post.author_id}`}><b>{post.author_name}</b></Link><span>{dateLabel(post.published_at)} <i>·</i> {readingTime(post.content, post.reading_minutes)}</span></div>
        <div className="article-actions"><button className={`action-button ${liked ? 'is-liked' : ''}`} onClick={() => void toggleLike()}><Heart size={17} fill={liked ? 'currentColor' : 'none'} /> {likeCount}</button><a href="#comments" className="action-button"><MessageCircle size={17} /> {comments.length}</a></div>
      </div>
    </header>
    <div className="article-cover"><Cover post={post} large /></div>
    <div className="article-layout"><article className="article-content"><ReactMarkdown>{post.content || ''}</ReactMarkdown>
      {Array.isArray(post.tags) && post.tags.length > 0 && <div className="article-tags">{post.tags.map((tag) => <Link to={`/?tag=${encodeURIComponent(tag)}`} key={tag}>#{tag}</Link>)}</div>}
      <div className="article-end"><span>—</span><p>Thanks for reading. Keep exploring.</p></div>
    </article>
      <aside className="article-sidebar"><div className="sidebar-card"><span className="section-kicker">ABOUT THE AUTHOR</span><Link to={`/profile/${post.author_id}`} className="author-profile"><span className="avatar avatar-large">{post.author_avatar ? <img src={imageUrl(post.author_avatar)} /> : initials(post.author_name)}</span><b>{post.author_name}</b></Link><p>{post.author_bio || 'Curious mind, lifelong learner, and collector of good stories.'}</p><Link className="text-link" to={`/profile/${post.author_id}`}>More from this author <ArrowRight size={14} /></Link></div>
        <div className="sidebar-stats"><span><Eye size={16} /> {post.view_count || 0} reads</span><span><MessageCircle size={16} /> {comments.length} responses</span></div>
      </aside>
    </div>
    <section className="comments-section" id="comments"><div className="comments-head"><div><span className="section-kicker">THE CONVERSATION</span><h2>Responses <span>({comments.length})</span></h2></div><span className="comment-guideline">Keep it thoughtful. Keep it kind.</span></div>
      {message && <div className="alert alert-error">{message}<button onClick={() => setMessage('')}><X size={14} /></button></div>}
      {user ? <form className="comment-form" onSubmit={(e) => void submitComment(e)}><span className="avatar">{user.avatar_url ? <img src={imageUrl(user.avatar_url)} /> : initials(user.username)}</span><div className="comment-input-wrap"><textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Share a thoughtful response…" maxLength={5000} required /><button className="button button-dark button-small" disabled={!comment.trim()}>Respond <ArrowUpRight size={14} /></button></div></form>
        : <div className="sign-in-prompt"><span>Join the conversation</span><Link to="/login" className="button button-outline button-small">Sign in to respond</Link></div>}
      <CommentList comments={comments} postId={post.id} user={user} replying={replying} setReplying={setReplying} reply={reply} setReply={setReply} submitReply={submitReply} refresh={() => refreshComments(post.id)} setMessage={setMessage} />
    </section>
  </main>;
}

function CommentList({ comments, postId, user, replying, setReplying, reply, setReply, submitReply, refresh, setMessage, parentId = null, depth = 0 }: {
  comments: Comment[]; postId: number; user: User | null; replying: number | null; setReplying: (id: number | null) => void; reply: string; setReply: (value: string) => void; submitReply: (event: FormEvent) => void; refresh: () => Promise<void>; setMessage: (value: string) => void; parentId?: number | null; depth?: number;
}) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editContent, setEditContent] = useState('');
  const children = comments.filter((item) => (item.parent_id || null) === parentId);
  if (!children.length) return null;
  const saveEdit = async (event: FormEvent) => {
    event.preventDefault();
    if (editingId === null) return;
    try { await api(`/comments/${editingId}`, { method: 'PUT', body: JSON.stringify({ content: editContent }) }); setEditingId(null); await refresh(); }
    catch (e) { setMessage((e as Error).message); }
  };
  return <div className={depth ? 'comment-children' : 'comment-list'}>{children.map((item) => <div className="comment-item" key={item.id}>
    <span className="avatar avatar-small">{item.avatar_url ? <img src={imageUrl(item.avatar_url)} /> : initials(item.username)}</span><div className="comment-main">
      <div className="comment-meta"><b>{item.username}</b><span>{timestampLabel(item.created_at)}</span><button className="comment-more" aria-label="Report comment" onClick={() => {
        if (!user) { setMessage('Sign in to report a comment.'); return; }
        const reason = window.prompt('Why are you reporting this comment?'); if (reason) void api(`/comments/${item.id}/report`, { method: 'POST', body: JSON.stringify({ reason }) }).then(() => setMessage('Report sent to moderation.')).catch((e: Error) => setMessage(e.message));
      }}>Report</button></div>
      {editingId === item.id ? <form className="reply-form" onSubmit={(e) => void saveEdit(e)}><textarea value={editContent} onChange={(e) => setEditContent(e.target.value)} required /><button className="button button-dark button-small">Save</button><button type="button" className="button button-outline button-small" onClick={() => setEditingId(null)}>Cancel</button></form> : <p>{item.content}</p>}
      <div className="comment-controls">{user && <button onClick={() => setReplying(replying === item.id ? null : item.id)}>Reply</button>}
        {user && (user.id === item.user_id || user.role === 'admin') && editingId !== item.id && <button onClick={() => { setEditingId(item.id); setEditContent(item.content); }}>Edit</button>}
        {user && (user.id === item.user_id || user.role === 'admin') && <button onClick={() => {
          if (window.confirm('Delete this comment?')) void api(`/comments/${item.id}`, { method: 'DELETE' }).then(refresh).catch((e: Error) => setMessage(e.message));
        }}><Trash2 size={13} /> Delete</button>}
      </div>
      {replying === item.id && <form className="reply-form" onSubmit={submitReply}><textarea value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write a reply…" required /><button className="button button-dark button-small">Reply</button></form>}
      <CommentList comments={comments} postId={postId} user={user} replying={replying} setReplying={setReplying} reply={reply} setReply={setReply} submitReply={submitReply} refresh={refresh} setMessage={setMessage} parentId={item.id} depth={depth + 1} />
    </div>
  </div>)}</div>;
}

function Guard({ children, roles: allowed }: { children: ReactNode; roles?: string[] }) {
  const { user, loading } = useAuth();
  if (loading) return <main className="page-wrap"><div className="loading-block">Loading your space…</div></main>;
  if (!user) return <Navigate to="/login" replace />;
  if (allowed && !allowed.includes(user.role)) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const { refresh } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ username: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError('');
    try { await api(`/auth/${mode === 'login' ? 'login' : 'register'}`, { method: 'POST', body: JSON.stringify(form) }); await refresh(); navigate('/'); }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  return <main className="auth-page"><div className="auth-art"><span className="section-kicker">YOUR NEXT CHAPTER</span><div className="auth-art-orbit"><b>Write<br />what<br /><em>matters.</em></b><span>BS / 01</span></div><p>Every great idea begins with a single sentence.</p></div>
    <form className="auth-card" onSubmit={(e) => void submit(e)}><Link to="/" className="back-link"><ArrowLeft size={15} /> Back home</Link><span className="section-kicker">{mode === 'login' ? 'WELCOME BACK' : 'CREATE YOUR SPACE'}</span>
      <h1>{mode === 'login' ? <>Good to <em>see you.</em></> : <>Make yourself<br /><em>at home.</em></>}</h1><p className="auth-subtitle">{mode === 'login' ? 'Your reading list and stories are waiting.' : 'Join the community of curious minds.'}</p>
      {error && <div className="alert alert-error">{error}</div>}
      {mode === 'register' && <label>Your name<input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} minLength={3} maxLength={40} pattern="[A-Za-z0-9_]+" placeholder="e.g. alexwrites" required /></label>}
      <label>Email address<input type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" required /></label>
      <label>Password<input type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} minLength={mode === 'register' ? 10 : 1} placeholder={mode === 'register' ? 'At least 10 characters' : 'Your password'} required /></label>
      {mode === 'login' && <Link className="forgot-link" to="/forgot-password">Forgot password?</Link>}
      <button className="button button-dark auth-submit" disabled={busy}>{busy ? 'One moment…' : mode === 'login' ? 'Sign in' : 'Create your account'} <ArrowRight size={16} /></button>
      <div className="auth-switch">{mode === 'login' ? 'New to BlogSphere?' : 'Already have an account?'} <Link to={mode === 'login' ? '/register' : '/login'}>{mode === 'login' ? 'Create account' : 'Sign in'}</Link></div>
    </form>
  </main>;
}

function ResetRequestPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const submit = async (event: FormEvent) => { event.preventDefault(); setError(''); try { await api('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }); setSent(true); } catch (e) { setError((e as Error).message); } };
  return <main className="simple-form-page"><form className="auth-card" onSubmit={(e) => void submit(e)}><Link to="/login" className="back-link"><ArrowLeft size={15} /> Back to sign in</Link><span className="section-kicker">ACCOUNT RECOVERY</span><h1>Forgot your <em>password?</em></h1><p className="auth-subtitle">We'll send a secure reset link if the address is registered.</p>{error && <div className="alert alert-error">{error}</div>}{sent ? <div className="alert alert-success">If that email is registered, reset instructions are on their way.</div> : <><label>Email address<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label><button className="button button-dark auth-submit">Send reset link <ArrowRight size={16} /></button></>}</form></main>;
}

function ResetPasswordPage() {
  const [params] = useSearchParams();
  const [password, setPassword] = useState('');
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError(''); try { await api('/auth/reset-password', { method: 'POST', body: JSON.stringify({ token: params.get('token'), password }) }); setResult('Your password has been updated.'); } catch (e) { setError((e as Error).message); }
  };
  return <main className="simple-form-page"><form className="auth-card" onSubmit={(e) => void submit(e)}><Link to="/login" className="back-link"><ArrowLeft size={15} /> Back to sign in</Link><span className="section-kicker">SECURE RESET</span><h1>Choose a new <em>password.</em></h1>{error && <div className="alert alert-error">{error}</div>}{result ? <div className="alert alert-success">{result} <Link to="/login">Sign in</Link></div> : <><label>New password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={10} required /></label><button className="button button-dark auth-submit">Update password <ArrowRight size={16} /></button></>}</form></main>;
}

function EditorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [categories, setCategories] = useState<Category[]>([]);
  const [form, setForm] = useState({ title: '', description: '', content: '', cover_image: '', category_id: '', status: 'draft', tags: '' });
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { void api<Category[]>('/categories').then(setCategories).catch(() => setCategories([])); }, []);
  useEffect(() => {
    if (!id) return;
    void api<Post[]>(`/posts/mine`).then((items) => {
      const post = items.find((item) => item.id === Number(id));
      if (!post) throw new Error('Post not found');
      setForm({ title: post.title, description: post.description || '', content: post.content || '', cover_image: post.cover_image || '', category_id: post.category_id ? String(post.category_id) : '', status: post.status, tags: Array.isArray(post.tags) ? post.tags.join(', ') : typeof post.tags === 'string' ? post.tags.split(',').join(', ') : '' });
    }).catch((e: Error) => setError(e.message));
  }, [id]);
  const change = (key: keyof typeof form, value: string) => setForm((current) => ({ ...current, [key]: value }));
  const save = async (status: string) => {
    setBusy(true); setError('');
    const payload = { title: form.title, description: form.description, content: form.content, cover_image: form.cover_image || null, category_id: form.category_id ? Number(form.category_id) : null, status, tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean) };
    try {
      if (id) {
        const result = await api<{ slug: string }>(`/posts/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
        setForm((current) => ({ ...current, status }));
        if (status === 'published') navigate(`/post/${result.slug}`);
      } else {
        const result = await api<{ id: number; slug: string }>('/posts', { method: 'POST', body: JSON.stringify(payload) });
        setForm((current) => ({ ...current, status }));
        if (status === 'published') navigate(`/post/${result.slug}`);
        else navigate(`/write/${result.id}`, { replace: true });
      }
      setError(status === 'draft' ? 'Draft saved.' : '');
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  };
  const uploadCover = async (file?: File) => {
    if (!file) return;
    const data = new FormData(); data.append('image', file);
    try { const result = await api<{ url: string }>('/users/upload', { method: 'POST', body: data }); change('cover_image', result.url); }
    catch (e) { setError((e as Error).message); }
  };
  return <main className="editor-page">      <div className="editor-toolbar"><Link to="/" className="back-link"><ArrowLeft size={15} /> Exit editor</Link><span className="draft-indicator"><i /> {form.status === 'draft' ? 'Draft' : form.status}</span><div className="editor-tools">{id && form.status !== 'archived' && <button className="button button-outline button-small" disabled={busy} onClick={() => void save('archived')}>Archive</button>}<button className="button button-outline button-small" onClick={() => setPreview(!preview)}>{preview ? 'Edit' : 'Preview'}</button><button className="button button-dark button-small" disabled={busy || !form.title || !form.content} onClick={() => void save('draft')}>{busy ? 'Saving…' : 'Save draft'}</button><button className="button button-green button-small" disabled={busy || !form.title || !form.content} onClick={() => void save('published')}>Publish <ArrowUpRight size={14} /></button></div></div>
    <div className="editor-layout"><section className="editor-main">{error && <div className={error.includes('saved') ? 'alert alert-success' : 'alert alert-error'}>{error}</div>}
      {preview ? <div className="editor-preview"><span className="section-kicker">PREVIEW</span><h1>{form.title || 'Untitled story'}</h1><p>{form.description}</p><ReactMarkdown>{form.content || '*Your story preview will appear here.*'}</ReactMarkdown></div> : <>
        <input className="editor-title" value={form.title} onChange={(e) => change('title', e.target.value)} placeholder="Your story title…" maxLength={180} />
        <textarea className="editor-deck" value={form.description} onChange={(e) => change('description', e.target.value)} placeholder="Add a short, compelling description…" maxLength={500} />
        <div className="editor-content-wrap"><div className="editor-format-bar"><span>MARKDOWN</span><span>## Heading&nbsp;&nbsp; **bold**&nbsp;&nbsp; *italic*&nbsp;&nbsp; [link](url)</span></div><textarea className="editor-content" value={form.content} onChange={(e) => change('content', e.target.value)} placeholder="Start with a thought, a question, or a moment…" /></div>
      </>}
    </section><aside className="editor-sidebar"><div className="editor-side-card"><h3>Story settings</h3><label>Category<select value={form.category_id} onChange={(e) => change('category_id', e.target.value)}><option value="">Choose a topic</option>{categories.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
      <label>Tags <small>Separate with commas</small><input value={form.tags} onChange={(e) => change('tags', e.target.value)} placeholder="design, creativity" /></label>
      <label>Cover image <small>Choose an image or paste a URL</small><input value={form.cover_image} onChange={(e) => change('cover_image', e.target.value)} placeholder="https://…" /></label><label className="upload-button"><Upload size={15} /> Upload image<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => void uploadCover(e.target.files?.[0])} /></label>
      <div className="editor-tip"><Sparkles size={15} /><span><b>A note on writing</b>Thoughtful writing isn't about being perfect. It's about being honest.</span></div>
    </div></aside></div>
  </main>;
}

function ProfilePage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const [profile, setProfile] = useState<(User & { posts: Post[]; total_articles: number }) | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { void api<User & { posts: Post[]; total_articles: number }>(`/users/${id}`).then(setProfile).catch((e: Error) => setError(e.message)); }, [id]);
  if (!profile) return <main className="page-wrap">{error ? <EmptyState title="Profile not found" text={error} /> : <div className="loading-block">Loading profile…</div>}</main>;
  return <main className="profile-page"><div className="profile-cover"><span>THE WRITER'S CORNER</span><div className="profile-cover-mark">BS—{String(profile.id).padStart(3, '0')}</div></div>
    <section className="profile-heading"><span className="avatar avatar-profile">{profile.avatar_url ? <img src={imageUrl(profile.avatar_url)} /> : initials(profile.username)}</span><div className="profile-heading-copy"><span className="section-kicker">A MEMBER SINCE {new Date(profile.created_at || '').getFullYear()}</span><h1>{profile.username}</h1><p>{profile.bio || 'Curious mind, lifelong learner, and collector of good stories.'}</p></div>{user?.id === profile.id && <Link to="/settings" className="button button-outline button-small"><Settings size={15} /> Edit profile</Link>}</section>
    <div className="profile-stats"><span><b>{profile.total_articles}</b> Published stories</span><span><b>{dateLabel(profile.created_at)}</b> Joined</span></div>
    <section className="profile-stories"><div className="section-heading compact"><div><span className="section-kicker">FROM THE DESK OF {profile.username.toUpperCase()}</span><h2>Published <em>stories.</em></h2></div></div>
      {profile.posts.length ? <div className="post-grid">{profile.posts.map((post) => <PostCard post={post} key={post.id} />)}</div> : <EmptyState title="The page is still blank" text="This writer hasn't published any stories yet." />}
    </section>
  </main>;
}

function SettingsPage() {
  const { user, refresh } = useAuth();
  const [username, setUsername] = useState(user?.username || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [avatar, setAvatar] = useState(user?.avatar_url || '');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const submit = async (event: FormEvent) => { event.preventDefault(); setError(''); try { await api('/users/profile', { method: 'PUT', body: JSON.stringify({ username, bio, avatar_url: avatar || null }) }); await refresh(); setMessage('Your profile has been updated.'); } catch (e) { setError((e as Error).message); } };
  const upload = async (file?: File) => { if (!file) return; const data = new FormData(); data.append('image', file); try { const result = await api<{ url: string }>('/users/upload', { method: 'POST', body: data }); setAvatar(result.url); } catch (e) { setError((e as Error).message); } };
  return <main className="settings-page"><div className="page-heading"><span className="section-kicker">YOUR SPACE</span><h1>Account <em>settings.</em></h1><p>Shape how you show up in the BlogSphere community.</p></div>
    <form className="settings-card" onSubmit={(e) => void submit(e)}><h2>Public profile</h2>{error && <div className="alert alert-error">{error}</div>}{message && <div className="alert alert-success">{message}</div>}
      <div className="profile-upload-row"><span className="avatar avatar-profile">{avatar ? <img src={imageUrl(avatar)} /> : initials(username)}</span><label className="upload-button"><Upload size={15} /> Change photo<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => void upload(e.target.files?.[0])} /></label></div>
      <label>Username<input value={username} onChange={(e) => setUsername(e.target.value)} minLength={3} maxLength={40} required /></label><label>Email address<input value={user?.email || ''} disabled /><small>Email address can't be changed here.</small></label>
      <label>Short bio<textarea value={bio} onChange={(e) => setBio(e.target.value)} placeholder="A little about you…" maxLength={500} /></label><button className="button button-dark">Save changes <Check size={16} /></button>
    </form>
  </main>;
}

function AdminPage() {
  const { user: currentUser } = useAuth();
  const [dashboard, setDashboard] = useState<Record<string, number> | null>(null);
  const [users, setUsers] = useState<Array<User & { is_active: number; post_count: number }>>([]);
  const [tab, setTab] = useState('overview');
  const [error, setError] = useState('');
  const load = async () => {
    try {
      const [stats, people] = await Promise.all([api<Record<string, number>>('/admin/dashboard'), api<Array<User & { is_active: number; post_count: number }>>('/admin/users')]);
      setDashboard(stats); setUsers(people);
    } catch (e) { setError((e as Error).message); }
  };
  useEffect(() => { void load(); }, []);
  const updateRole = async (person: User, role: string) => {
    try { await api(`/admin/users/${person.id}`, { method: 'PUT', body: JSON.stringify({ role }) }); await load(); }
    catch (e) { setError((e as Error).message); }
  };
  const updateActive = async (person: User & { is_active: number }) => {
    try { await api(`/admin/users/${person.id}`, { method: 'PUT', body: JSON.stringify({ is_active: !person.is_active }) }); await load(); }
    catch (e) { setError((e as Error).message); }
  };
  const statCards = [
    ['Total members', dashboard?.total_users, UserRound], ['All stories', dashboard?.total_posts, FileText],
    ['Published', dashboard?.published_posts, Check], ['In drafts', dashboard?.draft_posts, Bookmark],
    ['Responses', dashboard?.total_comments, MessageCircle], ['Reports to review', dashboard?.pending_reports, Shield]
  ] as const;
  return <main className="admin-page"><div className="admin-heading"><div><span className="section-kicker">BLOGSPHERE CONTROL ROOM</span><h1>Good morning, <em>editor.</em></h1><p>A clear view of what's happening in your community.</p></div><span className="admin-badge"><Shield size={14} /> ADMIN</span></div>
    {error && <div className="alert alert-error">{error}</div>}
    <div className="admin-tabs">{['overview', 'members', 'posts', 'categories', 'moderation', 'activity'].map((name) => <button key={name} className={tab === name ? 'active' : ''} onClick={() => setTab(name)}>{name}</button>)}</div>
    {tab === 'overview' && <><div className="stats-grid">{statCards.map(([title, amount, Icon]) => <div className="admin-stat" key={title}><span className="stat-icon"><Icon size={17} /></span><b>{amount ?? '—'}</b><small>{title}</small></div>)}</div><div className="admin-callout"><span className="callout-graphic"><Sparkles /></span><div><span className="section-kicker">KEEP THE SPHERE SPINNING</span><h2>Great communities start with <em>good stories.</em></h2><p>Check in with your writers, surface thoughtful ideas, and keep the conversation kind.</p></div><button className="button button-dark" onClick={() => setTab('members')}>Manage members <ArrowRight size={15} /></button></div></>}
    {tab === 'members' && <div className="admin-table-wrap"><div className="table-heading"><div><h2>Members</h2><p>Manage access and writing permissions.</p></div><span>{users.length} accounts</span></div><table><thead><tr><th>Member</th><th>Email</th><th>Stories</th><th>Role</th><th>Status</th><th>Access</th></tr></thead><tbody>{users.map((person) => <tr key={person.id}><td><Link to={`/profile/${person.id}`} className="table-person"><span className="avatar avatar-tiny">{initials(person.username)}</span>{person.username}</Link></td><td>{person.email}</td><td>{person.post_count}</td><td><select value={person.role} onChange={(e) => void updateRole(person, e.target.value)}><option value="reader">Reader</option><option value="author">Author</option><option value="admin">Admin</option></select></td><td><span className={person.is_active ? 'status-pill' : 'status-pill inactive'}>{person.is_active ? 'Active' : 'Inactive'}</span></td><td><button className="user-access-button" disabled={person.id === currentUser?.id} onClick={() => void updateActive(person)}>{person.is_active ? 'Deactivate' : 'Reactivate'}</button></td></tr>)}</tbody></table></div>}
    {tab === 'posts' && <AdminPosts />}
    {tab === 'categories' && <CategoryManager />}
    {tab === 'moderation' && <ModerationPanel />}
    {tab === 'activity' && <ActivityPanel />}
  </main>;
}

function CategoryManager() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const load = async () => setCategories(await api<Category[]>('/categories'));
  useEffect(() => { void load().catch((e: Error) => setError(e.message)); }, []);
  const create = async (event: FormEvent) => { event.preventDefault(); try { await api('/categories', { method: 'POST', body: JSON.stringify({ name }) }); setName(''); await load(); } catch (e) { setError((e as Error).message); } };
  return <div className="admin-table-wrap"><div className="table-heading"><div><h2>Topics</h2><p>Organize stories into thoughtful categories.</p></div></div>{error && <div className="alert alert-error">{error}</div>}<form className="category-create" onSubmit={(e) => void create(e)}><input value={name} onChange={(e) => setName(e.target.value)} placeholder="New category name" required /><button className="button button-dark button-small"><Plus size={15} /> Add topic</button></form>{categories.map((c) => <div className="category-admin-row" key={c.id}><span>{c.name}</span><span>{c.post_count || 0} stories</span><button title="Rename category" onClick={() => { const updated = window.prompt('New category name', c.name); if (updated?.trim()) void api(`/categories/${c.id}`, { method: 'PUT', body: JSON.stringify({ name: updated, description: c.description || '' }) }).then(load).catch((e: Error) => setError(e.message)); }}>Rename</button><button title="Delete category" onClick={() => { if (window.confirm(`Delete category “${c.name}”?`)) void api(`/categories/${c.id}`, { method: 'DELETE' }).then(load).catch((e: Error) => setError(e.message)); }}><Trash2 size={15} /></button></div>)}</div>;
}

function AdminPosts() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [error, setError] = useState('');
  const load = async () => setPosts(await api<Post[]>('/admin/posts'));
  useEffect(() => { void load().catch((e: Error) => setError(e.message)); }, []);
  const remove = async (post: Post) => {
    if (!window.confirm(`Delete “${post.title}”? This cannot be undone.`)) return;
    try { await api(`/posts/${post.id}`, { method: 'DELETE' }); await load(); }
    catch (e) { setError((e as Error).message); }
  };
  return <div className="admin-table-wrap"><div className="table-heading"><div><h2>All stories</h2><p>Review and manage posts across the community.</p></div><span>{posts.length} recent posts</span></div>{error && <div className="alert alert-error">{error}</div>}
    <div className="admin-post-list">{posts.map((post) => <div className="admin-post-row" key={post.id}><div><Link to={`/post/${post.slug}`} className="admin-post-title">{post.title}</Link><span>{post.author_name} · {post.category || 'Uncategorized'} · {dateLabel(post.updated_at)}</span></div><span className={`status-pill status-${post.status}`}>{post.status}</span><div className="admin-post-actions"><Link to={`/write/${post.id}`}>Edit</Link><button onClick={() => void remove(post)}>Delete</button></div></div>)}</div>
  </div>;
}

function ActivityPanel() {
  const [events, setEvents] = useState<Array<{ type: string; id: number; description: string; created_at: string; username: string }>>([]);
  const [error, setError] = useState('');
  useEffect(() => { void api<typeof events>('/admin/activity').then(setEvents).catch((e: Error) => setError(e.message)); }, []);
  return <div className="admin-table-wrap"><div className="table-heading"><div><h2>Platform activity</h2><p>Recent writing and conversations across BlogSphere.</p></div><span>Latest {events.length}</span></div>{error && <div className="alert alert-error">{error}</div>}
    {events.map((event) => <div className="activity-row" key={`${event.type}-${event.id}`}><span className="activity-icon">{event.type === 'post' ? <FileText size={15} /> : <MessageCircle size={15} />}</span><div><b>{event.username}</b> {event.type === 'post' ? 'published a story' : 'joined a conversation'}<p>{event.description}</p></div><time>{timestampLabel(event.created_at)}</time></div>)}
    {!events.length && !error && <div className="moderation-empty">No activity to show yet.</div>}
  </div>;
}

function ModerationPanel() {
  const [reports, setReports] = useState<Array<{ id: number; reason: string; content: string; reporter: string; comment_id: number }>>([]);
  const [comments, setComments] = useState<Array<{ id: number; content: string; username: string; report_count: number; status: string }>>([]);
  const [error, setError] = useState('');
  const load = async () => { const [r, c] = await Promise.all([api<typeof reports>('/admin/reports'), api<typeof comments>('/admin/comments')]); setReports(r); setComments(c); };
  useEffect(() => { void load().catch((e: Error) => setError(e.message)); }, []);
  const moderate = async (id: number, status: 'visible' | 'hidden') => { try { await api(`/admin/comments/${id}/moderate`, { method: 'PUT', body: JSON.stringify({ status }) }); await load(); } catch (e) { setError((e as Error).message); } };
  return <div className="admin-table-wrap"><div className="table-heading"><div><h2>Comment moderation</h2><p>Review reports and keep the conversation healthy.</p></div><span>{reports.length} pending reports</span></div>{error && <div className="alert alert-error">{error}</div>}
    {reports.length ? reports.map((r) => <div className="report-card" key={r.id}><span className="report-flag"><Shield size={16} /></span><div><b>Reported by {r.reporter}</b><p>“{r.content}”</p><small>Reason: {r.reason}</small></div><div className="report-actions"><button className="button button-outline button-small" onClick={() => void api(`/admin/reports/${r.id}`, { method: 'PUT', body: JSON.stringify({ status: 'dismissed' }) }).then(load)}>Dismiss</button><button className="button button-dark button-small" onClick={() => void moderate(r.comment_id, 'hidden')}>Hide comment</button></div></div>) : <div className="moderation-empty"><Check /> No pending reports. You're all caught up.</div>}
    <h3 className="all-comments-title">Recent comments</h3>{comments.slice(0, 20).map((c) => <div className="category-admin-row moderation-row" key={c.id}><span><b>{c.username}</b> · {c.content.slice(0, 120)}</span><span>{c.report_count ? `${c.report_count} reports` : c.status}</span><button onClick={() => void moderate(c.id, c.status === 'visible' ? 'hidden' : 'visible')}>{c.status === 'visible' ? 'Hide' : 'Restore'}</button></div>)}
  </div>;
}

function EmptyState({ title, text }: { title: string; text: string }) {
  return <div className="empty-state"><span className="empty-icon"><FileText size={22} /></span><h3>{title}</h3><p>{text}</p></div>;
}

function NotFound() {
  return <main className="simple-form-page"><div className="empty-state"><span className="section-kicker">404 · LOST IN THE SPHERE</span><h1>That page wandered <em>off.</em></h1><p>Let's get you back to stories worth your time.</p><Link to="/" className="button button-dark">Back to home <ArrowRight size={16} /></Link></div></main>;
}

export default App;
