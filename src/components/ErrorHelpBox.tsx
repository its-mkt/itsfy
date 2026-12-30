import type { ReactNode } from 'react';
import { Notice } from '@its-mkt/its-ui';
import { errorHelp, type ErrorHelp } from '../lib/errorHelp';

interface Props {
  /** 오류 문구(원인·해결 방법으로 풀어 씀) 또는 이미 풀어 쓴 안내 */
  error: string | ErrorHelp;
  title?: string;
  /** 다시 시도하는 방법 — 그 화면의 단추 이름으로 */
  retry?: string;
  note?: string;
  className?: string;
  /** 안내 아래 단추 등 */
  children?: ReactNode;
}

/** 오류 안내 — 원인과 해결 방법 (영문 오류나 한 줄 문구만으로는 이용자가 무엇을 할지 알 수 없다, 2026-12-30) */
export default function ErrorHelpBox({ error, title, retry, note, className = '', children }: Props) {
  const h = typeof error === 'string' ? errorHelp(error, { title, retry, note }) : error;
  return (
    <Notice tone="error" title={h.title ?? (h.cause ? '확인해 주세요' : undefined)} className={`errhelp ${className}`.trim()}>
      {h.cause && <p><b>원인</b> {h.cause}</p>}
      {h.steps.length > 0 && (
        <>
          <p><b>해결 방법</b></p>
          <ol>
            {h.steps.map((s) => <li key={s}>{s}</li>)}
          </ol>
        </>
      )}
      {h.note && <p>{h.note}</p>}
      {h.detail && <p className="errhelp__raw">오류 내용: {h.detail}</p>}
      {children}
    </Notice>
  );
}
