# TRIVO GAMES 공식 홈페이지

HTML/CSS/JavaScript와 Vite로 만든 독립 HTML 멀티 페이지 홈페이지입니다. 공식 슬로건은 **WE DARE. YOU PLAY.** 입니다.

## 현재 상태

공개 주소는 https://trivo-games-website.pages.dev 입니다. GitHub의 Pjw2188008/trivo-games-website 비공개 저장소 main 브랜치와 Cloudflare Pages가 연결되어 있습니다. 홈, UNKNOWN 소개, 개발 철학, 향후 게임 실행용 준비 페이지를 구현했습니다. 홈에는 trivo-logo 이미지 아래 넓은 UNKNOWN 게임 영역과 공식 슬로건을 표시합니다. 게임 타일을 누르면 다른 페이지로 이동하지 않고 홈에서 실행합니다. 실제 WebGL 빌드가 없는 동안은 준비 중 안내만 표시합니다. 실제 게임은 포함하지 않습니다.

## 1. 최초 실행

Node.js 22.12 이상과 Git을 사용합니다. VS Code에서 이 폴더를 열고 터미널에서 다음을 실행하세요.

```powershell
npm install
npm run dev
```

터미널에 표시된 로컬 주소로 접속합니다. 종료는 `Ctrl+C`입니다.

```powershell
npm run build
npm run check
npm run preview
```

배포 결과물은 `dist`입니다. `check`는 정적 경로와 빌드 파일을 검사합니다. 브라우저 렌더링이나 실제 게임을 검사하는 명령은 아닙니다.

## 2. 홈페이지 수정

| 파일 | 수정 내용 |
| --- | --- |
| `index.html` | 메인 화면, 게임 버튼과 슬로건 |
| `unknown/index.html` | 게임 소개와 시스템 설명 |
| `philosophy/index.html` | 개발 철학 |
| `src/styles/global.css` | 공통 로고·색상·버튼 |
| `src/styles/home.css` | 홈 배치와 버튼 크기 |
| `src/styles/pages.css` | 소개 페이지 스타일 |
| `src/scripts/main.js` | 이미지 대체 표시와 준비 중 안내 |

수정하고 저장한 뒤 로컬 화면을 확인하세요. 공식 슬로건의 대소문자와 구두점을 유지하세요.

## 3. 로고와 게임 대표 이미지

현재 사용하는 로고는 `public/assets/logos/trivo-logo.png`입니다. 같은 이름으로 교체하면 반영됩니다. 홈에서는 180px(모바일 150px), 소개 페이지에서는 250px 너비로 원본 비율을 유지하며 표시합니다. 캐릭터 이미지는 표시하지 않습니다. 게임 영역은 로고 아래 최대 1120px 너비로 화면의 중심을 차지하며 모바일에서도 가로 공간을 넓게 사용합니다. 크기는 `home.css`의 `.home-header`, `.game-tile`과 `global.css`의 `.site-header`에서 조절하세요.

UNKNOWN 대표 이미지는 `public/assets/games/unknown-cover.png`로 저장하세요. 이미지가 없으면 '게임 대표 이미지 준비 중'이 표시됩니다. 이미지 교체 후 다시 빌드하고 반영하세요.

## 4. 신규 페이지

새 폴더에 `index.html`을 만들고 기존 페이지의 head와 공통 헤더를 복사합니다. `vite.config.js`의 입력 목록에 `새폴더/index.html`을 추가하고, 필요한 곳에 `/새폴더/` 링크를 넣으세요. 빌드 후 직접 주소 입력과 새로고침을 확인하세요.

## 5. GitHub 비공개 저장소

GitHub CLI의 공식 로그인 절차를 사용하며 비밀번호나 토큰을 코드에 넣지 않습니다.

```powershell
gh auth login --hostname github.com --git-protocol https --web
gh api user --jq .login
gh repo view 사용자명/trivo-games-website --json nameWithOwner,isPrivate,url
```

같은 이름의 저장소가 있으면 소유자가 본인이고 비공개인지 먼저 확인하세요. 없을 때만 다음 생성 명령을 사용하세요.

```powershell
git init -b main
git add .
git commit -m "Build TRIVO GAMES official website"
gh repo create trivo-games-website --private --source . --remote origin --push
gh repo view --json url,isPrivate,owner
```

`isPrivate`가 `true`인지 확인하세요. `.env`, 토큰, `node_modules`, `dist`, `.tools`는 업로드하지 않습니다. 다른 사람 저장소에는 업로드하지 마세요.

## 6. Cloudflare Pages Git 연동과 공개 배포

**외부 공개 직전에는 공개 주소·내용·대상을 확인하고 사용자 승인을 받아야 합니다.**

Cloudflare 대시보드 → Workers & Pages → Create application → Pages → Git 저장소 연결로 진행합니다. 계정 화면에 따라 버튼 이름이 달라질 수 있습니다. GitHub의 `trivo-games-website` 비공개 저장소만 선택해 연결하세요. GitHub 앱 접근 권한을 새로 부여하는 단계는 사용자가 승인해야 합니다.

| 설정 | 값 |
| --- | --- |
| 프로젝트명 | `trivo-games-website` |
| 프로덕션 브랜치 | `main` |
| 프레임워크 | Vite 또는 없음 |
| 빌드 명령 | `npm run build` |
| 출력 폴더 | `dist` |
| 환경 변수 `NODE_VERSION` | `24` |

예상 주소는 `https://trivo-games-website.pages.dev`이며 이름 가용성과 실제 생성 결과로 확정됩니다. Git 연동으로 생성해야 `main` push 때 자동 배포됩니다. Wrangler 직접 업로드를 Git 연동 완료로 간주하지 마세요. 이 프로젝트는 자동 배포 요구를 위해 직접 업로드로 미리 생성하지 않습니다.

공식 문서: https://developers.cloudflare.com/pages/get-started/git-integration/

## 7. 이후 업데이트

```powershell
npm run build
npm run check
git add .
git commit -m "Update website"
git push origin main
```

Cloudflare 프로젝트의 Deployments에서 해당 커밋의 성공 여부를 확인하세요. 공개 주소에서 세 페이지, 이미지, 버튼, 뒤로 가기, 새로고침을 확인하세요. PC와 모바일 화면 모두 점검하고 개발자 도구 Console 오류도 확인합니다.

## 8. 배포 실패와 복구

Deployments의 실패 로그를 확인하고 먼저 로컬에서 `npm install` 및 `npm run build`를 실행하세요. Node 버전, `dist` 출력 설정, 파일명의 대소문자를 확인하세요. GitHub 권한이 만료됐다면 공식 계정 연결 화면에서 복구합니다. 이전 정상 배포로 복구하려면 Cloudflare에서 해당 성공 배포의 Rollback을 사용하고 Git 코드도 수정해 다음 배포에서 문제가 반복되지 않도록 하세요. 비밀번호나 토큰을 로그에 붙이지 마세요.

## 9. Unity WebGL 연결

메인 화면에서 바로 실행하는 구조입니다. 현재는 실제 빌드가 없어 타일을 누르면 'UNKNOWN 웹게임은 현재 준비 중입니다.'만 표시합니다. 빈 게임 화면이나 가짜 플레이는 만들지 않습니다.

1. Unity WebGL 출력 전체를 `public/games/unknown/`에 복사하세요. `index.html`, `Build/`, `TemplateData/`의 상대 경로를 유지합니다.
2. `npm run build`를 실행하세요. Vite가 실제 `public/games/unknown/index.html` 존재 여부를 확인해 홈의 게임 실행 기능을 활성화합니다. 개발 서버 실행 중 파일을 추가했다면 서버도 재시작하세요.
3. 로컬에서 홈의 UNKNOWN 타일을 누르면 같은 페이지의 게임 영역에 `/games/unknown/index.html`을 불러옵니다. 타일과 브라우저 주소는 그대로 유지됩니다. 반복 클릭해도 게임을 다시 로드하지 않습니다.
4. 실제 동작을 검증하고 커밋·push하면 Cloudflare가 자동 재배포합니다. 공개 홈에서 다시 실제 실행을 확인하세요.

기존 `/unknown/`은 게임 소개용 주소로 유지하지만 홈에서 거쳐 갈 필요는 없습니다. `/unknown/play/`는 현재 준비 중 안내가 있는 예비 경로입니다. 홈의 실행 기능과 별도로 관리합니다.

Unity 압축 방식에 맞는 `Content-Encoding`과 WebAssembly `application/wasm` MIME을 확인하세요. 압축 설정이 확정되기 전에는 임의의 헤더를 추가하지 마세요. Pages 파일별 용량 및 GitHub 제한을 실제 업로드 전에 공식 문서에서 확인하세요. 제한을 넘는 파일은 별도 호스팅을 검토합니다.