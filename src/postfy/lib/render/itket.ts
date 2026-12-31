// 글 → 아이티켓 구축사례 게시판 HTML (docs/postfy-plan.md 10-1)
// 고도몰 게시판이 <style> 을 지우고 연속 공백을 &nbsp; 로 바꾸므로: 인라인 style 만, 태그 사이에 줄바꿈·들여쓰기 없음
import { type Post, type Section, type SectionDef, POST_TYPES, categoryTag, dateOf, factOf, productOf } from '../../../../shared/post';
import { displayName, filled } from '../../../../shared/postCheck';
import { type Mark, noMark } from '../inline';
import { FOOT_TEXT, GOAL_ICONS, INQUIRY, OFFICIAL, S, SIGN_TEXT, SUPPORT, esc, escBr, safeUrl } from './style';

const link = (url: string, style: string, inner: string) => (safeUrl(url) ? `<a href="${safeUrl(url)}" target="_blank" style="${style}">${inner}</a>` : '');
const img = (url: string, alt: string, style = '') => (safeUrl(url) ? `<img src="${safeUrl(url)}" alt="${esc(alt)}"${style ? ` style="${style}"` : ''}>` : '');
const table = (style: string, body: string) => `<table width="100%" border="0" cellpadding="0" cellspacing="0" style="${style}">${body}</table>`;
const head = (title: string, en: string, m: (h: string) => string) => `<div style="${S.headRow}"><div style="${S.bar}"></div><h2 style="${S.h2}">${m(esc(title))}</h2>${en ? `<span style="${S.en}">${esc(en)}</span>` : ''}</div>`;
const nameValue = (h: [string, string], rows: string) =>
  table(S.fixedTable, `<thead><tr style="${S.theadRow}"><th style="${S.thName}">${h[0]}</th><th style="${S.thVal}">${h[1]}</th></tr></thead><tbody>${rows}</tbody>`);
const nvRow = (n: string, v: string, m: Mark) => `<tr style="${S.tr}"><td style="${S.tdName}">${esc(n)}</td><td style="${S.tdVal}">${m('', escBr(v))}</td></tr>`;

/** 고객사 안내 표에 넣을 줄 (블로그 요약 표도 같이 쓴다) */
export function clientRows(p: Post): [string, string][] {
  const { facts: f } = filled(p);
  const date = dateOf(f);
  const rows: [string, string][] =
    p.type === 'supply'
      ? [['고객사명', displayName(p)], ['업종', factOf(f, 'industry')], ['납품 장소', factOf(f, 'place')], ['납품일', date], ['공급 제품', factOf(f, 'product')], ['수량', factOf(f, 'quantity')], ['주요 업무', factOf(f, 'work')]]
      : [['고객사명', displayName(p)], ['설치일', date], ['도입 장비', factOf(f, 'equipment')], ['수량', factOf(f, 'quantity')], ['구축 목적', factOf(f, 'purpose')]];
  return rows.filter(([, v]) => v);
}

function claudeBody(def: SectionDef, s: Section, m: Mark): string {
  const label = (i: number) => m(`s|${s.id}|i|${i}|label`, esc(s.items[i].label));
  const text = (i: number) => m(`s|${s.id}|i|${i}|text`, escBr(s.items[i].text));
  const lead = s.paragraphs.map((t, i) => `<p style="${S.lead}">${m(`s|${s.id}|p|${i}`, escBr(t))}</p>`).join('');
  const n = s.items.length;
  switch (def.id) {
    case 'overview':
      return lead + table(S.fixedTable, `<tbody>${s.items.map((_, i) => `<tr><td style="${S.goalCell}"><div style="${S.goal}"><div style="${S.goalIcon}">${GOAL_ICONS[i % GOAL_ICONS.length]}</div><span style="${S.goalText}">${text(i)}</span></div></td></tr>`).join('')}</tbody>`);
    case 'steps':
      return `<div style="${S.card}">${lead}${table(S.plainTable, `<tbody>${s.items.map((_, i) => `<tr><td style="${i ? S.stepNo : S.stepNoFirst}"><div style="${S.badge}">${i + 1}</div></td><td style="${S.stepBody(!i, i === n - 1)}"><h3 style="${S.h3}">${label(i)}</h3><p style="${S.p}">${text(i)}</p></td></tr>`).join('')}</tbody>`)}</div>`;
    case 'faq':
      return lead + s.items.map((_, i) => `<details style="${S.details}"><summary style="${S.summary}"><span style="${S.summaryIn}"><span style="${S.faqNo}">${i + 1}</span><span style="${S.faqQ}">${label(i)}</span></span><span class="faq-icon" style="${S.faqIcon}">▼</span></summary><div style="${S.faqA}">${text(i)}</div></details>`).join('');
    case 'recommend':
      return `<div style="${S.card}">${lead}${s.items.map((_, i) => `<div style="${S.row(!i, i === n - 1)}"><p style="${S.p}"><strong style="${S.num}">${i + 1})</strong>${text(i)}</p></div>`).join('')}</div>`;
    case 'benefits':
      return `<div style="${S.card}">${lead}${s.items.map((_, i) => `<div style="${S.row(!i, i === n - 1)}"><h3 style="${S.h3}"><span style="${S.arrow}">›</span>${label(i)}</h3><p style="${S.pIndent}">${text(i)}</p></div>`).join('')}</div>`;
    default:
      return `<div style="${S.card}">${lead}${bullets(s.items.map((it, i) => [it.label && label(i), text(i)]))}</div>`;
  }
}
/** 이미 HTML 로 바꾼 [이름, 내용] */
const bullets = (items: [string, string][]) => items.map(([l, t], i) => `<div style="${S.row(!i, i === items.length - 1)}"><p style="${S.p}">${l ? `<strong style="${S.strong}">• ${l}:</strong> ` : '• '}${t}</p></div>`).join('');

export function renderItket(p: Post, m: Mark = noMark): { title: string; html: string } {
  const { main, facts: f } = filled(p);
  if (!main) return { title: '', html: '' };
  const def = POST_TYPES[p.type];
  const product = productOf(f);
  const qty = factOf(f, 'quantity');
  const thumb = p.images.find((i) => i.role === 'thumb');
  const photos = p.images.filter((i) => i.role === 'photo' && safeUrl(i.url));
  const productImg = p.images.find((i) => i.role === 'product');
  const productPic = productImg ? img(productImg.url, productImg.alt || product, S.productImg) : '';
  const picBox = productPic ? `<div style="${S.productBox}">${link(p.links.product, 'display:block; text-decoration:none;', productPic) || productPic}</div>` : '';
  const cat = categoryTag(f?.productCategory ?? '').replace(/[[\]]/g, '');

  const code = (id: string): string => {
    switch (id) {
      case 'client':
        return `<div style="${S.tableCard}">${picBox}${nameValue(['구분', '내용'], clientRows(p).map(([n, v]) => nvRow(n, v, m)).join(''))}</div>`;
      case 'specs': {
        // 사양이 없어도 넣은 제품 사진은 보여 준다
        if (!f?.specs.length) return picBox && `<div style="${S.tableCard}">${picBox}</div>`;
        let group = '';
        const rows = f.specs.map((s) => {
          const g = s.group && s.group !== group ? `<tr style="${S.tr}"><td colspan="2" style="${S.tdGroup}">${esc(s.group)}</td></tr>` : '';
          group = s.group || group;
          return g + nvRow(s.label, s.value, m);
        });
        return `<div style="${S.tableCard}">${picBox}${nameValue(['구분', '스펙'], rows.join(''))}</div>`;
      }
      case 'photos':
        // 넘기기 동작은 스킨에 있다 — 스킨이 첫 묶음만 찾으므로 글에 하나만. 한 장이면 단추를 넣지 않는다
        return photos.length ? `<div style="${S.photos}" class="build_img_wrap">${photos.map((i, k) => img(i.url, i.alt || `${product} 현장 사진 ${k + 1}`)).join('')}</div>${photos.length > 1 ? '<p class="button_wrap"><button class="build_prev">←</button><button class="build_next">→</button></p>' : ''}` : '';
      case 'support':
        return `<div style="${S.card}"><p style="${S.lead}">${esc(SUPPORT.lead)}</p>${bullets(SUPPORT.items.map(([l, t]) => [esc(l), escBr(t)]))}</div>`;
      case 'inquiry':
        return `<div style="${S.card}"><p style="${S.askTitle}">${esc(INQUIRY.title)}</p><p style="${S.askText}">${esc(INQUIRY.text)}</p><div style="${S.askBox}"><p style="${S.askHead}">${esc(INQUIRY.head)}</p>${INQUIRY.lines.map((l) => `<p style="${S.askLine}">${esc(l)}</p>`).join('')}</div></div>`;
      default:
        return '';
    }
  };

  const sections = def.sections
    .map((d) => {
      if (d.id === 'cta') return `<div id="signoff" style="${S.sign}"><div style="${S.signBox}"><span style="${S.signTag}">견적문의</span><h2 style="${S.signH}">${esc(product || '장비')} 도입을 지금 시작하세요.</h2><p style="${S.signP}">${escBr(SIGN_TEXT)}</p>${link(p.links.estimate, S.signBtn, '견적문의 하러 가기 →')}</div></div>`;
      const s = main.sections.find((x) => x.id === d.id);
      const body = d.by === 'code' ? code(d.id) : s ? claudeBody(d, s, m) : '';
      return body ? `<div id="${d.id}" style="${S.section}">${head(s?.heading || d.heading, d.en, (h) => (s ? m(`s|${s.id}|heading`, h) : h))}${body}</div>` : '';
    })
    .join('');

  const place = p.type === 'supply' ? factOf(f, 'place') : '';
  const who = displayName(p) + (place ? ` / ${place}` : '') + (dateOf(f) ? ` (${dateOf(f)})` : '');
  const html =
    (thumb && safeUrl(thumb.url) ? `<div class="build_img_hidden">${img(thumb.url, thumb.alt)}</div>` : '') +
    `<div style="${S.wrap}">` +
    `<div style="${S.chipRow}"><span style="${S.chip}">${esc(def.board)}${cat ? ` / ${esc(cat)} ${esc(def.board)}` : ''}</span></div>` +
    `<h1 style="${S.h1}">${m('titleItket', escBr(main.titleItket))}</h1>` +
    `<div style="${S.sumBox}"><div style="${S.sumCol}"><span style="${S.sumName}">고객사</span><br><strong style="${S.sumVal}">${m('', esc(who))}</strong></div><div style="${S.sumLine}"></div><div style="${S.sumCol}"><span style="${S.sumName}">도입 장비</span><br><strong style="${S.sumBlue}">${m('', esc([product, qty].filter(Boolean).join(' ')))}</strong></div></div>` +
    `<div style="${S.btnRow}">${link(p.links.product, S.btnBlue, `${esc(product || '제품')} 보러 가기 →`)}${link(p.links.estimate, S.btnDark, '견적문의 하러 가기 →')}</div>` +
    sections +
    table(S.footTable, `<tbody><tr><td style="${S.footText}">${escBr(FOOT_TEXT)}</td></tr><tr><td style="${S.footIcons}">${OFFICIAL.map((o) => link(o.url, S.footA, img(o.img, o.name, S.footImg))).join('')}</td></tr></tbody>`) +
    '</div>';
  return { title: [categoryTag(f?.productCategory ?? ''), main.titleItket].filter(Boolean).join(' '), html };
}
