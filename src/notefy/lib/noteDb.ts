// 문서 저장 — 이 브라우저(IndexedDB)에만. 녹음 파일은 저장하지 않는다
import { type NoteDoc, type NoteKind, type Paper, REPORT_KINDS, isCircle } from '../../../shared/note';
import { readLocal, writeLocal } from '../../lib/util';
import type { ReviewItem } from './report';

/** absent: 「홍길동 대리 (외근)」처럼 사유를 함께 */
export interface CircleInfo { lecturer: string; people: string; absent: string; author: string }
const NOBODY: CircleInfo = { lecturer: '', people: '', absent: '', author: '' };

export interface Note {
  id: string;
  /** 만든 계정 id — 한 PC 를 여럿이 쓰면 자기 것만 보인다. 로그인 없이 쓰면 빈 값 */
  by: string;
  kind: NoteKind;
  fileName: string;
  seconds: number;
  /** 끝까지 받아썼는지 */
  complete: boolean;
  transcript: string;
  /** 정리할 때 가릴 이름 (쉼표로) */
  names: string;
  hint: string;
  /** 자유 양식 문서와 회의 보고서 중 마지막에 만든 하나만 있다 */
  doc: NoteDoc | null;
  report: Paper | null;
  /** 마지막 검토 결과 */
  review: ReviewItem[] | null;
  /** 회의 날짜 YYYY-MM-DD (보고서 파일 이름·공지) */
  date: string;
  /** AI TFT: 「고정 구성원」으로 묶을 사람 · 공지에 적을 참석자 · 회의 폴더 주소 */
  members: string;
  people: string;
  link: string;
  /** 이너서클 회의록 머리·꼬리에 들어가는 사람들 */
  circle: CircleInfo;
  costUsd: number;
  /** 팀 폴더에 마지막으로 저장한 것 */
  shared?: { name: string; folder: string; at: number };
  createdAt: number;
  updatedAt: number;
}

/** 다음 AI TFT 에서 다시 적지 않게 기억한다 — 이 브라우저에만, 계정별로 */
type Tft = Pick<Note, 'members' | 'people' | 'link'>;
const tftKey = (by: string) => `notefy-aitft:${by}`;
export const rememberTft = ({ by, members, people, link }: Note) => writeLocal(tftKey(by), { members, people, link });
const circleKey = (by: string) => `notefy-circle:${by}`;
/** 불참자는 매번 달라 기억하지 않는다 */
export const rememberCircle = (by: string, c: CircleInfo) => writeLocal(circleKey(by), { ...c, absent: '' });

const dayOf = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/** 보고서 양식이 생기기 전에 저장한 문서에 빈 칸을 채운다 */
const whole = (n: Note): Note => ({ ...n, report: n.report ?? null, review: n.review ?? null, date: n.date ?? dayOf(n.createdAt), members: n.members ?? '', people: n.people ?? '', link: n.link ?? '', circle: { ...NOBODY, ...n.circle } });

export const newNote = (file: File, kind: NoteKind, by: string): Note => {
  const now = Date.now();
  const tft = readLocal<Partial<Tft>>(tftKey(by), {});
  return { id: crypto.randomUUID(), by, kind, fileName: file.name, seconds: 0, complete: false, transcript: '', names: '', hint: '', doc: null, report: null, review: null, date: dayOf(file.lastModified || now), members: tft.members ?? '', people: tft.people ?? '', link: tft.link ?? '', circle: { ...NOBODY, ...readLocal<Partial<CircleInfo>>(circleKey(by), {}) }, costUsd: 0, createdAt: now, updatedAt: now };
};
export const titleOf = (n: Note) => (n.report ? isCircle(n.report) ? `이너서클 · ${n.report.title}` : `${n.date} ${REPORT_KINDS[n.report.kind].name}` : n.doc?.title) || n.fileName.replace(/\.[^.]+$/, '');

let dbp: Promise<IDBDatabase> | null = null;
const db = () =>
  (dbp ??= new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open('notefy', 1);
    r.onupgradeneeded = () => void r.result.createObjectStore('notes', { keyPath: 'id' });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  }).catch((e) => {
    dbp = null;
    throw e;
  }));
async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const t = (await db()).transaction('notes', mode);
  const r = f(t.objectStore('notes'));
  return new Promise((ok, no) => {
    t.oncomplete = () => ok(r.result);
    t.onabort = t.onerror = () => no(t.error ?? r.error);
  });
}

export const listNotes = async (by: string) => (await run<Note[]>('readonly', (s) => s.getAll())).filter((n) => n.by === by).map(whole).sort((a, b) => b.updatedAt - a.updatedAt);
export const getNote = async (id: string, by: string) => {
  const n = await run<Note | undefined>('readonly', (s) => s.get(id));
  return n?.by === by ? whole(n) : undefined;
};
export const putNote = (n: Note) => run('readwrite', (s) => s.put(n));
export const deleteNote = (id: string) => run('readwrite', (s) => s.delete(id));
