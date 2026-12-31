import { useEffect, useState } from 'react';
import { FolderUp } from 'lucide-react';
import { Button, ConfirmDialog, showToast } from '@its-mkt/its-ui';
import ErrorHelpBox from '../../components/ErrorHelpBox';
import { canSaveToFolder } from '../../lib/sharedFolder';
import type { Note } from '../lib/noteDb';
import { pickTeamFolder, saveToTeam, teamFolderName } from '../lib/teamFolder';

const cancelled = (e: unknown) => (e as Error).name === 'AbortError'; // 폴더 고르기 창을 닫음

/** 팀 폴더(동기화한 SharePoint 폴더)에 저장 — 확인 창에서 「저장」을 눌렀을 때만 쓴다. */
export function useTeamSave({ base, place = '', html = false, shared, make, onSaved }: { base: string; /** 폴더를 따로 기억할 이름 (회의 보고서 종류) */ place?: string; /** 워드 대신 HTML 파일로 (이너서클) */ html?: boolean; shared: Note['shared']; make: () => Promise<Blob>; onSaved: (s: NonNullable<Note['shared']>) => void }) {
  const [folder, setFolder] = useState<string | null>(null);
  const [ask, setAsk] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => void teamFolderName(place).then(setFolder), [place]);
  const can = canSaveToFolder();

  const run = async (f: () => Promise<void>) => {
    setError('');
    try {
      await f();
    } catch (e) {
      if (!cancelled(e)) setError(e instanceof Error ? e.message : String(e));
    }
  };
  const change = () => run(async () => setFolder((await pickTeamFolder(place)).name));
  const save = () => run(async () => {
    const r = await saveToTeam(base, make, place, html ? 'html' : 'docx');
    setFolder(r.folder);
    onSaved({ ...r, at: Date.now() });
    showToast(`「${r.name}」 파일을 ${r.folder} 폴더에 저장했습니다. OneDrive가 SharePoint에 올립니다.`);
  });

  const button = <Button icon={FolderUp} disabled={!can} onClick={() => setAsk(true)}>팀 폴더에 저장</Button>;
  const below = (
    <>
      {error && <ErrorHelpBox title="팀 폴더에 저장하지 못했습니다" error={error} />}
      <div className="nf-team">
        <span className="pf-why">
          {!can ? '팀 폴더에 저장하려면 PC에서 크롬이나 엣지로 여세요.' : folder ? `팀 폴더: ${folder}` : '팀 폴더는 처음 저장할 때 고릅니다.'}
          {shared && ` · 마지막 저장: ${shared.name} (${new Date(shared.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })})`}
        </span>
        {can && folder && <Button size="sm" onClick={change}>폴더 바꾸기</Button>}
      </div>
      <ConfirmDialog
        open={ask} onOpenChange={setAsk} title="팀 폴더에 저장할까요?" confirmLabel={folder ? '저장' : '폴더 고르고 저장'}
        description={`${folder ? `「${folder}」 폴더에 ${html ? 'HTML' : '워드'} 파일로 저장합니다.` : `파일 탐색기에 동기화해 둔 SharePoint 폴더를 고르면 그 안에 ${html ? 'HTML' : '워드'} 파일로 저장합니다.`} 그 폴더를 함께 쓰는 사람은 모두 볼 수 있고, 가렸던 이름과 연락처도 원래대로 들어갑니다.${shared ? ' 이미 저장한 적이 있는 문서입니다. 전에 저장한 파일은 그대로 두고 새 파일을 하나 더 만듭니다.' : ''}`}
        onConfirm={save}
      />
    </>
  );
  return { button, below };
}
