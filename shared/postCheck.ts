// Postfy 자동 점검 (docs/postfy-plan.md 11절) — 비용 없음. 순수 함수라 2단계에서 서버도 같은 코드로 승인 전에 다시 돌린다
import { type MainContent, type Post, type PostFacts, type SocialContent, POST_TYPES, claudeSections, dateOf, factOf, factsForWriting, hashOf, mainHashOf, unsupported, wantsSns } from './post.ts';
import { CUSTOMER, deepFill } from './josa.ts';
import { linksIn, unstyle } from './richText.ts';

export interface Finding {
  code: string;
  level: 'error' | 'warn';
  /** 어디 (예: 본문 「기대 효과」) */
  where: string;
  message: string;
  /** 걸린 글자 — 사람이 「확인함」으로 넘길 때의 열쇠 */
  text: string;
  /** 사람이 넘길 수 있는지. 실명·연락처·치환 표시는 넘길 수 없다 */
  canOverride: boolean;
}

/** 글에 쓸 이름 (가린 이름, 없으면 「고객사」) */
export const displayName = (p: Pick<Post, 'maskedCustomer'>) => p.maskedCustomer || '고객사';
export const filled = (p: Post): { main: MainContent | null; social: SocialContent | null; facts: PostFacts | null } => deepFill({ main: p.main, social: p.social, facts: p.facts }, displayName(p));
/** 이름을 가린 글인지 — 다시 열면 그 이름을 한 번 더 받아야 실명이 섞였는지 볼 수 있다 */
export const hidesName = (p: Post) => (!p.noCustomer && !p.revealCustomer) || p.sourceText.includes(CUSTOMER);

interface Piece { where: string; text: string; heading?: boolean }
export function pieces(p: Post): Piece[] {
  const { main, social } = filled(p);
  const out: Piece[] = [];
  const add = (where: string, ...t: (string | undefined)[]) => t.forEach((text) => text && out.push({ where, text: unstyle(text) }));
  const def = POST_TYPES[p.type];
  if (main) {
    // 쓰지 않는 칸은 고칠 곳도 없으므로 점검하지 않는다 (실명은 checkPost 가 따로 본다)
    if (def.itket) add('아이티켓 제목', main.titleItket);
    add('블로그 제목', main.titleBlog);
    if (def.customer) add('한 줄 요약', main.summary);
    add('블로그 인사말', main.greeting);
    add('블로그 맺음말', main.closing);
    for (const s of main.sections) {
      const w = `본문 「${s.heading || s.id}」`;
      add(w, s.heading, ...s.paragraphs, ...s.items.flatMap((i) => [i.label, i.text]), ...(s.table ? [...s.table.headers, ...s.table.rows.flat()] : []));
    }
    add('해시태그', ...main.hashtags);
  }
  if (social) {
    add('인스타그램', social.instagram);
    add('페이스북', social.facebook);
    add('스토리', social.story);
    add('자료실 요약', ...social.digest);
    social.cards.forEach((c, i) => add(`카드 ${i + 1}장`, c.title, ...c.lines));
    add('공지문', social.noticeHeadline, social.noticeKeyword);
  }
  return out;
}

/** 승인할 때 확인한 글이 무엇인지 — 글·이미지·주소가 바뀌면 달라진다 */
export const contentHash = (p: Post) => hashOf([p.main, p.social, p.images, p.links, p.maskedCustomer, p.label]);

export const isApproved = (s: Post['status']) => s === 'approved' || s === 'published';
/** 올릴 채널의 게시 주소가 모두 들어왔는지 */
export const allPosted = (p: Pick<Post, 'channels' | 'published'>) => p.channels.length > 0 && p.channels.every((c) => c === 'story' /* 하루 뒤 사라져 주소가 없다 */ || httpsOk(p.published[c]?.url ?? ''));
/** 승인한 글의 상태 — 게시 주소가 모두 있으면 「게시 완료」 */
export const approvedStatus = (p: Pick<Post, 'channels' | 'published'>) => (allPosted(p) ? ('published' as const) : ('approved' as const));

/** 검토·승인·게시한 뒤 글이 바뀌면 다시 확인해야 한다. 승인하지 않은 글은 「게시 완료」가 될 수 없다 (화면·서버가 같이 쓴다) */
export function settle(before: Post, after: Post): Post {
  const same = isApproved(after.status) ? isApproved(before.status) : after.status === 'review' && before.status === 'review';
  const moved = same && contentHash(before) !== contentHash(after);
  if (isApproved(after.status) && after.approvedAt && !moved) return { ...after, status: approvedStatus(after) };
  const status = moved || isApproved(after.status) ? (after.main ? 'generated' : after.facts ? 'facts' : 'draft') : after.status;
  return { ...after, status, approvedAt: null, approvedBy: null };
}

/** 이 글자에 고객사 이름이 있는지 — 있으면 그 이름 */
export function nameIn(text: string, names: string[]): string | null {
  const t = norm(text);
  return names.find((n) => {
    const c = norm(n.replace(/\(\s*주\s*\)|㈜|주식회사/g, ''));
    return c.length >= 2 && t.includes(c);
  }) ?? null;
}
/** 되돌리기용 글 — 서버에 저장은 되지만 Claude 에게는 보내지 않는다 */
export const PREV = '직전 글 (되돌리기용)';

const norm = (s: string) => s.toLowerCase().replace(/[®™]/g, '').replace(/(\d),(?=\d{3})/g, '$1').replace(/[\s\-_–]/g, '');
const UNIT = 'GB|TB|MB|PB|GHz|MHz|TOPS|Gbps|Mbps|kVA|VA|kW|W|U|EA|K|RPM|인치|대|개|식|세트|명|층|호|만원|원|포트|채널|코어|스레드|년|월|일|시간|분|초|%|퍼센트|배|mm|cm|kg|m²|㎡|평';
const NUM = new RegExp(`(?<![A-Za-z\\d.])\\d[\\d,]*(?:\\.\\d+)?\\s?(?:${UNIT})(?![A-Za-z])`, 'gi');
/** 모델명 — 영문과 숫자가 섞인 말 (RTX 5090 · Z4 G5 · W5-2445 · DDR5). 「NAS 2차 백업」처럼 순서를 세는 숫자는 아니다 */
const MODEL = /(?<![A-Za-z\d])(?:[A-Za-z]{2,}[\s-]\d[\w-]*(?![\w-]|차|단계|가지|번|종|회|곳)|[A-Za-z]+\d[\w-]*|\d+[A-Za-z]+\d[\w-]*)/g;
const MEASURE = new RegExp(`[\\s-]\\d[\\d.]*(?:${UNIT})$`, 'i');
/** 널리 쓰는 말이라 사실로 보지 않는 것 */
const GENERIC = new Set(['3d', '2d', '4k', '8k', 'm2', 'mp4', 'mp3', 'h264', 'h265', 'web3', 'b2b', 'b2c', '365일', '24시간', '1대1']);

/** 띄어쓰기는 남긴 비교용 글자 — 붙이면 「D7 24GB」가 「724GB」로 읽힌다 */
const plain = (s: string) => s.toLowerCase().replace(/[®™]/g, '').replace(/(\d),(?=\d{3})/g, '$1');

/** 확인된 사실(factBlob)에 없는 숫자·모델명 */
export function unknownNumbers(text: string, blob: string): string[] {
  const found = new Set<string>();
  const has = (t: string) => {
    const n = norm(t).replace(/퍼센트$/, '%');
    if (GENERIC.has(n)) return true;
    // 글자 사이의 띄어쓰기·하이픈은 무시하고, 앞에 숫자가 이어지면 다른 값이다 (13대 안의 3대)
    const body = [...n].map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s\\-_–]*');
    return new RegExp((/\d/.test(n[0]) ? '(?<![\\d.])' : '(?<![a-z])') + body + (/\d$/.test(n) ? '(?!\\d)' : '')).test(blob);
  };
  for (const m of text.matchAll(NUM)) if (!has(m[0])) found.add(m[0].trim());
  // 「Blackwell 24GB」는 모델명이 아니라 이름 + 용량 — 용량은 위에서 봤다
  for (const m of text.matchAll(MODEL)) if (!MEASURE.test(m[0]) && !has(m[0])) found.add(m[0].trim());
  return [...found];
}

/** 사실에 있는 글자를 한 줄로. 날짜는 여러 꼴(2026-12-17 → 2026년 · 12월 · 17일)로 */
export function factBlob(p: Post, /** 원본 자료는 빼고 뽑은 값만 */ only = false): string {
  if (!p.facts) return '';
  const raw = [JSON.stringify(factsForWriting(p.facts))];
  const dates = (s: string) => {
    for (const m of s.matchAll(/(\d{4})\s*[-./년]\s*(\d{1,2})(?:\s*[-./월]\s*(\d{1,2}))?/g)) raw.push(`|${m[1]}년|${+m[2]}월|${m[2]}월|`, m[3] ? `${+m[3]}일|${m[3]}일|` : '');
  };
  // 원본 자료를 보고 쓰는 글은 자료에 있는 숫자도 맞는 값이다
  if (!only && !POST_TYPES[p.type].customer) (raw.push(p.sourceText), dates(p.sourceText));
  for (const f of p.facts.facts) {
    dates(f.value ?? '');
    // 「3」처럼 단위 없이 적은 수량
    if (f.key === 'quantity') for (const m of (f.value ?? '').matchAll(/\d+/g)) raw.push(`|${m[0]}대|${m[0]}개|${m[0]}식|${m[0]}ea|`);
  }
  return plain(raw.join(' '));
}

const SUPER = /최고|유일|1위|완벽|업계\s?최초|국내\s?최초|100\s?%|압도적/g;
const ASSERT = /(?:향상|단축|절감|개선|감소|증가|해결|제거)(?:되었|됐|했|하였|시켰)|(?:빨라|높아|줄어)(?:졌|들었)/g;
// 「은(는)」은 우리가 시킨 표기가 이름에 붙지 않고 남은 것
const LEFTOVER = /\{\{|\}\}|은\(는\)|이\(가\)|을\(를\)|과\(와\)|\(으\)로|확인 ?필요|\[삭제됨\]|게시 전|TODO|미정\)/g;
const CONTACT = /[\w.+-]+@[\w-]+\.[\w.-]+|(?<!\d)01[016789][-.\s]?\d{3,4}[-.\s]?\d{4}(?!\d)/g;

/** 자료실 요약 길이 — 권장 500~770자에서 조금 벗어난 것은 넘긴다 */
const DIGEST = [400, 900];
export const TITLE_MAX = 60;
export const CARD_LINE_MAX = 28;
export const CARD_LINES_MAX = 5;

export const httpsOk = (u: string) => {
  try {
    return new URL(u).protocol === 'https:' && !/\s/.test(u);
  } catch {
    return false;
  }
};

/** 공개되는 주소들 — 폴더·파일 이름에 든 이름도 찾게 글자로 풀어 둔다. 주소 칸을 늘리면 여기에 더한다 (새 글 화면과 C01 이 같이 쓴다) */
export const addressPieces = (p: Pick<Post, 'images' | 'links'>): Piece[] => [
  ...p.images.map((i) => ({ where: '이미지 주소', text: safeDecode(i.url) })),
  { where: '제품 링크', text: safeDecode(p.links.product) },
  { where: '견적문의 링크', text: safeDecode(p.links.estimate) },
  ...(p.links.more ?? []).map((l) => ({ where: '관련 링크', text: `${l.label} ${safeDecode(l.url)}` })),
];

export interface CheckContext {
  /** 글에 있으면 안 되는 이름 — 고객사 실명과 함께 가릴 이름 (화면 메모리에만 있다) */
  names: string[];
  /** 오늘 (YYYY-MM-DD, 한국 시각) — 시험에서만 넣는다 */
  today?: string;
}

export function checkPost(p: Post, { names, today = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10) }: CheckContext): Finding[] {
  const out: Finding[] = [];
  const seen = new Set<string>();
  const add = (code: string, level: Finding['level'], where: string, message: string, text: string, canOverride = level === 'warn') => {
    const k = `${code}|${where}|${text}`;
    if (!seen.has(k)) (seen.add(k), out.push({ code, level, where, message, text, canOverride }));
  };
  const all = pieces(p);
  const def = POST_TYPES[p.type];

  // C01 실명 (「실명 공개」면 화면이 함께 가릴 이름만 넘긴다)
  {
    const extra: Piece[] = [...p.images.map((i) => ({ where: '이미지 설명', text: i.alt })), { where: '글 이름', text: p.label }, ...addressPieces(p)];
    // 저장·전송되는 것은 모두 본다 — 뽑은 값 칸, 게시 주소, 되돌리기용 직전 글
    for (const f of p.facts?.facts ?? []) extra.push({ where: `뽑은 값 「${f.label}」`, text: `${f.label} ${f.value ?? ''}` });
    for (const s of p.facts?.specs ?? []) extra.push({ where: `사양 「${s.label || s.group}」`, text: `${s.group} ${s.label} ${s.value}` });
    for (const s of p.facts?.steps ?? []) extra.push({ where: `작업 단계 「${s.title}」`, text: `${s.title} ${s.detail}` });
    for (const x of Object.values(p.published)) extra.push({ where: '게시한 주소', text: safeDecode(x.url) });
    if (p.main && !def.itket) extra.push({ where: '아이티켓 제목', text: unstyle(p.main.titleItket) });
    if (p.main && !def.customer) extra.push({ where: '한 줄 요약', text: unstyle(p.main.summary) });
    for (const u of linksIn(JSON.stringify([p.main, p.social]))) extra.push({ where: '본문에 건 링크', text: safeDecode(u) });
    const prev = p.prevContent ? JSON.stringify([p.prevContent.main, p.prevContent.social]) : '';
    for (const n of names) {
      for (const x of [...all, ...extra]) if (nameIn(x.text, [n])) add('C01', 'error', x.where, `고객사 이름이 그대로 있습니다. 가린 이름으로 바꾸세요.`, n, false);
      if ([unstyle(prev), ...linksIn(prev).map(safeDecode)].some((t) => nameIn(t, [n]))) add('C01', 'error', PREV, `남겨 둔 직전 글에 고객사 이름이 있습니다. 「점검·복사」 맨 아래에서 「직전 글과 바꾸기」를 눌러 고치세요.`, n, false);
    }
  }
  const blob = factBlob(p);
  /** 프로모션은 기간·할인율이 틀리면 안 된다 → 원본에만 있고 뽑은 값에 없는 숫자도 알린다 */
  const strict = p.type === 'promo' ? factBlob(p, true) : '';
  for (const x of all) {
    for (const m of x.text.matchAll(LEFTOVER)) add('C02', 'error', x.where, `치환 표시나 메모가 남아 있습니다. 지우거나 고치세요.`, m[0], false);
    for (const t of unknownNumbers(x.text, blob)) add('C03', 'error', x.where, `${def.customer ? '뽑은 값에' : '원본 자료에'} 없는 숫자·모델명입니다. 고치거나, 맞는 값이면 「확인함」을 누르세요.`, t, true);
    if (strict) for (const t of unknownNumbers(x.text, strict)) if (!unknownNumbers(t, blob).length) add('C03', 'warn', x.where, '원본 자료에는 있지만 뽑은 값에는 없는 숫자입니다. 기간·혜택과 맞는지 확인하세요.', t);
    for (const m of x.text.matchAll(CONTACT)) add('C05', 'error', x.where, `연락처가 들어 있습니다. 지우세요.`, m[0], false);
    for (const m of x.text.matchAll(SUPER)) add('C09', 'warn', x.where, `단정하는 표현입니다. 근거가 없으면 바꾸세요.`, m[0]);
    if (x.where !== '블로그 제목') for (const m of x.text.matchAll(ASSERT)) add('C09', 'warn', x.where, `측정값 없이 결과로 단정했습니다. 「~을 기대할 수 있습니다」로 바꾸는 것이 안전합니다.`, m[0]);
  }
  // C04 섹션
  if (p.main) {
    const got = p.main.sections.map((s) => s.id);
    const want = claudeSections(p.type).filter((s) => !s.optional || got.includes(s.id));
    if (got.join() !== want.map((s) => s.id).join()) add('C04', 'error', '본문', '섹션이 빠졌거나 순서가 다릅니다. 글을 다시 만드세요.', got.join(', ') || '없음', false);
    for (const w of want) {
      const s = p.main.sections.find((x) => x.id === w.id);
      if (!s) continue;
      const n = s.items.filter((i) => i.text.trim()).length;
      if (s.table && !s.paragraphs.some((t) => t.trim())) add('C10', 'warn', `본문 「${s.heading}」`, '제목 바로 뒤에 표가 옵니다. 표 앞에 설명 문단을 넣으세요.', w.id);
      if (!n && !s.table && !s.paragraphs.some((t) => t.trim())) add('C04', 'error', `본문 「${w.heading}」`, '내용이 비어 있습니다.', w.id, false);
      else if (n < (w.min ?? 0) || n > (w.max ?? 99)) add('C04', 'warn', `본문 「${w.heading}」`, `항목이 ${n}개입니다 (권장 ${w.min === w.max ? w.min : `${w.min}~${w.max}`}개).`, w.id);
    }
    for (const [w, t] of [...(def.itket ? [['아이티켓 제목', p.main.titleItket]] : []), ['블로그 제목', p.main.titleBlog]]) {
      if (!t.trim()) add('C04', 'error', w, '제목이 비어 있습니다.', w, false);
      if ([...t].length > TITLE_MAX) add('C11', 'warn', w, `제목이 ${[...t].length}자입니다 (${TITLE_MAX}자 이내 권장).`, w);
    }
  }
  if (p.social) {
    if (wantsSns(p) && !(p.social.instagram.trim() && p.social.facebook.trim())) add('C04', 'error', 'SNS', '인스타그램·페이스북 문구가 없습니다. 「SNS 문구 다시 만들기」를 누르세요.', 'sns', false);
    else if (wantsSns(p) && p.social.cards.length !== def.cards.length) add('C04', 'warn', '카드 문구', `카드가 ${p.social.cards.length}장입니다 (정해진 장수 ${def.cards.length}장).`, 'cards');
    p.social.cards.forEach((c, i) => {
      if (c.lines.length > CARD_LINES_MAX) add('C11', 'warn', `카드 ${i + 1}장`, `${c.lines.length}줄입니다 (${CARD_LINES_MAX}줄 이내 권장).`, 'lines');
      for (const l of c.lines) if ([...l].length > CARD_LINE_MAX) add('C11', 'warn', `카드 ${i + 1}장`, `한 줄이 ${[...l].length}자입니다 (${CARD_LINE_MAX}자 이내 권장).`, l);
    });
  }
  if (def.itket === 'digest' && p.social) {
    const n = [...p.social.digest.map(unstyle).join('')].length;
    if (!n) add('C04', 'error', '자료실 요약', '아이티켓 자료실에 올릴 요약이 없습니다. 「SNS 문구 다시 만들기」를 누르세요.', 'digest', false);
    else if (n < DIGEST[0] || n > DIGEST[1]) add('C11', 'warn', '자료실 요약', `요약이 ${n}자입니다 (500~770자 권장).`, 'digest');
  }
  // C06 프로모션 기간
  if (p.type === 'promo' && p.facts) {
    const [from, to] = [factOf(p.facts, 'periodStart'), factOf(p.facts, 'periodEnd')];
    if (!from || !to) add('C06', 'error', '프로모션 기간', '시작일이나 종료일이 없습니다. 「원본 자료」의 「자료에서 뽑은 값」에 넣으세요. 끝나는 날을 정하지 않았으면 종료일에 「별도 공지까지」처럼 적으세요.', 'period', false);
    else if (/^\d{4}-\d{2}-\d{2}$/.test(to) && to < today) add('C06', 'error', '프로모션 기간', '이미 끝난 프로모션입니다. 날짜를 확인하고, 맞으면 「확인함」을 누르세요.', to, true);
  }
  if (p.type === 'monthly' && !p.consent) add('C16', 'error', '직원 이름', '이름이 나오는 직원에게 공개 동의를 받았는지 확인하지 않았습니다. 새 글에서 동의를 확인하고 다시 만드세요.', 'consent', false);
  const main: [string, string][] = def.link && (def.link.need || p.links.product) ? [[def.link.auto ? '제품 링크' : def.link.label, p.links.product]] : [];
  for (const [w, u] of [...main, ...(def.footer ? [['견적문의 링크', p.links.estimate]] : []), ...(p.links.more ?? []).map((l) => ['관련 링크', l.url]), ...p.images.map((i) => ['이미지 주소', i.url])] as [string, string][]) if (!httpsOk(u)) add('C07', 'error', w, '주소가 비었거나 https:// 로 시작하지 않습니다.', u || '(비어 있음)', false);
  // C08 표기 — 제품명 안의 영문(사실에 있는 것)은 둔다
  const EN: [RegExp, string][] = [[/(?<![A-Za-z])Server(?![A-Za-z])/i, '서버'], [/(?<![A-Za-z])Workstation(?![A-Za-z])/i, '워크스테이션'], [/(?<![A-Za-z])Storage(?![A-Za-z])/i, '스토리지']];
  for (const [re, ko] of EN) for (const x of all) if (x.where !== '해시태그' && re.test(x.text) && !blob.includes(re.source.includes('Server') ? 'server' : re.source.includes('Work') ? 'workstation' : 'storage')) add('C08', 'warn', x.where, `일반 명사는 한글(${ko})로 씁니다.`, x.text.match(re)![0]);
  if (p.images.some((i) => !i.alt.trim())) add('C12', 'warn', '이미지', '설명(alt)이 없는 이미지가 있습니다.', 'alt');
  if (p.main && def.images.includes('photo') && !p.images.some((i) => i.role === 'photo')) add('C12', 'warn', '이미지', '현장 사진이 없습니다. 아이티켓 글에서 사진 칸이 빠집니다.', 'photo');
  if (p.main && def.images.includes('thumb') && !p.images.some((i) => i.role === 'thumb')) add('C12', 'warn', '이미지', '목록 썸네일이 없습니다. 게시판 목록에 그림이 나오지 않습니다.', 'thumb');
  if (p.facts) {
    for (const c of p.facts.conflicts) add('C13', 'error', '뽑은 값', '자료 안에서 서로 다른 값입니다. 「원본 자료」의 「자료에서 뽑은 값」에서 맞는 값을 정하세요.', c, false);
    for (const u of unsupported(p.facts, p.sourceText)) add('C13', 'error', '뽑은 값', '원본 자료에서 근거를 찾지 못했습니다. 「원본 자료」의 「자료에서 뽑은 값」에서 고치거나 「맞음」을 누르세요.', u, false);
    if (def.customer && !dateOf(p.facts)) add('C13', 'warn', '뽑은 값', '날짜가 없어 고객사 칸에 날짜가 빠집니다.', 'date');
  }
  if (p.main && p.facts && p.factsHash && p.factsHash !== hashOf(factsForWriting(p.facts))) add('C15', 'error', '본문', '글을 만든 뒤 뽑은 값이 바뀌었습니다. 글을 다시 만드세요.', 'facts', true);
  if (p.main && p.social && p.mainHash && p.mainHash !== mainHashOf(p.main)) add('C15', 'warn', 'SNS·카드', '문구를 만든 뒤 본문이 바뀌었습니다. 필요하면 SNS 문구를 다시 만드세요.', 'main');
  // C14 이 글로 실명을 확인했는지 — 이름은 이 화면 메모리에만 있어, 다시 열면 한 번 더 넣어야 한다
  if (p.main && hidesName(p) && !names.length && p.nameCheck?.contentHash !== contentHash(p)) add('C14', 'error', '고객사', '가린 이름을 다시 입력해야 글에 실명이 없는지 확인할 수 있습니다.', 'name', false);
  // 오류를 위로
  return out.filter((f) => !(f.canOverride && p.overrides.some((o) => o.code === f.code && o.text === f.text))).sort((a, b) => Number(a.level === 'warn') - Number(b.level === 'warn'));
}

function safeDecode(u: string) {
  try {
    return decodeURIComponent(u);
  } catch {
    return u;
  }
}
