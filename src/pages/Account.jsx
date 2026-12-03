import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { translateAuth } from '../lib/authMessages'

export default function Account({ user }) {
  const [cur, setCur] = useState('')
  const [next, setNext] = useState('')
  const [next2, setNext2] = useState('')
  const [msg, setMsg] = useState(null) // { ok, text }
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setMsg(null)
    if (next !== next2) return setMsg({ ok: false, text: '새 비밀번호가 서로 달라요.' })
    if (next === cur) return setMsg({ ok: false, text: '현재 비밀번호와 다른 비밀번호를 입력해 주세요.' })
    setBusy(true)
    // 현재 비밀번호를 한 번 더 확인한 뒤 변경합니다.
    const check = await supabase.auth.signInWithPassword({ email: user.email, password: cur })
    if (check.error) {
      setBusy(false)
      return setMsg({ ok: false, text: '현재 비밀번호가 맞지 않아요.' })
    }
    const { error } = await supabase.auth.updateUser({ password: next })
    setBusy(false)
    if (error) return setMsg({ ok: false, text: translateAuth(error.message) })
    setCur(''); setNext(''); setNext2('')
    setMsg({ ok: true, text: '비밀번호를 변경했어요.' })
  }

  return (
    <div>
      <h1>계정</h1>
      <form className="card" style={{ maxWidth: 420 }} onSubmit={submit}>
        <p className="muted small">로그인 이메일: <b>{user.email}</b></p>
        <h3>비밀번호 변경</h3>
        <label>
          현재 비밀번호
          <input type="password" value={cur} onChange={(e) => setCur(e.target.value)}
            required autoComplete="current-password" />
        </label>
        <label>
          새 비밀번호 (6자 이상)
          <input type="password" value={next} onChange={(e) => setNext(e.target.value)}
            required minLength={6} autoComplete="new-password" />
        </label>
        <label>
          새 비밀번호 확인
          <input type="password" value={next2} onChange={(e) => setNext2(e.target.value)}
            required minLength={6} autoComplete="new-password" />
        </label>
        {msg && <p className={msg.ok ? 'notice' : 'notice danger'}>{msg.text}</p>}
        <button className="btn primary" disabled={busy}>{busy ? '잠시만요…' : '변경하기'}</button>
        <p className="muted small" style={{ marginTop: 12 }}>
          현재 비밀번호가 기억나지 않으면 로그아웃한 뒤 로그인 화면의 "비밀번호를 잊으셨나요?"를 이용하세요.
        </p>
      </form>
    </div>
  )
}
