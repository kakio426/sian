# 프로필 예시

이 파일을 `--profile`로 설치하거나 대상 저장소의 `.sian/PROFILE.md`로 두면 sian 규칙에 더해 적용된다.

## 대상

- 서비스: (예: 초등 4학년 과학 탐구 활동 웹)
- 대상 사용자: (예: 태블릿을 쓰는 초등학생, 수업 중 교사)
- 검수할 화면 크기: 1280x800, 1024x768

## 브랜드·캐릭터

- 캐릭터 원본: `assets/characters/` (생성할 때 직접 참조로 전달)
- 색·그림체: (예: 따뜻한 수채화 톤, 굵은 외곽선 없음)

## 추가 검수

- 프로젝트 검수 명령: `npm run check:screens`
- 학생용 학습 화면은 STUDENT_SCREEN_REVIEW.md 형식으로 기록하고, 위 검수 명령도 통과해야 한다.

## 디자인 시스템

- 토큰: `src/styles/tokens.css` (CSS 변수), `tailwind.config.ts`
- 컴포넌트: `src/components/ui` (shadcn/ui 기반). 버튼·입력·카드·대화상자는 여기 것만 쓴다.
- 문서: `DESIGN.md`, Storybook `npm run storybook`
- 허용 예외 색: 차트 팔레트 `#f59e0b`, `#10b981` (데이터 시각화 전용)
