# sian: 그림으로 먼저 디자인하고, 그 그림대로 만듭니다

한국어 | [English](README.en.md)

AI 코딩 에이전트에게 화면을 맡기면 결과가 다 비슷해집니다. `sian`(시안)은 에이전트가 **이미지 시안을 먼저 만들고, 그 시안대로 구현한 뒤, 실제 화면을 시안과 겹쳐 비교해 차이를 고칠 때까지** 일하게 하는 스킬입니다. Codex와 Claude Code에서 씁니다. Codex는 기본 이미지 생성으로 바로 쓰고, Claude Code는 [이미지 생성 도구](#이미지-생성-도구)(예: Canva 커넥터)를 연결해야 합니다.

```sh
npx github:kakio426/sian
```

## 같은 요청, 다른 결과

모든 예시는 같은 개발 초기 화면에 똑같이 "이 화면 개선해줘"(영어 화면은 "Improve this screen")라고만 요청한 결과입니다. 가운데는 sian 없이 같은 에이전트가 코드로 바로 개선한 결과입니다. 비교를 위해 대충 만든 것이 아니라 시안을 보기 전에 최선을 다해 만들었습니다.

![랜딩 페이지: 원래 화면, 그냥 AI, sian](docs/showcase/landing-ko.jpg)

![꽃집 관리자 대시보드: 원래 화면, 그냥 AI, sian](docs/showcase/dashboard-ko.jpg)

![초등 과학 문제 화면: 원래 화면, 그냥 AI, sian](docs/showcase/quiz-ko.jpg)

<img src="docs/showcase/mobile-ko.jpg" width="640" alt="습관 기록 모바일 앱: 원래 화면, 그냥 AI, sian">

**차이가 나는 곳**: 그냥 맡기면 원래 구조에 카드·그라데이션·이모지를 입힌 무난한 화면이 나옵니다. sian은 이미지 생성이 화면 전체를 먼저 다시 그리기 때문에 구조가 바뀌고, 서비스 성격이 보이는 그림(노트가 열린 노트북, 꽃집 사진, 실험 장면, 아침 햇살)이 들어갑니다. 구현된 화면은 시안과 겹쳐 비교했을 때 픽셀 차이 2% 안팎까지 맞춥니다.

**효과가 작은 화면**: 설정·폼처럼 정해진 항목이 대부분인 화면은 차이가 작습니다. 아래 예시에서 시안은 사이드바 메뉴를 더 그렸지만, sian은 시안이 지어낸 정보를 실제 화면에 넣지 않습니다. 그래서 사이드바가 비어 보이고, 그냥 AI에게 맡긴 결과와 비슷한 수준에 그쳤습니다.

![설정 화면: 원래 화면, 그냥 AI, sian](docs/showcase/settings-ko.jpg)

예시를 만든 방법, 회차별 비교 수치, 시안에서 고친 글자, 한계는 [docs/showcase](docs/showcase/README.md)에 정리했습니다.

## 무엇을 하나

- 요구 없이 실행하면 현재 화면을 분석해 스스로 개선안을 만들고, 요구를 적으면 그 요구대로 진행합니다.
- 시안을 만든 뒤 화면 성격에 맞춰 **장면 이미지형 / 분리 자산형 / UI 중심형** 중에서 구현 방식을 고릅니다.
- 시안 속 오타·뭉개진 글자·지어낸 정보는 실제 문구로 바로잡고 기록합니다.
- 총점과 항목별 하한이 있는 **증거 기반 일치도 평가**로 완료를 판정합니다. 비교 이미지와 겹침 이미지, 차이 목록이 있어야 완료로 봅니다.
- 학생이 직접 조작하는 학습 화면이면 학생 사용성(첫 행동, 답안·이동 구분, 정답 미노출, 피드백)도 함께 검수합니다.

## 설치

Node 20 이상이 필요합니다. 터미널에 한 줄이면 됩니다.

```sh
npx github:kakio426/sian
```

기본값으로 두 곳에 설치합니다.

| 도구 | 설치 위치 | 실행 |
|---|---|---|
| Codex | `~/.agents/skills/sian` | `$sian 이 화면 개선해줘` |
| Claude Code | `~/.claude/skills/sian` | `/sian 이 화면 개선해줘` |

- 한쪽에만 설치: `npx github:kakio426/sian --target claude` (또는 `--target codex`)
- 팀 규칙 함께 설치: `npx github:kakio426/sian --profile ./우리팀.md`
- 업데이트: 같은 명령을 다시 실행합니다. 최신 버전을 확실히 받으려면 `npx --yes github:kakio426/sian@main`을 씁니다. 설치 프로필(PROFILE.md)은 유지됩니다.
- 다시 설치할 때 기존 파일은 `~/.agents/skill-backups`, `~/.claude/skill-backups`에 백업합니다.
- npx로 설치하면 클릭 편집기 실행 파일은 `~/.sian/runtime`에 복사됩니다. 편집기 기록(`.local`)도 그 안에 쌓이고, 업데이트해도 지워지지 않습니다.

### Claude Code 플러그인으로 설치

Claude Code 2.1.275 이상에서는 플러그인으로도 설치할 수 있습니다. 업데이트를 플러그인 관리 화면에서 할 수 있습니다.

```text
/plugin install sian --marketplace kakio426/sian
```

예전 버전이면 `/plugin marketplace add kakio426/sian` 후 `/plugin install sian@kakio426`을 실행합니다. 플러그인으로 설치하면 `/sian:sian`으로 실행하고, 이름이 겹치는 다른 명령이 없으면 `/sian`도 됩니다. npx로 설치한 스킬과 플러그인을 함께 두면 `/sian`은 npx로 설치한 쪽을 가리키니 한 가지만 쓰기를 권합니다. Codex에는 플러그인이 없으므로 npx로 설치합니다.

### 설치 점검 (doctor)

```sh
npx github:kakio426/sian doctor
```

설치가 제대로 됐는지, 바로 쓸 수 있는지 한 번에 확인합니다.

| 점검 | 내용 |
|---|---|
| 환경 | Node 버전, `codex`·`claude` 명령 |
| 스킬 | Codex·Claude Code 설치 여부, 최신 버전인지, 설치 프로필, 편집기 파일 위치 |
| 이미지 생성 | Claude Code에 이미지 생성 MCP·커넥터 후보가 있는지 (이름으로 추정) |
| 비교 스크립트 | JPEG·WebP를 PNG로 바꿀 도구(sips, ImageMagick, ffmpeg) |
| 클릭 편집기 | 서버 실행 여부, Claude Code `wait` 대기 여부, 쌓인 요청, 미리보기 화면 응답 |

`✗`는 고쳐야 하는 문제, `!`는 주의입니다. 문제가 있으면 종료 코드 1을 돌려주고, 각 항목 아래 `→`에 해결 방법을 적어 줍니다. `--json`으로 결과를 기계가 읽는 형식으로 받을 수 있습니다. 저장소를 받아 설치했다면 `node install-skill.mjs doctor`로 실행합니다.

### 저장소를 직접 받아 설치

코드를 고치거나 개발할 때는 저장소를 받아 설치합니다. 이 경우 클릭 편집기는 받은 폴더에서 실행됩니다.

```sh
git clone https://github.com/kakio426/sian.git
cd sian
node install-skill.mjs
```

### 이미지 생성 도구

sian의 핵심은 이미지 시안이라 실제로 이미지를 생성할 수 있어야 합니다. 이미지 없이 코드나 HTML로 시안을 대신하지 않습니다.

- **Codex**: 기본 이미지 생성 기능을 사용합니다. 따로 연결할 것이 없습니다.
- **Claude Code**: 기본 이미지 생성 기능이 없어 도구를 연결해야 합니다.
  - **Canva 커넥터**: 위 예시는 모두 이것으로 만들었습니다. claude.ai의 설정 → 커넥터에서 Canva를 연결하면, 같은 계정으로 로그인한 Claude Code에서도 쓸 수 있습니다. Canva 요금제에 따라 생성 횟수가 제한될 수 있습니다.
  - 그 밖의 이미지 생성 MCP 서버(`claude mcp add …`)도 쓸 수 있습니다.
  - 도구가 없으면 sian은 화면 분석이나 구현에 들어가기 전에 바로 알려 주고 멈춥니다. 다른 곳에서 만든 시안 이미지를 직접 주면 "이 시안대로"로 이어서 진행할 수 있습니다.
- 연결 여부는 `npx github:kakio426/sian doctor`로 확인합니다.

## 사용 예

```text
/sian                        # 현재 화면 자동 개선 (시안 → 구현 → 비교 검수)
/sian 메인 화면을 더 따뜻하게   # 요구 기반 개선
/sian 시안만 만들어줘          # 이미지 시안까지만 만들고 기다림
/sian 이 시안대로              # 승인한 시안으로 구현·검수
/sian 이 제목을 이미지로 변환   # 투명 배경 글자 이미지로 라벨 교체
```

Codex에서는 `/sian` 대신 `$sian`을 씁니다.

## 비교 스크립트

시안과 실제 캡처를 기계적으로 비교해 검수 증거를 만듭니다. 외부 패키지가 필요 없습니다. PNG는 바로 읽고, JPEG·WebP는 시스템 도구(sips, ImageMagick, ffmpeg)로 변환합니다.

```sh
node compare.mjs 시안.png 캡처.png --out ./compare-main
```

| 결과 | 내용 |
|---|---|
| `side-by-side.png` | 같은 크기로 맞춘 시안(왼쪽)과 실제 화면(오른쪽) |
| `overlay.png` | 반투명 겹침 |
| `diff.png` | 다른 픽셀을 빨간색으로, 차이 영역을 D1·D2… 상자로 표시 |
| `report.json` | 입력·출력 SHA-256, 비교 크기, 차이 영역의 위치·크기(px, %), 밝기 방향, 검수용 차이 초안 |

- 시안과 캡처의 비율이 1% 넘게 다르면 늘이거나 자르지 않고 종료 코드 2로 멈춥니다. 여백을 인정할 때만 `--fit contain`을 씁니다.
- 레티나 캡처처럼 해상도가 달라도 비율이 같으면 작은 쪽에 맞춰 비교합니다.
- 픽셀 지표와 차이 영역은 **어디를 볼지 알려 주는 보조 증거**입니다. 일치도 점수나 통과 판정이 아닙니다.
- 글자 테두리의 부드럽게 처리된 픽셀, JPEG 잡음, 1px 이하 어긋남은 차이로 세지 않습니다(`--shift 1`). 엄격하게 보려면 `--shift 0`을 씁니다.
- 옵션: `--threshold`(차이로 볼 채널 값, 기본 40), `--shift`(기본 1), `--max-width`(기본 1600), `--max-regions`(기본 12), `--json`.

## 프로필: 팀·프로젝트 전용 규칙 더하기

공개 스킬에는 일반 규칙만 들어 있습니다. 브랜드, 캐릭터, 자체 검수 하네스, 대상 화면 크기 같은 규칙은 프로필로 더합니다.

1. **설치 프로필**: `node install-skill.mjs --profile ./my-team.md`. 스킬 폴더에 `PROFILE.md`로 들어가고, 이후 `--profile` 없이 업데이트해도 유지됩니다.
2. **프로젝트 프로필**: 대상 저장소의 `.sian/PROFILE.md`. 그 프로젝트에서만 적용되고, 설치 프로필보다 우선합니다.

프로필은 규칙을 더하거나 구체화할 수만 있습니다. 이미지 시안 필수, 증거 기반 검수, 완료 조건은 약하게 만들 수 없습니다. 예시는 [examples/PROFILE.example.md](examples/PROFILE.example.md)에 있습니다.

## 브라우저 클릭 편집기

로컬 미리보기 화면에서 요소를 클릭하고 **바꾸기**를 누르면, 지금 대화 중인 Codex 또는 Claude Code 채팅으로 요청이 전달되어 시안 → 코드 수정 → 실제 화면 확인까지 진행합니다.

1. 연결된 화면에서 바꿀 요소를 클릭하면 작은 **바꾸기** 버튼이 요소 옆에 뜹니다.
2. **바꾸기**를 누르고 원하는 내용을 한 줄로 쓰거나 비워 둡니다.
3. 화살표를 누릅니다.

글자를 선택하고 **이미지로**를 누르면 그 문자열의 투명 배경 글자 이미지를 만들어 라벨을 교체합니다. 원본의 이름과 클릭 동작은 그대로 둡니다. 입력 줄의 눈 아이콘을 켜면 시안만 먼저 만들고, 우측 아래 상태에서 **이 시안으로 적용**을 눌러야 적용됩니다. **편집**을 끄거나 Escape를 누르면 원래 화면을 조작할 수 있습니다.

### Codex

```sh
node server.mjs --project /absolute/source \
  --preview-root /absolute/local-preview --url http://127.0.0.1:18771/ \
  --thread CURRENT_CODEX_THREAD_ID --port 18772
node cli.mjs attach   # 미리보기 index.html에 편집 스크립트 연결
node cli.mjs detach   # 연결 해제
```

서버가 `codex queue`로 현재 채팅에 요청을 넣습니다.

### Claude Code

Claude Code 채팅에서 `/sian 클릭 편집기 연결해줘`라고 하면 에이전트가 아래를 대신 실행합니다.

```sh
node server.mjs --agent claude --project /absolute/source \
  --preview-root /absolute/local-preview --url http://127.0.0.1:18771/ --port 18772   # 백그라운드
node cli.mjs attach
node cli.mjs wait     # 백그라운드: 요청이 오면 내용을 출력하고 끝남
```

Claude Code에는 다른 프로그램이 지금 채팅에 메시지를 넣는 공식 명령이 없어서, 에이전트가 `wait`로 요청을 받아 옵니다. 요청이 오면 백그라운드 명령이 끝나고, 에이전트가 그 내용을 이어서 처리한 뒤 다시 `wait`를 켭니다.

- 데스크톱 앱(Code 탭)에서는 백그라운드 명령이 끝나면 에이전트가 자동으로 이어서 일합니다.
- 터미널 CLI에서 대화가 멈춰 있을 때 자동으로 이어지는지는 공식 문서에 나와 있지 않습니다. 이어지지 않으면 "편집기 요청 확인해줘"처럼 한마디 해 주세요. 요청은 사라지지 않고 쌓여 있습니다.
- `wait`가 켜져 있지 않으면 상태 표시에 "Claude Code 응답 대기"가 뜹니다. 같은 요청을 두 번 넘기지 않고, 받기 전에 취소한 요청은 넘기지 않습니다.

### 공통

- 연결 경로: 브라우저 → 로컬 Node 서버 → (Codex: `codex queue` / Claude Code: `wait`) → 현재 채팅 → 이미지 생성·코드 구현 → 서버 상태 기록 → 브라우저. 별도 API 키는 필요 없습니다.
- 편집 스크립트는 로컬 미리보기에만 연결합니다. 공개 소스에 커밋하지 않습니다. `.local`에는 설정·작업 이력·생성 이미지·로컬 토큰이 들어가므로 커밋하지 않습니다.
- Codex 샌드박스가 localhost 연결을 막으면 서버 실행과 CLI callback은 정상 승인 경로(`require_escalated`)로 실행합니다. 샌드박스 비활성화 플래그는 쓰지 않습니다.
- 되돌리기는 완료된 작업의 파일만 복원하고, 이후 다른 수정과 충돌하면 중단합니다. Git 전체 리셋은 하지 않습니다.
- 실제 화면을 캡처한 뒤 `node cli.mjs compare ID /absolute/after.png`를 실행하면 시안과 비교해 실제 화면·비교·겹침·차이 이미지를 한 번에 등록합니다. 상태 버튼의 **비교**, **차이** 탭에서 볼 수 있습니다.
- 실행 규약은 [RUNNER.md](RUNNER.md), 검수 절차는 [QUALITY.md](QUALITY.md), 보고서 양식은 [review.example.json](review.example.json)에 있습니다.

## 개발

외부 npm 패키지가 필요 없습니다.

```sh
npm test
```

## 한계

- 시안 생성은 즉석 CSS 수정보다 오래 걸립니다. 이 도구는 절차를 자동화할 뿐, 이미지가 바로 생성된다고 약속하지 않습니다.
- 완료 검사는 증거의 존재와 일관성을 확인합니다. 미적 품질 자체는 실제 화면을 관찰한 에이전트가 판단합니다.
- Claude Code 터미널 CLI에서 대화가 멈춰 있을 때 `wait` 종료로 자동으로 이어지는지는 확인되지 않았습니다.

## 라이선스

MIT
