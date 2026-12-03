// Supabase 인증 오류 메시지를 한국어로 바꿉니다. (Login / ResetPassword / Account 공용)
export function translateAuth(message) {
  const m = message || ''
  if (m.includes('Invalid login credentials')) return '이메일 또는 비밀번호가 맞지 않아요.'
  if (m.includes('already registered')) return '이미 가입된 이메일이에요. 로그인해 주세요.'
  if (m.includes('at least 6')) return '비밀번호는 6자 이상이어야 해요.'
  if (m.includes('valid email') || m.includes('invalid format')) return '이메일 형식이 올바르지 않아요.'
  if (m.includes('security purposes') || m.includes('only request this after'))
    return '보안을 위해 잠시 후(약 1분) 다시 요청해 주세요.'
  if (m.includes('rate limit')) return '요청이 너무 많아요. 잠시 후 다시 시도해 주세요.'
  if (m.includes('different from the old password')) return '이전과 다른 비밀번호를 입력해 주세요.'
  if (m.includes('reauthentication')) return '보안을 위해 다시 로그인한 뒤 변경해 주세요.'
  if (m.includes('not authorized')) return '메일 발송 설정이 아직 끝나지 않았어요. (관리자 설정 필요)'
  if (m.includes('Auth session missing')) return '로그인 정보가 만료됐어요. 다시 로그인해 주세요.'
  return m
}
