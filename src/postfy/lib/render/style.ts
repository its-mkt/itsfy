// 글의 모양 값·고정 문구는 여기 한 곳에만 (디자인이 정해지면 이 파일만 바꾼다) — 값은 지금 올라가 있는 아이티켓 구축사례 글에서 가져왔다

import { type Color, type Size, mapStyle } from '../../../../shared/richText';
export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
/** 고칠 때 붙인 서식의 모양 */
export const COLOR: Record<Color, string> = { red: '#dc2626', blue: '#1d63ed', green: '#15803d', gray: '#64748b' };
export const SIZE: Record<Size, string> = { big: '20px', small: '14px' };
const styleTag = (n: string, url: string, close: boolean) => {
  if (/^[bius]$/.test(n)) return close ? `</${n}>` : `<${n}>`;
  if (n === 'a') return close ? '</a>' : `<a href="${esc(url)}" target="_blank" style="color:#1d63ed; text-decoration:underline;">`;
  return close ? '</span>' : `<span style="${n in SIZE ? `font-size:${SIZE[n as Size]}` : `color:${COLOR[n as Color]}`};">`;
};
/** 줄바꿈은 <br> 로, 화면에서 붙인 서식(shared/richText.ts)은 태그로. 다른 태그는 글자로 남는다 */
export const escBr = (s: string) => mapStyle(s.trim(), esc, styleTag).replace(/\s*\n\s*/g, '<br>');
/** https 주소만 링크로 쓴다 (javascript: 등 막기) */
export const safeUrl = (u: string) => (/^https:\/\/[^\s]+$/i.test(u.trim()) ? esc(u.trim()) : '');

const KEEP = 'word-break:keep-all;';
const LINE = '#e2e8f0';
const SOFT = '#f1f5f9';
const INK = '#0f172a';
const SUB = '#475569';
const BLUE = '#1d63ed';
const BADGE = `width:30px; height:30px; line-height:28px; background-color:#eff6ff; color:${BLUE}; border:1px solid #bfdbfe; font-weight:bold; font-size:15px; border-radius:50%; box-sizing:border-box; text-align:center;`;

export const S = {
  wrap: `width:100%; max-width:1120px; margin:0 auto; font-family:'Pretendard','Malgun Gothic','맑은 고딕',sans-serif; color:${INK}; line-height:1.6; font-size:17px; text-align:left; ${KEEP}`,
  chipRow: 'margin-bottom:14px;',
  chip: `display:inline-block; padding:6px 15px; background-color:${SOFT}; border-radius:6px; font-size:15px; font-weight:600; color:#1e293b;`,
  h1: `margin:0 0 25px 0; font-size:28px; font-weight:700; color:${INK}; line-height:1.4; ${KEEP}`,
  sumBox: `background-color:#ffffff; border:1px solid ${LINE}; border-radius:14px; padding:16px 20px; margin-bottom:25px; box-sizing:border-box; display:flex; align-items:center; justify-content:space-between;`,
  sumCol: 'flex:1; text-align:center;',
  sumLine: `width:1px; height:32px; background-color:${SOFT}; flex-shrink:0;`,
  sumName: 'font-size:15px; font-weight:600; color:#64748b;',
  sumVal: `font-size:15px; font-weight:700; color:${INK};`,
  sumBlue: `font-size:15px; font-weight:700; color:${BLUE};`,
  btnRow: 'display:flex; flex-wrap:wrap; gap:12px; margin-bottom:40px;',
  btnBlue: `display:inline-block; padding:14px 26px; background-color:${BLUE}; color:#ffffff; font-size:16px; font-weight:600; text-decoration:none; border-radius:10px;`,
  btnDark: `display:inline-block; padding:14px 26px; background-color:${INK}; color:#ffffff; font-size:16px; font-weight:600; text-decoration:none; border-radius:10px;`,
  section: 'margin-bottom:45px;',
  headRow: 'display:flex; align-items:center; margin-bottom:20px;',
  bar: `width:8px; height:23px; background-color:${BLUE}; border-radius:4px; margin-right:12px; flex-shrink:0;`,
  h2: `margin:0; font-size:23px; font-weight:700; color:${INK};`,
  en: 'font-size:13px; font-weight:700; color:#94a3b8; margin-left:10px; text-transform:uppercase;',
  card: `background-color:#ffffff; border:1px solid ${LINE}; border-radius:16px; padding:28px 32px; box-sizing:border-box; width:100%;`,
  tableCard: `background-color:#ffffff; border:1px solid ${LINE}; border-radius:14px; padding:16px 20px; box-sizing:border-box; width:100%;`,
  plainTable: 'border-collapse:collapse; width:100%;',
  fixedTable: 'border-collapse:collapse; width:100%; table-layout:fixed;',
  goalCell: 'padding:0 0 8px 0; border:none;',
  goal: `display:flex; align-items:center; width:100%; background-color:#ffffff; border:1px solid ${LINE}; border-radius:14px; padding:18px 24px; box-sizing:border-box;`,
  goalIcon: `width:44px; height:44px; border-radius:10px; background-color:#f8fafc; border:1px solid ${SOFT}; font-size:20px; margin-right:18px; flex-shrink:0; display:flex; align-items:center; justify-content:center;`,
  goalText: `font-size:17px; font-weight:700; color:${INK}; line-height:1.4; ${KEEP}`,
  productBox: 'margin:0 auto 20px auto; width:100%; max-width:400px; box-sizing:border-box; padding:24px 0; text-align:center;',
  productImg: 'max-width:100%; width:auto; height:auto; max-height:280px; object-fit:contain; border:0; display:block; margin:0 auto;',
  theadRow: `background-color:${SOFT}; border-bottom:1px solid ${LINE}; height:44px;`,
  thName: `width:120px; padding:10px 14px; font-size:14px; font-weight:700; color:${INK}; text-align:center; border-right:1px solid ${LINE};`,
  thVal: `padding:10px 14px; font-size:14px; font-weight:700; color:${INK}; text-align:left;`,
  tr: `border-bottom:1px solid ${SOFT};`,
  tdName: `padding:12px 14px; font-size:15px; font-weight:600; color:${SUB}; text-align:center; border-right:1px solid ${SOFT};`,
  tdVal: `padding:12px 14px; font-size:15px; color:${INK}; ${KEEP}`,
  tdGroup: 'padding:12px 14px; font-size:15px; font-weight:700; color:#1A365D; background-color:#f8fafc; text-align:left;',
  photos: 'display:flex; margin:0 auto;',
  stepNoFirst: 'width:40px; vertical-align:top; padding-top:2px; border:none;',
  stepNo: 'width:40px; vertical-align:top; padding-top:22px; border:none;',
  stepBody: (first: boolean, last: boolean) => `padding-left:14px;${first ? '' : ' padding-top:20px;'}${last ? '' : ` padding-bottom:20px; border-bottom:1px solid ${SOFT};`} border-top:none; border-left:none; border-right:none;`,
  badge: `${BADGE} margin:0 auto;`,
  h3: `margin:0 0 10px 0; font-size:18px; font-weight:700; color:${INK}; ${KEEP}`,
  arrow: `color:${BLUE}; margin-right:10px;`,
  p: `margin:0; font-size:17px; color:${SUB}; line-height:1.6; ${KEEP}`,
  pIndent: `margin:0; font-size:17px; color:${SUB}; padding-left:20px; line-height:1.6; ${KEEP}`,
  lead: `margin:0 0 18px 0; font-size:17px; color:#334155; line-height:1.7; ${KEEP}`,
  row: (first: boolean, last: boolean) => `padding:12px 0;${first ? ` border-top:1px solid ${SOFT};` : ''}${last ? '' : ` border-bottom:1px solid ${SOFT};`}`,
  strong: `color:${INK};`,
  num: `color:${BLUE}; margin-right:8px;`,
  details: `background-color:#ffffff; border:1px solid ${LINE}; border-radius:16px; padding:22px; margin-bottom:16px; cursor:pointer;`,
  summary: 'list-style:none; display:flex; align-items:center; justify-content:space-between; outline:none;',
  summaryIn: 'display:flex; align-items:center;',
  faqNo: `${BADGE} display:inline-block; margin-right:12px; flex-shrink:0;`,
  faqQ: `font-size:18px; font-weight:700; color:${INK};`,
  faqIcon: `display:inline-block; width:28px; height:28px; line-height:28px; border-radius:50%; background-color:${SOFT}; text-align:center; font-size:13px; color:#64748b; flex-shrink:0;`,
  faqA: `font-size:16px; color:${SUB}; line-height:1.6; padding-left:42px; margin-top:16px; border-top:1px solid ${SOFT}; padding-top:16px; ${KEEP}`,
  askTitle: `margin:0 0 12px 0; font-size:18px; font-weight:700; color:${INK}; line-height:1.6; ${KEEP}`,
  askText: `margin:0 0 22px 0; font-size:17px; color:${SUB}; line-height:1.7; ${KEEP}`,
  askBox: `background-color:#f8fafc; border:1px solid ${LINE}; border-radius:12px; padding:20px 24px;`,
  askHead: `margin:0 0 12px 0; font-size:16px; font-weight:700; color:${BLUE};`,
  askLine: 'margin:0 0 6px 0; font-size:16px; color:#334155; line-height:1.6;',
  sign: 'margin-top:50px; margin-bottom:40px;',
  signBox: 'background:linear-gradient(135deg, #154ec1 0%, #3b82f6 100%); border-radius:20px; padding:36px 24px; text-align:center;',
  signTag: 'font-size:14px; font-weight:600; color:#93c5fd; display:block; margin-bottom:6px;',
  signH: `margin:0 0 12px 0; font-size:30px; font-weight:700; color:#ffffff; line-height:1.2; text-align:center; ${KEEP}`,
  signP: `margin:0 0 24px 0; font-size:17px; color:#ffffff; line-height:1.4; text-align:center; ${KEEP}`,
  signBtn: 'display:inline-block; padding:12px 28px; background-color:transparent; color:#ffffff; border:2px solid #ffffff; font-size:17px; font-weight:700; text-decoration:none; border-radius:10px;',
  footTable: `margin-top:30px; border-top:1px solid ${LINE}; width:100%;`,
  footText: `text-align:center; font-size:15px; color:#64748b; line-height:1.7; padding:24px 0 18px 0; ${KEEP}`,
  footIcons: 'text-align:center; padding-bottom:10px;',
  footA: 'margin:0 8px; text-decoration:none; display:inline-block;',
  footImg: 'border:0; width:36px; height:36px;',
};

/** 구축 목적 줄 앞 그림 — 차례대로 */
export const GOAL_ICONS = ['🖥️', '⚙️', '💾', '⚡', '📊', '🔧'];

const ICON = 'https://itketweb.hgodo.com/data/img/icon/';
export const OFFICIAL = [
  { name: '아이티켓 네이버 블로그', url: 'https://blog.naver.com/itketblog', img: `${ICON}Naver_blog_N_logo.png` },
  { name: '아이티켓 인스타그램', url: 'https://www.instagram.com/itket.shop', img: `${ICON}instargram_c_logo.png` },
  { name: '아이티켓 페이스북', url: 'https://www.facebook.com/itket.shop', img: `${ICON}facebook_c_logo.png` },
];
export const FOOT_TEXT = '아이티켓은 기업의 안정적인 IT 인프라 구축과 비즈니스 연속성을 지원합니다.\n더 많은 구축 사례와 최신 프로모션 소식은 공식 채널에서 만나보실 수 있습니다.';
export const SIGN_TEXT = '전문 엔지니어가 비즈니스 환경에 최적화된\n인프라 구성을 제안해 드립니다.';

export const SUPPORT = {
  lead: '아이티스정보통신은 단순한 장비 납품에 그치지 않고, 도입 전 상담부터 구축 후 운영까지 전 과정을 책임지는 원스톱 IT 인프라 지원을 제공합니다.',
  items: [
    ['사전 상담', '고객사의 업무 프로그램, 데이터 처리량, 운영 목적을 정밀하게 확인'],
    ['제품 선정', 'HP / Dell / Lenovo / ASUS 등 주요 제조사별 라인업을 객관적으로 비교해 최적 모델 제안'],
    ['맞춤 구성', 'CPU / RAM / SSD / GPU / 모니터 등 실무에 꼭 필요한 합리적 스펙 구성'],
    ['납품 및 설치', '안전한 현장 배송, 설치 및 주변기기 연결 세팅 지원'],
    ['초기 점검', 'BIOS / OS / 최신 드라이버 세팅 및 장치 정상 인식 테스트 완료 후 인도'],
    ['사후지원', '운영 중 발생하는 기술 이슈 대응 및 체계적인 유지보수 지원'],
  ] as [string, string][],
};
export const INQUIRY = {
  title: '우리 회사 업무에 딱 맞는 장비를 찾고 계신가요?',
  text: '같은 모델이라도 사용 중인 프로그램, 동시 작업량, 데이터 규모에 따라 알맞은 사양은 달라집니다. 아래 체크리스트를 복사해 간단한 내용만 남겨주시면, 담당자가 확인한 뒤 맞춤 제안과 견적을 안내해 드립니다.',
  head: '견적 문의 체크리스트 (복사해서 문의해 주세요)',
  lines: ['(1) 사용 프로그램: (예: 데이터 분석 툴 / AutoCAD / SolidWorks / 오피스 등)', '(2) 주요 업무: (예: 데이터 분석 / 3D 설계 / 렌더링 / AI 개발 / 일반 사무 등)', '(3) 필요한 수량: (예: OO대)'],
};
