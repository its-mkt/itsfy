// PSD 열기 실패 → 이용자가 알아볼 수 있는 원인·해결 방법 (순수 함수)
// ag-psd 의 영문 오류만으로는 무엇을 고쳐야 할지 알 수 없어, 어느 레이어의 무엇을 읽다 멈췄는지(readTrace.ts)와 함께 풀어 쓴다

import type { ErrorHelp } from '../errorHelp';

/** 읽다가 멈춘 자리 (readTrace.ts 가 채운다) */
export interface PsdErrorWhere {
  /** PSD 추가 정보 키 — SoLd(스마트 오브젝트)·TySh(글자)·lfx2(레이어 스타일) 등 */
  key: string;
  layer: string;
  /** 레이어 위쪽 위치 px (그룹 등 영역이 없으면 비움) */
  top?: number;
}

const SMART = ['SoLd', 'SoLE', 'PlLd', 'plLd'];
const TEXT = ['TySh', 'tySh'];
const STYLE = ['lfx2', 'lmfx', 'lfxs', 'lrFX'];
const RETRY = '저장한 PSD를 다시 올립니다.';
const COPY = '포토샵에서 PSD 사본을 만들어 엽니다. (원본 보관용)';

function layerHelp(w: PsdErrorWhere): ErrorHelp {
  const name = `「${w.layer || '이름 없는 레이어'}」 레이어`;
  const find = `레이어 패널에서 ${name}를 찾습니다.${w.top != null ? ` (위에서 약 ${w.top.toLocaleString()}px 위치)` : ''}`;
  if (SMART.includes(w.key))
    return { cause: `${name}의 스마트 오브젝트 정보를 읽지 못했습니다.`, steps: [COPY, find, '레이어를 마우스 오른쪽 버튼으로 눌러 「레이어 래스터화」를 고릅니다.', RETRY] };
  if (TEXT.includes(w.key))
    // 래스터화하면 글자가 이미지가 되어 검색·AI 가 못 읽는다 → 새로 입력하는 길을 먼저 안내한다
    return {
      cause: `${name}의 글자 정보를 읽지 못했습니다.`,
      steps: [COPY, find, '글자 도구로 새 레이어를 만들어 같은 내용을 입력하고, 기존 레이어는 지웁니다.', RETRY],
    };
  if (STYLE.includes(w.key))
    return {
      cause: `${name}의 레이어 스타일(그림자·획·그레이디언트 등)을 읽지 못했습니다.`,
      steps: [COPY, find, '레이어를 마우스 오른쪽 버튼으로 눌러 「레이어 스타일 래스터화」를 고릅니다. 글자 레이어라면 「레이어 스타일 지우기」를 고릅니다.', RETRY],
    };
  return {
    cause: `${name}의 정보 일부를 읽지 못했습니다.`,
    steps: [COPY, find, '레이어를 래스터화하거나, 필요 없는 레이어면 지웁니다.', RETRY],
  };
}

function fileHelp(message: string): ErrorHelp {
  if (/Invalid signature: .* at 0x0$|Invalid PSD file version/.test(message))
    return {
      cause: 'PSD 형식의 파일이 아닙니다. 확장자만 .psd 로 바뀐 파일일 수 있습니다.',
      steps: ['포토샵에서 파일을 엽니다.', '「다른 이름으로 저장」에서 형식을 Photoshop(PSD)으로 골라 저장합니다.', RETRY],
    };
  if (/could not be read|NotReadable|NotFound|could not be found/i.test(message))
    return {
      cause: '파일에 접근하지 못했습니다. 파일을 고른 뒤 옮기거나 다시 저장했거나, 공유 폴더 연결이 끊겼을 수 있습니다.',
      steps: ['공유 폴더의 파일이면 내 PC로 복사합니다.', '파일을 다시 골라 올립니다.'],
    };
  if (/memory limit|allocation failed|out of memory|Invalid array length|larger than 4GB/i.test(message))
    return {
      cause: 'PSD가 너무 커서 브라우저 메모리가 부족합니다.',
      steps: ['쓰지 않는 다른 탭과 프로그램을 닫고 다시 올립니다.', '그래도 안 되면 PSD 사본에서 숨긴 레이어와 쓰지 않는 큰 이미지를 지우고 저장해 올립니다.'],
    };
  if (/color mode|bitsPerChannel|bitDepth|channel count/i.test(message))
    return {
      cause: '지원하지 않는 색상 모드이거나 비트 수입니다.',
      steps: [COPY, '「이미지 > 모드」에서 RGB 색상과 8비트/채널을 고릅니다. 레이어를 병합할지 물으면 병합하지 않습니다.', RETRY],
    };
  if (/past end of file|exceeds file size|Invalid (length|signature|size|layer size)|Offset is outside/i.test(message))
    return {
      cause: '파일이 손상되었거나 복사·저장이 끝나지 않았습니다.',
      steps: ['포토샵에서 파일이 정상으로 열리는지 확인합니다.', '열리면 「다른 이름으로 저장」으로 새 PSD를 만들어 올립니다.', '열리지 않으면 원본을 다시 받아 올립니다.'],
    };
  return {
    cause: 'PSD를 처리하는 중 확인되지 않은 문제가 생겼습니다.',
    steps: ['화면을 새로고침하고 다시 올립니다.', '그래도 안 되면 포토샵에서 「다른 이름으로 저장」으로 새 PSD를 만들어 올립니다.', '계속되면 PSD 파일과 아래 오류 내용을 관리자에게 전달합니다.'],
  };
}

export function psdErrorHelp(message: string, where?: PsdErrorWhere): ErrorHelp {
  // 메모리·파일 끝 문제는 레이어를 읽다 나도 그 레이어 탓이 아니다
  const fileWide = /memory limit|allocation failed|out of memory|larger than 4GB|past end of file|exceeds file size|Offset is outside/i.test(message);
  return { title: 'PSD를 읽지 못했습니다', ...(where && !fileWide ? layerHelp(where) : fileHelp(message)), detail: message };
}
