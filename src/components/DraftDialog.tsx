// 새 PSD 를 올리면 뜨는 「확인·설정」 창 (2026-12-30 사용자) — 올리기 화면 위에 떠서, 잘못 올렸으면 닫기만 하면 된다.
// 작업은 「마크업 만들기」를 누를 때 저장한다 → 닫거나 파일을 바꿔도 변환 이력·휴지통에 남지 않는다.
// 변환 이력에서 연 작업·만든 뒤 설정 바꾸기는 지금처럼 페이지(SettingsPanel)에서 한다
import { useEffect, useRef, useState } from 'react';
import { ConfirmDialog, Modal } from '@its-mkt/its-ui';
import type { Loaded } from '../App';
import { fmtBytes } from '../lib/util';
import { PsdDetail, PsdFacts, PsdIssues } from './SummaryPanel';
import SettingsPanel, { type SettingsPanelProps } from './SettingsPanel';
import { Fold } from './ui';

interface Props extends Omit<SettingsPanelProps, 'compact' | 'stayTop' | 'collapsed' | 'extraFold'> {
  loaded: Loaded;
  /** 처음 값에서 고친 것이 있는지 — 있으면 닫기 전에 묻는다 */
  dirty: boolean;
  onClose: () => void;
}

export default function DraftDialog({ loaded, dirty, onClose, ...settings }: Props) {
  const [ask, setAsk] = useState(false);
  // 바깥을 눌러서는 닫지 않는다 (입력하던 창이 실수로 사라지지 않게) — Modal 은 무엇으로 닫는지 알려 주지 않아 직전에 누른 곳을 본다. ✕·Esc 는 닫힌다
  const outside = useRef(false);
  useEffect(() => {
    const down = (e: PointerEvent) => {
      outside.current = e.target instanceof Element && e.target.classList.contains('its-modal-backdrop');
    };
    const key = () => {
      outside.current = false;
    };
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('keydown', key, true);
    };
  }, []);
  const close = () => {
    if (outside.current) return;
    if (dirty) setAsk(true);
    else onClose();
  };
  const { file, summary: s } = loaded;

  return (
    <Modal open onClose={close} size="lg" className="pf-dialog draft" title="확인·설정">
      <div className="draft__body">
        <div className="filecard">
          <img className="filecard__thumb" src={loaded.compositeUrl} alt="" />
          <div className="filecard__info">
            <b>{file.name}</b>
            <small>{fmtBytes(file.size)} · {s.width}×{s.height} px</small>
          </div>
        </div>
        <PsdIssues summary={s} />
        <SettingsPanel
          {...settings}
          compact
          stayTop
          collapsed={false}
          extraFold={
            <Fold className="more" reveal summary="PSD 자세히 보기">
              <PsdFacts summary={s} />
              <PsdDetail loaded={loaded} />
            </Fold>
          }
        />
      </div>
      <ConfirmDialog
        open={ask}
        onOpenChange={setAsk}
        title="입력한 내용을 버리고 닫을까요?"
        description="아직 만들지 않아 저장된 것이 없습니다. 닫으면 PSD 올리기 화면으로 돌아가고 입력한 내용은 사라집니다."
        confirmLabel="닫기"
        cancelLabel="계속 작성"
        onConfirm={onClose}
      />
    </Modal>
  );
}
