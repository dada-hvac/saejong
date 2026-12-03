import { toDateStr } from './format'

// 이번 달 + 이전 RETENTION_MONTHS 개월의 상세(영수증·이미지)를 보관합니다.
// ⚠ 2 이상 유지 (대시보드/AI 코치가 지난달·2개월 전까지 읽습니다)
// ⚠ supabase/functions/retention-cleanup/index.ts 의 값과 반드시 같게 맞추세요.
export const RETENTION_MONTHS = 3

// 이 날짜보다 이전 영수증은 자동 정리 대상입니다. 예) 2026-12-03 → '2026-09-01'
export function keepFromDate(today = new Date()) {
  return toDateStr(new Date(today.getFullYear(), today.getMonth() - RETENTION_MONTHS, 1))
}

// "곧 삭제될 달"(가장 오래된 보관 월)과 실제 삭제일(다음 달 1일)
export function nextDeletion(today = new Date()) {
  const y = today.getFullYear()
  const m = today.getMonth()
  return {
    month: toDateStr(new Date(y, m - RETENTION_MONTHS, 1)).slice(0, 7),
    monthStart: toDateStr(new Date(y, m - RETENTION_MONTHS, 1)),
    nextMonthStart: toDateStr(new Date(y, m - RETENTION_MONTHS + 1, 1)),
    deleteOn: toDateStr(new Date(y, m + 1, 1)),
  }
}
