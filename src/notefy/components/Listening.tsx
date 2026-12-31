import { Square } from 'lucide-react';
import { Button, Notice, Progress as Bar } from '@its-mkt/its-ui';
import { fmtDur, useElapsed } from '../../lib/time';
import { fmtBytes } from '../../lib/util';
import type { Progress } from '../lib/transcribe';

/** 목록·알림에 쓰는 한 줄 */
export const progressText = (p: Progress) => (p.step === 'open' ? '녹음 파일을 여는 중' : p.step === 'model' ? '음성 모델 준비 중' : `받아쓰는 중 ${Math.floor((p.done / p.total) * 100)}%`);

/** 받아쓰는 중 */
export default function Listening({ p, onStop }: { p: Progress; onStop: () => void }) {
  const endsAt = p.step === 'listen' ? p.endsAt : 0;
  const now = useElapsed(0); // 1초마다 다시 그린다
  const left = endsAt ? Math.max(1000, endsAt - now) : 0;
  return (
    <div className="nf-group">
      {p.step === 'open' && <Bar value={null} label="녹음 파일을 여는 중" />}
      {p.step === 'model' && <Bar value={p.total ? p.loaded : null} max={p.total || 100} label={`${p.again ? '멈춘 곳부터 이어 쓰려고 음성 모델을 다시 여는 중' : '음성 모델을 준비하는 중'}${p.total && p.loaded < p.total ? ` (${fmtBytes(p.loaded)} / ${fmtBytes(p.total)})` : ''}`} />}
      {p.step === 'listen' && <Bar value={p.done} max={p.total} showValue label={`받아쓰는 중${left ? ` · 약 ${fmtDur(left)} 남음` : ''}`} />}
      {p.step === 'listen' && p.device === 'wasm' && <Notice tone="warn">이 PC에서는 그래픽카드를 쓸 수 없어 가벼운 모델로 받아씁니다. 느리고 틀린 글자가 더 많을 수 있습니다.</Notice>}
      <p className="pf-why">다른 메뉴나 Pagefy·Postfy 로 가도 이어집니다. 브라우저 탭을 닫거나 새로고침하면 멈춥니다.</p>
      <Button size="sm" icon={Square} onClick={onStop}>받아쓰기 멈추기</Button>
    </div>
  );
}
