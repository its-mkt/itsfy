import { useMemo, useState } from 'react';
import { Copy, Download } from 'lucide-react';
import { Button, Field, Notice, TextInput } from '@its-mkt/its-ui';
import { type ChannelId, type Post, CHANNEL_NAME } from '../../../shared/post';
import { filled, isApproved } from '../../../shared/postCheck';
import { CheckField, Seg } from '../../components/ui';
import { copyRich, copyText } from '../../lib/clipboard';
import { renderItket } from '../lib/render/itket';
import { renderBlog } from '../lib/render/blog';
import { cardText, cardsJson, renderNotice, renderSocial } from '../lib/render/social';

type Tab = 'itket' | 'blog' | 'sns' | 'cards' | 'notice';
const AUTHOR = 'postfy.author';
const FONT = '<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard-dynamic-subset.min.css">';
/** 스크립트 없이 격리해 보여 준다. 숨김 썸네일은 실제 스킨처럼 감춘다 */
const page = (body: string, css = '') => `<!doctype html><meta charset="utf-8">${FONT}<style>body{margin:16px;font-family:Pretendard,sans-serif;line-height:1.6}img{max-width:100%}.build_img_hidden,.button_wrap{display:none}.build_img_wrap{overflow-x:auto;gap:8px;margin-bottom:20px!important}.build_img_wrap img{max-width:60%}${css}</style>${body}`;

function save(name: string, text: string, type: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const readAuthor = () => { try { return localStorage.getItem(AUTHOR) ?? ''; } catch { return ''; } };

/** ⑥ 채널별 복사 · 게시한 주소 · ⑦ 공지문. blocked = 점검 오류가 남아 복사를 막는 이유 */
export default function ChannelTabs({ post, blocked, onPublished }: { post: Post; blocked: string; onPublished: (c: ChannelId, url: string) => void }) {
  const [tab, setTab] = useState<Tab>('itket');
  const [asText, setAsText] = useState(false);
  const [author, setAuthor] = useState(readAuthor);
  const [mark, setMark] = useState('');
  const itket = useMemo(() => renderItket(post), [post]);
  const blog = useMemo(() => renderBlog(post, { tableAsText: asText }), [post, asText]);
  const social = useMemo(() => renderSocial(post), [post]);
  const notice = useMemo(() => renderNotice(post, author), [post, author]);
  const cards = filled(post).social?.cards ?? [];

  const done = (key: string, ok: boolean) => (setMark(ok ? key : `fail:${key}`), setTimeout(() => setMark(''), 2000));
  const btn = (key: string, label: string, go: () => Promise<boolean>, primary = false) => (
    <Button key={key} variant={primary ? 'primary' : 'default'} icon={Copy} disabled={!!blocked} onClick={async () => done(key, await go())}>
      {mark === key ? '복사됨' : mark === `fail:${key}` ? '복사 실패 — 다시 누르세요' : label}
    </Button>
  );
  const url = (c: ChannelId) => (
    <Field key={c} label={`${CHANNEL_NAME[c]} 게시한 주소`} hint="게시한 뒤 붙여넣으면 공지문에 들어갑니다.">
      <TextInput value={post.published[c]?.url ?? ''} onChange={(e) => onPublished(c, e.target.value.trim())} placeholder="https://…" />
    </Field>
  );
  const box = (title: string, text: string, key: string) => (
    <div className="pf-text" key={key}>
      <div className="pf-text__head"><b>{title}</b>{btn(key, '복사', () => copyText(text))}</div>
      <pre>{text}</pre>
    </div>
  );

  return (
    <section className="panel pf-channels">
      <h2 className="panel__title">채널별 복사 <small>게시는 사람이 합니다</small></h2>
      <Seg<Tab> aria-label="채널" value={tab} onChange={setTab} items={[{ value: 'itket', label: '아이티켓' }, { value: 'blog', label: '네이버 블로그' }, { value: 'sns', label: 'SNS' }, { value: 'cards', label: '카드 문구' }, { value: 'notice', label: '사내 공지' }]} />
      {blocked ? <Notice tone="warn" role="note">{blocked}</Notice> : !isApproved(post.status) && <Notice tone="info" role="note">아직 승인 전인 글입니다. 붙여넣어 보는 것은 괜찮지만, 게시는 위에서 승인한 뒤에 하세요.</Notice>}
      {tab === 'itket' && (
        <>
          <p className="pf-title">{itket.title}</p>
          <iframe className="pf-frame" title="아이티켓 글 미리보기" sandbox="" srcDoc={page(itket.html)} />
          <p className="pf-why">구축사례 게시판 글쓰기에서 HTML 모드로 바꾼 뒤 붙여넣으세요. 저장한 다음 PC·휴대폰에서 이미지, 링크, 오탈자를 확인하세요.</p>
          <div className="actions pf-end">
            <Button icon={Download} disabled={!!blocked} onClick={() => save('itket.html', itket.html, 'text/html')}>HTML 파일</Button>
            {btn('it', '제목 복사', () => copyText(itket.title))}
            {btn('ih', 'HTML 복사', () => copyText(itket.html), true)}
          </div>
          {url('itket')}
        </>
      )}
      {tab === 'blog' && (
        <>
          <p className="pf-title">{blog.title}</p>
          <iframe className="pf-frame" title="블로그 글 미리보기" sandbox="" srcDoc={page(blog.html, 'body{max-width:720px}table{border-collapse:collapse;width:100%}td{border:1px solid #ddd;padding:8px}')} />
          <CheckField checked={asText} onChange={setAsText}>표를 「항목: 값」 줄글로 (에디터에서 표가 깨질 때)</CheckField>
          <ol className="pf-guide">
            <li>제목과 본문을 붙여넣고 [이미지: …] 자리에 사진을 넣습니다.</li>
            <li>하단 고정 양식은 기존 글의 수정 화면에서 복사해 붙입니다 (링크가 유지됩니다).</li>
            <li>아이티켓에 없는 제품이면 제품 링크 대신 견적문의 배너를 씁니다.</li>
          </ol>
          <div className="actions pf-end">
            {btn('bg', '해시태그 복사', () => copyText(blog.tags))}
            {btn('bt', '제목 복사', () => copyText(blog.title))}
            {btn('bh', '본문 복사', () => copyRich(blog.html, blog.text), true)}
          </div>
          {url('blog')}
        </>
      )}
      {tab === 'sns' && (
        <>
          {box('인스타그램 본문', social.instagram, 'si')}
          {box('인스타그램 댓글 (해시태그)', social.instagramComment, 'sc')}
          {url('instagram')}
          {box('페이스북', social.facebook, 'sf')}
          {url('facebook')}
          {box('인스타 스토리', social.story, 'ss')}
          <p className="pf-why">스토리: 휴대폰에서 게시물 공유 → 블로그 링크 스티커 추가 → 하이라이트에 보관</p>
        </>
      )}
      {tab === 'cards' && (
        <>
          <div className="pf-cols">{cards.map((c, i) => box(`${i + 1}장 · ${c.role}`, cardText(c), `c${i}`))}</div>
          <p className="pf-why">바탕색: 방화벽·보안 하늘 / 컴퓨팅 네이비 / AI·고성능 퍼플 / 스토리지 민트 / 네트워크 블루그레이 / 조립서버 오렌지</p>
          <div className="actions pf-end">
            <Button icon={Download} disabled={!!blocked} onClick={() => save('cards.json', cardsJson(post), 'application/json')}>cards.json</Button>
            {btn('ca', '전체 복사', () => copyText(cards.map((c, i) => `[${i + 1}장 ${c.role}]\n${cardText(c)}`).join('\n\n')), true)}
          </div>
        </>
      )}
      {tab === 'notice' && (
        <>
          <Field label="작성자" hint="이 브라우저에 기억합니다."><TextInput value={author} placeholder="예: 홍길동 대리" onChange={(e) => { setAuthor(e.target.value); try { localStorage.setItem(AUTHOR, e.target.value); } catch { /* 기억만 못 한다 */ } }} /></Field>
          {notice.missing.length > 0 && <Notice tone="warn" role="note">게시한 주소가 없는 채널: {notice.missing.map((c) => CHANNEL_NAME[c]).join(', ')} — 블로그를 뺀 채널은 주소가 없으면 공지문에서 빠집니다.</Notice>}
          {box('사내 공지문', notice.text, 'no')}
        </>
      )}
    </section>
  );
}
