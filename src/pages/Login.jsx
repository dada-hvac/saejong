import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { translateAuth } from '../lib/authMessages'
import { startedWithLinkError } from '../lib/recovery'

export default function Login() {
  const [mode, setMode] = useState('signin') // signin | signup | forgot
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [msg, setMsg] = useState(
    startedWithLinkError ? '재설정 링크가 만료됐거나 이미 사용됐어요. 비밀번호 찾기를 다시 요청해 주세요.' : ''
  )
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setMsg('')

    if (mode === 'forgot') {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin + window.location.pathname,
      })
      setBusy(false)
      if (error) return setMsg(translateAuth(error.message))
      // 가입 여부를 알려 주지 않는 문구(계정 존재 여부 노출 방지)
      return setMsg('가입된 계정이라면 재설정 메일을 보냈어요. 메일의 링크를 눌러 새 비밀번호를 설정해 주세요.')
    }

    const { data, error } =
      mode === 'signin'
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password })
    setBusy(false)
    if (error) {
      setMsg(translateAuth(error.message))
      return
    }
    if (mode === 'signup' && !data.session) {
      setMsg('확인 메일을 보냈어요. 메일의 링크를 누른 뒤 로그인해 주세요.')
    }
  }

  const title = mode === 'signin' ? '로그인' : mode === 'signup' ? '회원가입' : '비밀번호 찾기'
  const submitLabel = mode === 'signin' ? '로그인' : mode === 'signup' ? '가입하기' : '재설정 메일 보내기'

  return (
    <div className="center-screen">
      <div className="login-wrap">
        <div className="brand big">
          <span className="logo">영</span>
          <span>영수증AI</span>
        </div>
        <p className="slogan">영수증 한 장으로 시작하는 똑똑한 소비 관리</p>

        <form className="card" onSubmit={submit}>
          <h2>{title}</h2>
          <label>
            이메일
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </label>
          {mode !== 'forgot' && (
            <label>
              비밀번호 (6자 이상)
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              />
            </label>
          )}
          {msg && <p className="notice">{msg}</p>}
          <button className="btn primary block" disabled={busy}>
            {busy ? '잠시만요…' : submitLabel}
          </button>

          {mode === 'signin' && (
            <button
              type="button"
              className="btn ghost block"
              onClick={() => { setMode('forgot'); setMsg('') }}
            >
              비밀번호를 잊으셨나요?
            </button>
          )}
          <button
            type="button"
            className="btn ghost block"
            onClick={() => {
              setMode(mode === 'signup' ? 'signin' : mode === 'forgot' ? 'signin' : 'signup')
              setMsg('')
            }}
          >
            {mode === 'signin' ? '처음이세요? 회원가입' : mode === 'signup' ? '이미 계정이 있어요' : '로그인으로 돌아가기'}
          </button>
        </form>

        <p className="muted small privacy">
          🔒 내 데이터는 본인만 볼 수 있어요. 영수증 사진은 글자 인식을 위해 Google Gemini API로
          전송되니, 카드번호·전화번호 등은 가려서 올려 주세요.
        </p>
      </div>
    </div>
  )
}
