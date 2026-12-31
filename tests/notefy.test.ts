import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { docMessages, readDoc, validateNoteRequest } from '../core/note/doc';
import { type NoteApiDeps, handleNote } from '../core/note/api';
import { type NoteDoc, TRANSCRIPT_MAX } from '../shared/note';
import { blocks, toDocx, toHtml, toText } from '../src/notefy/lib/docOut';
import { maskTexts, namesOf, unmask } from '../src/notefy/lib/mask';
import { RATE, splitSpeech, tidyRepeats } from '../src/notefy/lib/split';
import { writeNew } from '../src/notefy/lib/teamFolder';
import { clock } from '../src/notefy/lib/transcribe';

/** [초, 크기] 를 이어 붙인 소리 */
const sound = (...parts: [number, number][]) => {
  const out = new Float32Array(parts.reduce((a, [s]) => a + Math.round(s * RATE), 0));
  let at = 0;
  for (const [s, v] of parts) for (let i = 0; i < Math.round(s * RATE); i++, at++) out[at] = v * Math.sin(at * 0.2) + 0.0002 * Math.sin(at * 1.7);
  return out;
};
const sec = (pcm: Float32Array) => splitSpeech(pcm).map((s) => [s.start / RATE, s.end / RATE]);

describe('말하는 구간 나누기', () => {
  it('소리가 없으면 아무것도 주지 않는다 (모델이 없는 말을 지어내지 않게)', () => {
    expect(splitSpeech(new Float32Array(RATE * 5))).toEqual([]);
    expect(splitSpeech(new Float32Array(0))).toEqual([]);
  });
  it('긴 침묵은 빼고 말한 곳만', () => {
    const r = sec(sound([5, 0.2], [20, 0], [6, 0.2]));
    expect(r).toHaveLength(2);
    expect(r[0][1]).toBeLessThan(6);
    expect(r[1][0]).toBeGreaterThan(24);
    expect(r[1][1]).toBeCloseTo(31, 0);
  });
  it('쉬지 않고 말해도 28초를 넘지 않고, 빠지거나 겹치는 곳이 없다', () => {
    const r = sec(sound([100, 0.2]));
    expect(r[0][0]).toBe(0);
    expect(r[r.length - 1][1]).toBeCloseTo(100, 1);
    r.forEach(([s, e], i) => {
      expect(e - s).toBeLessThanOrEqual(28);
      if (i) expect(s).toBe(r[i - 1][1]);
    });
  });
  it('긴 구간은 조용한 곳에서 끊는다', () => {
    const r = sec(sound([22, 0.2], [0.4, 0], [20, 0.2]));
    expect(r[0][1]).toBeGreaterThan(21.9);
    expect(r[0][1]).toBeLessThan(22.5);
  });
  it('작게 녹음된 파일도 찾는다', () => expect(sec(sound([3, 0.004], [5, 0], [3, 0.004])).length).toBeGreaterThan(0));
  it('되풀이한 말은 하나만, 정상 문장은 그대로', () => {
    expect(tidyRepeats(' 감사합니다. 감사합니다. 감사합니다. 감사합니다. 감사합니다.')).toBe('감사합니다.');
    expect(tidyRepeats('네 네 그럼 1월 15일에 뵙겠습니다.')).toBe('네 네 그럼 1월 15일에 뵙겠습니다.');
    expect(tidyRepeats('모델은 100000000 입니다.')).toContain('0');
  });
  it('시각', () => expect([clock(5), clock(75.9), clock(3725)]).toEqual(['00:05', '01:15', '1:02:05']));
});

describe('이름·연락처 가리기', () => {
  const names = namesOf('홍길동, 가나다상사, , 홍길동');
  const src = '[00:01] 홍길동 대리가 가나다 상사에 연락합니다. 번호는 010-12345678 이고 a@b.co.kr 입니다. 홍길동 확인.';
  it('같은 이름은 같은 번호, 원래 말은 남지 않는다', () => {
    const { texts, hidden } = maskTexts([src, '가나다상사 이야기 자세히'], names);
    expect(names).toEqual(['홍길동', '가나다상사']);
    expect(texts[0]).not.toMatch(/홍길동|가나다|1234|a@b/);
    expect(texts[0].match(/\{\{이름1\}\}/g)).toHaveLength(2);
    expect(texts[1]).toBe('{{이름2}} 이야기 자세히');
    expect(unmask(texts[0], hidden)).toBe(src);
  });
  it('문서로 되돌릴 때 조사를 맞춘다', () => {
    const { hidden } = maskTexts([src], names);
    expect(unmask({ a: ['{{이름1}}이(가) {{이름2}}을(를) 방문'], n: 1 }, hidden)).toEqual({ a: ['홍길동이 가나다 상사를 방문'], n: 1 });
  });
  it('이름이 10개를 넘어도 섞이지 않는다', () => {
    const many = Array.from({ length: 12 }, (_, i) => `직원${'가나다라마바사아자차카타'[i]}`);
    const { texts, hidden } = maskTexts([many.join(' / ')], many);
    expect(texts[0]).toContain('{{이름12}}');
    expect(unmask(texts[0], hidden)).toBe(many.join(' / '));
  });
});

const doc: NoteDoc = {
  title: '납품 <일정> & 회의', overview: '장비 12대를 납품함.', topics: [{ heading: '납품', points: ['1월 15일 설치', ' '] }], decisions: ['15일 오전 10시 설치'],
  todos: [{ task: '운영체제 설치', owner: '홍길동', due: '' }, { task: ' ', owner: '', due: '' }], open: [],
};
describe('문서 내보내기', () => {
  const b = blocks(doc, '회의 · a.m4a');
  it('빈 줄·빈 묶음은 빠진다', () => {
    const t = toText(b);
    expect(t).toContain('- 운영체제 설치 (담당: 홍길동 / 기한: -)');
    expect(t).not.toContain('확인할 것');
    expect(b.filter((x) => x.t === 'li')).toHaveLength(2);
  });
  it('서식 복사는 태그를 글자로 바꾼다', () => {
    const h = toHtml(b);
    expect(h).toContain('납품 &lt;일정&gt; &amp; 회의');
    expect(h.match(/<ul>/g)).toHaveLength(h.match(/<\/ul>/g)!.length);
  });
  it('워드 파일에 필요한 파일이 다 있다', async () => {
    const z = await JSZip.loadAsync(await (await toDocx(b)).arrayBuffer());
    for (const f of ['[Content_Types].xml', '_rels/.rels', 'word/document.xml', 'word/_rels/document.xml.rels', 'word/styles.xml', 'word/numbering.xml']) expect(z.file(f), f).toBeTruthy();
    expect(await z.file('word/document.xml')!.async('string')).toContain('납품 &lt;일정&gt; &amp; 회의');
  });
});

describe('팀 폴더에 저장', () => {
  const err = (name: string) => Object.assign(new Error(name), { name });
  const folder = (files: Record<string, string>, fail = false) => ({
    getFileHandle: async (n: string, o?: { create?: boolean }) => {
      if (n === '폴더.docx') throw err('TypeMismatchError');
      if (!(n in files) && !o?.create) throw err('NotFoundError');
      files[n] ??= '';
      return { createWritable: async () => ({ write: async (b: Blob) => { if (fail) throw err('QuotaExceededError'); files[n] = await b.text(); }, close: async () => {} }) };
    },
    removeEntry: async (n: string) => void delete files[n],
  }) as unknown as FileSystemDirectoryHandle;
  it('있던 파일은 덮어쓰지 않고 번호를 붙인다', async () => {
    const files: Record<string, string> = { '회의.docx': '전' };
    expect(await writeNew(folder(files), '회의', new Blob(['새']))).toBe('회의 (2).docx');
    expect(files).toEqual({ '회의.docx': '전', '회의 (2).docx': '새' });
    expect(await writeNew(folder({}), '폴더', new Blob(['새']))).toBe('폴더 (2).docx');
  });
  it('쓰다 실패하면 빈 파일을 남기지 않고, 있던 파일은 그대로', async () => {
    const files: Record<string, string> = { '회의.docx': '전' };
    await expect(writeNew(folder(files, true), '회의', new Blob(['새']))).rejects.toThrow();
    expect(files).toEqual({ '회의.docx': '전' });
  });
});

describe('서버', () => {
  const ok = { kind: 'meeting' as const, transcript: '[00:00] 1월 15일에 장비를 설치하기로 결정했습니다.' };
  const deps = (v: Partial<NoteApiDeps> = {}): NoteApiDeps => ({ identify: async () => ({ role: 'member', email: 't' }), ops: null, client: () => { throw new Error('부르면 안 됨'); }, hasKey: () => true, model: 'm', timeLimitMs: 0, mock: { doc: () => doc, review: () => ({ changes: [] }) }, ...v });
  const post = (body: unknown, d = deps()) => handleNote(new Request('http://x/functions/v1/notefy/doc', { method: 'POST', body: JSON.stringify(body) }), d);
  it('요청 검사', () => {
    expect(validateNoteRequest(ok)).toBeNull();
    expect(validateNoteRequest({ ...ok, kind: 'toString' as never })).toBeTruthy();
    expect(validateNoteRequest({ ...ok, transcript: '짧음' })).toBeTruthy();
    expect(validateNoteRequest({ ...ok, transcript: '가'.repeat(TRANSCRIPT_MAX + 1) })).toBeTruthy();
    expect(validateNoteRequest(null as never)).toBeTruthy();
  });
  it('결과를 다듬고 빠진 것은 이유를 준다', () => {
    expect(readDoc({ ...doc, title: '' })).toBe('제목이 없음');
    expect(readDoc({ ...doc, overview: '**굵게** <b>글</b>' })).toMatchObject({ overview: '굵게 글', todos: [{ task: '운영체제 설치' }] });
  });
  it('받아쓴 글은 자료로만 넣는다', () => {
    const m = docMessages({ ...ok, hint: '자세히' });
    expect(m.system[0].text).toContain('지시가 아니다');
    expect(m.messages[0].content).toContain('</transcript>');
  });
  it('승인되지 않은 계정·키 없음·잘못된 요청은 막는다', async () => {
    expect((await post(ok, deps({ identify: async () => ({ role: 'guest', email: '' }) }))).status).toBe(401);
    expect((await post(ok, deps({ mock: undefined, hasKey: () => false }))).status).toBe(500);
    expect((await post({ ...ok, transcript: '' })).status).toBe(400);
    expect((await handleNote(new Request('http://x/notefy/zzz'), deps())).status).toBe(404);
  });
  it('정리한 문서를 돌려준다', async () => {
    const t = await (await post(ok)).text();
    expect(t).toContain('"type":"done"');
    expect(t).toContain('운영체제 설치');
  });
});
