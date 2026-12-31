// Claude 구조화 출력용 JSON 스키마 (Node·Deno 공용). 개수·길이는 API 가 지켜 주지 않아 validate.ts 에서 본다
import { type ReadyType, CATEGORIES, POST_TYPES, claudeSections } from '../../shared/post.ts';

type S = Record<string, unknown>;
const obj = (properties: Record<string, S>): S => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const arr = (items: S): S => ({ type: 'array', items });
const str: S = { type: 'string' };
const strNull: S = { type: ['string', 'null'] };

export const factsSchema = (type: ReadyType) =>
  obj({
    productCategory: { type: 'string', enum: CATEGORIES },
    facts: arr(obj({ key: { type: 'string', enum: [...POST_TYPES[type].required.map((r) => r.key), 'extra'] }, label: str, value: strNull, quote: strNull })),
    specs: arr(obj({ group: str, label: str, value: str, quote: strNull })),
    steps: arr(obj({ title: str, detail: str, quote: strNull })),
    conflicts: arr(str),
  });

/** 비교표 — 없으면 null */
const table: S = { anyOf: [{ type: 'null' }, obj({ headers: arr(str), rows: arr(arr(str)) })] };
const section = (ids: string[], withTable: boolean) =>
  obj({
    id: { type: 'string', enum: ids },
    heading: str,
    paragraphs: arr(str),
    items: arr(obj({ label: str, text: str })),
    ...(withTable ? { table } : {}),
  });
export const sectionSchema = (id: string, withTable = false) => section([id], withTable);

export const mainSchema = (type: ReadyType) =>
  obj({ titleItket: str, titleBlog: str, summary: str, greeting: str, sections: arr(section(claudeSections(type).map((s) => s.id), claudeSections(type).some((s) => s.table))), closing: str, hashtags: arr(str) });

/** sns = 인스타그램·페이스북·카드 문구도 쓸지. 자료실 요약(digest)은 기술자료만 */
export const socialSchema = (type: ReadyType, sns: boolean) => obj({ ...(sns ? { instagram: str, facebook: str, cards: arr(obj({ role: str, title: str, lines: arr(str) })) } : {}), ...(POST_TYPES[type].itket === 'digest' ? { digest: arr(str) } : {}), story: str, noticeHeadline: str, noticeKeyword: str });
