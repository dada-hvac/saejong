import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { CATEGORIES } from '../lib/categories'
import { won } from '../lib/format'
import { deleteSample } from '../lib/sample'
import ArchiveSummary from '../components/ArchiveSummary.jsx'

export default function List() {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('전체')
  const [openId, setOpenId] = useState(null)
  const [imgUrls, setImgUrls] = useState({})
  const [editing, setEditing] = useState(null)
  const [archiveVer, setArchiveVer] = useState(0)

  async function load() {
    const { data, error: e } = await supabase
      .from('receipts')
      .select('*, receipt_items(*)')
      .order('purchased_at', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(2000)
    if (e) setError(e.message)
    else setRows(data)
  }

  useEffect(() => {
    load()
  }, [])

  const filtered = useMemo(() => {
    if (!rows) return []
    const text = q.trim().toLowerCase()
    const digits = q.replace(/[,원\s]/g, '')
    return rows.filter((r) => {
      if (cat !== '전체' && r.category !== cat) return false
      if (!text) return true
      return (
        r.store_name.toLowerCase().includes(text) ||
        r.receipt_items?.some((i) => i.name.toLowerCase().includes(text)) ||
        (digits && String(r.total).includes(digits))
      )
    })
  }, [rows, q, cat])

  async function toggle(r) {
    if (openId === r.id) return setOpenId(null)
    setOpenId(r.id)
    if (r.image_path && !imgUrls[r.id]) {
      const { data } = await supabase.storage.from('receipts').createSignedUrl(r.image_path, 3600)
      if (data?.signedUrl) setImgUrls((m) => ({ ...m, [r.id]: data.signedUrl }))
    }
  }

  async function remove(r) {
    if (!window.confirm(`'${r.store_name}' 기록을 삭제할까요?`)) return
    if (r.image_path) await supabase.storage.from('receipts').remove([r.image_path])
    const { error: e } = await supabase.from('receipts').delete().eq('id', r.id)
    if (e) setError(e.message)
    else load()
  }

  async function saveEdit() {
    const { error: e } = await supabase
      .from('receipts')
      .update({
        store_name: editing.store_name.trim(),
        purchased_at: editing.purchased_at,
        total: Math.round(Number(editing.total)),
        category: editing.category,
      })
      .eq('id', editing.id)
    if (e) {
      setError(e.code === '23505' ? '같은 상호·날짜·금액의 영수증이 이미 있어요.' : e.message)
    } else {
      setEditing(null)
      setError('')
      load()
    }
  }

  async function removeSamples() {
    if (!window.confirm('샘플 데이터를 모두 삭제할까요? (직접 올린 영수증은 그대로 남아요)')) return
    try {
      await deleteSample()
      load()
    } catch (e) {
      setError(e.message)
    }
  }

  async function removeAll() {
    if (!window.confirm('내 영수증 기록과 이미지를 모두 삭제합니다. 되돌릴 수 없어요. 계속할까요?')) return
    const paths = (rows ?? []).map((r) => r.image_path).filter(Boolean)
    if (paths.length) await supabase.storage.from('receipts').remove(paths)
    const { error: e } = await supabase.from('receipts').delete().not('id', 'is', null)
    if (e) return setError(e.message)
    await supabase.from('monthly_summaries').delete().not('month', 'is', null) // 요약도 삭제 (오류는 무시)
    setArchiveVer((v) => v + 1)
    load()
  }

  if (!rows) return <div className="muted">{error || '불러오는 중…'}</div>

  const hasSample = rows.some((r) => r.is_sample)

  return (
    <div>
      <h1>지출 내역</h1>
      {error && <p className="notice danger">{error}</p>}

      <div className="filters">
        <input
          placeholder="상호명, 품목, 금액으로 검색"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select value={cat} onChange={(e) => setCat(e.target.value)}>
          <option>전체</option>
          {CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>

      {rows.length === 0 ? (
        <div className="card empty">
          <p>아직 저장된 영수증이 없어요.</p>
          <Link className="btn primary" to="/upload">첫 영수증 올리기</Link>
        </div>
      ) : (
        <div className="list">
          {filtered.length === 0 && <p className="muted">조건에 맞는 내역이 없어요.</p>}
          {filtered.map((r) => (
            <div className="card receipt" key={r.id}>
              <div className="receipt-head" onClick={() => toggle(r)}>
                <div>
                  <div className="store">
                    {r.store_name} {r.is_sample && <span className="badge sample">샘플</span>}
                  </div>
                  <div className="muted small">
                    {r.purchased_at} · <span className="badge">{r.category}</span>
                  </div>
                </div>
                <div className="amount">{won(r.total)}</div>
              </div>

              {openId === r.id && (
                <div className="receipt-body">
                  {r.receipt_items?.length > 0 ? (
                    <table className="items">
                      <thead>
                        <tr><th>품목</th><th>수량</th><th>금액</th></tr>
                      </thead>
                      <tbody>
                        {r.receipt_items.map((i) => (
                          <tr key={i.id}>
                            <td>{i.name}</td>
                            <td>{i.quantity}</td>
                            <td>{won(i.amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <p className="muted small">저장된 품목이 없어요.</p>
                  )}
                  {r.image_path && (
                    imgUrls[r.id] ? (
                      <img className="receipt-img" src={imgUrls[r.id]} alt="영수증 원본" />
                    ) : (
                      <p className="muted small">원본 이미지를 불러오는 중…</p>
                    )
                  )}
                  <div className="row">
                    <button className="btn ghost small" onClick={() => setEditing({ ...r })}>수정</button>
                    <button className="btn ghost small danger-text" onClick={() => remove(r)}>삭제</button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <ArchiveSummary key={archiveVer} />
      <div className="card zone">
        <h3>데이터 관리</h3>
        <div className="row">
          {hasSample && (
            <button className="btn ghost small" onClick={removeSamples}>샘플 데이터 삭제</button>
          )}
          <button className="btn ghost small danger-text" onClick={removeAll}>내 데이터 전체 삭제</button>
        </div>
      </div>

      {editing && (
        <div className="modal-bg" onClick={() => setEditing(null)}>
          <div className="modal card" onClick={(e) => e.stopPropagation()}>
            <h3>기록 수정</h3>
            <label>
              상호명
              <input value={editing.store_name} onChange={(e) => setEditing({ ...editing, store_name: e.target.value })} />
            </label>
            <label>
              결제 날짜
              <input type="date" value={editing.purchased_at} onChange={(e) => setEditing({ ...editing, purchased_at: e.target.value })} />
            </label>
            <label>
              총 결제금액
              <input type="number" value={editing.total} onChange={(e) => setEditing({ ...editing, total: e.target.value })} />
            </label>
            <label>
              카테고리
              <select value={editing.category} onChange={(e) => setEditing({ ...editing, category: e.target.value })}>
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <div className="row">
              <button className="btn primary" onClick={saveEdit}>저장</button>
              <button className="btn ghost" onClick={() => setEditing(null)}>취소</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
