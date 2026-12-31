import { useState } from 'react';
import { Check, ShieldCheck } from 'lucide-react';
import { Button, Field, Notice, StatusBadge, TextInput } from '@its-mkt/its-ui';
import { type Post, STATUS_NAME } from '../../../shared/post';
import type { Finding } from '../../../shared/postCheck';
import { coreName, maskName } from '../lib/redact';
import { who } from './PostList';

interface Props { post: Post; findings: Finding[]; names: string[]; disabled?: boolean; onNames: (n: string[]) => void; onOverride: (f: Finding) => void; onReview: () => void; onApprove: () => void }

/** ④ 자동 점검·⑤ 내부 확인 — 오류가 남아 있으면 승인·복사를 막는다 */
export default function CheckPanel({ post, findings, names, disabled, onNames, onOverride, onReview, onApprove }: Props) {
  const [name, setName] = useState('');
  const errors = findings.filter((f) => f.level === 'error').length;
  const needName = findings.some((f) => f.code === 'C14');
  const differs = !!coreName(name) && maskName(name) !== post.maskedCustomer;
  return (
    <section className="panel pf-check">
      <h2 className="panel__title">자동 점검 <small>오류를 모두 없애야 복사하고 승인할 수 있습니다</small></h2>
      <div className="actions">
        <StatusBadge level={errors ? 'error' : 'ok'}>{errors ? `오류 ${errors}` : '오류 없음'}</StatusBadge>
        {findings.length > errors && <StatusBadge level="warn">주의 {findings.length - errors}</StatusBadge>}
        <StatusBadge level="neutral">{STATUS_NAME[post.status]}</StatusBadge>
        {!!names.length && <span className="pf-why"><ShieldCheck className="btn__ico" aria-hidden="true" /> 이름 {names.length}개로 실명 확인 중</span>}
      </div>
      {needName && (
        <form className="pf-name" onSubmit={(e) => { e.preventDefault(); if (coreName(name) && !differs) onNames([name.trim()]); }}>
          <Field label="고객사 이름 다시 입력" error={differs ? `처음에 가린 이름(${post.maskedCustomer})과 다릅니다. 다시 확인하세요.` : undefined} hint="실명은 저장하지 않으므로 화면을 새로 열면 한 번 더 넣어야 합니다.">
            <TextInput value={name} autoComplete="off" onChange={(e) => setName(e.target.value)} />
          </Field>
          <Button type="submit" variant="primary" disabled={!coreName(name) || differs}>실명 확인</Button>
        </form>
      )}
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
      {!errors && post.status === 'approved' && <Notice tone="ok" role="note">{who(post.approvedBy)} 님이 승인한 글입니다. 글을 고치면 승인이 풀립니다.</Notice>}
      <div className="actions pf-end">
        <Button disabled={disabled || !!errors || post.status !== 'generated'} onClick={onReview}>검토 요청으로 바꾸기</Button>
        <Button variant="primary" disabled={disabled || !!errors || post.status === 'approved' || post.status === 'published'} onClick={onApprove}>승인</Button>
      </div>
    </section>
  );
}
