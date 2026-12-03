import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { translateAuth } from '../lib/authMessages'

export default function ResetPassword({ onDone }) {
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setMsg('')
    if (pw !== pw2) return setMsg('비밀번호가 서로 달라요. 다시 확인해 주세요.')
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password: pw })
    setBusy(false)
    if (error) return setMsg(translateAuth(error.message))
    // 주소창에 남은 해시를 정리하고 앱으로 돌아갑니다.
    window.history.replaceState(null, '', window.location.pathname + window.location.search)
    onDone()
  }

  return (
    <div className="center-screen">
      <div className="login-wrap">
        <div className="brand big">
          <span className="logo">영</span>
          <span>영수증AI</span>
        </div>
        <p className="slogan">새 비밀번호를 설정해 주세요</p>
        <form className="card" onSubmit={submit}>
          <h2>비밀번호 재설정</h2>
          <label>
            새 비밀번호 (6자 이상)
            <input type="password" value={pw} onChange={(e) => setPw(e.target.value)}
              required minLength={6} autoComplete="new-password" />
          </label>
          <label>
            새 비밀번호 확인
            <input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)}
              required minLength={6} autoComplete="new-password" />
          </label>
          {msg && <p className="notice danger">{msg}</p>}
          <button className="btn primary block" disabled={busy}>
            {busy ? '잠시만요…' : '비밀번호 변경'}
          </button>
        </form>
      </div>
    </div>
  )
}
