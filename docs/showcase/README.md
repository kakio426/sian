# 예시를 만든 방법 / How the showcase was made

## 조건

- 화면 다섯 개는 모두 가상의 서비스와 가상의 데이터로 만든 개발 초기 화면입니다.
- 요청은 하나뿐입니다. 한국어 화면은 "이 화면 개선해줘", 영어 화면은 "Improve this screen"이고, 다른 제약은 주지 않았습니다.
- **그냥 AI(A)**: 같은 코딩 에이전트가 이미지 없이 코드로 바로 개선했습니다. 시안을 보기 **전에** 완성했고, 비교용으로 대충 만들지 않았습니다.
- **sian(B)**: 현재 화면 캡처를 참고 자료로 넣고 [BASE_PROMPT.md](../../BASE_PROMPT.md)로 시안을 생성했습니다. 그다음 시안 속 그림은 잘라서 자산으로 쓰고, 글자·버튼·입력은 실제 HTML로 구현했습니다. 끝으로 [compare.mjs](../../compare.mjs)로 시안과 겹쳐 비교하며 고쳤습니다.
- 시안 생성에는 Canva 이미지 생성을 썼습니다. Codex 기본 이미지 생성이나 다른 모델을 쓰면 결과가 달라질 수 있습니다.
- 캡처는 헤드리스 Chromium, 배율 1로 했습니다. 처음 만든 결과는 시안 크기(데스크톱 1280×720, 모바일 390×693)에서 맞췄고, 지금 이미지는 모두 **실제 화면 크기(데스크톱 1920×1080, 모바일 430×932)** 로 다시 캡처한 것입니다. 시안과의 픽셀 비교 수치는 시안과 비율이 같은 크기에서 잰 값입니다.

## 결과

| 화면 | 판단 | 시안 대비 바뀐 픽셀 (첫 구현 → 마지막) | 비교 횟수 | 시안에서 고친 것 |
|---|---|---|---|---|
| 랜딩 페이지 (Quillnote) | sian이 확실히 나음 | 1.83% → 1.77% | 4 | 신뢰 문구 옆 잔상 "\|" 제거. 노트북 화면 속 겹친 시간 표기와 빈 막대를 예시 내용으로 정리 |
| 관리자 대시보드 (Petal & Stem) | sian이 확실히 나음 | 2.85% → 2.26% | 5 | 뭉개진 "View all orders"와 "Preparing", KPI 라벨 끝의 지어낸 콜론, 시간 범위 기호 |
| 초등 과학 문제 | sian이 확실히 나음 | 3.76% → 2.88% | 2 | 오타 3곳("햇빛을 썬은", "상자 만에", "지렸어요")과 빠진 가운뎃점 |
| 습관 기록 모바일 (하루조각) | sian이 조금 나음 | 3.19% → 1.92% | 4 | 진행 막대를 시안의 27%가 아니라 실제 값 1/3로 채움. 기능 없는 새싹 버튼은 장식으로만 둠 |
| 설정 화면 (모아캘린더) | 비슷함 | 1.60% → 1.39% | 3 | 시안이 지어낸 부제목, 사이드바 메뉴 4개, 사용자 카드를 넣지 않음 |

- 바뀐 픽셀은 compare.mjs가 계산한 보조 지표입니다. 일치도 점수나 품질 점수가 아닙니다. 남은 차이는 대부분 글꼴 모양 차이(생성 이미지의 글자와 시스템 글꼴의 차이)와 일부러 고친 글자입니다.
- "나음/비슷함"은 이 예시를 만든 사람의 판단입니다. 직접 보고 판단해 주세요.

## 기본 프롬프트를 한 번 고쳤습니다

처음 프롬프트로 만들었을 때는 다섯 개 중 두 개만 sian이 나았습니다. 랜딩 페이지는 오히려 그냥 AI 쪽이 나았고, 모바일과 설정은 비슷했습니다. 이유는 세 가지였습니다.

1. 참고 화면에 있던 브라우저 기본 파란색(링크, 진행 막대, 라디오 버튼)을 생성 모델이 브랜드 색처럼 이어받았습니다.
2. "더 좋은 화면"만 요구해서, 어느 서비스에나 붙일 수 있는 무난한 결과가 나왔습니다.
3. 제품 미리보기 자리에 회색 막대와 도형 같은 자리표시를 그렸습니다.

그래서 기본 프롬프트에 세 가지를 넣었습니다. 브라우저 기본 모양은 이어받지 말 것, 서비스의 주제·사용자·분위기에서 방향을 끌어낼 것, 자리표시 대신 실제 내용을 담은 대표 시각 요소를 하나 둘 것. 지금 보이는 랜딩·모바일·설정 예시는 **고친 프롬프트**로 다시 만든 결과입니다. 대시보드와 과학 문제는 처음 프롬프트의 결과이며, 고친 프롬프트로 다시 생성해도 비슷한 수준이었습니다.

## 실제 화면 크기 점검 (규칙을 고친 뒤)

같은 시안, 같은 그림 자산으로 구현 규칙만 바꿔 다시 구현했습니다. 대상 크기 10곳(데스크톱 1920×1080·1366×768, 모바일 430×932·390×844 기준)에서 `fit.mjs`로 점검한 결과, 통과한 곳은 그냥 AI 1곳, sian 이전 규칙 2곳, sian 지금 규칙 10곳입니다.

- 이 기준은 sian이 정한 것이고 그냥 AI에게 알려 주지 않았습니다. **sian에 유리한 잣대**이므로 참고로만 보세요.
- 구현은 시안을 에이전트가 다시 구현한 결과라서, 같은 점검을 다른 에이전트나 다른 날에 돌리면 수치가 달라질 수 있습니다.
- 시안과의 픽셀 차이는 늘었습니다(대시보드 2.26% → 7.12%, 과학 문제 2.88% → 6.19%, 설정 1.39% → 3.44%, 습관 앱 1.92% → 4.00%, 랜딩 1.77% → 1.95%). 글자를 키우고 여백을 줄였기 때문입니다.

## 디자인 시스템이 있는 프로젝트

가상의 청구서 앱(토큰과 컴포넌트 클래스가 있는 프로젝트)에서 같은 요청으로 비교했습니다.

- 그냥 AI는 시키지 않았는데도 `tokens.css`를 읽고 토큰과 기존 컴포넌트만 썼습니다(`ds.mjs check` 통과). sian이 디자인 시스템을 "지켜 준다"고 말할 근거가 되지 못했습니다.
- 시안 단계에서 토큰 시트와 브리프를 넣은 시안과 넣지 않은 시안의 **색 일치도는 같았습니다**(평균 RGB 거리 7.4 대 7.5). 모서리와 장식은 눈으로 보기에 입력을 넣은 쪽이 디자인 시스템에 더 가까웠지만, 한 번씩만 돌린 판단입니다.
- 이 시험에서 `scan`이 컴포넌트 클래스를 못 읽는 빈틈을 찾아 고쳤습니다(0.8.1).

## 한계

- 화면 다섯 개, 한 가지 크기에서 나온 예시입니다. 일반적인 성능을 측정한 결과가 아닙니다.
- 처음 B는 시안을 정확히 맞추려고 고정 크기 배치를 많이 썼고, 큰 모니터에서 한쪽에 작게 놓였습니다. 규칙을 고친 뒤 같은 시안으로 다시 구현한 결과가 지금 이미지이며, 두 크기 모두 통과했습니다. 그 밖의 화면 크기와 호버·포커스 동작은 브라우저에서 직접 확인하지 않았습니다.
- 그림 자산은 생성 이미지를 잘라 쓴 것이라 생성 이미지 특유의 흐릿함이 남고, 고해상도 화면에서 흐려 보일 수 있습니다.
- 키보드 조작과 스크린리더는 확인하지 않았습니다.

---

**English summary.** Five early-stage screens, one prompt each ("Improve this screen"). A = the same coding agent improving the code directly, finished before any mock existed. B = sian: image mock first (Canva image generation with [BASE_PROMPT.md](../../BASE_PROMPT.md)), assets cropped from the mock, text and controls as real HTML, then compared and fixed with [compare.mjs](../../compare.mjs). Results: sian clearly better on the landing page, dashboard and quiz, slightly better on mobile, even on the settings form. The first version of the base prompt won only two of five. It inherited browser-default blue from the reference capture and drew placeholder previews. The revised prompt fixed that. Pixel numbers are supporting evidence only, not a quality score. Fixed 1280×720 / 390×693 layouts; responsive behaviour, keyboard and screen readers were not checked.

**Update (real screen sizes).** The images above were recaptured at 1920×1080 and 430×932. The first builds matched the mock only at 1280×720 and sat small in a corner of big monitors. After adding `fit.mjs` and readability-first rules and rebuilding from the same mocks, 10 of 10 target-size checks pass (plain agent 1, sian before the rule change 2). The thresholds are sian's own and the plain agent was never told about them, so treat this as a yardstick that favours sian. In a project with a design system the plain agent respected the tokens on its own, and adding the token sheet to the mock prompt did not change colour fidelity (mean RGB distance 7.4 vs 7.5); sian does not claim to be what keeps a design system.
