// Checks documentary evidence. A reviewer still has to compare the actual screens.
export const SCREEN_CHECKS = Object.freeze([
  'composition', 'assets', 'guidance', 'interaction',
  'feedback', 'continuity', 'outcome', 'reviewNotes',
]);

const optional = new Set(['feedback', 'continuity', 'outcome', 'reviewNotes']);
const text = value => typeof value === 'string' && value.trim().length > 0;
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const key = item => JSON.stringify([item?.screen, item?.state, item?.viewport]);
const validTarget = item => text(item?.screen) && text(item.state) && /^[1-9]\d*x[1-9]\d*$/.test(item.viewport);

export function reviewStudentScreens(review, {targets, sourceSha256} = {}) {
  const failures = [];
  const pending = [];
  const result = () => ({status: failures.length ? 'fail' : pending.length ? 'pending' : 'pass', failures, pending});
  if (!review || review.version !== 1 || !digest(review.sourceSha256)
      || (sourceSha256 !== undefined && review.sourceSha256 !== sourceSha256)) {
    pending.push('현재 실행본에 연결된 학생 화면 검수 기록이 필요합니다.');
    return result();
  }
  const required = targets ?? review.targets;
  if (!Array.isArray(required) || !required.length || !required.every(validTarget)) {
    pending.push('변경한 화면·상태·크기 목록이 필요합니다.');
    return result();
  }
  const rows = Array.isArray(review.screens) ? review.screens : [];
  const seen = new Set();
  for (const target of required) {
    const id = key(target);
    const label = [target.screen, target.state, target.viewport].join(' / ');
    if (seen.has(id)) {
      failures.push(label + ' 검사 대상 중복');
      continue;
    }
    seen.add(id);
    const matches = rows.filter(row => key(row) === id);
    if (matches.length !== 1) {
      (matches.length ? failures : pending).push(label + ' 비교 기록이 한 건 필요합니다.');
      continue;
    }
    const [row] = matches;
    if (row.majorDifferences > 0) failures.push(label + ' 주요 차이가 남았습니다.');
    const direct = row.matchScope === 'episode-state' && row.sameSceneAndState === true && row.sameComparisonSize === true;
    if (!direct || !['referenceSha256', 'actualSha256', 'comparisonSha256', 'overlaySha256'].every(name => digest(row[name]))
        || !text(row.reference)) pending.push(label + ' 동일 장면·상태·크기의 시안, 캡처, 나란히·겹침 증거가 필요합니다.');
    if (row.majorDifferences !== 0 && !(row.majorDifferences > 0)) pending.push(label + ' 주요 차이 판정 필요');
    for (const name of SCREEN_CHECKS) {
      const check = row.checks?.[name];
      if (check?.status === 'fail') failures.push(label + ' ' + name);
      else if ((check?.status !== 'pass' && !(optional.has(name) && check?.status === 'not-applicable'))
          || !text(check?.observation)) pending.push(label + ' ' + name + ' 관찰 필요');
    }
  }
  return result();
}
