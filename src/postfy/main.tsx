import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import PostApp from './PostApp';
// 순서: its-ui 모양 → pagefy 공용 규칙 → postfy 화면 규칙
import '@its-mkt/its-ui/style.css';
import '../styles/main.scss';
import './postfy.scss';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PostApp />
  </StrictMode>,
);
