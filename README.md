# Uranus School PC

학교 시간표 서비스 Uranus School의 Windows 앱입니다. 교사용 앱과 학생용 앱이 있습니다.

## 구성

| 위치 | 내용 |
|---|---|
| `apps/teacher` | 교사용 앱. 화면은 React와 TypeScript, 창은 Tauri 2 |
| `apps/student` | 학생용 앱. 로그인 없이 학교 코드로 시간표를 본다 |
| `crates/uranus-client` | 서버 통신과 로그인 유지 (Rust) |
| `crates/uranus-desktop` | 두 앱이 함께 쓰는 창, 트레이, 알림, 자동 실행 (Rust) |
| `packages/shared` | 두 앱이 함께 쓰는 부품, 주간 시간표, 인쇄, 빌드 설정 |
| `packages/design` | Turquoise 디자인 시스템의 스타일, 글꼴, 라이선스 |

## 준비

- Node.js 24, pnpm 10
- Rust (stable), Visual Studio Build Tools의 C++ 도구와 Windows SDK

```powershell
pnpm install
```

## 실행

`Uranus-School-Server`를 먼저 실행합니다. 기본 주소는 `http://localhost:8080`이며, 다른 주소는 `URANUS_API_URL`로 정합니다.

```powershell
pnpm dev
```

학생용 앱은 따로 실행합니다.

```powershell
pnpm dev:student
```

## 검사

```powershell
pnpm lint
pnpm typecheck
pnpm test
cargo test --workspace
```

## 배포

버전 태그를 올리면 GitHub Actions(`release.yml`)가 두 앱의 설치 파일을 만들어 GitHub Release의 초안에 올립니다. 초안을 확인하고 게시하면 그때부터 사람들이 받을 수 있고, 이미 설치한 앱도 업데이트합니다.

1. `Cargo.toml`의 `version`을 올려 `main`에 병합합니다. 태그와 다르면 빌드가 멈춥니다.
2. `main`에서 태그를 올립니다.

   ```powershell
   git tag v0.1.0; git push origin v0.1.0
   ```

3. GitHub의 Releases에서 초안을 확인하고 게시합니다.

- 서버 주소는 앱 안에 들어가며 `release.yml`의 `URANUS_API_URL`로 정합니다. 이 컴퓨터가 아닌 서버는 `https://`만 쓸 수 있습니다.
- 유료 코드 서명을 하지 않아 처음 설치할 때 Windows의 경고가 나올 수 있습니다.

### 자동 업데이트

- 앱을 켤 때와 6시간마다 Release의 `teacher.json`이나 `student.json`을 읽고, 새 버전이 있으면 업데이트할지 묻습니다(`UpdatePrompt`). 개발용 앱은 확인하지 않습니다.
- 우리 키로 서명한 설치 파일만 설치합니다. 공개 키는 두 앱의 `tauri.conf.json`에 있고, 비공개 키와 비밀번호는 저장소의 비밀 값 `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`에 있습니다.
- 비공개 키를 잃어버리면 이미 설치한 앱을 더는 업데이트할 수 없습니다. 저장소 밖의 안전한 곳에도 보관합니다.

### 이 컴퓨터에서 만들기

```powershell
$env:URANUS_API_URL = "https://서버 주소"; pnpm --filter teacher tauri build
```

학생용은 `teacher` 대신 `student`를 씁니다. 설치 파일은 `target/release/bundle/nsis`에 만들어집니다.

## 로그인 정보

- 갱신 토큰은 Windows 자격 증명 관리자에 저장하고, 액세스 토큰은 메모리에만 둡니다. 둘 다 화면(WebView)에는 넘기지 않습니다.
- 갱신 토큰은 한 번만 쓸 수 있습니다. 그래서 갱신은 한 번에 하나만 실행하고, 앱도 하나만 켤 수 있습니다.
- 화면에서는 `src/api.ts`의 함수로만 서버를 호출합니다.

## 대강과 바뀐 수업

- 서버는 주간 시간표에 그 날만 바뀐 수업을 함께 보냅니다. 무엇이 바뀌었는지는 공용 `week.ts`의 `changeOf`가, 옮겨 가거나 삭제하거나 다른 교사가 맡아 빈 자리는 `vacancies`가, 그 학급의 수업이 모두 없는 날은 `closedDay`가 정합니다. 화면의 표, 학생용 하루 보기, 인쇄가 모두 이 셋을 씁니다.
- 보강은 `changes/Makeups.tsx`, 수업 삭제는 `changes/Closures.tsx`에서 합니다. 보강은 반, 교사, 교실의 시간표를 함께 읽어 비어 있는 교시만 고를 수 있게 하고, 마지막 검사는 서버가 합니다.
- 대강은 `changes/Substitutions.tsx`에서 배정합니다. 수업은 `blockId`와 주간 시간표대로라면 하는 날(`movedFrom.date`가 있으면 그 날짜)로 찾습니다.
- 교사의 신청은 내 시간표(`viewing/MyTimetable.tsx`)에서 시작합니다. 수업을 누르면 교체나 대강(`changes/LessonActions.tsx`)을, 빈칸을 누르면 보강(`changes/MakeupRequest.tsx`)을 신청합니다. 교체와 신청은 서버의 경로가 다르지만 `changes/requests.ts`에서 한 모양으로 바꿔 한 목록(`changes/RequestList.tsx`)에서 답하고 승인합니다.
- 교체는 `changes/SwapRequest.tsx`에서 바꿀 수업을 고릅니다. 바꿀 수 있는지는 서버의 `/teacher/swaps/options`가 정하고, 앱은 후보에 없는 수업의 이유만 적습니다. 칸에 표시와 버튼을 더할 때는 `WeekTable`의 `markOf`를 씁니다.
- 답할 요청의 수는 창으로 돌아올 때와 5분마다 확인해 메뉴에 표시합니다(`useAwaiting`).
- 수락하거나 승인할 때 그사이 시간표가 바뀌었으면 서버는 오류 대신 `CANCELLED`인 요청을 돌려줍니다. 앱은 응답의 `status`로 구분합니다.
- 시간표를 공개하거나 공개를 취소할 때 서버가 `CHANGES_WILL_BE_CANCELLED`로 거절하면 취소될 목록을 보여줍니다. 한 번 더 누르면 `cancelChanges`를 보내 함께 취소합니다.

## 공지

- 목록과 내용은 공용 `components/Notices.tsx`를 두 앱이 함께 씁니다. 쓰고 고치는 화면은 교사용 `notices/`에만 있습니다.
- 읽은 공지는 `useReadNotices`가 이 컴퓨터의 `localStorage`에만 저장합니다. 교사용은 계정마다 따로 저장하고 로그아웃해도 남깁니다. 공지를 고치면 다시 읽지 않은 것이 됩니다.
- 글에 있는 주소는 `open_link` 명령으로 기본 브라우저에서 엽니다. Rust의 `web_address`가 `http`와 `https`만 허용하므로 다른 프로그램을 실행하는 주소는 열리지 않습니다.

## 알림과 트레이

- 화면(`useNews`)이 1분마다 서버의 `/news`를 확인하고, 처음 보는 소식만 `notify` 명령으로 운영체제 알림에 보냅니다. 본 소식의 `id`는 이 컴퓨터의 `localStorage`에 저장합니다. 켰을 때 밀린 소식이 여러 개면 하나로 묶고, 처음 쓰는 컴퓨터에서는 지난 소식을 알리지 않습니다.
- 알림 문장은 `news.ts`의 `textOfNews`가, 눌렀을 때 열 화면은 `targetOf`가 정합니다.
- 소식을 받을 수 있는 동안(`set_resident`)에는 창을 닫아도 트레이에 숨기만 합니다. 로그인 화면에서 닫으면 앱이 끝납니다.
- 숨기면 입력하던 내용이 남으므로 묻지 않습니다. 트레이의 '끝내기'를 누를 때 저장하지 않은 내용이 있으면(`set_unsaved`) 창을 띄워 묻습니다.
- 컴퓨터를 켤 때 저절로 시작하면 `--hidden`으로 실행해 창을 띄우지 않습니다. 개발용 앱은 자동 실행을 실제로 등록하지 않습니다.
- 알림에 앱 이름이 나오려면 설치한 앱이어야 합니다. 개발할 때는 PowerShell의 이름으로 나옵니다.
- 테스트에서는 `test-setup.ts`가 `desktop.ts`를 가짜로 바꿉니다.

## 학생용 앱

- 로그인하지 않으며, 서버에는 학교 코드와 학년, 반, 보려는 주만 보냅니다. 서버에는 `request` 명령으로 `/api/v1/student` 아래만 조회할 수 있습니다.
- 학교 코드, 학년과 반, 고른 이동수업 과목, 마지막으로 받은 시간표와 공지, 읽은 공지, 본 소식, 알림 설정을 이 컴퓨터의 `localStorage`에만 저장합니다. 이름과 학번은 받지 않습니다.
- 고른 과목은 수업과 과목의 식별자로 기억합니다(`choices.ts`). 같은 과목의 분반이 둘이면 몇 번째인지도 함께 기억합니다. 새 시간표에서 고른 과목이 없어지면 그 묶음만 다시 고르게 합니다.
- 학교가 코드를 바꾸면 받아 둔 시간표를 계속 보여주면서 새 코드를 묻습니다. 새 코드를 넣기 전에는 서버에 저절로 다시 묻지 않습니다.

## 기초 자료 화면

- 자료마다 `RecordScreen`에 표의 칸, 입력 칸, 저장 방법만 정해 주면 목록, 추가, 수정, 삭제가 같은 방식으로 움직입니다.
- 저장하지 않은 내용이 있을 때 화면을 옮기는 버튼은 `useGuard().leave`로 감쌉니다. 저장하지 않은 내용이 있는지는 화면마다 `useUnsaved`로 알립니다. 앱을 끝낼 때도 같은 확인을 거칩니다.
- 학기에 딸린 자료(일과, 학급, 수업, 이동수업, 편성 전 확인)는 학기가 있을 때만 보입니다. 학급이나 분반이 둘 이상인 수업이 이동수업입니다.
- 서버가 찾은 문제는 id만 담고 있습니다. `issues.ts`에서 이름을 넣은 문장으로 바꿉니다.
- 엑셀 파일은 Rust에서 고르고 읽고 저장합니다. 화면은 파일 경로를 알 수도 정할 수도 없습니다.

## 시간표 화면

- 자동 편성은 서버에서 계속됩니다. 앱은 편성 중일 때만 2초마다 상태를 묻고, 끝나면 어느 메뉴에 있든 알려줍니다(`GenerationNotice`).
- `grid.ts`는 수업을 학급, 교사, 교실의 시간표로 나누고 시간이 겹치는 수업을 묶습니다.
- 수업을 옮기면 바로 저장합니다(`useMoving`). 어디로 옮길 수 있고 무엇과 맞바꾸는지는 서버가 정하고, 되돌리기는 옮기기 전의 자리를 다시 저장합니다.
- 끄는 동안에는 놓일 자리와 맞바꿔 옮겨질 수업을 칸 위에 미리 보여줍니다(`WeekGrid`의 `Preview`).
- 화면 안에서 수업을 끌 수 있도록 `tauri.conf.json`에서 창의 파일 끌어놓기(`dragDropEnabled`)를 껐습니다.
- 인쇄는 `print/SheetView`가 그린 종이(mm 단위)를 미리 보기와 인쇄에 함께 씁니다. 인쇄할 때는 화면을 숨기고 종이만 남깁니다.
- 고른 학기는 `TermProvider`가 모든 메뉴에 나눠 줍니다.

## 시간표 조회

- 교사는 로그인하면 이번 주 본인 시간표를 봅니다. 앱은 창으로 돌아올 때와 5분마다 바뀌었는지 확인합니다.
- 받은 시간표는 이 컴퓨터의 `localStorage`에 저장합니다(`viewing/saved.ts`, 공용 `saved.ts`). 연결이 끊기면 받은 시각과 함께 보여주고, 로그아웃하거나 로그인이 끝나면 지웁니다.
- 연결 없이 앱을 켜면 저장해 둔 시간표만 보여주는 상태(`SessionProvider`의 `reconnect`)로 시작하고, 30초마다 다시 연결합니다.

## 교사 계정과 학교 설정

- 임시 비밀번호는 발급할 때 한 번만 받을 수 있습니다. 엑셀로 발급한 결과 파일은 화면에 넘기지 않고, 저장이 끝날 때까지 Rust의 메모리에만 둡니다(`exchange_file`, `save_received`).

## API 승인

외부 개발자가 개발자 포털(`Uranus-School-Web`의 `apps/developer`)에서 만든 API 키의 신청을 학교 관리자가 승인합니다. 화면은 `apps/teacher/src/apiKeys`에 있고 웹의 교사 화면과 기능이 같습니다.

- 신청한 적이 있는 키만 보입니다. 새 신청은 창으로 돌아올 때와 5분마다 확인하고 메뉴에 수를 적습니다.
- 승인할 조회의 이름(`data.ts`의 `PERMISSIONS`)은 웹의 `packages/shared/src/apiKeys.ts`와 같게 유지합니다.

## 디자인

- 부품은 `@seed-design/react`를 쓰고, 모양은 `packages/design`의 Turquoise 스타일을 씁니다.
- Turquoise 스타일은 `@seed-design/css` 3.7.1을 고친 것입니다. 부품이 원래 SEED 스타일을 불러오지 않도록 `packages/shared/vite.ts`에서 뺍니다. `@seed-design` 버전을 올릴 때는 Turquoise 스타일도 같은 버전으로 맞춰야 합니다.
- 라이선스와 고지는 `packages/design/licenses`에 있으며 설치 파일에도 들어갑니다.
