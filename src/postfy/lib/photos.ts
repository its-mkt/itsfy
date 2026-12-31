// 사진 올리기 (docs/postfy-plan.md 10-1) — 브라우저에서 다시 그려 JPEG 로 만든다. 그러면서 촬영 위치·기기 정보(EXIF)와 원래 파일 이름이 빠진다
// 올리는 일은 Pagefy 와 같은 /upload/* (core/upload.ts). 이미 있는 파일은 덮어쓰지 않는다
import { type Post, type PostImage, POST_TYPES, dateOf, subjectOf } from '../../../shared/post';
import { imageBaseUrl } from '../../../shared/types';
import { DEFAULT_PUBLIC_ROOT, type UploadTarget, type UploadedItem, uploadCheck, uploadFiles, uploadRemove, uploadVerify } from '../../lib/api';
import { toBase64, fitSize } from '../../lib/revisionImages';
import { kstDate, toSlug } from '../../lib/util';

export type Role = PostImage['role'];
type Of = Pick<Post, 'facts' | 'images'> & Partial<Pick<Post, 'type'>>;
/** 게시판 폴더 — 자료실에 올리는 글은 자료실로 */
const boardOf = (p: Of) => (p.type && POST_TYPES[p.type].itket === 'digest' ? 'archives' : 'case-study');
/** 본문 폭(최대 1200px)보다 큰 사진은 줄인다 */
const MAX_PX = 1600;
const NO: Record<Role, string> = { thumb: 's00', photo: 's01', product: 's02' };

/** 글의 이미지 폴더 — 이미 올린 이미지가 있으면 그 폴더를 그대로 (날짜·제품을 고쳐도 폴더가 나뉘지 않게) */
export function folderOf(p: Of, today = kstDate()): { year: string; slug: string } {
  for (const i of p.images) {
    const m = new RegExp(`/post/itket/${boardOf(p)}/(20\\d{2})/([a-z0-9]+(?:-[a-z0-9]+)*)/`).exec(i.url);
    if (m) return { year: m[1], slug: m[2] };
  }
  const d = /(20\d{2})\D{1,3}(\d{1,2})\D{1,3}(\d{1,2})/.exec(dateOf(p.facts) ?? '');
  const [y, m, day] = d ? [d[1], d[2].padStart(2, '0'), d[3].padStart(2, '0')] : today.split('-');
  const product = toSlug(subjectOf(p.facts)).slice(0, 60).replace(/-+$/, '') || (p.type && !POST_TYPES[p.type].customer ? p.type : 'case');
  return { year: y, slug: `${y}${m}${day}-${product}` };
}
export const targetOf = (p: Of): UploadTarget => {
  const { year, slug } = folderOf(p);
  return { channel: 'itket', slug, publicRoot: DEFAULT_PUBLIC_ROOT, target: 'board', board: boardOf(p), year };
};
export const folderUrl = (p: Of) => {
  const { year, slug } = folderOf(p);
  return `${imageBaseUrl({ publicRoot: DEFAULT_PUBLIC_ROOT, channel: 'itket', slug, target: 'board', board: boardOf(p), rev: `${year}0101` })}/`;
};

/** 서버에 없는 번호로 파일 이름을 정한다 */
export function namesFor(roles: Role[], taken: string[]): string[] {
  const used = new Set(taken);
  return roles.map((r) => {
    let n = 1;
    while (used.has(`${NO[r]}_img${n}-${r}.jpg`)) n++;
    const name = `${NO[r]}_img${n}-${r}.jpg`;
    used.add(name);
    return name;
  });
}

async function toJpeg(file: File): Promise<{ data: string; size: number }> {
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file); // 찍은 방향대로 돌려서 읽는다
  } catch {
    throw new Error(`「${file.name}」을 열지 못했습니다. JPG·PNG·WEBP 파일로 바꿔 다시 고르세요.`);
  }
  const { w, h } = fitSize(bmp.width, bmp.height, MAX_PX);
  const c = new OffscreenCanvas(w, h);
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, w, h);
  g.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const b = await c.convertToBlob({ type: 'image/jpeg', quality: 0.85 });
  return { data: await toBase64(b), size: b.size };
}

export interface Uploaded { target: UploadTarget; items: UploadedItem[]; urls: string[] }

/** 한 장씩 차례로. 중간에 실패하면 이번에 올린 것을 되돌린다 */
export async function uploadPhotos(target: UploadTarget, list: { file: File; role: Role }[], status: (m: string) => void, signal: AbortSignal): Promise<Uploaded> {
  status('이미지 서버를 확인하는 중');
  const names = namesFor(list.map((x) => x.role), (await uploadCheck(target, signal)).files.map((f) => f.file));
  const out: Uploaded = { target, items: [], urls: [] };
  const sizes: number[] = [];
  try {
    for (const [i, x] of list.entries()) {
      status(`${i + 1}/${list.length} 올리는 중`);
      const j = await toJpeg(x.file);
      const r = await uploadFiles(target, [{ file: names[i], data: j.data }], [], signal);
      const d = r.done[0];
      if (!d) throw new Error(r.refused[0] ? `이미지를 올리지 못했습니다: ${r.refused[0].error}` : '이미지를 올리지 못했습니다. 잠시 뒤 다시 시도하세요.');
      out.items.push({ file: d.file, backup: d.backup });
      out.urls.push(d.url);
      sizes.push(d.size);
    }
    status('올린 이미지를 확인하는 중');
    const v = await uploadVerify(target, names.map((file, i) => ({ file, size: sizes[i] })), signal);
    const bad = v.results.filter((r) => r.checked && !r.ok);
    if (bad.length) throw new Error(`올린 이미지 ${bad.length}장이 주소에서 열리지 않습니다. 잠시 뒤 다시 시도하세요.`);
    return out;
  } catch (e) {
    if (out.items.length) await undoPhotos(out).catch((x) => console.warn('[postfy] 올린 이미지 되돌리기 실패', x));
    throw e;
  }
}

/** 이번에 올린 이미지를 서버에서 지운다 */
export async function undoPhotos({ target, items }: Uploaded): Promise<void> {
  for (let left = items, n = 0; left.length && n < 5; n++) {
    const r = await uploadRemove(target, left);
    if (r.failed.length) throw new Error(`이미지 ${r.failed.length}장을 서버에서 지우지 못했습니다. 관리자에게 알려 주세요.`);
    left = r.left;
  }
}
