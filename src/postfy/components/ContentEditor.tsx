import { useState } from 'react';
import { Plus, RefreshCw, Trash2 } from 'lucide-react';
import { Button, Field, TextInput, Textarea } from '@its-mkt/its-ui';
import { type MainContent, type Post, type Section, type SocialContent, NOTE_MAX, POST_TYPES } from '../../../shared/post';
import { Fold } from '../../components/ui';

interface Props { post: Post; disabled?: boolean; onMain: (m: MainContent) => void; onSocial: (s: SocialContent) => void; onRevise: (s: Section, note: string) => void; /** 다시 쓰기를 막는 이유 (요청에 실명이 있을 때 등) */ guard: (note: string) => string }

const rows = (s: string, w = 70) => Math.min(12, Math.max(1, s.split('\n').reduce((n, l) => n + Math.ceil((l.length + 1) / w), 0)));

/** 좁은 화면에서는 섹션을 접어 두고 고칠 것만 펼친다 */
const WIDE = () => window.matchMedia('(min-width: 861px)').matches;

/** ③ 글 고치기 — 글자만 고친다. 모양은 채널마다 코드가 만든다 */
export default function ContentEditor({ post, disabled, onMain, onSocial, onRevise, guard }: Props) {
  const main = post.main!;
  const social = post.social;
  const m = (v: Partial<MainContent>) => onMain({ ...main, ...v });
  const so = (v: Partial<SocialContent>) => social && onSocial({ ...social, ...v });
  const area = (label: string, value: string, set: (v: string) => void, hint?: string) => (
    <Field label={label} hint={hint}><Textarea rows={rows(value)} value={value} onChange={(e) => set(e.target.value)} /></Field>
  );
  return (
    <fieldset className="panel pf-content" disabled={disabled}>
      <h2 className="panel__title">글 고치기 <small>{'{{고객사}}'} 는 가린 이름으로, 은(는)·이(가)는 맞는 조사로 바뀝니다</small></h2>
      <div className="pf-cols">
        {area('아이티켓 제목', main.titleItket, (v) => m({ titleItket: v }))}
        {area('블로그 제목', main.titleBlog, (v) => m({ titleBlog: v }), `앞에 ${POST_TYPES[post.type].blogTag} 가 붙습니다.`)}
      </div>
      {main.sections.map((s) => (
        <SectionEditor key={s.id} s={s} onChange={(n) => m({ sections: main.sections.map((x) => (x.id === s.id ? n : x)) })} onRevise={(note) => onRevise(s, note)} guard={guard} />
      ))}
      <Fold summary="블로그 인사말·맺음말·해시태그" className="fold">
        {area('인사말', main.greeting, (v) => m({ greeting: v }))}
        {area('한 줄 요약', main.summary, (v) => m({ summary: v }))}
        {area('맺음말', main.closing, (v) => m({ closing: v }))}
        {area('해시태그', main.hashtags.join(' '), (v) => m({ hashtags: v.split(' ') }), '띄어쓰기로 나눕니다. 아이티스정보통신·아이티켓·itket 은 자동으로 붙습니다.')}
      </Fold>
      {social && (
        <Fold summary="SNS·카드·공지 문구" className="fold">
          {area('인스타그램', social.instagram, (v) => so({ instagram: v }))}
          {area('페이스북', social.facebook, (v) => so({ facebook: v }))}
          {area('인스타 스토리', social.story, (v) => so({ story: v }))}
          <div className="pf-cols">
            {social.cards.map((c, i) => {
              const set = (v: Partial<typeof c>) => so({ cards: social.cards.map((x, n) => (n === i ? { ...x, ...v } : x)) });
              return (
                <div className="pf-card" key={i}>
                  <b>{i + 1}장 · {c.role}</b>
                  <TextInput aria-label={`${i + 1}장 제목`} value={c.title} onChange={(e) => set({ title: e.target.value })} />
                  <Textarea aria-label={`${i + 1}장 문구`} rows={Math.max(2, c.lines.length)} value={c.lines.join('\n')} onChange={(e) => set({ lines: e.target.value.split('\n') })} />
                </div>
              );
            })}
          </div>
          <div className="pf-cols">
            {area('공지 소개 문장', social.noticeHeadline, (v) => so({ noticeHeadline: v }), '뒤에 「…에 업로드하였습니다.」가 이어집니다.')}
            {area('네이버 검색어', social.noticeKeyword, (v) => so({ noticeKeyword: v }))}
          </div>
        </Fold>
      )}
    </fieldset>
  );
}

function SectionEditor({ s, onChange, onRevise, guard }: { s: Section; onChange: (s: Section) => void; onRevise: (note: string) => void; guard: (note: string) => string }) {
  const [note, setNote] = useState('');
  const why = note.trim() && guard(note);
  const item = (i: number, v: Partial<Section['items'][number]>) => onChange({ ...s, items: s.items.map((x, n) => (n === i ? { ...x, ...v } : x)) });
  const plain = s.id === 'overview' || s.id === 'recommend'; // 이름 없이 한 줄씩
  return (
    <Fold className="pf-section" summary={s.heading || '제목 없는 섹션'} defaultOpen={WIDE()}>
      <Field label="섹션 제목"><TextInput value={s.heading} onChange={(e) => onChange({ ...s, heading: e.target.value })} /></Field>
      {s.paragraphs.map((p, i) => (
        <Textarea key={i} aria-label={`문단 ${i + 1}`} rows={rows(p, 90)} value={p} onChange={(e) => onChange({ ...s, paragraphs: s.paragraphs.map((x, n) => (n === i ? e.target.value : x)) })} />
      ))}
      {s.items.map((it, i) => (
        <div className={`pf-item${plain ? ' is-plain' : ''}`} key={i}>
          {!plain && <Textarea aria-label={`${i + 1}번 이름`} rows={rows(it.label, 20)} value={it.label} onChange={(e) => item(i, { label: e.target.value })} />}
          <Textarea aria-label={`${i + 1}번 내용`} rows={rows(it.text, plain ? 90 : 65)} value={it.text} onChange={(e) => item(i, { text: e.target.value })} />
          <Button size="sm" iconOnly icon={Trash2} aria-label={`${i + 1}번 삭제`} onClick={() => onChange({ ...s, items: s.items.filter((_, n) => n !== i) })} />
        </div>
      ))}
      <div className="pf-revise">
        <Button size="sm" icon={Plus} onClick={() => onChange({ ...s, items: [...s.items, { label: '', text: '' }] })}>항목 추가</Button>
        <TextInput aria-label={`${s.heading} 고칠 내용`} maxLength={NOTE_MAX} placeholder="이 섹션만 고칠 내용 (예: 더 짧게, 설치 과정을 강조)" value={note} onChange={(e) => setNote(e.target.value)} />
        <Button size="sm" icon={RefreshCw} disabled={!note.trim() || !!why} onClick={() => onRevise(note.trim())}>이 섹션 다시 쓰기</Button>
      </div>
      {why && <p className="msg msg--error" role="alert">{why}</p>}
    </Fold>
  );
}
