import { type ReactNode, useMemo, useState } from 'react';
import { Copy, Download } from 'lucide-react';
import { Button, Field, Notice, TextInput } from '@its-mkt/its-ui';
import { type ChannelId, type Post, CHANNEL_NAME, POST_TYPES, wantsSns } from '../../../shared/post';
import { filled, httpsOk, isApproved } from '../../../shared/postCheck';
import { CheckField, Fold, Seg } from '../../components/ui';
import { copyRich, copyText } from '../../lib/clipboard';
import { editMark, readAt } from '../lib/inline';
import { renderItket } from '../lib/render/itket';
import { renderBlog } from '../lib/render/blog';
import { renderDigest } from '../lib/render/digest';
import { cardText, itketBoard, renderNotice, renderSocial } from '../lib/render/social';
import { esc } from '../lib/render/style';
import type { EditHistory } from '../../lib/useEditHistory';
import EditFrame from './EditFrame';

type Tab = 'itket' | 'blog' | 'sns' | 'cards' | 'notice';
const AUTHOR = 'postfy.author';
const FONT = '<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard-dynamic-subset.min.css">';
/** 스크립트 없이 격리해 보여 준다. 숨김 썸네일은 실제 스킨처럼 감춘다 */
const page = (body: string, css = '') => `<!doctype html><meta charset="utf-8">${FONT}<style>body{margin:16px;font-family:Pretendard,sans-serif;line-height:1.6}img{max-width:100%}.build_img_hidden,.button_wrap{display:none}.build_img_wrap{overflow-x:auto;gap:8px;margin-bottom:20px!important}.build_img_wrap img{max-width:60%}${css}</style>${body}`;
const ARTICLE_CSS = 'body{max-width:720px}h1{margin:0 0 20px;font-size:22px;line-height:1.4}table{border-collapse:collapse;width:100%}td{border:1px solid #ddd;padding:8px}';
const articlePage = (body: string) => page(body, ARTICLE_CSS);
/** 올린 뒤 사람이 볼 것 (마케팅팀 인수인계 문서) */
const LAST = [
  'PC와 휴대폰에서 강력 새로고침(Ctrl+Shift+R)한 뒤 이미지·본문·링크가 제대로 나오는지 봅니다.',
  '제품명은 제조사 공식 홈페이지 표기와 같은지 봅니다.',
  '모델명·사양·가격·날짜와 오탈자를 확인합니다.',
  '한글·영문 명칭을 글 전체에서 하나로 썼는지 봅니다.',
  '모든 채널에 올린 뒤 사내 공지를 보냅니다.',
];

function save(name: string, text: string, type: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const recall = (k: string) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } };
const remember = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* 기억만 못 한다 */ } };

interface Props {
  post: Post;
  /** 점검 오류가 남아 복사를 막는 이유 */
  blocked: string;
  /** 글을 만드는 중 — 고치지 못한다 */
  busy: boolean;
  onPublished: (c: ChannelId, url: string) => void;
  /** 미리보기에서 고친 글자 */
  onEdit: (path: string, text: string) => void;
  /** 자료에서 뽑은 값을 눌렀을 때 */
  onFact: () => void;
  history: EditHistory;
}

/** ⑥ 채널별 미리보기·바로 고치기·복사 · 게시한 주소 · ⑦ 공지문 */
export default function ChannelTabs({ post, blocked, busy, onPublished, onEdit, onFact, history }: Props) {
  const def = POST_TYPES[post.type];
  const board = post.channels.includes('cadkorea') ? 'cadkorea' : post.channels.includes('itket') ? 'itket' : null;
  const [tab, setTab] = useState<Tab>(def.channels[0] === 'itket' && board ? 'itket' : 'blog');
  const [asText, setAsText] = useState(false);
  const [author, setAuthor] = useState(() => recall(AUTHOR));
  const folderKey = `postfy.folder.${post.brand ?? post.type}`;
  const [folder, setFolder] = useState(() => recall(folderKey));
  const [mark, setMark] = useState('');
  const itket = useMemo(() => renderItket(post), [post]);
  const digest = useMemo(() => renderDigest(post), [post]);
  const blog = useMemo(() => renderBlog(post, { tableAsText: asText }), [post, asText]);
  /** 고치는 화면에 보일 글 — 복사할 글과 같고 고칠 자리만 표시했다 */
  const edit = useMemo(() => {
    const { main } = filled(post);
    const h1 = (path: 'titleItket' | 'titleBlog', tag = '') => `<h1>${esc(tag)}${editMark(path, esc(main?.[path] ?? ''))}</h1>`;
    return {
      itket: renderItket(post, editMark).html,
      digest: h1('titleItket') + renderDigest(post, editMark).html,
      blog: h1('titleBlog', `${def.blogTag} `) + renderBlog(post, { tableAsText: asText, mark: editMark }).html,
    };
  }, [post, asText, def]);
  const social = useMemo(() => renderSocial(post), [post]);
  const notice = useMemo(() => renderNotice(post, author), [post, author]);
  const cards = filled(post).social?.cards ?? [];
  const sns = wantsSns(post);

  const done = (key: string, ok: boolean) => (setMark(ok ? key : `fail:${key}`), setTimeout(() => setMark(''), 2000));
  const btn = (key: string, label: string, go: () => Promise<boolean>, primary = false, stop = '') => (
    <Button key={key} variant={primary ? 'primary' : 'default'} icon={Copy} disabled={!!blocked || !!stop} onClick={async () => done(key, await go())}>
      {mark === key ? '복사됨' : mark === `fail:${key}` ? '복사 실패 — 다시 누르세요' : label}
    </Button>
  );
  const url = (c: ChannelId) => (
    <Field key={c} label={`${CHANNEL_NAME[c]} 게시한 주소`} hint={c === 'blog' && def.itket === 'digest' ? '자료실 요약 글의 「자세히 보러 가기」와 공지문에 들어갑니다.' : '게시한 뒤 붙여넣으면 공지문에 들어갑니다.'}>
      <TextInput value={post.published[c]?.url ?? ''} onChange={(e) => onPublished(c, e.target.value.trim())} placeholder="https://…" />
    </Field>
  );
  const box = (title: string, text: string, key: string) => (
    <div className="pf-text" key={key}>
      <div className="pf-text__head"><b>{title}</b>{btn(key, '복사', () => copyText(text))}</div>
      <pre>{text}</pre>
    </div>
  );
  const frame = (key: string, title: string, html: string, doc: (b: string) => string): ReactNode => (
    <EditFrame key={key} title={title} html={html} page={doc} off={busy ? '글을 만드는 중에는 고칠 수 없습니다.' : ''} read={(path) => readAt(post, path)} onEdit={onEdit} onFact={onFact} history={history} />
  );
  const noBlog = httpsOk(digest.blog) ? '' : digest.blog ? '블로그 글 주소가 https:// 로 시작하지 않습니다. 「네이버 블로그」에서 주소를 고치세요.' : '블로그 글 주소가 없습니다. 블로그에 먼저 올린 뒤 「네이버 블로그」에 주소를 넣으세요.';
  const tabs: { value: Tab; label: string }[] = [
    ...(board ? [{ value: 'itket' as const, label: board === 'cadkorea' ? '캐드코리아' : `아이티켓 ${itketBoard(post)}` }] : []),
    { value: 'blog', label: '네이버 블로그' },
    ...(sns || post.channels.includes('story') ? [{ value: 'sns' as const, label: sns ? 'SNS' : '인스타 스토리' }] : []),
    ...(cards.length ? [{ value: 'cards' as const, label: cards.length > 1 ? '카드 문구' : '단장 이미지' }] : []),
    { value: 'notice', label: '사내 공지' },
  ];
  // 자료실은 블로그 주소가 있어야 올릴 수 있으므로 블로그를 앞에
  if (def.itket === 'digest') tabs.splice(0, 2, tabs[1], tabs[0]);
  const now = tabs.some((t) => t.value === tab) ? tab : tabs[0].value;

  return (
    <section className="panel pf-channels">
      <h2 className="panel__title">채널별 복사 <small>게시는 사람이 합니다</small></h2>
      <p className="pf-why">올리는 순서: {def.order}</p>
      <Seg<Tab> aria-label="채널" value={now} onChange={setTab} items={tabs} />
      {blocked ? <Notice tone="warn" role="note">{blocked}</Notice> : !isApproved(post.status) && <Notice tone="info" role="note">아직 승인 전인 글입니다. 붙여넣어 보는 것은 괜찮지만, 게시는 위에서 승인한 뒤에 하세요.</Notice>}
      {now === 'itket' && board && (
        <>
          {def.itket === 'html' && (
            <>
              <p className="pf-title">{itket.title}</p>
              {frame('itket', '아이티켓 글 미리보기', edit.itket, page)}
              <p className="pf-why">구축사례 게시판 글쓰기에서 HTML 모드로 바꾼 뒤 붙여넣으세요. 저장한 다음 PC·휴대폰에서 이미지, 링크, 오탈자를 확인하세요.</p>
              <div className="actions pf-end">
                <Button icon={Download} disabled={!!blocked} onClick={() => save('itket.html', itket.html, 'text/html')}>HTML 파일</Button>
                {btn('it', '제목 복사', () => copyText(itket.title))}
                {btn('ih', 'HTML 복사', () => copyText(itket.html), true)}
              </div>
            </>
          )}
          {def.itket === 'digest' && (
            <>
              {frame('digest', '자료실 요약 글 미리보기', edit.digest, articlePage)}
              {noBlog ? <Notice tone="warn" role="note">{noBlog}</Notice> : <p className="pf-why">자료실 글쓰기에서 HTML 모드가 아니라 에디터 화면에 그대로 붙여넣으세요.</p>}
              <div className="actions pf-end">
                {btn('it', '제목 복사', () => copyText(digest.title))}
                {btn('ih', '요약 글 복사', () => copyRich(digest.html, digest.text), true, noBlog)}
              </div>
            </>
          )}
          {def.itket === 'title' && (
            <>
              {box(`${board === 'cadkorea' ? '캐드코리아 공지사항' : `아이티켓 ${itketBoard(post)}`} 제목`, filled(post).main?.titleItket ?? '', 'it')}
              <p className="pf-why">본문은 디자인한 이미지로 올리므로 제목만 드립니다. 이미지를 HTML 로 바꾸려면 Pagefy 를 쓰세요.</p>
            </>
          )}
          {url(board)}
        </>
      )}
      {now === 'blog' && (
        <>
          {frame(`blog${asText}`, '블로그 글 미리보기', edit.blog, articlePage)}
          <CheckField checked={asText} onChange={setAsText}>표를 「항목: 값」 줄글로 (에디터에서 표가 깨질 때)</CheckField>
          <ol className="pf-guide">
            <li>제목과 본문을 붙여넣고 [이미지: …] 자리에 사진을 넣습니다.</li>
            {def.footer && <li>하단 고정 양식은 기존 글의 수정 화면에서 복사해 붙입니다 (링크가 유지됩니다).</li>}
            {def.customer && <li>아이티켓에 없는 제품이면 제품 링크 대신 견적문의 배너를 씁니다.</li>}
          </ol>
          <div className="actions pf-end">
            {btn('bg', '해시태그 복사', () => copyText(blog.tags))}
            {btn('bt', '제목 복사', () => copyText(blog.title))}
            {btn('bh', '본문 복사', () => copyRich(blog.html, blog.text), true)}
          </div>
          {url('blog')}
        </>
      )}
      {now === 'sns' && (
        <>
          {sns && (
            <>
              {box('인스타그램 본문', social.instagram, 'si')}
              {box('인스타그램 댓글 (해시태그)', social.instagramComment, 'sc')}
              {url('instagram')}
              {box('페이스북', social.facebook, 'sf')}
              {url('facebook')}
            </>
          )}
          {box('인스타 스토리', social.story, 'ss')}
          <p className="pf-why">스토리: 휴대폰에서 게시물 공유 → 블로그 링크 스티커 추가 → 하이라이트에 보관</p>
        </>
      )}
      {now === 'cards' && (
        <>
          <div className="pf-cols">{cards.map((c, i) => box(cards.length > 1 ? `${i + 1}장 · ${c.role}` : c.role, cardText(c), `c${i}`))}</div>
          {cards.length > 1 && <p className="pf-why">바탕색: 방화벽·보안 하늘 / 컴퓨팅 네이비 / AI·고성능 퍼플 / 스토리지 민트 / 네트워크 블루그레이 / 조립서버 오렌지</p>}
          <div className="actions pf-end">
            {btn('ca', '전체 복사', () => copyText(cards.map((c, i) => `[${i + 1}장 ${c.role}]\n${cardText(c)}`).join('\n\n')), true)}
          </div>
        </>
      )}
      {now === 'notice' && (
        <>
          <Field label="작성자" hint="이 브라우저에 기억합니다."><TextInput value={author} placeholder="예: 홍길동 대리" onChange={(e) => { setAuthor(e.target.value); remember(AUTHOR, e.target.value); }} /></Field>
          {notice.missing.length > 0 && <Notice tone="warn" role="note">게시한 주소가 없는 채널: {notice.missing.map((c) => CHANNEL_NAME[c]).join(', ')} — 블로그를 뺀 채널은 주소가 없으면 공지문에서 빠집니다.</Notice>}
          {box('사내 공지문', notice.text, 'no')}
        </>
      )}
      <Fold summary="올린 뒤 마지막 확인 · 이미지 저장 폴더" className="fold">
        <ol className="pf-guide">{LAST.map((t) => <li key={t}>{t}</li>)}</ol>
        <div className="pf-folder">
          <Field label={`${def.name} 이미지 저장 폴더`} hint="공유 폴더 경로를 한 번 넣어 두면 이 브라우저가 글 종류별로 기억합니다. 서버에는 저장하지 않습니다.">
            <TextInput value={folder} autoComplete="off" spellCheck={false} placeholder="\\서버\폴더\…" onChange={(e) => { setFolder(e.target.value); remember(folderKey, e.target.value); }} />
          </Field>
          <Button icon={Copy} disabled={!folder} onClick={async () => done('fo', await copyText(folder))}>{mark === 'fo' ? '복사됨' : mark === 'fail:fo' ? '복사 실패 — 다시 누르세요' : '경로 복사'}</Button>
        </div>
      </Fold>
    </section>
  );
}
