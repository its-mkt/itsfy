// 글 → 아이티켓 자료실 요약 글 (기술자료·제품소개) — 자료실은 HTML 모드가 아니라 에디터에 서식째 붙여넣는다
import { type Post, subjectOf } from '../../../../shared/post';
import { unstyle } from '../../../../shared/richText';
import { filled } from '../../../../shared/postCheck';
import { type Mark, noMark } from '../inline';
import { esc, escBr, safeUrl } from './style';

/** 썸네일 → 요약 → 블로그 링크. blog 가 비었으면 아직 복사하면 안 된다 */
export function renderDigest(p: Post, m: Mark = noMark): { title: string; html: string; text: string; blog: string } {
  const { main, social, facts } = filled(p);
  const blog = p.published.blog?.url.trim() ?? '';
  const more = `🔗 ${subjectOf(facts) || main?.titleBlog || '자세한 내용'} 자세히 보러 가기`;
  const thumb = p.images.find((i) => i.role === 'thumb' && safeUrl(i.url));
  const digest = social?.digest ?? [];
  const html =
    (thumb ? `<p><img src="${safeUrl(thumb.url)}" alt="${esc(thumb.alt)}" style="max-width:100%;"></p>` : '') +
    digest.map((t, i) => `<p>${m(`digest|${i}`, escBr(t))}</p>`).join('<p><br></p>') +
    `<p><br></p><p>${safeUrl(blog) ? `<a href="${safeUrl(blog)}" target="_blank"><b>${esc(more)}</b></a>` : `<b>${esc(more)}</b>`}</p>`;
  return { title: main?.titleItket ?? '', html, text: [...digest.map(unstyle), `${more}\n${blog}`].join('\n\n'), blog };
}
