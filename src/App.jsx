import { useEffect, useState } from 'react'
import { HashRouter, Routes, Route, Navigate, NavLink } from 'react-router-dom'
import { supabase, configured } from './lib/supabase'
import { startedAsRecovery } from './lib/recovery'
import Login from './pages/Login.jsx'
import ResetPassword from './pages/ResetPassword.jsx'
import Account from './pages/Account.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Upload from './pages/Upload.jsx'
import List from './pages/List.jsx'
import Coach from './pages/Coach.jsx'
import RetentionNotice from './components/RetentionNotice.jsx' // ① 적용 시

function SetupNotice() {
  return (
    <div className="center-screen">
      <div className="card" style={{ maxWidth: 520 }}>
        <h2>설정이 아직 끝나지 않았어요</h2>
        <p className="muted">
          Supabase 주소와 공개용 키가 빌드에 들어가지 않았습니다. GitHub 저장소의
          Settings → Secrets and variables → Actions → <b>Variables</b> 에
          <code> VITE_SUPABASE_URL </code>과<code> VITE_SUPABASE_ANON_KEY </code>를 등록한 뒤,
          Actions 탭에서 배포를 다시 실행해 주세요. 자세한 순서는 README.md를 보세요.
        </p>
      </div>
    </div>
  )
}

function Layout({ user, children }) {
  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <span className="logo">영</span>
          <span>영수증AI</span>
        </div>
        <nav className="nav">
          <NavLink to="/" end>대시보드</NavLink>
          <NavLink to="/upload">영수증 올리기</NavLink>
          <NavLink to="/list">지출 내역</NavLink>
          <NavLink to="/coach">AI 코치</NavLink>
        </nav>
        <div className="user">
          <span className="muted small">{user.email}</span>
          <NavLink className="btn ghost small" to="/account">계정</NavLink>
          <button className="btn ghost small" onClick={() => supabase.auth.signOut()}>
            로그아웃
          </button>
        </div>
      </header>
      <main className="content">
        <RetentionNotice />
        {children}
      </main>
    </div>
  )
}

export default function App() {
  const [session, setSession] = useState(undefined)
  const [recovery, setRecovery] = useState(startedAsRecovery)

  useEffect(() => {
    if (!supabase) return undefined
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      else if (event === 'SIGNED_OUT' || (event === 'INITIAL_SESSION' && !s)) setRecovery(false)
      setSession(s)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  if (!configured) return <SetupNotice />
  if (session === undefined) return <div className="center-screen muted">불러오는 중…</div>
  if (!session) return <Login />
  if (recovery) return <ResetPassword onDone={() => setRecovery(false)} />

  const user = session.user
  return (
    <HashRouter>
      <Layout user={user}>
        <Routes>
          <Route path="/" element={<Dashboard user={user} />} />
          <Route path="/upload" element={<Upload user={user} />} />
          <Route path="/list" element={<List user={user} />} />
          <Route path="/coach" element={<Coach />} />
          <Route path="/account" element={<Account user={user} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </HashRouter>
  )
}
