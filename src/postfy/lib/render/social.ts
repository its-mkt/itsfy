// 글 → 인스타그램·페이스북·스토리·카드 문구·사내 공지문 (docs/postfy-plan.md 10-3~10-5)
import { type CardText, type ChannelId, type Post, CHANNEL_NAME, POST_TYPES, wantsSns } from '../../../../shared/post';
import { filled } from '../../../../shared/postCheck';
import { hashtagLine } from './blog';

export function renderSocial(p: Post) {
  const { main, social } = filled(p);
  const tags = hashtagLine(main?.hashtags ?? []);
  return {
    instagram: social?.instagram ?? '',
    instagramComment: tags,
    facebook: social?.facebook ? `${social.facebook}\n\n${tags}` : '',
    story: social?.story ?? '',
  };
}

/** 아이티켓에서 올리는 게시판 이름 */
export const itketBoard = (p: Pick<Post, 'type'>) => {
  const def = POST_TYPES[p.type];
  return def.itket === 'digest' ? '자료실' : def.itket === 'title' ? def.name : def.board;
};

export const cardText = (c: CardText) => [c.title, ...c.lines].join('\n');
/** 나중에 카드 이미지를 자동으로 만들 때 입력으로 쓸 파일 */
export function cardsJson(p: Post): string {
  const { main, social } = filled(p);
  return JSON.stringify({ type: p.type, category: p.facts?.productCategory ?? '', title: main?.titleBlog ?? '', cards: (social?.cards ?? []).map((c, i) => ({ no: i + 1, ...c })) }, null, 2);
}

/** 사내 공지 — 올리지 않은 채널 줄은 뺀다. 블로그는 링크 대신 검색을 안내한다. missing = 주소가 빈 채널 */
export function renderNotice(p: Post, author: string): { text: string; missing: ChannelId[] } {
  const { social } = filled(p);
  const def = POST_TYPES[p.type];
  const on = p.channels.filter((c) => c !== 'story' && (wantsSns(p) || (c !== 'instagram' && c !== 'facebook')));
  const url = (c: ChannelId) => p.published[c]?.url.trim() ?? '';
  const name = (c: ChannelId) => (c === 'itket' ? `아이티켓(${itketBoard(p)})` : c === 'cadkorea' ? '캐드코리아(공지사항)' : CHANNEL_NAME[c]);
  const lines = on.filter((c) => c !== 'blog' && url(c)).map((c) => `▶ ${name(c)} : ${url(c)}`);
  const posted = on.filter((c) => c === 'blog' || url(c)).map((c) => CHANNEL_NAME[c]);
  const text = [
    `안녕하세요,\n마케팅팀 ${author.trim() || '○○○'}입니다.`,
    `[아이티스정보통신/${def.board}]\n${social?.noticeHeadline ?? ''}\n${posted.join(', ')}에 업로드하였습니다.`,
    on.includes('blog') ? `특히 네이버에서 '${social?.noticeKeyword ?? ''}' 검색 후\n👉 좋아요 · 공감 · 댓글 많은 참여 부탁드립니다 😊` : '',
    lines.join('\n'),
    '많은 관심과 참여 부탁드립니다.\n감사합니다!',
  ]
    .filter(Boolean)
    .join('\n\n');
  return { text, missing: on.filter((c) => !url(c)) };
}
