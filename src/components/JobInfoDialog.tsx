// 변환 내역 「⋯ → 작업 정보 편집…」 — 담당자 · 메모 · 테스트 표시만 PSD 를 열지 않고 고친다 (마크업 결과에는 영향 없음)
import { useEffect, useState } from 'react';
import { Button, Modal } from '@its-mkt/its-ui';
import ErrorHelpBox from './ErrorHelpBox';
import { okLink, type Job, type JobNote } from '../lib/jobs';
import JobInfoFields, { hasAssignee } from './JobInfoFields';

export default function JobInfoDialog({ job, onClose, onSave }: { job: Job | null; onClose: () => void; onSave: (job: Job, note: JobNote) => Promise<void> }) {
  const [info, setInfo] = useState<JobNote>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 담당자는 필수 — 비운 채 저장하면 저장하지 않고 빨간 테두리·안내 (만들기 설정과 같게)
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (!job) return;
    setInfo({ assignee: job.note?.assignee ?? '', memo: job.note?.memo ?? '', test: !!job.note?.test, link: job.note?.link ?? '' });
    setSaving(false);
    setError(null);
    setTried(false);
  }, [job]);

  const save = async () => {
    if (!job) return;
    if (!hasAssignee(info)) {
      setTried(true);
      document.querySelector<HTMLElement>('.jobinfo [data-field="assignee"]')?.focus();
      return;
    }
    // 등록 페이지 주소가 주소 모양이 아니면 저장하지 않는다 (칸에 빨간 안내가 이미 보임)
    if (!okLink(info.link)) return;
    setSaving(true);
    setError(null);
    try {
      // 잠금은 이 창에서 고치지 않는다 (⋯ 메뉴) — 저장할 때 바뀌지 않게 그대로 넘긴다 (false = 등록 작업을 직접 푼 것도 그대로)
      await onSave(job, { assignee: info.assignee?.trim() ?? '', memo: info.memo?.trim() ?? '', test: !!info.test, link: info.link?.trim() || undefined, locked: job.note?.locked });
      onClose();
    } catch (e) {
      setError(`저장하지 못했습니다: ${(e as Error).message}`);
      setSaving(false);
    }
  };

  const name = job ? job.settings?.productName || job.fileName : '';
  // 만든 사람 (예전 작업은 기록이 없다) — 제목 아래 안내에만
  const creator = job?.creator;
  return (
    // 창은 its-ui Modal (1.2.0~ Radix Dialog) — 저장 중에는 닫히지 않게 (dismissible)
    <Modal
      open={!!job}
      onClose={onClose}
      dismissible={!saving}
      size="lg"
      className="pf-dialog jobinfo"
      title="작업 정보 편집"
      description={`${name}${creator ? ` · 만든 사람 ${creator}` : ''} · 변환 이력에만 보이고 마크업에는 영향 없음`}
    >
          <form
            className="jobinfo__form"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <fieldset className="form jobinfo__fields" disabled={saving}>
              <JobInfoFields value={info} onChange={setInfo} showError={tried} />
            </fieldset>
            {error && <ErrorHelpBox error={error} />}
            <div className="dlg__actions">
              <Button type="button" size="sm" disabled={saving} onClick={onClose}>
                취소
              </Button>
              <Button type="submit" size="sm" variant="primary" loading={saving}>
                저장
              </Button>
            </div>
          </form>
    </Modal>
  );
}
