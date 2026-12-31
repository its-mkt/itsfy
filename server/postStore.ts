// 로컬 글 저장소 — 이 PC 의 파일 하나(.tmp/postfy*.json). 배포는 DB (core/post/store.ts restStore)
import fs from 'node:fs';
import path from 'node:path';
import { type PostStore, type Row, PAGE_SIZE, summaryOf } from '../core/post/store.ts';

export function fileStore(file: string): PostStore {
  const read = (): Row[] => (fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, 'utf8')) as Row[]) : []);
  const write = (rows: Row[]) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(`${file}.new`, JSON.stringify(rows));
    fs.renameSync(`${file}.new`, file); // 쓰다 끊겨도 옛 파일이 남게
  };
  return {
    async list(q) {
      const all = read()
        .filter((r) => !!r.deletedAt === q.trash && (!q.status || r.post.status === q.status) && (!q.types?.length || q.types.includes(r.post.type)) && (!q.q || r.post.label.toLowerCase().includes(q.q.trim().toLowerCase())))
        .sort((a, b) => b.post.updatedAt.localeCompare(a.post.updatedAt));
      return { total: all.length, items: all.slice(q.page * PAGE_SIZE, (q.page + 1) * PAGE_SIZE).map((r) => summaryOf(r.post, r.deletedAt)) };
    },
    async get(id) {
      return read().find((r) => r.post.id === id) ?? null;
    },
    async insert(post) {
      const rows = read();
      if (rows.some((r) => r.post.id === post.id)) return false;
      write([...rows, { post, deletedAt: null }]);
      return true;
    },
    async replace(row, expected) {
      const rows = read();
      const i = rows.findIndex((r) => r.post.id === row.post.id && r.post.updatedAt === expected);
      if (i < 0) return false;
      rows[i] = row;
      write(rows);
      return true;
    },
    async purge(before) {
      const rows = read();
      const keep = rows.filter((r) => !r.deletedAt || r.deletedAt >= before);
      if (keep.length !== rows.length) write(keep);
    },
  };
}
