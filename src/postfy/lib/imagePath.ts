// 이미지 경로 → 웹 주소. 알드라이브(FTP)에서 복사한 경로를 그대로 붙여넣어도 되게 한다 (2026-12-31 요청)
// 이미지 서버는 FTP 경로 /X = 웹 주소 https://itketweb.hgodo.com/X (rules/pagefy.md 6절, 2026-11-19 확인)
import type { PostImage } from '../../../shared/post';
import { DEFAULT_PUBLIC_ROOT } from '../../lib/api';
import type { Role } from './photos';
import { altFor, isNumberedAlt } from './post';

const { origin: ORIGIN, hostname: HOST } = new URL(DEFAULT_PUBLIC_ROOT);
const IMAGE = /\.(jpe?g|png|gif|webp)$/i;

/** 한글·공백이 든 경로를 주소로. 이미 %EC… 로 바뀐 것은 두 번 바꾸지 않는다 */
const encodePath = (path: string) =>
  path.split('/').map((s) => {
    try { return encodeURIComponent(decodeURIComponent(s)); } catch { return encodeURIComponent(s); }
  }).join('/');

/** 경로 하나 → 주소. 못 바꾸면 error */
export function toImageUrl(raw: string): { url: string; error?: undefined } | { url?: undefined; error: string } {
  const s = raw.trim().replace(/^["'<]+|["'>]+$/g, '').trim();
  if (/^file:|^[a-z]:[\\/]/i.test(s)) return { error: '이 PC 안의 파일입니다. 알드라이브로 이미지 서버에 올린 뒤 그 경로를 넣거나, 「점검·복사」의 「PC에서 사진 올리기」를 쓰세요.' };
  const p = s.replace(/\\/g, '/');
  const m = /^(?:(https?|ftp):\/\/)?(.*)$/i.exec(p)!;
  const scheme = m[1]?.toLowerCase();
  let path = m[2];
  // ftp://아이디:비밀번호@서버/… 로 복사되기도 한다 — 접속 정보는 여기서 버린다 (글에 저장되면 안 된다)
  if (scheme === 'ftp') path = path.replace(/^[^/]*@/, '');
  const host = /^([^/:]+\.[a-z]{2,})(?::\d+)?(?=\/|$)/i.exec(path);
  const web = scheme === 'https' || scheme === 'http';
  if (host?.[1].toLowerCase() === HOST) path = path.slice(host[0].length);
  else if (scheme === 'http') return { error: 'https:// 로 시작하는 주소를 넣으세요.' };
  else if (web) return URL.canParse(s) && !new URL(s).username ? { url: s } : { error: '주소가 올바르지 않습니다. 다시 복사해 붙여넣으세요.' };
  else if (host && !IMAGE.test(host[0])) return { error: `${host[1]} 서버의 웹 주소를 알 수 없습니다. https:// 로 시작하는 주소를 넣으세요.` };
  else if (!/^\/?data\//i.test(path)) return { error: '이미지 서버 경로가 아닙니다. /data/ 로 시작하는 알드라이브 경로나 https:// 주소를 넣으세요.' };
  path = `/${path.replace(/^\/+/, '')}`;
  if (!IMAGE.test(path.replace(/[?#].*$/, ''))) return { error: '폴더가 아니라 이미지 파일 경로를 넣으세요. 파일 이름까지 있어야 합니다. (예: …/01.jpg)' };
  const q = web ? (/\?[^#]*/.exec(path)?.[0] ?? '') : '';
  return { url: ORIGIN + encodePath(q ? path.slice(0, path.indexOf('?')) : path) + q };
}

/** 줄바꿈이나 「 / 」·쉼표로 나눠 적은 경로들. 같은 것은 한 번만 */
export function parsePaths(text: string): { urls: string[]; errors: { text: string; error: string }[] } {
  const urls: string[] = [];
  const errors: { text: string; error: string }[] = [];
  for (const t of text.split(/\n|\s+\/\s+|,\s*(?=\/|data\/|https?:|ftp:)|\s+(?=\/data\/|https?:\/\/|ftp:\/\/)/i).map((x) => x.trim()).filter(Boolean)) {
    const r = toImageUrl(t);
    if (r.error !== undefined) errors.push({ text: t, error: r.error });
    else if (!urls.includes(r.url)) urls.push(r.url);
  }
  return { urls, errors };
}

const ORDER: Role[] = ['thumb', 'product', 'photo'];
/** 그 쓰임의 이미지를 이 주소들로 바꾼다. 사람이 고친 설명(alt)은 두고, 저절로 붙인 것은 순서에 맞춰 번호를 다시 매긴다 */
export function withRole(list: PostImage[], role: Role, urls: string[], product: string | null): PostImage[] {
  const mine: PostImage[] = [];
  for (const url of urls) {
    const old = list.find((x) => x.role === role && x.url === url);
    mine.push(old && !isNumberedAlt(old.alt) ? old : { url, role, alt: altFor(product, role, mine) });
  }
  return ORDER.flatMap((r) => (r === role ? mine : list.filter((x) => x.role === r)));
}
