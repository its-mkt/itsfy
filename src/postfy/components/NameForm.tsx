import { useState } from 'react';
import { Button, Field, TextInput } from '@its-mkt/its-ui';
import { coreName, maskName } from '../lib/redact';

/** 고객사 이름 다시 입력 — 실명은 저장하지 않아, 글을 새로 열면 한 번 더 받아야 실명이 섞였는지 볼 수 있다 */
export default function NameForm({ masked, onNames }: { masked: string | null; onNames: (n: string[]) => void }) {
  const [name, setName] = useState('');
  const differs = !!coreName(name) && maskName(name) !== masked;
  return (
    <form className="pf-name" onSubmit={(e) => { e.preventDefault(); if (coreName(name) && !differs) onNames([name.trim()]); }}>
      <Field label="고객사 이름 다시 입력" error={differs ? `처음에 가린 이름(${masked})과 다릅니다. 다시 확인하세요.` : undefined} hint="실명은 저장하지 않으므로 화면을 새로 열면 한 번 더 넣어야 합니다.">
        <TextInput value={name} autoComplete="off" onChange={(e) => setName(e.target.value)} />
      </Field>
      <Button type="submit" variant="primary" disabled={!coreName(name) || differs}>실명 확인</Button>
    </form>
  );
}
