// 오류 문구 → 이용자가 알아볼 수 있는 원인·해결 방법 (순수 함수, 화면 전체 공용). 표시는 components/ErrorHelpBox.tsx
// PSD 열기 오류만 따로다 (psd/readError.ts — 어느 레이어인지까지 알려 줌)

export interface ErrorHelp {
  title?: string;
  /** 원인. 없으면 안내 한 줄뿐인 알림이다 (예: 취소했습니다) */
  cause?: string;
  steps: string[];
  /** 안심시키는 말 — 이전 결과가 남아 있음, 비용이 나가지 않음 등 */
  note?: string;
  /** 오류 원문 — 관리자에게 전달용 */
  detail?: string;
}

interface Options {
  /** 문구에 「업로드 실패: …」 같은 제목이 없을 때 쓸 제목 */
  title?: string;
  /** 다시 시도하는 방법 (그 화면의 단추 이름으로) */
  retry?: string;
  note?: string;
}

const RETRY = '잠시 뒤 다시 시도합니다.';
const ADMIN = '계속되면 아래 오류 내용을 관리자에게 전달합니다.';
const TO_ADMIN = '아래 오류 내용을 관리자에게 전달합니다. 이용자가 고칠 수 있는 문제가 아닙니다.';
const RELOGIN = '로그아웃한 뒤 다시 로그인합니다.';

/** 위에서부터 먼저 맞는 것을 쓴다 (좁은 것 → 넓은 것) */
const RULES: [RegExp, string, string[]][] = [
  // 이미지 서버·고도몰 (「로그인 실패」·「권한」이 아래 계정 규칙에 걸리지 않게 먼저)
  [/이미지 서버 (로그인 실패|접속 정보)/, '이미지 서버 접속 정보가 없거나 맞지 않습니다.', [TO_ADMIN]],
  [/이미지 서버/, '이미지 서버가 응답하지 않거나 연결이 끊겼습니다.', [RETRY, ADMIN]],
  [/고도몰 API 키/, '고도몰 연결 정보가 등록되어 있지 않습니다.', [TO_ADMIN]],
  [/고도몰에 상품번호/, '입력한 상품번호의 상품이 고도몰에 없습니다.', ['상품 페이지 주소의 goodsNo= 뒤 숫자가 맞는지 확인합니다.', '삭제된 상품이면 새 상품 페이지 주소를 넣습니다.']],
  [/고도몰 API/, '고도몰에서 상품 정보를 받지 못했습니다.', [RETRY, ADMIN]],
  // Claude 호출
  [/API 키|ANTHROPIC_API_KEY|비밀값|credit balance|billing|이 API 키로/i, 'Claude 연결 설정(API 키·잔액)에 문제가 있습니다.', [TO_ADMIN]],
  [/요청 한도를 넘었습니다|rate.?limit|too many requests/i, '짧은 시간에 요청이 몰려 잠시 막혔습니다.', ['1~2분 기다렸다가 다시 시도합니다.', ADMIN]],
  [/실행 시간 제한\(|시간 제한에 걸려/, '만드는 데 시간이 너무 오래 걸려 서버가 중단했습니다.', [RETRY, '긴 PSD라면 두 개로 나눠서 만듭니다.', ADMIN]],
  [/overloaded|Claude API 오류 5\d\d|Claude API 에 연결/i, 'Claude 서비스가 일시적으로 혼잡하거나 연결되지 않습니다.', [RETRY, ADMIN]],
  [/prompt is too long|request_too_large|image exceeds|Claude API 오류 413/i, 'PSD가 너무 길거나 사진이 많아 한 번에 처리할 수 없습니다.', ['PSD를 두 개로 나눠서 만듭니다.', ADMIN]],
  [/요청 형식 오류|Claude API 오류/, 'Claude가 요청을 처리하지 못했습니다.', [RETRY, ADMIN]],
  // 새 버전 배포 뒤 옛 화면 (연결 실패보다 먼저 — 문구에 fetch 가 들어 있다)
  [/dynamically imported module|Loading chunk|Importing a module script/i, '화면이 새 버전으로 바뀌어 예전 파일을 찾지 못했습니다.', ['화면을 새로고침(Ctrl+Shift+R)하고 다시 시도합니다.', ADMIN]],
  // 연결
  [/서버에 연결하지 못|서버가 응답하지 못|Failed to fetch|NetworkError|Load failed|fetch failed|ERR_NETWORK/i, '서버에 연결하지 못했습니다. 인터넷 연결이 끊겼거나 서버의 일시적인 장애일 수 있습니다.', ['인터넷이 연결되어 있는지 확인합니다.', RETRY, ADMIN]],
  [/2분 동안 멈춰|응답 도중 끊겼|network error|aborted/i, '작업 중에 서버 연결이 끊겼습니다. PC 절전이나 네트워크 전환 때문일 수 있습니다.', ['PC가 절전으로 들어가지 않게 하고 인터넷 연결을 확인합니다.', RETRY, ADMIN]],
  // 계정
  [/Email not confirmed/i, '이메일 인증을 마치지 않은 계정입니다.', ['가입할 때 받은 인증 메일의 링크를 누릅니다.', '다시 로그인합니다.']],
  [/JWT|token.*expired|session.*(expired|missing)|서버 응답 401|로그인되어 있지 않|로그인이 (필요|만료)/i, '로그인이 만료되었거나 되어 있지 않습니다.', [RELOGIN, '하던 일을 다시 시도합니다.', ADMIN]],
  [/row-level security|permission denied|서버 응답 403/i, '이 작업을 할 권한이 없는 계정입니다.', ['로그인한 계정이 맞는지 확인합니다.', '맞으면 관리자에게 권한을 요청합니다.']],
  // PC 폴더·저장 공간
  [/not allowed by the user agent|NotAllowedError|permission.*(denied|not granted)/i, '브라우저가 폴더나 파일에 접근하는 것을 막았습니다.', ['다시 눌러 권한을 묻는 창에서 「허용」을 고릅니다.', ADMIN]],
  [/NoModificationAllowed|state had changed|InvalidStateError|locked/i, '파일이 다른 프로그램에서 열려 있거나 바뀌는 중입니다.', ['그 파일을 연 프로그램을 닫습니다.', '다시 저장합니다.']],
  [/requested file or directory could not be found|NotFoundError|could not be read|NotReadableError/i, '파일이나 폴더를 찾지 못했습니다. 옮겨졌거나 공유 폴더 연결이 끊겼을 수 있습니다.', ['탐색기에서 그 파일이나 폴더가 열리는지 확인합니다.', '파일이나 폴더를 다시 고릅니다.']],
  [/QuotaExceeded|quota|disk full/i, '이 PC의 브라우저 저장 공간이 부족합니다.', ['PC 디스크의 빈 공간을 확보합니다.', '변환 이력에서 필요 없는 작업을 지우고 다시 시도합니다.']],
  [/memory|allocation failed|Invalid array length/i, '브라우저 메모리가 부족합니다.', ['쓰지 않는 다른 탭과 프로그램을 닫습니다.', '화면을 새로고침하고 다시 시도합니다.']],
  // 저장된 작업
  [/지워진 작업|저장된 HTML이 없는/, '작업이 지워졌거나 저장된 결과가 없습니다.', ['변환 이력을 새로고침하고 작업이 있는지 확인합니다.', '없으면 PSD를 다시 올려 새로 만듭니다.']],
  [/만드는 중인 작업은 끝난 뒤에 고칠/, '아직 만드는 중인 작업입니다.', ['작업이 끝난 뒤에 고칩니다.']],
  [/서버 응답 (4|5)\d\d|운영 기록 DB/, '서버가 요청을 처리하지 못했습니다.', [RETRY, ADMIN]],
];

const NOTE = /그대로 남아 있|비용은 나가지 않|복사되지 않았습니다|장은 지웠습니다/;
/** 할 일을 말하는 문장 (…하세요, 「단추」를 누르면 …) */
const ACTION = /세요|십시오|다시 할 수 있습니다|「[^」]+」\S* .*(누르|만들|고르|고치)/;
const hangul = /[가-힣]/;
const trim = (s: string) => s.trim().replace(/^\((.*)\)$/s, '$1').trim();

/** 「업로드 실패: 이유」·「저장하지 못했습니다 (이유)」 → 제목과 이유 */
function splitTitle(raw: string): { title?: string; note?: string; body: string } {
  const m = /^([^:—]{2,40}?(?:실패|못했습니다))(?:\s*\(([^)]*)\))?\s*:\s*(.+)$/s.exec(raw);
  if (m) return { title: m[1], note: m[2] === '이전 결과 유지' ? '이전 결과는 그대로 남아 있습니다.' : undefined, body: m[3] };
  const p = /^([^—(]{2,60}못했습니다)\s*\((.+)\)\.?$/s.exec(raw);
  return p ? { title: p[1], body: p[2] } : { body: raw };
}

export function errorHelp(raw: string, opt: Options = {}): ErrorHelp {
  const { title: t, note: n0, body } = splitTitle(raw.trim());
  const title = t ?? opt.title;
  const parts = body.split(/(?<=[.!?])\s+(?:—\s+)?|\s+—\s+|(?<=\))\s+(?=「)/).map(trim).filter(Boolean);
  const notes = [n0, ...parts.filter((s) => NOTE.test(s)), opt.note].filter(Boolean);
  const note = notes.length ? notes.join(' ') : undefined;
  const rest = parts.filter((s) => !NOTE.test(s));
  const own = rest.filter((s) => ACTION.test(s));
  const why = rest.filter((s) => !ACTION.test(s)).join(' ');
  const again = opt.retry ?? RETRY;

  if (/^취소(했|되었)습니다\.?$/.test(why)) return { steps: [], note: [why, note].filter(Boolean).join(' ') };

  const rule = RULES.find(([re]) => re.test(body));
  if (rule) {
    // 화면 단추를 가리키는 말(「이어서 만들기」 등)은 규칙의 일반 안내보다 구체적이라 먼저 보여 준다
    const buttons = own.filter((s) => s.includes('「'));
    const steps = rule[2].filter((s) => !(s === RETRY && buttons.length)).map((s) => (s === RETRY ? again : s));
    return { title, cause: rule[1], steps: [...buttons, ...steps], note, detail: raw };
  }
  // 우리가 쓴 한글 문구: 이유와 할 일을 나눈다
  if (hangul.test(body)) {
    if (!why) return { title, steps: [], note: [...own, note].filter(Boolean).join(' ') };
    return own.length ? { title, cause: why, steps: opt.retry ? [...own, opt.retry] : own, note } : { title, cause: why, steps: [again, ADMIN], note, detail: raw };
  }
  return { title, cause: '확인되지 않은 문제가 생겼습니다.', steps: ['화면을 새로고침하고 다시 시도합니다.', ADMIN], note, detail: raw };
}

/** 말풍선처럼 글자만 쓰는 곳용 */
export function errorHelpText(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const h = errorHelp(raw);
  if (!h.cause) return raw;
  return [`원인: ${h.cause}`, ...(h.steps.length ? [`해결 방법: ${h.steps.filter((s) => s !== ADMIN).join(' ')}`] : [])].join('\n');
}
