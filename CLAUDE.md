# Pagefy (`pagefy`)

통이미지 디자인(상세페이지·랜딩·콘텐츠)을 PSD에서 HTML 마크업으로 바꾸는 웹 서비스. 화면 주소는 `/itsfy/<도구>/<메뉴>/` 이고 메뉴 목록은 `shared/pages.ts` 한 곳(2026-12-31, 해시 주소를 쓰지 않는다). 앞 경로는 저장소 이름(`its-mkt/itsfy`)을 따라가므로 저장소 이름을 바꾸지 않는다 (옛 `/pagefy/…` 는 포털이 넘김). 구조·실행법은 README.md.

- 마크업 규칙 원본은 공유 폴더 `\\192.168.1.254\마케팅팀\A_상세페이지\` 의 세 파일이다 (2026-11-30 나눔): 공통 `pagefy.md` + 고도몰 `pagefy-godo.md`(7-2·7-2-1·7-2-2·7-6) + 오픈마켓 `pagefy-openmarket.md`(7-3·7-3-1·7-3-2·7-4·7-4-1).
  서버가 매 요청마다 읽어 공통 + 판매처 파일 하나를 7절 끼울 자리에 붙여 보낸다 (`core/rules.ts` assembleRules, 절 번호는 나누기 전과 같음). 한 플랫폼에만 해당하는 절은 그 플랫폼 파일에 둔다.
  오픈마켓은 이미지형 하나라(2026-11-30) 7-3·7-3-1 = 생성 규칙, 7-3-2·7-4-1 = 참고 자료(손수정·marketRisk·editorSim 기준)이고, 참고 자료는 보낼 때 한 줄로 접는다 (trimRules foldRefs). 생성에 필요한 내용을 참고 절에 쓰지 않는다.
  `rules/` 는 접근 불가 때 쓰는 사본이므로 규칙은 원본을 고치고, 사본은 `yarn sync:rules` 로 원본에서 복사만 한다.
- 규칙의 텍스트 환산 공식(4-1절)은 `src/lib/psd/extract.ts` 에 코드로 들어가 있다. 규칙이 바뀌면 여기도 맞춘다.
- Claude 호출은 서버에서만 한다: 배포 = Supabase 함수 `supabase/functions/pagefy`, 로컬 = `server/`. 둘 다 `core/` 를 쓴다 (core 는 Node·Deno 공용 — node: 모듈 금지). API 키를 화면 코드로 보내지 않는다.
- 생성은 구조 계획(/plan, Claude 1회) + 코드 생성(`src/lib/codegen.ts`, 브라우저) (2026-11-23~, psd2html build.js 방식). Claude 는 섹션·사진 띠·이미지에 남길 글자·제목 단계만 정하고, 글자 위치·크기·줄바꿈·자간·색은 코드가 PSD 값으로 만든다. Claude 가 HTML 을 직접 쓰는 방식으로 되돌리지 않는다 (품질이 Claude Code 작업보다 떨어졌던 원인). /section 은 저장된 옛 작업용으로만 남아 있다.
- 고도몰 게시판 글(「올릴 곳: 게시판」)은 `<style>` 없이 인라인 style 만 낸다 — 게시판 저장 서버가 `<style>` 을 지우고 CSS 를 글자로 남김 (2026-11-30 실측, 규칙 7-2-2). codegen 의 공통 CSS(baseCss)를 고치면 `src/lib/boardInline.ts` 도 맞춘다.
- 자간은 `src/lib/lsAdjust.ts` 가 출력과 같은 Pretendard 조각으로 줄 폭을 재서 보정한다 (규칙 4-1 글자 폭).
- 함수를 고치면 `yarn build:function` 뒤 Supabase 프로젝트 `ad-insight DB`(tqxljgmygvanysqnhiar)에 `pagefy` 로 다시 배포 (verify_jwt 끔, 함수가 광고 인사이트 웹앱 whoami 로 권한 확인).
- 배포 함수는 규칙을 GitHub `rules/` 세 파일에서 읽는다 → 원본을 고쳤으면 `yarn sync:rules` 후 커밋·push. 규칙 나누기·끼우는 방식을 바꾸면 화면(Pages)과 함수를 같이 배포한다 (옛 함수는 `rules/pagefy.md` 만 읽음).
- 환경변수는 `PAGEFY_*` 를 쓴다 (`CLAUDE_*` 는 Claude Code 환경변수와 겹침).
- 확인: `yarn typecheck`, `yarn build`, 화면은 `MOCK=1 yarn dev` 로 PSD를 올려 끝까지 흐름 확인.
- 위치 대조(`src/lib/layoutCheck.ts`)를 고치면 기존 검증본 `\\192.168.1.254\마케팅팀\A_상세페이지\아이티켓\ZGX Nano AI Station\` HTML·PSD 로 다시 재서 104/104 통과(못 찾음 11개 = 이미지로 구운 숫자 라벨)가 유지되는지 본다.
- 화면 공용 부품은 사내 라이브러리 `@its-mkt/its-ui`(`~1.3.0`, 2026-12-01 적용·2026-12-03 1.3.0)를 먼저 쓴다 — Button·ButtonLink·TextInput·Textarea·Checkbox(`CheckField`)·SegmentedControl(`Seg`)·RadioGroup·Spinner·StatusBadge·Notice(늘 떠 있는 안내는 `role="note"`)·EmptyState·Pagination·DatePicker·Popover·ConfirmDialog·Modal(창 7개, 넓은 창 `size="lg"`·미리보기 `size="full"`)·ActionMenu(줄 끝·더 보기·프로필 메뉴)·Dropdown(`Select` 가 감쌈, 묶음 제목 포함)·Tip(`ui.tsx` 의 `Tip`·`TipWrap` 이 감쌈)·HeaderNav·Avatar·SortableTh. 색은 `_tokens.scss` semantic 이 `--its-*` 에 잇고 새 규칙도 `--acc`·`--ink` 별칭을 쓴다 (`--indigo-*` 직접 쓰지 않음).
  Radix 를 직접 쓰는 곳은 its-ui 에 맞는 것이 없는 결과 탭(`Tabs`, tablist·탭 패널)·접기(`Fold`)·쇼핑몰 편집기 흉내(`SeEditor`)뿐이다. 패널은 `.its-card` 를 붙이지 않고 바탕색 토큰만 쓴다. its-ui 에 없는 범용 기능이 필요하면 pagefy 에 새로 만들지 말고 its-ui 세션에 추가를 넘긴다(배포도 그쪽). its-ui `Button` 기본 type 은 `button` — 폼 제출 단추는 `type="submit"`. minor 를 올릴 때는 CHANGELOG 의 BREAKING 을 본다.
- 아이콘은 모두 `lucide-react` 컴포넌트를 쓴다 (사용자 지시 2026-11-25). SVG 를 직접 그리거나 아이콘 파일을 따로 만들지 않는다. 크기는 쓰는 곳의 class(예: `btn__ico`)로 정한다.
- 화면 오류는 `ErrorHelpBox`(문구 풀이 `src/lib/errorHelp.ts`)로 원인·해결 방법을 함께 보여 준다 (사용자 지시 2026-12-30). 새 오류 문구는 「이유. 할 일하세요.」 꼴로 쓰면 자동으로 나뉘고, 영문 원문이 나오는 오류는 `RULES` 에 더한다. PSD 열기 오류는 `src/lib/psd/readError.ts`.
- 버튼을 나란히 둘 때 주 버튼(실행·저장)은 오른쪽, 취소·보조는 왼쪽 (사용자 지시 2026-12-30). its-ui `ConfirmDialog` 와 같은 순서.
- 새 PSD 는 올리기 화면 위 확인·설정 창(`DraftDialog`)으로 연다 (사용자 지시 2026-12-30). 작업은 「마크업 만들기」를 누를 때 처음 저장한다(`generate` → `newJob`) — 닫기·「파일 변경」은 이력에 아무것도 남기지 않는다. 이력에서 연 작업은 페이지(`SettingsPanel`) 그대로이고, 칸은 둘이 같은 부품을 쓴다(`compact`).
- **Postfy** (블로그·SNS 글, 2026-12-30 1단계 = 구축·납품사례, 2026-12-31 2단계 = 로그인·팀 공유 저장): 화면 `postfy/index.html` + `src/postfy/`, 서버 `core/post/api.ts`·`store.ts`(배포 함수 `supabase/functions/postfy` 와 로컬 `server/post.ts` 가 같이 씀), 공용 `shared/post.ts`·`shared/postCheck.ts`·`shared/josa.ts`·`core/post/`, 글쓰기 규칙 `rules/postfy/`(이 저장소가 원본). 기획서 `docs/postfy-plan.md` 는 공개 저장소에 올리지 않는다(.gitignore).
  Claude 는 글자(JSON)만 쓰고 HTML·표·링크·고정 문구는 `src/postfy/lib/render/` 가 만든다. 고객사 실명은 브라우저에서 `{{고객사}}` 로 바꾼 뒤에만 보내고 저장하지 않는다 — 실명·원자료를 코드·테스트·문서에 넣지 않는다. 글은 표 `postfy_posts` 에 저장해 승인된 사용자가 함께 보고, 저장할 때 읽었던 `updatedAt` 이 다르면 409 (덮어쓰지 않음). 만든 사람·승인·시각은 서버가 정하고 승인은 `/approve` 로만 한다. 실명(C01)이 글·사실 칸·링크·직전 글 어디든 있으면 화면이 저장을 보내지 않고, Claude 에게 보내는 요청(바라는 점·섹션 고칠 내용 포함)은 `PostPage` `guard` 가 막는다 — 새 입력 칸을 만들면 여기에 더한다. 「게시 완료」는 승인한 글에 모든 채널 주소가 있을 때만이고 상태는 `settle`(화면·서버 공용)이 정한다.
  로그인·CORS·SSE 는 두 함수가 `core/edge.ts` 를, 화면 로그인은 `src/lib/useAccess.ts` 를 같이 쓴다. 반영 순서는 **마이그레이션(`20261231_postfy.sql`) → 함수 `pagefy`·`postfy` → 화면** — 화면이 먼저 나가면 Postfy 가 열리지 않는다.
