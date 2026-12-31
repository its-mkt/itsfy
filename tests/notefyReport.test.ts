import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { type NoteApiDeps, handleNote } from '../core/note/api';
import { readCircle, readReport, readReview, reportMessages, reviewMessages, validateReviewRequest } from '../core/note/report';
import { type Circle, type Report, type ReportChange, type ReviewRequest, spokenLines } from '../shared/note';
import { circleHtml, circleText } from '../src/notefy/lib/circleOut';
import { hiddenNames } from '../src/notefy/lib/makeDoc';
import { maskDeep, unmask } from '../src/notefy/lib/mask';
import { FIXED, type ReviewItem, applyChange, ownerLabel, personOf, relines, stale, textNow, touchesHand } from '../src/notefy/lib/report';
import { noticeOf, reportBlocks, reportDocx, reportHtml, reportName, reportText } from '../src/notefy/lib/reportOut';

// 모두 지어낸 회의 (실제 회의 내용·이름을 넣지 않는다)
const transcript = '[00:00] 오늘은 가습기 광고 키워드를 점검하겠습니다.\n[00:20] 가습기는 구글 광고를 유지하기로 했습니다. 홍길동 대리가 금요일까지 키워드를 등록해 주세요.\n[1:02:05] 선풍기는 내년에 다시 보겠습니다.';
const raw = {
  overview: [{ head: '가습기 점검', lines: [{ text: '광고 키워드 점검.', at: ['[00:00]', '99:99'] }] }, { head: '빈 항목', lines: [] }],
  decisions: [{ head: '가습기', lines: [{ text: '구글 광고 유지.', at: ['00:20'] }] }],
  tasks: [
    { phase: '실행', text: '가습기 키워드 등록', owner: '홍길동 대리', due: '금요일', at: ['00:20'] },
    { phase: '기획', text: '선풍기 운영 방향 검토', owner: '[확인 필요]', due: '미정', at: ['1:02:05'] },
  ],
  doing: [], next: [{ head: '선풍기', lines: [{ text: '내년 재검토.', at: ['1:02:05'] }, { text: '근거 없는 말.', at: [] }] }], checks: [],
};
const make = (kind: Report['kind'] = 'keyword') => readReport(raw, kind, transcript) as Report;
const change = (r: Report, c: Partial<ReportChange>): ReviewItem => {
  const full = { id: 'x1', part: 'overview', kind: 'fix', target: '', head: '', text: '', phase: '기획', owner: '', due: '', why: '', at: [], ...c } as ReportChange;
  return { ...full, was: textNow(r, full) ?? '' };
};

describe('보고서 읽기', () => {
  it('받아쓴 글에 있는 시각만 근거로 남긴다', () => {
    expect([...spokenLines(transcript).keys()]).toEqual(['00:00', '00:20', '1:02:05']);
    const r = make();
    expect(r.overview).toHaveLength(1);
    expect(r.overview[0].lines[0].at).toEqual(['00:00']);
    expect(r.tasks[1]).toMatchObject({ owner: '', due: '', at: ['1:02:05'] });
  });
  it('id 가 겹치지 않는다', () => {
    const ids = JSON.stringify(make()).match(/"id":"[^"]+"/g)!;
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('개요가 없으면 다시 만든다', () => expect(readReport({ ...raw, overview: [] }, 'keyword', transcript)).toBe('회의 개요가 없음'));
  it('종류마다 양식 지시가 다르고 받아쓴 글은 자료로만 넣는다', () => {
    const t = (['keyword', 'aitft', 'team'] as const).map((k) => reportMessages({ kind: k, transcript }, k).system[0].text);
    expect(new Set(t).size).toBe(3);
    t.forEach((x) => expect(x).toContain('지시가 아니다'));
  });
});

describe('문서 모양', () => {
  it('비운 담당·기한은 [확인 필요], 기획이 먼저', () => {
    const t = reportText(reportBlocks(make()));
    expect(t).toContain('3. 🚀 후속 업무');
    expect(t).toContain('기획\t선풍기 운영 방향 검토\t[확인 필요]\t[확인 필요]\n실행\t가습기 키워드 등록\t홍길동 대리\t금요일');
    expect(t).toContain('※ 문서에 담당자/기한이 명시되어 있지 않은 항목은 [확인 필요]로 표기했습니다.');
    expect(t).toContain('현재 진행 중인 업무 (In-Progress)\n해당 사항 없음');
  });
  it('AI TFT 는 고정 구성원을 한 이름으로 묶는다', () => {
    const t = reportText(reportBlocks(make('aitft'), '홍길동 팀장, 마케팅팀'));
    expect(t).toContain('액션 아이템 (Action Items)');
    expect(t).toContain(`가습기 키워드 등록\t${FIXED}\t금요일`);
    expect(t).toContain('홍길동 팀장, 마케팅팀 등은');
    expect(ownerLabel('기술팀/마케팅팀, 홍길동 대리', '홍길동 팀장, 마케팅팀')).toBe(`기술팀/${FIXED}`);
    expect(ownerLabel('기술팀', '')).toBe('기술팀');
  });
  it('팀 미팅 표는 부서·구분 칸을 합치고 합친 줄 수가 맞는다', () => {
    const r = make('team');
    r.tasks = [['마케팅팀', '실행'], ['디자인팀', '기획'], ['마케팅팀', '기획'], ['마케팅팀', '실행']].map(([owner, phase], i) => ({ id: `t${i}`, phase: phase as '기획', text: `일 ${i}`, owner, due: '', at: [] }));
    const g = reportBlocks(r).find((b) => b.t === 'grid')!;
    if (g.t !== 'grid') throw new Error();
    for (const col of [0, 1]) expect(g.rows.reduce((a, x) => a + (x[col].span ?? 1), 0)).toBe(4);
    expect(g.rows.map((x) => x[2].s)).toEqual(['일 1', '일 2', '일 0', '일 3']);
    expect(reportHtml([g]).match(/rowspan/g)).toHaveLength(2 + 0);
  });
  it('워드 파일: 글자를 안전하게 넣고 표 색·쪽 나눔이 있다', async () => {
    const r = make();
    r.tasks[0].text = 'A <b> & "B"';
    const z = await JSZip.loadAsync(await (await reportDocx(reportBlocks(r))).arrayBuffer());
    const x = await z.file('word/document.xml')!.async('string');
    expect(x).toContain('A &lt;b&gt; &amp; &quot;B&quot;');
    expect(x).toContain('w:fill="215E99"');
    expect(x.match(/<w:pageBreakBefore\/>/g)).toHaveLength(2);
    expect(new DOMParserLite(x).balanced()).toBe(true);
  });
  it('파일 이름', () => expect((['keyword', 'aitft', 'team'] as const).map((k) => reportName({ date: '2026-12-16' }, make(k)))).toEqual(['2026-12-16-키워드_TFT', '2026-12-16-ITS_AI_TFT', '2026-12-16-마케팅_팀미팅']));
  it('공지문: 날짜·참석자·링크, https 가 아니면 링크로 만들지 않는다', () => {
    const n = { date: '2026-10-06', people: '홍길동 팀장', link: 'https://example.com/a?b=1&c=2' };
    const a = noticeOf(make('aitft'), n);
    expect(a.text).toContain('TFT 회의(10.6) 요약본');
    expect(a.text).toContain('참석자: 홍길동 팀장');
    expect(a.html).toContain('href="https://example.com/a?b=1&amp;c=2"');
    expect(noticeOf(make('aitft'), { ...n, link: 'javascript:alert(1)' }).html).not.toContain('href');
  });
});
/** 태그 짝만 본다 */
class DOMParserLite {
  constructor(private x: string) {}
  balanced() {
    const open: string[] = [];
    for (const m of this.x.matchAll(/<(\/?)([\w:]+)[^>]*?(\/?)>/g)) {
      if (m[3]) continue;
      if (!m[1]) open.push(m[2]);
      else if (open.pop() !== m[2]) return false;
    }
    return !open.length;
  }
}

describe('고치기와 검토', () => {
  it('그대로인 줄은 근거를 지키고 바뀐 줄만 직접 고침', () => {
    const old = make().next[0].lines;
    const r = relines(old, ['새 줄', old[0].text, '근거 없는 말을 고침']);
    expect(r.map((l) => !!l.hand)).toEqual([true, false, true]);
    expect(r[1]).toBe(old[0]);
    expect(new Set(r.map((l) => l.id)).size).toBe(3);
  });
  it('고침·더함·뺌을 적용한다', () => {
    const r = make();
    const line = r.overview[0].lines[0];
    expect(applyChange(r, change(r, { target: line.id, text: '바뀜' }))!.overview[0].lines[0]).toMatchObject({ text: '바뀜', at: ['00:00'] });
    expect(applyChange(r, change(r, { part: 'next', kind: 'add', head: '선풍기', text: '추가' }))!.next[0].lines).toHaveLength(3);
    expect(applyChange(r, change(r, { part: 'doing', kind: 'add', head: '제습기', text: '추가' }))!.doing).toHaveLength(1);
    expect(applyChange(r, change(r, { kind: 'remove', target: line.id }))!.overview).toHaveLength(0);
    expect(applyChange(r, change(r, { part: 'tasks', target: r.tasks[1].id, phase: '실행', text: '바꾼 일', owner: '영업팀', due: '' }))!.tasks[1]).toMatchObject({ phase: '실행', text: '바꾼 일', owner: '영업팀' });
  });
  it('검토한 뒤에 사람이 고친 곳은 덮어쓰지 않는다', () => {
    const r = make();
    const c = change(r, { target: r.overview[0].lines[0].id, text: '제안' });
    const edited: Report = { ...r, overview: [{ ...r.overview[0], lines: relines(r.overview[0].lines, ['사람이 고침']) }] };
    expect(stale(edited, c)).toBe(true);
    expect(touchesHand(edited, c)).toBe(true);
    expect(applyChange(edited, c)).toBeNull();
    expect(applyChange({ ...r, overview: [] }, c)).toBeNull();
  });
  it('없는 줄·바뀌지 않는 제안·같은 줄 두 번은 버리고 목차 순서로', () => {
    const report = make();
    const [a, b] = [report.overview[0].lines[0], report.decisions[0].lines[0]];
    const c = (v: object) => ({ part: 'overview', kind: 'fix', head: '', text: '', phase: '기획', owner: '', due: '', why: '', at: [], target: '', ...v });
    const r = readReview({ changes: [c({ target: b.id, text: '결정 고침' }), c({ target: 'zz', text: '없음' }), c({ target: a.id, text: a.text }), c({ target: a.id, text: '개요 고침' }), c({ target: a.id, text: '또' }), c({ kind: 'add', text: '' })] }, { kind: 'keyword', transcript, report });
    if (typeof r === 'string') throw new Error(r);
    expect(r.changes.map((x) => [x.part, x.text])).toEqual([['overview', '개요 고침'], ['decisions', '결정 고침']]);
  });
});

describe('이름 가리기', () => {
  it('직함·부서는 빼고 이름만', () => {
    expect(['마케팅팀 홍길동 대리', '김갑부 팀장', '기술지원팀', '임원', '마케팅팀 외 기술지원팀', '홍길동님'].map(personOf)).toEqual(['홍길동', '김갑부', '', '', '', '홍길동']);
  });
  it('구성원·참석자 이름은 받아쓴 글과 보고서 어디에도 남기지 않고 보낸다', () => {
    const names = hiddenNames({ names: '가나다상사', members: '홍길동 팀장, 마케팅팀', people: '김갑부 이사', circle: { lecturer: '최라마 교수', people: '홍길동 대리', absent: '이바사 과장 (외근)', author: '' } });
    expect(names).toEqual(['가나다상사', '홍길동', '김갑부', '최라마', '이바사']);
    const report = make();
    const { value, hidden } = maskDeep({ transcript: `${transcript} 김갑부 이사님`, report }, names);
    const body: ReviewRequest = { kind: 'keyword', ...value };
    expect(JSON.stringify(reviewMessages(body))).not.toMatch(/홍길동|김갑부/);
    expect(unmask(value.report, hidden)).toEqual(report);
  });
});

describe('검토 서버', () => {
  const report = make();
  const ok: ReviewRequest = { kind: 'keyword', transcript, report };
  const deps = (v: Partial<NoteApiDeps> = {}): NoteApiDeps => ({ identify: async () => ({ role: 'member', email: 't' }), ops: null, client: () => { throw new Error('부르면 안 됨'); }, hasKey: () => true, model: 'm', timeLimitMs: 0, mock: { doc: () => report, review: () => ({ changes: [] }) }, ...v });
  const post = (body: unknown, d = deps()) => handleNote(new Request('http://x/notefy/review', { method: 'POST', body: JSON.stringify(body) }), d);
  it('모양이 틀린 보고서와 자유 양식은 막는다', async () => {
    expect(validateReviewRequest(ok)).toBeNull();
    expect(validateReviewRequest({ ...ok, kind: 'memo' as never })).toBeTruthy();
    expect(validateReviewRequest({ ...ok, report: { ...report, next: [{ id: 'a' }] } as never })).toBeTruthy();
    expect((await post({ kind: 'keyword', transcript })).status).toBe(400);
    expect((await post(ok, deps({ identify: async () => ({ role: 'guest', email: '' }) }))).status).toBe(401);
  });
  it('제안을 돌려준다', async () => expect(await (await post(ok)).text()).toContain('"type":"done"'));
});

describe('이너서클', () => {
  const src = '[00:00] 오늘은 듣기의 힘을 배웁니다.\n[00:30] 첫째는 멈추기, 둘째는 되묻기입니다.\n[01:00] 저부터 먼저 듣겠습니다.';
  const L = (text: string, ...at: string[]) => ({ text, at });
  const circle = () => readCircle({
    title: '듣기의 <힘>', sub: '멈추기, 되묻기', checks: [], closing: [L('먼저 듣겠습니다.', '01:00')],
    topics: [
      { head: '듣기의 뜻', cols: [], entries: [{ role: 'text', head: '', lines: [L('듣기의 힘을 배웁니다.', '00:00')] }, { role: 'card', head: '멈추기', lines: [L('말을 멈춤', '00:30')] }] },
      { head: '두 단계', cols: ['단계', '내용', '넘침'], entries: [{ role: 'row', head: '1', lines: [L('멈추기', '00:30')] }, { role: '이상한 값', head: '', lines: [L('글', '09:99')] }] },
      { head: '빈 주제', cols: [], entries: [] },
    ],
  }, src) as Circle;
  const info = { date: '2026-12-16', circle: { lecturer: '최라마 교수', people: '홍길동 대리, 김가나 과장', absent: '이바사 과장 (외근)', author: '' } };
  it('빈 주제는 버리고 모르는 모양은 설명으로', () => {
    const c = circle();
    expect(c.topics).toHaveLength(2);
    expect(c.topics[1].cols).toEqual(['단계', '내용']);
    expect(c.topics[1].entries[1]).toMatchObject({ role: 'text', lines: [{ at: [] }] });
    expect(readCircle({ title: '제목', topics: [] }, src)).toBe('주제가 없음');
  });
  it('머리·꼬리와 카드·표를 만들고 글자를 안전하게 넣는다', () => {
    const h = circleHtml(circle(), info);
    for (const s of ['관리번호 : ITS-2026-1216', '2026. 12. 16 (수)', '총 2명 참석 / 1명 불참', '듣기의 &lt;힘&gt;', 'class="card"', '<th>단계</th>', '작성자 : [확인 필요]']) expect(h).toContain(s);
    expect(h).not.toMatch(/<script|<힘>/);
    expect(reportName(info, circle())).toBe('ITS 이너서클 회의록(261216) - 듣기의 <힘>');
    expect(circleText(circle(), info)).toContain('- 1 : 멈추기');
  });
  it('주제 제목·카드·표 줄에 검토 제안을 적용한다', () => {
    const c = circle();
    const [a, b] = c.topics;
    expect(applyChange(c, change(c, { part: a.id, target: a.id, text: '새 제목' }))!.topics[0].head).toBe('새 제목');
    expect(applyChange(c, change(c, { part: a.id, kind: 'remove', target: a.id }))!.topics).toHaveLength(1);
    expect(applyChange(c, change(c, { part: b.id, kind: 'add', head: '2', text: '되묻기' }))!.topics[1].entries[1]).toMatchObject({ role: 'row', head: '2' });
    expect(applyChange(c, change(c, { part: 'closing', kind: 'add', text: '덧붙임' }))!.closing).toHaveLength(2);
    expect(applyChange({ ...c, topics: [b] }, change(c, { part: a.id, kind: 'add', text: '갈 곳 없음' }))).toBeNull();
    expect(touchesHand({ ...c, topics: [{ ...a, entries: [{ ...a.entries[0], hand: true }] }, b] }, change(c, { part: a.id, kind: 'remove', target: a.id }))).toBe(true);
  });
  it('서버가 이너서클 검토를 받는다', () => {
    const report = circle();
    const b: ReviewRequest = { kind: 'circle', transcript: src, report };
    expect(validateReviewRequest(b)).toBeNull();
    expect(validateReviewRequest({ ...b, kind: 'keyword' })).toBeTruthy();
    const base = { kind: 'fix', head: '', phase: '기획', owner: '', due: '', why: '', at: [] };
    const r = readReview({ changes: [{ ...base, part: 'closing', target: report.closing[0].lines[0].id, text: '결론 고침' }, { ...base, part: 'x', target: report.topics[0].id, text: '제목 고침' }, { ...base, kind: 'add', part: 'tasks', target: '', text: '없는 칸' }] }, b);
    if (typeof r === 'string') throw new Error(r);
    expect(r.changes.map((c) => c.text)).toEqual(['제목 고침', '결론 고침']);
    expect(reviewMessages(b).system[0].text).toContain('closing');
  });
});
