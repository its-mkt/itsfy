import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import Root from './Root';
// 사내 공용 라이브러리 its-ui — 토큰(--its-*)·컴포넌트 모양을 먼저 불러오고, pagefy 화면 규칙(main.scss)이 그 위에 덮는다
import '@its-mkt/its-ui/style.css';
import './styles/main.scss';
import './styles/_tool.scss'; // Postfy·Notefy 공용 뼈대 — 두 도구의 화면 규칙보다 먼저

// 이름 변경(psd-markup → pagefy, 2026-11-20): 예전 저장 키(psdmk.*)가 있으면 새 키로 한 번 옮긴다
try {
  for (const k of ['channel', 'publicRoot', 'slugs']) {
    const old = localStorage.getItem(`psdmk.${k}`);
    if (old != null && localStorage.getItem(`pagefy.${k}`) == null) localStorage.setItem(`pagefy.${k}`, old);
    localStorage.removeItem(`psdmk.${k}`);
  }
} catch {
  // 저장소를 못 써도 동작에는 지장 없음
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
