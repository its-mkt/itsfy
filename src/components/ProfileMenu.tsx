// 머리 오른쪽 프로필 — 광고 인사이트(HeaderProfileMenu·Avatar)와 같은 모양 (사진은 its-ui Avatar, 메뉴 모양은 its-ui 메뉴 클래스): 로그인하면 동그라미 사진(없으면 이름 첫 글자),
// 누르면 내 정보(사진·이름·이메일) + 관리자(관리자만) + 로그아웃 메뉴. 사진·이름은 같은 Supabase 계정의 user_metadata(광고 인사이트 "내 계정 설정")를 쓴다.
import { ActionMenu, Avatar as ItsAvatar, type ActionMenuEntry } from '@its-mkt/its-ui';

export interface ProfileUser {
  email: string;
  name?: string;
  avatarUrl?: string;
}

/** 프로필 사진 — its-ui Avatar (사진을 못 불러오면 이니셜, 1.2.0~). 단추에 aria-label 이 있어 사진은 화면 읽기에서 숨긴다 */
function UserAvatar({ user, size = 'sm' }: { user: ProfileUser; size?: 'sm' | 'lg' }) {
  return (
    <span aria-hidden="true" className="profile__avatar">
      <ItsAvatar src={user.avatarUrl} name={user.name?.trim() || user.email || 'P'} size={size} />
    </span>
  );
}

/** 관리자 메뉴 (관리자에게만) — active = 지금 관리자 화면, alert = 이번 달 사용액이 상한의 80% 넘음 */
interface AdminItem {
  onOpen: () => void;
  active: boolean;
  alert: boolean;
}

const ALERT_TEXT = '이번 달 사용액이 상한의 80% 를 넘었습니다';

export default function ProfileMenu({ user, onLogout, admin }: { user: ProfileUser; onLogout?: () => void; admin?: AdminItem }) {
  // 메뉴는 its-ui ActionMenu (1.2.0~) — 열기·닫기·바깥 클릭·Esc·화살표 키 이동·포커스 되돌리기는 그 안의 Radix DropdownMenu 가 맡는다
  const items: ActionMenuEntry[] = [
    // 맨 위 내 정보(사진·이름·이메일) — 누를 수 없는 묶음 제목 칸
    {
      type: 'label',
      key: 'me',
      label: (
        <span className="profile__user">
          <UserAvatar user={user} size="lg" />
          <span className="profile__info">
            <b>{user.name || user.email.split('@')[0]}</b>
            <span>{user.email}</span>
          </span>
        </span>
      ),
    },
    ...(admin
      ? [
          { type: 'separator' as const, key: 'sep1' },
          {
            key: 'admin',
            // 지금 관리자 화면이면 굵게 · 사용액 경고 점
            label: (
              <span className="profile__admin">
                {admin.active ? <b>관리자</b> : '관리자'}
                {admin.alert && <span className="header__dot profile__item-dot" role="img" aria-label={ALERT_TEXT} title={ALERT_TEXT} />}
              </span>
            ),
            onSelect: admin.onOpen,
          },
        ]
      : []),
    ...(onLogout ? [{ type: 'separator' as const, key: 'sep2' }, { key: 'logout', label: '로그아웃', danger: true, onSelect: () => onLogout() }] : []),
  ];
  return (
    <span className="profile">
      <ActionMenu
        aria-label="계정 메뉴"
        items={items}
        trigger={
          <button type="button" className="profile__btn" aria-label={admin?.alert ? `사용자 프로필 — ${ALERT_TEXT}` : '사용자 프로필'} title={user.name ? `${user.name} (${user.email})` : user.email}>
            <UserAvatar user={user} />
          </button>
        }
      />
      {/* 관리자 메뉴가 메뉴 줄에서 여기로 옮겨 와서, 사용액 경고 점도 사진에 붙인다 */}
      {admin?.alert && <span className="header__dot profile__dot" aria-hidden="true" />}
    </span>
  );
}
