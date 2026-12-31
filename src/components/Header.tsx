import { useRef } from 'react';
import { Plus } from 'lucide-react';
import { AppBrand, AppHeader, Button, StatusBadge, HeaderNav, useAppShell, type StatusLevel } from '@its-mkt/its-ui';
import type { HealthInfo } from '../../shared/types';
import { BUDGET_WARN_RATIO, type BudgetInfo } from '../../shared/ops';
import { CLOUD } from '../lib/api';
import { inApp, menuItems } from '../lib/menu';
import { urlOf } from '../lib/tools';
import ProfileMenu, { type ProfileUser } from './ProfileMenu';
import { Tip, TipWrap } from './ui';
import logo from '../assets/pagefy.svg';

/**
 * 화면 (주소 /pagefy/jobs/ · job · help · admin, 없으면 만들기 — shared/pages.ts). 옛 주소 #tester 는 변환 이력으로 넘긴다 (2026-11-30 메뉴에서 뺌).
 * job = 목록에서 연 작업 페이지 — 메뉴에 없는 별도 화면이라 어느 메뉴도 켜지지 않는다 (목록은 「변환 내역」 메뉴로)
 */
export type View = 'work' | 'jobs' | 'job' | 'help' | 'admin';

interface Props {
  health: HealthInfo | null;
  error: string | null;
  /** 로그인한 사용자 (배포 화면) — 있으면 오른쪽 끝에 동그라미 프로필 */
  user?: ProfileUser;
  onLogout?: () => void;
  /** 새 PSD 고르기 — 있으면 「새 PSD」 버튼 (로그인·권한 확인 뒤에만 넘긴다) */
  onNewPsd?: (f: File) => void;
  /** 생성 중·읽는 중엔 막는다 (생성 중에 다른 PSD 를 열면 만들던 작업이 멈춤) */
  newPsdDisabled?: boolean;
  /** Pagefy(제목)를 누르면 첫 화면으로 */
  onHome?: () => void;
  /** 생성 중·읽는 중이면 첫 화면으로 가지 않는다 (작업을 잃지 않게) */
  homeBusy?: boolean;
  /** 지금 화면과 바꾸기 — 있으면 메뉴(변환·변환 이력·도움말, 관리는 프로필 드롭다운) */
  view?: View;
  onView?: (v: View) => void;
  /** 관리 메뉴를 보일지 (광고 인사이트 역할 admin) */
  showAdmin?: boolean;
  /** 이번 달 사용액이 상한의 80% 를 넘으면 관리 메뉴 옆에 점 */
  budgetAlert?: boolean;
}

export default function Header({ health, error, user, onLogout, onNewPsd, newPsdDisabled, onHome, homeBusy, view, onView, showAdmin, budgetAlert }: Props) {
  const pick = useRef<HTMLInputElement>(null);
  const { hasSidebar } = useAppShell();
  const rulesLabel = CLOUD ? '규칙: 저장소 사본' : health?.rules.fallback ? '규칙: 로컬 사본' : '규칙: 공유 폴더 원본';
  return (
    <AppHeader
      className="header"
      // 로고는 사이드바 맨 위에 있다 (2026-12-30 사용자) — 사이드바가 없는 로그인·권한 확인 화면에서만 머리에 둔다
      brand={
        hasSidebar ? undefined : (
          <AppBrand icon={<img src={logo} alt="" />} name={<span role="heading" aria-level={1}>Pagefy</span>} href={urlOf('pagefy')} onClick={onHome && inApp(onHome)} linkProps={{ 'aria-disabled': homeBusy || undefined }} />
        )
      }
      // 화면에는 휴대폰에서만 보인다 (넓은 화면은 사이드바에 켜진 도구 이름이 있다)
      title={hasSidebar ? 'Pagefy' : undefined}
      navCentered={false}
      // 휴대폰에서는 its-ui 가 메뉴를 숨긴다 → 서랍 안 Pagefy 아래에 같은 메뉴 (ToolSidebar).
      // 작업 페이지(job)는 메뉴에 없는 화면 — 어느 메뉴도 켜지 않는다. 목록은 「변환 이력」 메뉴를 눌러 본다 (2026-11-26 사용자)
      nav={view && onView && onHome && <HeaderNav aria-label="메뉴" active={view} items={menuItems(onView, onHome)} />}
      actions={
        <>
        {error && <StatusBadge level="error" size="sm">{error}</StatusBadge>}
        {/* 담당자에게는 문제가 있을 때만 눈에 띄게. 평소에는 규칙 수정 시각만 흐리게 (모델 등 자세한 값은 마우스를 올리면) */}
        {health?.mock && <StatusBadge level="warn" size="sm">MOCK 모드 (Claude 호출 안 함)</StatusBadge>}
        {health && !health.mock && !health.hasKey && <StatusBadge level="error" size="sm">{CLOUD ? "API 키 미등록 (Supabase 비밀값)" : "API 키 없음 (.env)"}</StatusBadge>}
        {health && !CLOUD && health.rules.fallback && <Tip content={health.rules.source}><StatusBadge level="warn" size="sm" tabIndex={0}>규칙: 공유 폴더 접근 불가 → 로컬 사본</StatusBadge></Tip>}
        {/* 쓰는 Claude 모델·생각 깊이(effort)와 이번 달 남은 한도를 한 칩에 (2026-11-27 사용자: 따로 두지 말고 합치고 글자 강약으로만 구분).
            남은 한도 = Pagefy 월 상한 대비 이번 달 사용액 (Anthropic 계정 잔액이 아님). 규칙 출처·수정 시각·사용액은 마우스를 올리면 */}
        {health && <StatusChip health={health} rulesLabel={rulesLabel} />}
        {/* 처음 접속해 아직 확인 결과가 없을 때 — 같은 모양의 칩 자리를 스켈레톤으로 (2026-12-01). 로그인·권한 확인 화면(view 없음)에는 띄우지 않는다 */}
        {!health && !error && view && (
          <span className="badge header__info skel" role="status" aria-label="생성 서버 확인 중">
            <span>Claude Opus 0.0 · medium</span>
            <span className="header__info-sep" aria-hidden="true" />
            <span>남은 한도 $00.0 / $000</span>
          </span>
        )}
        {/* 스크롤해도 늘 보이는 머리에 둔다 — 긴 결과를 보다가도 바로 다음 PSD 로 */}
        {onNewPsd && (
          <>
            <TipWrap disabled={newPsdDisabled} content={newPsdDisabled ? '만드는 중에는 다른 PSD 를 열 수 없습니다' : '다른 PSD 를 골라 새로 마크업합니다 — 화면에 끌어다 놓아도 됩니다 (지금 작업은 「변환 이력」에 저장돼 있음)'}>
            <Button type="button" size="sm" className="header__new" disabled={newPsdDisabled} onClick={() => pick.current?.click()}>
              <Plus />
              새 PSD
            </Button>
            </TipWrap>
            <input
              ref={pick}
              type="file"
              accept=".psd"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) onNewPsd(f);
              }}
            />
          </>
        )}
        {user && (
          <ProfileMenu
            user={user}
            onLogout={onLogout}
            // 관리자 화면 — 관리자에게만. 이번 달 사용액 경고 점은 프로필 사진과 메뉴 항목에 붙는다
            admin={showAdmin && onView ? { onOpen: () => onView('admin'), active: view === 'admin', alert: !!budgetAlert } : undefined}
          />
        )}
        </>
      }
    />
  );
}

/** claude-opus-5-5 → Opus 5.5, claude-fable-5-2 → Fable 5.2 (모르는 모양이면 그대로) */
function modelLabel(id: string) {
  const m = /^claude-([a-z]+)-(\d+)(?:-(\d+))?$/.exec(id);
  return m ? `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}${m[3] ? `.${m[3]}` : ''}` : id;
}

const usd = (n: number) => `$${n.toLocaleString('en-US', { maximumFractionDigits: n < 100 ? 2 : 0 })}`;

/** 이번 달 남은 한도 설명 (칩 툴팁) */
const budgetTip = (b: BudgetInfo) =>
  `${b.month} 사용 ${usd(b.spentUsd)} / 월 상한 ${usd(b.capUsd)}${b.unblocked ? ' · 관리자가 이번 달 상한을 풀었음' : ''}\nPagefy 에서 쓴 Claude 비용 기준 (Anthropic 계정 잔액과는 다름)`;

/**
 * 모델 · 남은 한도 칩 — 라벨은 흐리게, 값은 진하게, 사이는 얇은 세로선.
 * 한도 80% 를 넘으면 칩 전체를 주의(호박), 다 쓰면(막힘) 빨강. MOCK·키 없음이면 모델은 빼고 한도만 (그때는 따로 경고 배지가 뜬다)
 */
function StatusChip({ health, rulesLabel }: { health: HealthInfo; rulesLabel: string }) {
  const showModel = !health.mock && health.hasKey;
  const b = health.budget;
  if (!showModel && !b) return null;
  const effort = health.planEffort ?? health.effort;
  const left = b ? Math.max(0, b.capUsd - b.spentUsd) : 0;
  const ratio = b && b.capUsd > 0 ? b.spentUsd / b.capUsd : 1;
  const tone: StatusLevel = !b ? 'neutral' : b.blocked ? 'error' : ratio >= BUDGET_WARN_RATIO ? 'warn' : 'neutral';
  const updated = health.rules.updatedAt ? ` · ${new Date(health.rules.updatedAt).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' })} 수정본` : '';
  const tip = [showModel && `구조 계획: ${health.model} · effort ${effort}\n${rulesLabel} (${health.rules.source})${updated}`, b && budgetTip(b)].filter(Boolean).join('\n\n');
  return (
    <Tip content={tip}>
      <StatusBadge level={tone} size="sm" className="header__info" tabIndex={0}>
        {showModel && (
          <span>
            <span className="header__info-k">Claude</span> <b className="header__info-v">{modelLabel(health.model)}</b> <span className="header__info-k">· {effort}</span>
          </span>
        )}
        {showModel && b && <span className="header__info-sep" aria-hidden="true" />}
        {b &&
          (b.blocked ? (
            <span>
              <b className="header__info-v">한도 소진</b> <span className="header__info-k">· {usd(b.spentUsd)} / {usd(b.capUsd)}</span>
            </span>
          ) : (
            <span>
              <span className="header__info-k">남은 한도</span> <b className="header__info-v">{usd(left)}</b> <span className="header__info-k">/ {usd(b.capUsd)}</span>
            </span>
          ))}
      </StatusBadge>
    </Tip>
  );
}
