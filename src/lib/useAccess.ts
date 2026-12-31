import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { CLOUD } from './api';
import { canUse, fetchRole, supabase, type Role } from './supabase';
import { readLocal, writeLocal } from './util';

/** 마지막으로 확인한 권한 (계정 id 와 함께) — 다음 접속 때 화면을 바로 열기 위함 */
const ROLE_KEY = 'pagefy.role';

/**
 * 로그인·권한 (Pagefy·Postfy 공용, 2026-12-31 App.tsx 에서 옮김). on = 로그인을 쓰는 화면인지 (아니면 늘 관리자로 연다)
 * gate — checking: 처음 접속(기억한 권한 없음)에 로그인 상태를 읽거나 권한(whoami)을 묻는 중 → 작업 화면 위에 확인 중 창 (광고 인사이트와 같게)
 * login: 로그인·승인 안내 화면. 세션이 있는데 권한이 아직 비로그인('guest')이면 로그인이 돌아와 다시 확인하는 중 → 이때도 확인 중 창
 */
export function useAccess(on: boolean) {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(!on);
  const [role, setRole] = useState<Role | null>(on ? null : 'admin');

  useEffect(() => {
    if (!on) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, [on]);

  useEffect(() => {
    // 로그인 상태를 읽기 전(authReady 전)에는 판정하지 않는다 — 안 그러면 첫 화면에 몇 초간 "승인된 계정만" 안내가 잘못 뜬다
    if (!on || !authReady) return;
    // 약 1시간마다 토큰이 갱신될 때 role 을 null 로 비우면 작업 화면이 로그인 화면으로 바뀌어 결과가 사라진다 → 확인이 끝날 때까지 이전 역할 유지
    // 확인 요청이 잠깐 실패(null)하면, 이미 승인된 역할이 있었을 때는 그대로 둔다 (처음 확인일 때만 invalid)
    // 권한 확인(구글 Apps Script)은 1~3초 걸린다 → 이 계정이 지난번에 승인돼 있었으면 그 역할로 먼저 화면을 열고, 확인 결과로 바로잡는다
    // (화면만 먼저 여는 것 — 생성·저장 요청은 서버·DB 가 매번 권한을 다시 확인한다)
    // 로컬 개발(VITE_PAGEFY_LOGIN=1)은 변환 내역을 계정에 저장하려고 로그인만 쓴다 — 로컬 서버는 권한을 보지 않으므로
    // 권한 확인(Apps Script)을 건너뛰고 로그인돼 있으면 바로 연다 (2026-12-01 사용자). 계정 표는 RLS 가 본인 것만 허용
    if (!CLOUD) return setRole(session ? 'admin' : 'guest');
    if (session) {
      const uid = session.user.id;
      const cached = readLocal<{ uid: string; role: Role } | null>(ROLE_KEY, null);
      const remembered = cached?.uid === uid && canUse(cached.role) ? cached.role : null;
      // 로그인이 잠깐 비었다 돌아온 경우(prev = 'guest', 토큰 갱신·같은 주소의 광고 인사이트 탭)에는 비로그인 값을 버린다 —
      // 기억한 권한이 있으면 그것으로 바로 다시 열고, 없으면 null 로 두어 확인 중 창을 띄운다 (메뉴·목록만 빠진 화면이 남던 문제, 2026-12-01)
      setRole((prev) => (canUse(prev) ? prev : (remembered ?? (prev === 'guest' ? null : prev))));
      fetchRole(session.access_token).then((r) => {
        setRole((prev) => r ?? (canUse(prev) ? prev : 'invalid'));
        if (r) writeLocal(ROLE_KEY, { uid, role: r });
      });
    } else setRole('guest');
  }, [authReady, session?.access_token]); // eslint-disable-line react-hooks/exhaustive-deps

  const allowed = canUse(role);
  // 토큰 갱신 중(role 확인 중)이라도 이미 로그인돼 있으면 작업 화면을 유지한다
  const gate = !on || allowed ? null : !authReady || (session && (role === null || role === 'guest')) ? ('checking' as const) : ('login' as const);
  return { session, authReady, role, allowed, gate };
}
