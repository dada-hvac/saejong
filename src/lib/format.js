export const won = (n) =>
  n == null || Number.isNaN(Number(n)) ? '-' : Math.round(Number(n)).toLocaleString('ko-KR') + '원'

export const toDateStr = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export const todayStr = () => toDateStr(new Date())

export const currentMonthKey = () => todayStr().slice(0, 7)

// '2026-12' -> '2026-11'
export const prevMonthKey = (key) => {
  const [y, m] = key.split('-').map(Number)
  return toDateStr(new Date(y, m - 2, 1)).slice(0, 7)
}

// Edge Function 오류 응답에서 사람이 읽을 메시지를 꺼냅니다.
export async function errorMessage(error) {
  try {
    if (error?.context && typeof error.context.json === 'function') {
      const body = await error.context.json()
      if (body?.error) return body.error
    }
  } catch {
    // 무시하고 아래 기본 메시지를 사용
  }
  return error?.message || '알 수 없는 오류가 발생했어요.'
}
