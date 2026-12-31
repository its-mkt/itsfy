/// <reference types="vitest/config" />
import fs from 'node:fs';
import path from 'node:path';
import { type Plugin, defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { PAGES } from './shared/pages.ts';

const API_PORT = Number(process.env.API_PORT || 1101);

/**
 * 배포 주소 앞 경로 (its.itket.com/itsfy/). GitHub Pages 는 저장소 이름이 곧 앞 경로라, 배포할 때는 저장소 이름을 받아 쓴다(deploy.yml PAGES_BASE).
 * 개발 서버는 localhost:4000/ 바로 아래 (/pagefy/ · /postfy/)
 */
export const BASE_PATH = process.env.PAGES_BASE || '/itsfy/';

/** 메뉴별 주소(/pagefy/jobs/)에서도 그 도구의 화면이 열리게 — 개발은 주소를 바꿔 읽고, 빌드는 index.html 을 메뉴마다 놓는다 (shared/pages.ts) */
const menuPages = (): Plugin => {
  let outDir = 'dist';
  return {
    name: 'menu-pages',
    configResolved: (c) => void (outDir = path.resolve(c.root, c.build.outDir)),
    configureServer: (s) =>
      void s.middlewares.use((req, _res, next) => {
        const m = /^\/(\w+)\/(\w+)\/?(?=\?|$)/.exec(req.url ?? '');
        if (m && (PAGES as Record<string, readonly string[]>)[m[1]]?.includes(m[2])) req.url = `/${m[1]}/index.html${req.url!.slice(m[0].length)}`;
        next();
      }),
    closeBundle() {
      for (const [tool, pages] of Object.entries(PAGES)) {
        const from = path.join(outDir, tool, 'index.html');
        if (!fs.existsSync(from)) continue; // 빌드가 실패했을 때
        for (const p of pages) {
          fs.mkdirSync(path.join(outDir, tool, p), { recursive: true });
          fs.copyFileSync(from, path.join(outDir, tool, p, 'index.html'));
        }
      }
    },
  };
};

export default defineConfig(({ command }) => ({
  base: command === 'build' ? BASE_PATH : '/',
  plugins: [react(), menuPages()],
  server: {
    port: 4000,
    strictPort: true,
    // Claude API 호출은 API 키가 있는 서버(server/index.ts)에서만 한다 → /api 는 서버로 넘긴다
    proxy: { '/api': { target: `http://127.0.0.1:${API_PORT}`, changeOrigin: true } },
  },
  worker: { format: 'es' },
  // its-ui 1.1.0 부터 컴포넌트를 불러오면 style.css 도 함께 불러온다 → 테스트(Node)는 node_modules 의 .css 를 못 읽어
  // 그 컴포넌트를 쓰는 테스트 파일이 통째로 실패한다. its-ui 는 vitest 가 변환하게 해 CSS 를 처리시킨다 (2026-12-01)
  test: { server: { deps: { inline: ['@its-mkt/its-ui'] } } },
  build: {
    rolldownOptions: {
      // 도구마다 화면이 하나다. 맨 앞(index.html)은 Pagefy 로 보내기만 한다
      input: ['index.html', 'pagefy/index.html', 'postfy/index.html', 'notefy/index.html'],
      output: {
        // 라이브러리는 화면 코드와 따로 묶는다 — 화면만 고쳐 배포해도 라이브러리 파일은 브라우저 캐시를 그대로 쓴다 (2026-12-01 속도 개선)
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 30 },
            { name: 'supabase', test: /node_modules[\\/]@supabase[\\/]/, priority: 20 },
            { name: 'ui', test: /node_modules[\\/](radix-ui|@radix-ui|lucide-react|@floating-ui|@its-mkt)[\\/]/, priority: 10 },
            { name: 'vendor', test: /node_modules[\\/]/, priority: 0 },
          ],
        },
      },
    },
  },
}));
