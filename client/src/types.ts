export type Role = 'admin' | 'author' | 'reader';
export interface User { id: number; username: string; email: string; role: Role; bio?: string | null; avatar_url?: string | null; created_at?: string }
export interface Category { id: number; name: string; slug: string; description?: string; post_count?: number }
export interface Post {
  id: number; title: string; slug: string; description: string; content?: string; cover_image?: string | null;
  status: 'draft' | 'published' | 'archived'; published_at?: string | null; created_at: string; updated_at?: string;
  author_id: number; author_name: string; author_avatar?: string | null; author_bio?: string | null;
  category?: string | null; category_slug?: string | null; tags?: string[] | string | null; view_count?: number;
  comment_count?: number; category_id?: number | null; reading_minutes?: number; like_count?: number; liked_by_me?: number;
}
export interface Comment { id: number; post_id: number; parent_id?: number | null; content: string; created_at: string; username: string; user_id: number; avatar_url?: string | null }
