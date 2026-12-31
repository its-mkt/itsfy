// 문서 내보내기 — 복사용 글·서식과 워드 파일(.docx). 셋 다 같은 줄 목록(blocks)에서 만든다
import type { NoteDoc } from '../../../shared/note';

type Block = { t: 'h1' | 'h2' | 'h3' | 'p' | 'li'; s: string } | { t: 'table'; rows: string[][] };

/** info: 제목 아래 한 줄 (녹음 파일·날짜) */
export function blocks(d: NoteDoc, info: string): Block[] {
  const some = (v: string[]) => v.map((s) => s.trim()).filter(Boolean); // 고치다 남은 빈 줄은 뺀다
  const todos = d.todos.filter((x) => x.task.trim());
  const topics = d.topics.map((x) => ({ heading: x.heading.trim(), points: some(x.points) })).filter((x) => x.heading || x.points.length);
  const list = (h: string, items: string[]): Block[] => (items.length ? [{ t: 'h2', s: h }, ...items.map((s): Block => ({ t: 'li', s }))] : []);
  return [
    { t: 'h1', s: d.title }, { t: 'p', s: info },
    { t: 'h2', s: '요약' }, { t: 'p', s: d.overview },
    ...list('결정한 것', some(d.decisions)),
    ...(todos.length ? [{ t: 'h2', s: '할 일' } as Block, { t: 'table', rows: [['할 일', '담당', '기한'], ...todos.map((x) => [x.task, x.owner || '-', x.due || '-'])] } as Block] : []),
    ...(topics.length ? [{ t: 'h2', s: '내용' } as Block, ...topics.flatMap((x): Block[] => [...(x.heading ? [{ t: 'h3', s: x.heading } as Block] : []), ...x.points.map((s): Block => ({ t: 'li', s }))])] : []),
    ...list('확인할 것', some(d.open)),
  ];
}

// XML 에 못 쓰는 제어 문자는 뺀다 (있으면 워드가 파일을 열지 못한다)
// eslint-disable-next-line no-control-regex
export const esc = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const toText = (b: Block[]) =>
  b.map((x) => (x.t === 'table' ? x.rows.slice(1).map(([a, o, d]) => `- ${a} (담당: ${o} / 기한: ${d})`).join('\n') : x.t === 'li' ? `- ${x.s}` : x.t === 'h2' ? `\n■ ${x.s}` : x.t === 'h3' ? `\n[${x.s}]` : x.s)).join('\n');

export function toHtml(b: Block[]): string {
  let out = '';
  b.forEach((x, i) => {
    if (x.t === 'table') {
      const cell = (tag: string) => (c: string) => `<${tag} style="border:1px solid #bbb;padding:6px 10px;text-align:left">${esc(c)}</${tag}>`;
      out += `<table style="border-collapse:collapse">${x.rows.map((r, k) => `<tr>${r.map(cell(k ? 'td' : 'th')).join('')}</tr>`).join('')}</table>`;
    } else if (x.t === 'li') out += `${b[i - 1]?.t === 'li' ? '' : '<ul>'}<li>${esc(x.s)}</li>${b[i + 1]?.t === 'li' ? '' : '</ul>'}`;
    else out += `<${x.t}>${esc(x.s)}</${x.t}>`;
  });
  return out;
}

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const para = (s: string, pr = '', bold = false) =>
  `<w:p>${pr && `<w:pPr>${pr}</w:pPr>`}<w:r>${bold ? '<w:rPr><w:b/></w:rPr>' : ''}${s.split('\n').map((l) => `<w:t xml:space="preserve">${esc(l)}</w:t>`).join('<w:br/>')}</w:r></w:p>`;
const WIDTH = [5400, 1900, 1900];

export function docxBody(b: Block[]): string {
  const body = b.map((x) => {
    if (x.t === 'li') return para(x.s, '<w:pStyle w:val="ListBullet"/>');
    if (x.t === 'p') return para(x.s);
    if (x.t !== 'table') return para(x.s, `<w:pStyle w:val="Heading${x.t[1]}"/>`);
    const line = (n: string) => `<w:${n} w:val="single" w:sz="4" w:space="0" w:color="BBBBBB"/>`;
    return `<w:tbl><w:tblPr><w:tblW w:w="9200" w:type="dxa"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(line).join('')}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${WIDTH.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${x.rows
      .map((r, k) => `<w:tr>${r.map((c, i) => `<w:tc><w:tcPr><w:tcW w:w="${WIDTH[i]}" w:type="dxa"/>${k ? '' : '<w:shd w:val="clear" w:color="auto" w:fill="F0F2F5"/>'}</w:tcPr>${para(c, '<w:spacing w:before="40" w:after="40"/>', !k)}</w:tc>`).join('')}</w:tr>`)
      .join('')}</w:tbl>`;
  });
  return body.join('');
}
const page = (body: string, m: Margin) => `${HEAD}<w:document ${NS}><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="${m.top}" w:right="${m.side}" w:bottom="${m.side}" w:left="${m.side}" w:header="700" w:footer="700" w:gutter="0"/></w:sectPr></w:body></w:document>`;
interface Margin { top: number; side: number }

const heading = (n: number, size: number, before: number) =>
  `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="${before}" w:after="100"/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr></w:style>`;
const STYLES = `${HEAD}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="맑은 고딕" w:hAnsi="맑은 고딕" w:eastAsia="맑은 고딕" w:cs="맑은 고딕"/><w:sz w:val="21"/><w:szCs w:val="21"/><w:lang w:val="ko-KR" w:eastAsia="ko-KR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="80" w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${heading(1, 36, 0)}${heading(2, 26, 320)}${heading(3, 22, 200)}<w:style w:type="paragraph" w:styleId="ListBullet"><w:name w:val="List Bullet"/><w:basedOn w:val="Normal"/><w:pPr><w:numPr><w:numId w:val="1"/></w:numPr></w:pPr></w:style></w:styles>`;
const NUMBERING = `${HEAD}<w:numbering ${NS}><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="400" w:hanging="260"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`;
const TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const rels = (items: string[][]) => `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items.map(([t, to], i) => `<Relationship Id="rId${i + 1}" Type="${REL}/${t}" Target="${to}"/>`).join('')}</Relationships>`;

export const toDocx = (b: Block[]) => packDocx(docxBody(b), { top: 1350, side: 1350 });

/** 본문 XML → 워드 파일 (회의 보고서도 함께 쓴다 — reportOut.ts) */
export async function packDocx(body: string, margin: Margin): Promise<Blob> {
  const { default: JSZip } = await import('jszip');
  const z = new JSZip();
  z.file('[Content_Types].xml', `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${TYPE}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${TYPE}.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="${TYPE}.numbering+xml"/></Types>`);
  z.file('_rels/.rels', rels([['officeDocument', 'word/document.xml']]));
  z.file('word/_rels/document.xml.rels', rels([['styles', 'styles.xml'], ['numbering', 'numbering.xml']]));
  z.file('word/document.xml', page(body, margin));
  z.file('word/styles.xml', STYLES);
  z.file('word/numbering.xml', NUMBERING);
  return z.generateAsync({ type: 'blob', mimeType: `${TYPE}.document` });
}
