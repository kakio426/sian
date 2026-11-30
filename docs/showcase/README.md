# 예시를 만든 방법 / How the showcase was made

## 조건

- 화면 다섯 개는 모두 가상의 서비스와 가상의 데이터로 만든 개발 초기 화면입니다.
- 요청은 하나뿐입니다. 한국어 화면은 "이 화면 개선해줘", 영어 화면은 "Improve this screen"이고, 다른 제약은 주지 않았습니다.
- **그냥 AI**: 같은 코딩 에이전트가 이미지 없이 코드로 바로 개선했습니다. 시안을 보기 전에 완성했습니다.
- **sian**: 현재 화면 캡처를 참고 자료로 넣고 [BASE_PROMPT.md](../../BASE_PROMPT.md)로 시안을 생성했습니다. 그다음 시안 속 그림은 잘라서 자산으로 쓰고, 글자·버튼·입력은 실제 HTML로 구현했습니다. 끝으로 [compare.mjs](../../compare.mjs)로 시안과 겹쳐 비교하며 고쳤고, [fit.mjs](../../fit.mjs)로 실제 화면 크기를 점검했습니다.
- 시안 생성에는 Canva 이미지 생성을 썼습니다. Codex 기본 이미지 생성이나 다른 모델을 쓰면 결과가 달라질 수 있습니다.
- 캡처는 헤드리스 Chromium, 배율 1로 했습니다. 이미지는 모두 **실제 화면 크기(데스크톱 1920×1080, 모바일 430×932)** 로 캡처한 것입니다. 시안과의 픽셀 비교 수치는 시안과 비율이 같은 크기에서 잰 값입니다.

## 결과

| 화면 | 시안 대비 바뀐 픽셀 (첫 구현 → 마지막) | 비교 횟수 | 시안에서 고친 것 |
|---|---|---|---|
| 랜딩 페이지 (Quillnote) | 1.83% → 1.77% | 4 | 신뢰 문구 옆 잔상 "\|" 제거. 노트북 화면 속 겹친 시간 표기와 빈 막대를 예시 내용으로 정리 |
| 관리자 대시보드 (Petal & Stem) | 2.85% → 2.26% | 5 | 뭉개진 "View all orders"와 "Preparing", KPI 라벨 끝의 지어낸 콜론, 시간 범위 기호 |
| 초등 과학 문제 | 3.76% → 2.88% | 2 | 오타 3곳("햇빛을 썬은", "상자 만에", "지렸어요")과 빠진 가운뎃점 |
| 습관 기록 모바일 (하루조각) | 3.19% → 1.92% | 4 | 진행 막대를 시안의 27%가 아니라 실제 값 1/3로 채움. 기능 없는 새싹 버튼은 장식으로만 둠 |
| 설정 화면 (모아캘린더) | 1.60% → 1.39% | 3 | 시안이 지어낸 부제목, 사이드바 메뉴 4개, 사용자 카드를 넣지 않음 |

바뀐 픽셀은 compare.mjs가 계산한 보조 지표이고, 남은 차이는 대부분 글꼴 모양 차이(생성 이미지의 글자와 시스템 글꼴의 차이)와 일부러 고친 글자입니다.

## 시안 프롬프트

sian의 기본 프롬프트는 다음을 요구합니다.

- 브라우저 기본 모양(파란 링크, 회색 기본 버튼 등)을 브랜드로 이어받지 않는다.
- 서비스의 주제, 사용자, 분위기에서 시각적 방향을 끌어낸다.
- 실제 내용이 담긴 대표 시각 요소를 하나 둔다. 회색 막대 같은 자리표시는 그리지 않는다.
- 실제 화면 크기에서 읽히는 글자와 정보 밀도로 그린다.
- 디자인 시스템이 주어지면 그 시각 언어를 쓴다.

## 실제 화면 크기 점검

같은 시안, 같은 그림 자산으로 구현 방식만 바꿔 다시 구현했습니다. 시안을 맞춘 크기(1280×720)에 고정한 구현과, 화면 크기를 따라 늘어나는 구현을 같은 모니터에서 나란히 비교한 것이 `*-fit-*.jpg`입니다. 대상 크기 10곳(데스크톱 1920×1080·1366×768, 모바일 430×932·390×844 기준)을 `fit.mjs`로 점검했고 모두 통과했습니다.

## 디자인 시스템이 있는 프로젝트

가상의 청구서 앱(토큰과 컴포넌트 클래스가 있는 프로젝트)에서 디자인 시스템 모드를 끝까지 돌렸습니다.

- `ds.mjs scan`으로 토큰 시트와 브리프를 만들고, 시안 생성에 참고 이미지로 넣었습니다. 시안은 크림색 종이 배경, 테라코타 버튼, 세리프 제목, 각진 모서리, 상태 배지를 그대로 썼습니다.
- 구현은 `tokens.css`의 토큰과 `components.css`의 클래스만 썼고, 공용 파일은 수정하지 않았습니다. `ds.mjs check`에서 토큰 밖 색상 0개로 통과했고, 두 화면 크기 fit도 통과했습니다.
- 시안이 지어낸 정보(계정 이름, "Last updated", 목록에 없는 사이드바 메뉴)는 구현에서 제외하고 기록했습니다.
- 이 시험에서 CSS 클래스 컴포넌트를 읽는 기능을 보강했습니다(0.8.1).

---

**English summary.** Five early-stage screens, one prompt each ("Improve this screen"), all captured at real screen sizes (desktop 1920×1080, mobile 430×932). The middle column is the same coding agent improving the code directly, finished before any mock existed. sian generates an image mock (Canva image generation with [BASE_PROMPT.md](../../BASE_PROMPT.md)), crops artwork from it, builds text and controls as real HTML, compares the build with the mock using [compare.mjs](../../compare.mjs) and checks it at each target screen size with [fit.mjs](../../fit.mjs). All 10 target-size checks pass. The `*-fit-*.jpg` images show the same mock built at the mock size and built to fit the real screen size. In a design-system test project, the mock reused the system's palette, fonts and radii, the build used only its tokens and component classes, and `ds.mjs check` reported zero off-token colours. Pixel numbers are supporting evidence from compare.mjs, not a score.
