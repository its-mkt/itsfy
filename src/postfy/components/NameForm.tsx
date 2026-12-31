import { useState } from 'react';
import { Button, Field, TextInput } from '@its-mkt/its-ui';
import { coreName, maskName } from '../lib/redact';

/** 고객사 이름 다시 입력 — 실명은 저장하지 않아, 글을 새로 열면 한 번 더 받아야 실명이 섞였는지 볼 수 있다 */
export default function NameForm({ masked, onNames }: { masked: string | null; onNames: (n: string[]) => void }) {
  const [name, setName] = useState('');
  const [others, setOthers] = useState('');
  /** 고객사 글이 아니거나 실명을 공개한 글 — 견줄 가린 이름이 없다 */
  const plain = !masked?.includes('*');
  const differs = !plain && !!coreName(name) && maskName(name) !== masked;
  return (
    <form className="pf-redact" onSubmit={(e) => { e.preventDefault(); if (coreName(name) && !differs) onNames([name, ...others.split(/[,\n]/)].map((s) => s.trim()).filter((s) => coreName(s))); }}>
      <div className="pf-cols">
        <Field label={plain ? '가린 이름 다시 입력' : '고객사 이름 다시 입력'} error={differs ? `처음에 가린 이름(${masked})과 다릅니다. 다시 확인하세요.` : undefined} hint="실명은 저장하지 않으므로 화면을 새로 열면 한 번 더 넣어야 합니다.">
          <TextInput value={name} autoComplete="off" onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="함께 가릴 이름 (있으면)" hint="담당자·약칭·영문 이름. 여러 개는 쉼표로 나눕니다. 넣지 않은 이름은 글에 남아 있어도 찾지 못합니다.">
          <TextInput value={others} autoComplete="off" onChange={(e) => setOthers(e.target.value)} />
        </Field>
      </div>
      <div className="actions pf-end"><Button type="submit" variant="primary" disabled={!coreName(name) || differs}>실명 확인</Button></div>
    </form>
  );
}
