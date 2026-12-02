import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts'
import { supabase } from '../lib/supabase'
import { CATEGORY_COLORS } from '../lib/categories'
import { currentMonthKey, prevMonthKey, won } from '../lib/format'
import { insertSample, deleteSample } from '../lib/sample'

function Stat({ label, value, sub, tone }) {
  return (
    <div className="card stat">
      <div className="muted small">{label}</div>
      <div className="stat-value">{value}</div>
      {sub && <div className={`small ${tone || 'muted'}`}>{sub}</div>}
    </div>
  )
}

export default function Dashboard() {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function load() {
    const { data, error: e } = await supabase
      .from('receipts')
      .select('store_name, purchased_at, total, category, is_sample, receipt_items(name, amount)')
      .order('purchased_at', { ascending: false })
      .limit(2000)
    if (e) setError(e.message)
    else setRows(data)
  }

  useEffect(() => {
    load()
  }, [])

  // 모든 숫자는 저장된 영수증 데이터에서 직접 계산합니다.
  const s = useMemo(() => {
    if (!rows) return null
    const thisKey = currentMonthKey()
    const prevKey = prevMonthKey(thisKey)
    const cur = rows.filter((r) => r.purchased_at.startsWith(thisKey))
    const prev = rows.filter((r) => r.purchased_at.startsWith(prevKey))
    const sum = (a) => a.reduce((t, r) => t + Number(r.total), 0)
    const curTotal = sum(cur)
    const prevTotal = sum(prev)
    // 이번 달은 아직 진행 중이므로, 지난달의 "같은 기간(1일~오늘 날짜)"과 비교합니다.
    const today = new Date()
    const dom = today.getDate()
    const prevSame = prev.filter((r) => Number(r.purchased_at.slice(8, 10)) <= dom)
    const prevSameTotal = sum(prevSame)
    const change = prevSameTotal > 0 ? ((curTotal - prevSameTotal) / prevSameTotal) * 100 : null

    const byCat = {}
    cur.forEach((r) => {
      byCat[r.category] = (byCat[r.category] || 0) + Number(r.total)
    })
    const catData = Object.entries(byCat)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)

    const daily = []
    for (let d = 1; d <= dom; d++) {
      const key = `${thisKey}-${String(d).padStart(2, '0')}`
      daily.push({
        day: `${d}`,
        amount: cur.filter((r) => r.purchased_at === key).reduce((t, r) => t + Number(r.total), 0),
      })
    }

    const storeCount = {}
    cur.forEach((r) => {
      storeCount[r.store_name] = (storeCount[r.store_name] || 0) + 1
    })
    const topStores = Object.entries(storeCount)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)

    const itemSum = {}
    cur.forEach((r) =>
      (r.receipt_items || []).forEach((i) => {
        if (i.amount == null) return
        itemSum[i.name] = (itemSum[i.name] || 0) + Number(i.amount)
      })
    )
    const topItems = Object.entries(itemSum)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)

    return {
      curCount: cur.length,
      curTotal,
      prevTotal,
      prevCount: prev.length,
      dom,
      change,
      catData,
      daily,
      topStores,
      topItems,
      avg: cur.length ? curTotal / cur.length : null,
      topCat: catData[0],
      hasSample: rows.some((r) => r.is_sample),
    }
  }, [rows])

  async function addSample() {
    setBusy(true)
    setError('')
    try {
      await insertSample()
      await load()
    } catch (e) {
      setError(e.message)
    }
    setBusy(false)
  }

  async function removeSample() {
    setBusy(true)
    try {
      await deleteSample()
      await load()
    } catch (e) {
      setError(e.message)
    }
    setBusy(false)
  }

  if (!rows) return <div className="muted">{error || '불러오는 중…'}</div>

  if (rows.length === 0) {
    return (
      <div>
        <h1>대시보드</h1>
        <div className="card empty">
          <div className="upload-icon">📊</div>
          <p><b>아직 분석할 영수증이 없어요.</b></p>
          <p className="muted small">영수증을 올리면 소비 분석이 시작돼요. 먼저 둘러보고 싶다면 샘플 데이터로 체험할 수 있어요.</p>
          {error && <p className="notice danger">{error}</p>}
          <div className="row center">
            <Link className="btn primary" to="/upload">영수증 올리기</Link>
            <button className="btn ghost" onClick={addSample} disabled={busy}>
              {busy ? '만드는 중…' : '샘플 데이터로 체험하기'}
            </button>
          </div>
        </div>
      </div>
    )
  }

  const changeText =
    s.change == null
      ? '지난달 같은 기간 기록이 없어 비교할 수 없어요'
      : `지난달 같은 기간(1~${s.dom}일) 대비 ${s.change >= 0 ? '+' : ''}${s.change.toFixed(1)}%`
  const changeTone = s.change == null ? 'muted' : s.change > 0 ? 'danger-text' : 'ok-text'

  return (
    <div>
      <h1>대시보드</h1>
      {error && <p className="notice danger">{error}</p>}
      {s.hasSample && (
        <div className="notice">
          🧪 체험용 <b>샘플 데이터</b>가 포함돼 있어요.
          <button className="btn ghost small" style={{ marginLeft: 8 }} onClick={removeSample} disabled={busy}>
            샘플 삭제
          </button>
        </div>
      )}

      <div className="stats">
        <Stat label="이번 달 총지출" value={won(s.curTotal)} sub={changeText} tone={changeTone} />
        <Stat label="이번 달 결제 횟수" value={`${s.curCount}회`} sub={s.prevCount ? `지난달 ${s.prevCount}회` : null} />
        <Stat label="평균 결제 금액" value={s.avg == null ? '-' : won(s.avg)} />
        <Stat
          label="가장 많이 쓴 카테고리"
          value={s.topCat ? s.topCat.name : '-'}
          sub={s.topCat ? won(s.topCat.value) : null}
        />
      </div>

      {s.curCount === 0 ? (
        <div className="card empty">
          <p className="muted">이번 달에 저장된 영수증이 아직 없어요.</p>
          <Link className="btn primary" to="/upload">영수증 올리기</Link>
        </div>
      ) : (
        <>
          <div className="two-col">
            <div className="card">
              <h3>카테고리별 지출 비중</h3>
              <ResponsiveContainer width="100%" height={240}>
                <PieChart>
                  <Pie data={s.catData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={2}>
                    {s.catData.map((d) => (
                      <Cell key={d.name} fill={CATEGORY_COLORS[d.name] || '#9aa0b8'} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v) => won(v)} />
                </PieChart>
              </ResponsiveContainer>
              <div className="legend">
                {s.catData.map((d) => (
                  <span key={d.name}>
                    <i style={{ background: CATEGORY_COLORS[d.name] || '#9aa0b8' }} />
                    {d.name} {Math.round((d.value / s.curTotal) * 100)}%
                  </span>
                ))}
              </div>
            </div>

            <div className="card">
              <h3>일별 지출 추이 (이번 달)</h3>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={s.daily}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ebe8f7" />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
                  <YAxis tick={{ fontSize: 11 }} width={48} tickFormatter={(v) => (v >= 10000 ? `${Math.round(v / 10000)}만` : v)} />
                  <Tooltip formatter={(v) => won(v)} labelFormatter={(l) => `${l}일`} />
                  <Bar dataKey="amount" fill="#6d4aff" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="two-col">
            <div className="card">
              <h3>품목별 지출 TOP 5</h3>
              {s.topItems.length === 0 ? (
                <p className="muted small">품목 정보가 있는 영수증이 아직 없어요.</p>
              ) : (
                <ol className="rank">
                  {s.topItems.map(([name, amt]) => (
                    <li key={name}><span>{name}</span><b>{won(amt)}</b></li>
                  ))}
                </ol>
              )}
            </div>
            <div className="card">
              <h3>자주 방문한 매장</h3>
              <ol className="rank">
                {s.topStores.map(([name, n]) => (
                  <li key={name}><span>{name}</span><b>{n}회</b></li>
                ))}
              </ol>
            </div>
          </div>
        </>
      )}

      <div className="card cta">
        <div>
          <b>내 소비에 대해 AI에게 물어보세요</b>
          <div className="muted small">저장된 영수증 데이터만 근거로 답해요.</div>
        </div>
        <Link className="btn primary" to="/coach">AI 코치 열기</Link>
      </div>
    </div>
  )
}
