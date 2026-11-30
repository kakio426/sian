// Evidence structure validation; visual judgement still belongs to the reviewer.
import {reviewStudentScreens} from './student-screen-review.mjs';
export const visualChecks = ['composition','proportions','typography','imagery','adjacentTone','sharedComponents'];
export const interactionChecks = ['initial','incorrect','correct','navigation','keyboard','responsive'];
const fail = message => { throw Error('검수 필요: ' + message); };
export function validateReview(report) {
  if (!report || report.version !== 1) fail('version 1 검수 보고서가 필요합니다.');
  if (!Array.isArray(report.differences) || report.differences.some(d => d.status !== 'resolved' || !d.resolution?.trim())) fail('미해결 차이를 먼저 수정하세요.');
  for (const key of [...visualChecks, ...interactionChecks]) {
    const check = report.checks?.[key];
    if (!check || !['pass','not-applicable'].includes(check.status) || !check.evidence?.trim()) fail(key + ' 결과와 근거가 필요합니다.');
    if (visualChecks.includes(key) && key !== 'adjacentTone' && check.status !== 'pass') fail(key + ' 비교를 생략할 수 없습니다.');
  }
  if (!Array.isArray(report.viewports) || report.viewports.length < 2) fail('서로 다른 두 화면 크기의 검수가 필요합니다.');
  const seen = new Set();
  for (const v of report.viewports) {
    if (![v.width,v.height].every(n => Number.isInteger(n) && n > 0) || v.status !== 'pass' || !v.evidence?.trim()) fail('화면 크기별 검수 근거가 필요합니다.');
    const fit = v.fit;
    if (!fit || fit.tool !== 'sian-fit' || fit.width !== v.width || fit.height !== v.height) fail(`${v.width}x${v.height}: 같은 크기의 fit 점검 결과(node fit.mjs)가 필요합니다.`);
    if (!fit.text) fail(`${v.width}x${v.height}: fit 점검에 글자 크기 측정(--dom)이 필요합니다.`);
    if (fit.status !== 'pass') fail(`${v.width}x${v.height}: fit 점검 미통과 - ${(fit.problems || []).join(' · ')}`);
    seen.add(v.width + 'x' + v.height);
  }
  if (seen.size < 2) fail('동일한 화면 크기를 중복 기록할 수 없습니다.');
  if (!report.sameSceneAndState || !report.sameComparisonSize) fail('동일 장면·상태·크기로 비교하세요.');
  if (!Array.isArray(report.assets) || !report.assets.length || report.assets.some(a => !a.path || !a.source?.trim() || !a.role?.trim())) fail('구현 이미지 자산과 출처를 기록하세요.');
  if (report.designSystem !== undefined) {
    const d = report.designSystem;
    if (!d || d.tool !== 'sian-ds-check') fail('designSystem에는 node ds.mjs check --json 결과를 넣으세요.');
    if (d.status !== 'pass') fail(`디자인 시스템 토큰 밖 색상 ${d.findings?.length ?? '?'}개를 토큰으로 바꾸거나 --allow 이유를 기록하세요.`);
  }
  if (report.studentScreenReview !== undefined) {
    const review = reviewStudentScreens(report.studentScreenReview);
    if (review.status !== 'pass') fail([...review.failures, ...review.pending].join(' · '));
  }
  return report;
}
