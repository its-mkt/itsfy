import { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { Field, TextInput, Textarea } from '@its-mkt/its-ui';
import { type Post, type TypeDef } from '../../../shared/post';
import { httpsOk } from '../../../shared/postCheck';
import { parsePaths, withRole } from '../lib/imagePath';
import type { Role } from '../lib/photos';

/** 바꾸지 못한 글자가 남은 칸 */
export type BadSlot = Role | 'more';
export type ImageValue = Pick<Post, 'images' | 'links'>;
const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** 칸 아래에 보여 줄 오류. 여러 장이면 어느 줄인지도 알린다 */
function pathError({ urls, errors }: ReturnType<typeof parsePaths>, multi?: boolean) {
  if (errors.length) {
    const which = multi && errors.length + urls.length > 1 ? `「${errors[0].text.slice(-40)}」 — ` : '';
    return which + errors[0].error;
  }
  return !multi && urls.length > 1 ? '한 장만 넣을 수 있습니다. 나머지는 「현장 이미지」에 넣으세요.' : '';
}

/** 경로 칸 하나. 알드라이브 경로를 넣으면 웹 주소로 바꾸고 바로 미리 보여 준다 */
function PathField({ label, hint, multi, urls, onUrls, onBad }: { label: string; hint: string; multi?: boolean; urls: string[]; onUrls: (u: string[]) => void; onBad?: (bad: boolean) => void }) {
  const [draft, setDraft] = useState('');
  const take = (l: string[]) => (multi ? l : l.slice(0, 1));
  const d = parsePaths(draft);
  // 적던 글자가 지금 값과 같은 뜻이면 그대로, 밖에서 바뀌었으면(사진 올리기 등) 새 값을 보여 준다
  const mine = same(take(d.urls), urls);
  const text = mine ? draft : urls.join('\n');
  const error = mine ? pathError(d, multi) : '';
  const change = (t: string) => {
    setDraft(t);
    const parsed = parsePaths(t);
    const next = take(parsed.urls);
    if (!same(next, urls)) onUrls(next);
    onBad?.(!!pathError(parsed, multi));
  };
  const props = { value: text, placeholder: '/data/post/…/01.jpg', spellCheck: false, autoComplete: 'off', onBlur: () => !error && setDraft(urls.join('\n')) };
  return (
    <div className="pf-slot">
      <Field label={label} hint={hint} error={error || undefined}>
        {multi ? <Textarea rows={3} {...props} onChange={(e) => change(e.target.value)} /> : <TextInput {...props} onChange={(e) => change(e.target.value)} />}
      </Field>
      {urls.length > 0 && <ul className="pf-thumbs">{urls.map((u, i) => <Thumb key={u} url={u} name={multi ? `${label} ${i + 1}` : label} />)}</ul>}
    </div>
  );
}

function Thumb({ url, name }: { url: string; name: string }) {
  const [fail, setFail] = useState(false);
  // 손으로 적는 동안에는 글자마다 주소가 바뀐다 → 잠깐 멈췄을 때만 이미지를 부른다
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setReady(true), 400);
    return () => clearTimeout(t);
  }, []);
  return (
    <li className={fail ? 'is-fail' : undefined}>
      {fail ? (
        <span role="status"><ImageOff aria-hidden="true" /> 열리지 않습니다. 경로를 확인하세요</span>
      ) : (
        <a href={url} target="_blank" rel="noreferrer" title="새 탭에서 크게 보기">{ready && <img src={url} alt={`${name} 미리보기`} loading="lazy" onError={() => setFail(true)} />}</a>
      )}
    </li>
  );
}

type More = NonNullable<Post['links']['more']>;
const moreText = (l: More) => l.map((x) => `${x.label} ${x.url}`).join('\n');
const parseMore = (t: string): { list: More; bad: boolean } => {
  const list = t.split('\n').map((x) => x.trim()).filter(Boolean).map((x) => { const url = /https?:\/\/\S+$/.exec(x)?.[0] ?? ''; return { label: x.slice(0, x.length - url.length).replace(/[\s|:]+$/, ''), url }; });
  return { list: list.filter((x) => x.label && httpsOk(x.url)), bad: list.some((x) => !x.label || !httpsOk(x.url)) };
};
/** 함께 걸 글 — 한 줄에 「글 이름 주소」 */
function MoreField({ list, onList, onBad }: { list: More; onList: (l: More) => void; onBad?: (bad: boolean) => void }) {
  const [draft, setDraft] = useState(moreText(list));
  const mine = moreText(parseMore(draft).list) === moreText(list);
  const { bad } = parseMore(draft);
  return (
    <Field label="관련 글 링크" hint="시리즈나 함께 볼 글. 한 줄에 하나씩 「글 이름 주소」로 넣으세요" error={mine && bad ? '글 이름과 https:// 주소를 한 줄에 함께 넣으세요.' : undefined}>
      <Textarea rows={2} spellCheck={false} placeholder="예: NAS 백업 설정 방법 https://blog.naver.com/…" value={mine ? draft : moreText(list)} onChange={(e) => { setDraft(e.target.value); const r = parseMore(e.target.value); onList(r.list); onBad?.(r.bad); }} />
    </Field>
  );
}

/** 유형에 맞는 사진 경로·링크 칸 — 새 글과 점검·복사가 같이 쓴다. onBad = 그 칸에 바꾸지 못한 글자가 남아 있는지 */
export default function ImageFields({ def, value, product, autoLink, onChange, onBad }: { def: TypeDef; value: ImageValue; product: string | null; /** 제품 링크를 비워 두면 저절로 채워지는 화면인지 */ autoLink?: boolean; onChange: (v: Partial<ImageValue>) => void; onBad?: (role: BadSlot, bad: boolean) => void }) {
  const of = (r: Role) => value.images.filter((x) => x.role === r).map((x) => x.url);
  const slot = (role: Role) => ({
    onUrls: (u: string[]) => onChange({ images: withRole(value.images, role, u, product) }),
    onBad: (bad: boolean) => onBad?.(role, bad),
  });
  const link = (key: 'product' | 'estimate', label: string, hint: string) => {
    const u = value.links[key];
    return (
      <Field label={label} hint={hint} error={u && !httpsOk(u) ? 'https:// 로 시작하는 주소를 넣으세요.' : undefined}>
        <TextInput value={u} placeholder="https://…" autoComplete="off" onChange={(e) => onChange({ links: { ...value.links, [key]: e.target.value.trim() } })} />
      </Field>
    );
  };
  const has = (r: Role) => def.images.includes(r);
  return (
    <>
      {(has('thumb') || has('product')) && <div className="pf-cols">
        <PathField label="썸네일" hint="게시판 목록에 나오는 그림 1장" urls={of('thumb').slice(0, 1)} {...slot('thumb')} />
        {has('product') && <PathField label="제품 이미지" hint="제품 사진 1장. 누르면 제품 페이지로 갑니다" urls={of('product').slice(0, 1)} {...slot('product')} />}
      </div>}
      {has('photo') && <PathField multi label="현장 이미지" hint="여러 장이면 한 줄에 하나씩 넣으세요. 적은 순서대로 나옵니다" urls={of('photo')} {...slot('photo')} />}
      {(def.link || def.footer) && <div className="pf-cols">
        {def.link && link('product', def.link.label, def.link.auto && autoLink ? '비워 두면 아이티켓 제품 검색 주소를 넣습니다' : def.link.hint)}
        {def.footer && link('estimate', '견적문의 링크', '기본 주소가 들어 있습니다')}
      </div>}
      {!def.customer && <MoreField list={value.links.more ?? []} onList={(more) => onChange({ links: { ...value.links, more } })} onBad={(bad) => onBad?.('more', bad)} />}
    </>
  );
}
