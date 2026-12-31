// 1단계(2026-12-30)에 이 브라우저(IndexedDB)에만 저장한 글을 서버로 한 번 옮긴다 — 로컬 개발 화면에만 있었다. 원본은 지우지 않는다
import { type Post, factsForWriting, hashOf, hashText } from '../../../shared/post';
import { readLocal, writeLocal } from '../../lib/util';
import { createPost, isConflict } from './postApi';

const DONE = 'postfy.moved';
const oldHash = (v: unknown) => hashText(JSON.stringify(v));

/** 지문 만드는 법이 바뀌어 옛 지문이 맞던 글은 새 지문으로 */
export function upgrade(p: Post): Post {
  const facts = p.facts && factsForWriting(p.facts);
  return { ...p, factsHash: facts && p.factsHash === oldHash(facts) ? hashOf(facts) : p.factsHash, mainHash: p.main && p.mainHash === oldHash(p.main) ? hashOf(p.main) : p.mainHash, prevContent: null, nameCheck: null, approvedAt: null, approvedBy: null };
}

export async function moveLocalPosts(): Promise<void> {
  if (!indexedDB.databases || !(await indexedDB.databases()).some((d) => d.name === 'postfy')) return;
  const posts = await new Promise<Post[]>((ok) => {
    const r = indexedDB.open('postfy');
    r.onerror = () => ok([]);
    r.onsuccess = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('posts')) return db.close(), ok([]);
      const g = db.transaction('posts').objectStore('posts').getAll();
      g.onsuccess = () => (db.close(), ok(g.result as Post[]));
      g.onerror = () => (db.close(), ok([]));
    };
  });
  const moved = new Set(readLocal<string[]>(DONE, []));
  for (const p of posts.filter((x) => !moved.has(x.id))) {
    try {
      await createPost(upgrade(p));
    } catch (e) {
      if (!isConflict(e)) continue; // 다음에 다시
    }
    moved.add(p.id);
    writeLocal(DONE, [...moved]);
  }
}
