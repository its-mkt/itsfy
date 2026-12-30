import { describe, expect, it } from 'vitest';
import { errorHelp, errorHelpText } from '../src/lib/errorHelp';
import { NO_RESPONSE_MSG } from '../src/lib/api';

describe('errorHelp', () => {
  // 앱·서버가 실제로 내는 문구 → 원인에 들어가야 할 말
  it.each([
    [NO_RESPONSE_MSG, '연결하지 못했습니다'],
    ['작업 목록을 읽지 못했습니다 (TypeError: Failed to fetch)', '연결하지 못했습니다'],
    ['서버 연결이 응답 도중 끊겼습니다 (함수 실행 시간 제한 등). 다시 시도하세요.', '끊겼습니다'],
    ['서버 실행 시간 제한(140초)에 걸려 중단했습니다. 잠시 뒤 다시 시도하세요.', '너무 오래'],
    ['요청 한도를 넘었습니다. 잠시 뒤 다시 시도하세요.', '요청이 몰려'],
    ['요청 형식 오류: 400 {"message":"Your credit balance is too low"}', '설정(API 키·잔액)'],
    ['Claude API 오류 529: Overloaded', '혼잡'],
    ['업로드 실패: 이미지 서버 로그인 실패 — 아이디·비밀번호(비밀값)를 확인하세요.', '접속 정보'],
    ['업로드 실패: 이미지 서버 응답 없음 (접속)', '응답하지 않거나'],
    ['저장하지 못했습니다: JWT expired', '로그인이 만료'],
    ['저장하지 못했습니다: The request is not allowed by the user agent or the platform in the current context.', '막았습니다'],
    ['Failed to fetch dynamically imported module: https://x/y.js', '새 버전'],
    ['고도몰에 상품번호 12 상품이 없습니다.', '고도몰에 없습니다'],
    ['서버 응답 500', '처리하지 못했습니다'],
    ["Cannot read properties of undefined (reading 'x')", '확인되지 않은'],
  ])('%s', (raw, cause) => {
    const h = errorHelp(raw);
    expect(h.cause).toContain(cause);
    expect(h.steps.length).toBeGreaterThan(0);
    expect(h.detail).toBe(raw);
  });

  it('접속 정보·API 키 문제는 다시 시도 대신 관리자에게 전달하게 한다', () => {
    expect(errorHelp('이미지 서버 로그인 실패').steps).toHaveLength(1);
    expect(errorHelp('Claude API 키가 올바르지 않습니다').steps[0]).toContain('관리자');
  });
  it('이미 할 일이 적힌 한글 문구는 원인과 할 일로 나눈다', () => {
    const h = errorHelp('만드는 중에는 다른 화면으로 갈 수 없습니다. 멈추거나 끝난 뒤에 이동하세요.');
    expect(h).toMatchObject({ cause: '만드는 중에는 다른 화면으로 갈 수 없습니다.', steps: ['멈추거나 끝난 뒤에 이동하세요.'] });
    expect(h.detail).toBeUndefined();
  });
  it('제목·이전 결과·비용 안내를 따로 뺀다', () => {
    expect(errorHelp('수정 실패 (이전 결과 유지): Failed to fetch')).toMatchObject({ title: '수정 실패', note: '이전 결과는 그대로 남아 있습니다.' });
    expect(errorHelp(`${NO_RESPONSE_MSG} — 이전 결과는 그대로 남아 있습니다.`).note).toBe('Claude 가 실행되지 않아 비용은 나가지 않았습니다. 이전 결과는 그대로 남아 있습니다.');
  });
  it('「이어서 만들기」처럼 화면 단추를 가리키는 말은 먼저 보여 준다', () => {
    const h = errorHelp('서버 실행 시간 제한(140초)에 걸려 중단했습니다. 「이어서 만들기」를 누르면 남은 섹션 3개만 만듭니다.');
    expect(h.steps[0]).toContain('「이어서 만들기」');
  });
  it('취소·입력 안내는 원인을 지어내지 않는다', () => {
    expect(errorHelp('취소했습니다.')).toEqual({ steps: [], note: '취소했습니다.' });
    expect(errorHelp('취소했습니다. — 이전 결과는 그대로 남아 있습니다.').cause).toBeUndefined();
    expect(errorHelp('상품 페이지 주소 또는 상품번호(숫자)를 넣어 주세요.').cause).toBeUndefined();
  });
  it('말풍선용 글', () => {
    expect(errorHelpText(undefined)).toBeUndefined();
    expect(errorHelpText('서버 응답 500')).toMatch(/^원인: .*\n해결 방법: /);
  });
});
