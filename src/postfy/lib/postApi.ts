// Postfy 서버 호출 — 배포는 Supabase 함수 postfy, 개발은 로컬 서버(/api/post). 생성은 Pagefy 와 같은 스트림(src/lib/api.ts collect), 응답 글자는 완성된 JSON 하나다
import { callPost, collect } from '../../lib/api';
import type { FactsRequest, MainContent, Post, PostFacts, PostHealth, PostSummary, ReviseRequest, Section, SocialContent, WriteMainRequest, WriteSocialRequest } from '../../../shared/post';

export interface Result<T> { value: T; costUsd: number }
type Status = (m: string) => void;

async function call<T>(path: 'post/facts' | 'post/write' | 'post/revise', body: Parameters<typeof collect>[1], status: Status, signal: AbortSignal): Promise<Result<T>> {
  const r = await collect(path, body, { status }, signal);
  return { value: JSON.parse(r.text) as T, costUsd: r.usage?.costUsd ?? 0 };
}
export const extractFacts = (b: FactsRequest, s: Status, sig: AbortSignal) => call<PostFacts>('post/facts', b, s, sig);
export const writeMain = (b: WriteMainRequest, s: Status, sig: AbortSignal) => call<MainContent>('post/write', b, s, sig);
export const writeSocial = (b: WriteSocialRequest, s: Status, sig: AbortSignal) => call<SocialContent>('post/write', b, s, sig);
export const reviseSection = (b: ReviseRequest, s: Status, sig: AbortSignal) => call<Section>('post/revise', b, s, sig);
/** 실패해도 이미 쓴 비용 (collect 가 오류에 붙인다) */
export const costOf = (e: unknown) => (e as { usage?: { costUsd?: number } } | null)?.usage?.costUsd ?? 0;

export const fetchPostHealth = () => callPost<PostHealth>('GET', 'health');

// ───── 글 저장 (팀 공유) ─────
export interface ListQuery { q: string; status: string; type: string; page: number; trash: boolean }
export const PAGE_SIZE = 20;
export const listPosts = ({ q, status, type, page, trash }: ListQuery, signal?: AbortSignal) =>
  callPost<{ items: PostSummary[]; total: number }>('GET', `posts?${new URLSearchParams({ ...(q.trim() && { q: q.trim() }), ...(status && { status }), ...(type && { type }), ...(trash && { trash: '1' }), page: String(page) })}`, undefined, signal);
export const getPost = (id: string, signal?: AbortSignal) => callPost<Post>('GET', `posts/${id}`, undefined, signal);
export const createPost = (post: Post) => callPost<Post>('POST', 'posts', { post });
export const savePost = (post: Post, updatedAt: string) => callPost<Post>('PUT', `posts/${post.id}`, { post, updatedAt });
export const approvePost = (id: string, updatedAt: string) => callPost<Post>('POST', `posts/${id}/approve`, { updatedAt });
export const trashPost = (id: string) => callPost<{ ok: true }>('DELETE', `posts/${id}`);
export const restorePost = (id: string) => callPost<{ ok: true }>('POST', `posts/${id}/restore`, {});
export const isConflict = (e: unknown) => (e as { status?: number } | null)?.status === 409;
