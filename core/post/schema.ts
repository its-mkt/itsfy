// Claude 구조화 출력용 JSON 스키마 (Node·Deno 공용). 개수·길이는 API 가 지켜 주지 않아 validate.ts 에서 본다
import { type ReadyType, CATEGORIES, POST_TYPES, claudeSections } from '../../shared/post.ts';

type S = Record<string, unknown>;
const obj = (properties: Record<string, S>): S => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const arr = (items: S): S => ({ type: 'array', items });
const str: S = { type: 'string' };
const strNull: S = { type: ['string', 'null'] };

export const jsonFormat = (schema: S) => ({ type: 'json_schema' as const, schema });

export const factsSchema = (type: ReadyType) =>
  obj({
    productCategory: { type: 'string', enum: CATEGORIES },
    facts: arr(obj({ key: { type: 'string', enum: [...POST_TYPES[type].required.map((r) => r.key), 'extra'] }, label: str, value: strNull, quote: strNull })),
    specs: arr(obj({ group: str, label: str, value: str, quote: strNull })),
    steps: arr(obj({ title: str, detail: str, quote: strNull })),
    conflicts: arr(str),
  });

const section = (ids: string[]) =>
  obj({
    id: { type: 'string', enum: ids },
    heading: str,
    paragraphs: arr(str),
    items: arr(obj({ label: str, text: str })),
  });
export const sectionSchema = (id: string) => section([id]);

export const mainSchema = (type: ReadyType) =>
  obj({ titleItket: str, titleBlog: str, summary: str, greeting: str, sections: arr(section(claudeSections(type).map((s) => s.id))), closing: str, hashtags: arr(str) });

export const socialSchema = () => obj({ instagram: str, facebook: str, story: str, cards: arr(obj({ role: str, title: str, lines: arr(str) })), noticeHeadline: str, noticeKeyword: str });
