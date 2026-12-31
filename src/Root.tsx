import { Component, type ComponentType, type ReactNode, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { Button } from '@its-mkt/its-ui';
import { PAGES, type PageTool } from '../shared/pages';
import ErrorHelpBox from './components/ErrorHelpBox';
import { type Shell, ShellContext, type Work } from './lib/toolShell';
import { TOOLS, toolNow, urlOf } from './lib/tools';

const LOAD: Record<PageTool, () => Promise<{ default: ComponentType }>> = {
  pagefy: () => import('./App'),
  postfy: () => import('./postfy/PostApp'),
  notefy: () => import('./notefy/NoteApp'),
};
const ORDER = Object.keys(PAGES) as PageTool[];
const APPS: Record<PageTool, ComponentType> = { pagefy: lazy(LOAD.pagefy), postfy: lazy(LOAD.postfy), notefy: lazy(LOAD.notefy) };
const nameOf = (t: PageTool) => TOOLS.find((x) => x.id === t)!.name;

/** 한 도구가 열리지 않아도(새 버전이 올라가 옛 파일이 없음·인터넷 끊김·화면 오류) 다른 도구에서 하던 일은 그대로 둔다 */
class Guard extends Component<{ help: ReactNode; children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  render() {
    return this.state.broken ? this.props.help : this.props.children;
  }
}

/** 도구 틀 — 주소에 맞는 도구를 보이고, 하던 일이 있는 도구는 숨긴 채 남긴다 (lib/toolShell.tsx) */
export default function Root() {
  const [at, setAt] = useState(toolNow);
  const [hidden, setHidden] = useState<PageTool[]>([]);
  const [states, setStates] = useState<Partial<Record<PageTool, string>>>({});
  const now = useRef(at);
  const stay = useRef(hidden);
  const works = useRef<Partial<Record<PageTool, Work>>>({});

  useEffect(() => {
    // 도구를 누를 때도, 뒤로·앞으로 갈 때도 여기를 지난다
    const on = () => {
      const from = now.current;
      const to = toolNow();
      if (from === to) return;
      const keep = !!works.current[from]?.busy();
      stay.current = [...stay.current.filter((t) => t !== to), ...(keep ? [from] : [])];
      now.current = to;
      setHidden(stay.current);
      setAt(to);
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('popstate', on);
    return () => window.removeEventListener('popstate', on);
  }, []);
  useEffect(() => void (document.title = nameOf(at)), [at]);
  // 다른 도구도 미리 받아 둔다 — 일하는 사이 새 버전이 배포되면 옛 파일이 사라져 그때는 못 받는다
  useEffect(() => {
    const t = setTimeout(() => ORDER.forEach((x) => void LOAD[x]().catch(() => {})), 3000);
    return () => clearTimeout(t);
  }, []);

  const open = useCallback((tool: PageTool) => {
    const back = stay.current.includes(tool) ? works.current[tool]?.back() : undefined;
    window.history.pushState(null, '', back ?? urlOf(tool));
    window.dispatchEvent(new PopStateEvent('popstate')); // 틀과 각 도구가 주소를 다시 읽는다
  }, []);
  const report = useCallback((tool: PageTool, work: Work | null) => {
    if (work) works.current[tool] = work;
    else delete works.current[tool];
  }, []);
  const setState = useCallback((tool: PageTool, s: string) => setStates((m) => ((m[tool] ?? '') === s ? m : { ...m, [tool]: s })), []);
  const shell = useMemo<Shell>(
    () => ({ at, open, report, setState, kept: Object.fromEntries(hidden.map((t) => [t, states[t] || '끝남'])) }),
    [at, open, report, setState, hidden, states],
  );
  const kept = hidden.at(-1);

  return (
    <ShellContext value={shell}>
      {ORDER.filter((t) => t === at || hidden.includes(t)).map((t) => {
        const App = APPS[t];
        const help = (
          <main className="app__main">
            <ErrorHelpBox
              error={{
                title: `${nameOf(t)} 화면을 열지 못했습니다`,
                cause: '새 버전이 올라왔거나 인터넷 연결이 끊겼을 수 있습니다.',
                steps: kept ? [`${nameOf(kept)} 에서 하던 일을 먼저 끝냅니다. 새로고침하면 그 일이 멈춥니다.`, '끝난 뒤 새로고침합니다.'] : ['새로고침합니다.', '계속되면 관리자에게 알립니다.'],
              }}
            >
              <div className="actions">
                <Button icon={RefreshCw} onClick={() => window.location.reload()}>새로고침</Button>
                {kept && <Button variant="primary" icon={ArrowLeft} onClick={() => open(kept)}>{nameOf(kept)} 로 돌아가기</Button>}
              </div>
            </ErrorHelpBox>
          </main>
        );
        return (
          <div key={t} hidden={t !== at}>
            <Guard help={help}>
              <Suspense><App /></Suspense>
            </Guard>
          </div>
        );
      })}
    </ShellContext>
  );
}
