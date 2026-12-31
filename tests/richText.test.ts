import { describe, expect, it } from 'vitest';
import { applyStyle, linkOk, linksIn, runsText, tidyStyle, unstyle } from '../shared/richText';
import { fillCustomer } from '../shared/josa';
import { mainHashOf } from '../shared/post';
import { escBr } from '../src/postfy/lib/render/style';

const LINK = 'https://www.itket.com/a?b=1&c=2';
describe('서식 표시', () => {
  it('표시를 태그로 바꾸고 주소·글자는 이스케이프한다', () => {
    expect(escBr(`<b>굵<red>빨강</red></b> <u>밑줄</u>\n<big>큼</big> <a ${LINK}>링크</a>`)).toBe(
      '<b>굵<span style="color:#dc2626;">빨강</span></b> <u>밑줄</u><br><span style="font-size:20px;">큼</span> <a href="https://www.itket.com/a?b=1&amp;c=2" target="_blank" style="color:#1d63ed; text-decoration:underline;">링크</a>',
    );
  });
  it('짝이 맞지 않는 표시는 버리고, 모르는 태그·위험한 주소는 글자로 남는다', () => {
    expect(escBr('<b>가<i>나</b>다</i>')).toBe('<b>가나</b>다');
    expect(escBr('</red>가<b>')).toBe('가');
    expect(escBr('<a javascript:alert(1)>가</a>')).toBe('&lt;a javascript:alert(1)&gt;가');
    expect(escBr('<script>x</script>')).toBe('&lt;script&gt;x&lt;/script&gt;');
    expect(linkOk('javascript:alert(1)')).toBe(false);
    expect(linkOk('https://a.kr/"onclick')).toBe(false);
    expect(linkOk(LINK)).toBe(true);
  });
  it('JSON 문자열째로도 표시를 빼고 링크를 찾는다', () => {
    const v = { a: [`<b>가</b><a ${LINK}>나</a>`] };
    expect(JSON.parse(unstyle(JSON.stringify(v)))).toEqual({ a: ['가나'] });
    expect(linksIn(JSON.stringify(v))).toEqual([LINK]);
  });
  it('토막을 겹치지 않게 감싼다', () => {
    expect(runsText([{ text: '가', b: true }, { text: '나', b: true, color: 'red' }, { text: '다', color: 'red' }, { text: ' ', b: true }])).toBe('<b>가</b><red><b>나</b>다</red> ');
    expect(runsText([{ text: '가', a: LINK, b: true }, { text: '나', a: LINK }])).toBe(`<a ${LINK}><b>가</b>나</a>`);
  });
  it('고른 글자만 바꾸고, 모두 켜져 있을 때만 끈다', () => {
    const r = [{ text: '가나', b: true }, { text: '다라' }];
    expect(runsText(applyStyle(r, 1, 3, 'color', 'red'))).toBe('<b>가</b><red><b>나</b>다</red>라');
    expect(runsText(applyStyle(r, 1, 3, 'b'))).toBe('<b>가나다</b>라');
    expect(runsText(applyStyle(r, 0, 2, 'b'))).toBe('가나다라');
    expect(runsText(applyStyle([{ text: '가', color: 'red' as const }], 0, 1, 'color'))).toBe('가');
  });
  it('자리 표시 안에 끼어든 표시를 빼고, 조사도 맞다', () => {
    expect(tidyStyle('<b>{{고</b>객사}}는')).toBe('{{고객사}}는');
    expect(tidyStyle('<red>{{고객사}}</red>는')).toBe('<red>{{고객사}}</red>는');
    expect(fillCustomer('<red><b>{{고객사}}</b></red>는 <big>{{고객사}}</big><b>(으)로</b>', '가나상')).toBe('<red><b>가나상</b></red>은 <big>가나상</big><b>으로</b>');
  });
  it('서식만 바꾸면 같은 본문으로 본다', () => {
    const m = (closing: string) => ({ closing }) as never;
    expect(mainHashOf(m('<red>가</red>나'))).toBe(mainHashOf(m('가나')));
    expect(mainHashOf(m('가다'))).not.toBe(mainHashOf(m('가나')));
  });
});
