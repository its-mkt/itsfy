// Supabase 함수 배포 준비: core/ 와 shared/ 를 함수 폴더 안으로 복사한다 (함수는 자기 폴더 밖 파일을 못 읽음)
// usage: yarn sync:rules && yarn build:function  → supabase/functions/ 의 pagefy · postfy · notefy 를 배포
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const fnDir = (name: string) => path.join(ROOT, 'supabase', 'functions', name);
const tsIn = (dir: string) => fs.readdirSync(path.join(ROOT, dir)).filter((n) => n.endsWith('.ts')).map((n) => `${dir}/${n}`);

function build(name: string, files: string[]) {
  for (const f of files) {
    const to = path.join(fnDir(name), f);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(path.join(ROOT, f), to);
    console.log(`  ${f} → supabase/functions/${name}/${f}`);
  }
}

build('pagefy', [...tsIn('core'), 'shared/types.ts', 'shared/width.ts', 'shared/markets.ts', 'shared/ops.ts']);
build('postfy', [...tsIn('core/post'), 'core/edge.ts', 'core/ops.ts', 'core/run.ts', 'core/runJson.ts', 'shared/types.ts', 'shared/markets.ts', 'shared/ops.ts', 'shared/post.ts', 'shared/postCheck.ts', 'shared/josa.ts', 'shared/richText.ts']);
build('notefy', [...tsIn('core/note'), 'core/edge.ts', 'core/ops.ts', 'core/run.ts', 'core/runJson.ts', 'shared/types.ts', 'shared/markets.ts', 'shared/ops.ts', 'shared/note.ts']);
// 글쓰기 규칙 사본 — GitHub 를 못 읽을 때 쓴다
const dir = path.join(ROOT, 'rules', 'postfy');
const rules = Object.fromEntries(fs.readdirSync(dir).filter((n) => n.endsWith('.md')).map((n) => [n.slice(0, -3), fs.readFileSync(path.join(dir, n), 'utf8')]));
fs.writeFileSync(path.join(fnDir('postfy'), 'rules.ts'), `// yarn build:function 이 rules/postfy/*.md 로 만든다\nexport const RULES: Record<string, string> = ${JSON.stringify(rules, null, 2)};\n`);
// 복사 목록에서 빠진 파일이 있으면 배포할 때서야 실패한다 → 여기서 먼저 알린다
const missing: string[] = [];
for (const name of ['pagefy', 'postfy', 'notefy'])
  for (const f of fs.readdirSync(fnDir(name), { recursive: true, encoding: 'utf8' }).filter((n) => n.endsWith('.ts'))) {
    const file = path.join(fnDir(name), f);
    for (const [, to] of fs.readFileSync(file, 'utf8').matchAll(/from '(\.[^']+)'/g)) if (!fs.existsSync(path.join(path.dirname(file), to))) missing.push(`${name}/${f.replaceAll('\\', '/')} → ${to}`);
  }
if (missing.length) {
  console.error(`✖ 복사 목록에 없는 파일을 부릅니다. 위 build() 목록에 더하세요.\n  ${missing.join('\n  ')}`);
  process.exit(1);
}
console.log('완료 — supabase/functions/pagefy · postfy · notefy 를 배포하세요');
