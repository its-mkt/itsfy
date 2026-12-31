import type { NoteDoc } from '../../../shared/note';
import { blocks } from '../lib/docOut';

/** 문서 보기 — 복사·워드 파일과 같은 줄 목록(docOut blocks)을 그린다 */
export default function DocView({ doc, info }: { doc: NoteDoc; info: string }) {
  const b = blocks(doc, info);
  return (
    <article className="nf-doc">
      {b.map((x, i) => {
        if (x.t === 'table')
          return (
            <table key={i}>
              <thead><tr>{x.rows[0].map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
              <tbody>{x.rows.slice(1).map((r, k) => <tr key={k}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
            </table>
          );
        if (x.t === 'li') {
          if (b[i - 1]?.t === 'li') return null; // 앞 줄과 한 목록으로 이미 그렸다
          const end = b.findIndex((y, k) => k > i && y.t !== 'li');
          return <ul key={i}>{b.slice(i, end < 0 ? undefined : end).map((y, k) => <li key={k}>{'s' in y && y.s}</li>)}</ul>;
        }
        if (x.t === 'h1') return <h3 key={i}>{x.s}</h3>;
        if (x.t === 'h2') return <h4 key={i}>{x.s}</h4>;
        if (x.t === 'h3') return <h5 key={i}>{x.s}</h5>;
        return <p key={i} className={i === 1 ? 'nf-doc__info' : undefined}>{x.s}</p>;
      })}
    </article>
  );
}
