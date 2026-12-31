import { describe, expect, it } from 'vitest';
import { batchim, deepFill, fillCustomer } from '../shared/josa';
import { findNames, maskName, redact } from '../src/postfy/lib/redact';

describe('고객사 이름 가리기', () => {
  it('법인 표기·띄어쓰기·함께 가릴 이름', () => {
    const t = '주식회사 가나다라에 설치. (주)가나다라 담당, 가나다라㈜ / 가나 다라 / GND연구소 / gnd';
    const r = redact(t, ['(주)가나다라', 'GND'], new Set());
    expect(r.text).toBe('{{고객사}}에 설치. {{고객사}} 담당, {{고객사}} / {{고객사}} / {{고객사}}연구소 / {{고객사}}');
    expect(r.hits).toHaveLength(6);
  });
  it('되돌린 자리는 그대로 둔다', () => {
    const [a] = findNames('한빛 아래 한빛', ['한빛']);
    expect(redact('한빛 아래 한빛', ['한빛'], new Set([a.start])).text).toBe('한빛 아래 {{고객사}}');
  });
  it('정규식 글자가 든 이름도 안전하고 빈 이름은 무시', () => {
    expect(redact('A+B(C) 납품', ['A+B(C)', '', '(주)']).text).toBe('{{고객사}} 납품');
  });
  it('연락처를 지우고 날짜·모델명·사양은 남긴다', () => {
    const r = redact('a.b@c.co.kr 010-1234-5678 01012345678 02-123-4567 123-45-67890 900101-1234567 1588-1234', []);
    expect(r).toMatchObject({ hits: [], text: Array(7).fill('[삭제됨]').join(' ') });
    expect(r.contacts).toHaveLength(7);
    const keep = '2026-12-17 W5-2445 DDR5-4800 128GB 3,000만원 2026-1217-001';
    expect(redact(keep, []).text).toBe(keep);
  });
  it('이메일 안에 이름이 있어도 이메일째 지운다', () => expect(redact('kim@gnd.co.kr GND', ['GND']).text).toBe('[삭제됨] {{고객사}}'));
  it('maskName', () => {
    expect(['가나다', '(주)가나', '가나다라마', '주식회사 가나 다라', '가', ''].map(maskName)).toEqual(['**다', '*나', '***라마', '**다라', '*', '']);
  });
});

describe('조사', () => {
  it('받침', () => expect(['엠', '다', '일', '1', '3', '2', 'LG', 'HP', '**엠'].map(batchim)).toEqual([1, 0, 2, 2, 1, 0, 0, 0, 1]));
  it('표시·바로 붙은 조사를 모두 고른다', () => {
    const t = '{{고객사}}은(는) {{고객사}}이(가) {{고객사}}을(를) {{고객사}}과(와) {{고객사}}(으)로 {{고객사}}에 {{고객사}}은';
    expect(fillCustomer(t, '**엠')).toBe('**엠은 **엠이 **엠을 **엠과 **엠으로 **엠에 **엠은');
    expect(fillCustomer(t, '**다')).toBe('**다는 **다가 **다를 **다와 **다로 **다에 **다는');
    expect(fillCustomer('{{고객사}}(으)로', '**일')).toBe('**일로');
  });
  it('뒤에 낱말이 이어지면 조사로 보지 않는다', () => expect(fillCustomer('{{고객사}}이전 {{고객사}}가공', '**다')).toBe('**다이전 **다가공'));
  it('깊은 값', () => expect(deepFill({ a: ['{{고객사}}은(는)'], n: null, c: 3 }, '$&다')).toEqual({ a: ['$&다는'], n: null, c: 3 }));
});
