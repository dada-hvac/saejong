// Supabase 클라이언트가 URL 해시를 지우기 "전에" 재설정 링크로 들어왔는지 기록합니다.
// (supabase.js 맨 위에서 import 해야 순서가 보장됩니다.)
const hash = typeof window !== 'undefined' ? window.location.hash : ''

// 재설정 링크: #access_token=...&type=recovery
export const startedAsRecovery = /[#&]type=recovery/.test(hash)

// 만료·이미 사용된 링크: #error=access_denied&error_code=otp_expired ...
export const startedWithLinkError = /error_code=|error=access_denied/.test(hash)
