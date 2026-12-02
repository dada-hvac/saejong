import { useState } from 'react'
import { supabase } from '../lib/supabase'

function translate(message) {
  const m = message || ''
  if (m.includes('Invalid login credentials')) return '이메일 또는 비밀번호가 맞지 않아요.'
  if (m.includes('already registered')) return '이미 가입된 이메일이에요. 로그인해 주세요.'
  if (m.includes('at least 6')) return '비밀번호는 6자 이상이어야 해요.'
  if (m.includes('valid email') || m.includes('invalid format')) return '이메일 형식이 올바르지 않아요.'
  if (m.includes('rate limit')) return '요청이 너무 많아요. 잠시 후 다시 시도해 주세요.'
  return m
}

export default function Login() {
  const [mode, setMode] = useState('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setMsg('')
    const { data, error } =
      mode === 'signin'
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password })
    setBusy(false)
    if (error) {
      setMsg(translate(error.message))
      return
    }
    if (mode === 'signup' && !data.session) {
      setMsg('확인 메일을 보냈어요. 메일의 링크를 누른 뒤 로그인해 주세요.')
    }
  }

  return (
    <div className="center-screen">
      <div className="login-wrap">
        <div className="brand big">
          <span className="logo">영</span>
          <span>영수증AI</span>
        </div>
        <p className="slogan">영수증 한 장으로 시작하는 똑똑한 소비 관리</p>

        <form className="card" onSubmit={submit}>
          <h2>{mode === 'signin' ? '로그인' : '회원가입'}</h2>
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
          {msg && <p className="notice">{msg}</p>}
          <button className="btn primary block" disabled={busy}>
            {busy ? '잠시만요…' : mode === 'signin' ? '로그인' : '가입하기'}
          </button>
          <button
            type="button"
            className="btn ghost block"
            onClick={() => {
              setMode(mode === 'signin' ? 'signup' : 'signin')
              setMsg('')
            }}
          >
            {mode === 'signin' ? '처음이세요? 회원가입' : '이미 계정이 있어요'}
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
