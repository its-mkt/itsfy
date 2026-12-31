import { Check, ShieldCheck } from 'lucide-react';
import { Button, Notice, StatusBadge } from '@its-mkt/its-ui';
import { type Post, STATUS_NAME } from '../../../shared/post';
import { type Finding, isApproved } from '../../../shared/postCheck';
import NameForm from './NameForm';
import { who } from './PostList';

interface Props { post: Post; findings: Finding[]; names: string[]; disabled?: boolean; onNames: (n: string[]) => void; onOverride: (f: Finding) => void; onReview: () => void; onApprove: () => void }

/** ④ 자동 점검·⑤ 내부 확인 — 오류가 남아 있으면 승인·복사를 막는다 */
export default function CheckPanel({ post, findings, names, disabled, onNames, onOverride, onReview, onApprove }: Props) {
  const errors = findings.filter((f) => f.level === 'error').length;
  const needName = findings.some((f) => f.code === 'C14');
  return (
    <section className="panel pf-check">
      <h2 className="panel__title">자동 점검 <small>오류를 모두 없애야 복사하고 승인할 수 있습니다</small></h2>
      <div className="actions">
        <StatusBadge level={errors ? 'error' : 'ok'}>{errors ? `오류 ${errors}` : '오류 없음'}</StatusBadge>
        {findings.length > errors && <StatusBadge level="warn">주의 {findings.length - errors}</StatusBadge>}
        <StatusBadge level="neutral">{STATUS_NAME[post.status]}</StatusBadge>
        {!!names.length && <span className="pf-why"><ShieldCheck className="btn__ico" aria-hidden="true" /> 이름 {names.length}개로 실명 확인 중</span>}
      </div>
      {needName && <NameForm masked={post.maskedCustomer} onNames={onNames} />}
      {findings.length > 0 && (
        <ul className="pf-finds">
          {findings.map((f) => (
            <li key={`${f.code}|${f.where}|${f.text}`}>
              <StatusBadge level={f.level} size="sm">{f.level === 'error' ? '오류' : '주의'}</StatusBadge>
              <span><b>{f.where}</b> {/* 영문 소문자뿐이면 화면에 보일 글자가 아니라 구분용 이름이다 */}{!/^[a-z, ]+$/.test(f.text) && f.text !== f.where && <q>{f.text}</q>}<br />{f.message}</span>
              {f.canOverride && <Button size="xs" icon={Check} disabled={disabled} onClick={() => onOverride(f)}>확인함</Button>}
            </li>
          ))}
        </ul>
      )}
      {!errors && isApproved(post.status) && post.approvedBy && <Notice tone="ok" role="note">{who(post.approvedBy)} 님이 승인한 글입니다. 글을 고치면 승인이 풀립니다.</Notice>}
      <div className="actions pf-end">
        <Button disabled={disabled || !!errors || post.status !== 'generated'} onClick={onReview}>검토 요청으로 바꾸기</Button>
        <Button variant="primary" disabled={disabled || !!errors || isApproved(post.status)} onClick={onApprove}>승인</Button>
      </div>
    </section>
  );
}
