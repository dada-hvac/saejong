import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { CATEGORIES } from '../lib/categories'
import { prepareImage } from '../lib/image'
import { errorMessage, won } from '../lib/format'
import { keepFromDate, RETENTION_MONTHS } from '../lib/retention'

const toNum = (v) => (v === '' || v == null || Number.isNaN(Number(v)) ? null : Math.round(Number(v)))

export default function Upload({ user }) {
  const navigate = useNavigate()
  const inputRef = useRef(null)
  const [stage, setStage] = useState('pick') // pick | analyzing | review | saving
  const [error, setError] = useState('')
  const [img, setImg] = useState(null)
  const [form, setForm] = useState(null)
  const [warnings, setWarnings] = useState([])
  const [confirmed, setConfirmed] = useState(false)

  const uncertain = (key) => form?.uncertain?.includes(key)

  async function onFile(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError('')
    setStage('analyzing')
    try {
      const prepared = await prepareImage(file)
      setImg(prepared)
      const { data, error: fnError } = await supabase.functions.invoke('analyze-receipt', {
        body: { image_base64: prepared.base64, mime_type: 'image/jpeg' },
      })
      if (fnError) throw new Error(await errorMessage(fnError))
      const r = data.receipt
      setForm({
        store_name: r.store_name ?? '',
        purchased_at: r.purchased_at ?? '',
        purchased_time: r.purchased_time ?? '',
        subtotal: r.subtotal ?? '',
        vat: r.vat ?? '',
        discount: r.discount ?? '',
        total: r.total ?? '',
        category: r.category ?? '기타',
        uncertain: r.uncertain_fields ?? [],
        items: (r.items ?? []).map((i) => ({
          name: i.name ?? '',
          quantity: i.quantity ?? 1,
          unit_price: i.unit_price ?? '',
          amount: i.amount ?? '',
          category: i.category ?? r.category ?? '기타',
        })),
      })
      setWarnings(data.warnings ?? [])
      setConfirmed(false)
      setStage('review')
    } catch (err) {
      setError(err.message)
      setStage('pick')
    }
  }

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }))
  const setItem = (idx, key, value) =>
    setForm((f) => ({ ...f, items: f.items.map((it, i) => (i === idx ? { ...it, [key]: value } : it)) }))
  const removeItem = (idx) => setForm((f) => ({ ...f, items: f.items.filter((_, i) => i !== idx) }))
  const addItem = () =>
    setForm((f) => ({
      ...f,
      items: [...f.items, { name: '', quantity: 1, unit_price: '', amount: '', category: f.category }],
    }))

  async function save() {
    setError('')
    if (!form.store_name.trim()) return setError('상호명을 입력해 주세요.')
    if (!form.purchased_at) return setError('결제 날짜를 입력해 주세요.')
    const total = toNum(form.total)
    if (total == null || total < 0) return setError('총 결제금액을 입력해 주세요.')
    if (!confirmed) return setError('내용을 확인했다는 체크를 해 주세요.')
    // 보관 기간이 지난 날짜의 영수증은 곧 상세가 삭제되고 요약에만 반영된다는 점을 알립니다.
    if (form.purchased_at < keepFromDate()) {
      const ok = window.confirm(
        `보관 기간(최근 ${RETENTION_MONTHS + 1}개월)이 지난 날짜의 영수증이에요.\n` +
          '저장해도 다음 정리 때 월 요약에만 반영되고, 상세 내역과 사진은 삭제돼요. 그래도 저장할까요?'
      )
      if (!ok) return
    }

    setStage('saving')
    const path = `${user.id}/${crypto.randomUUID()}.jpg`
    try {
      const up = await supabase.storage.from('receipts').upload(path, img.blob, { contentType: 'image/jpeg' })
      if (up.error) throw up.error

      const { data: rec, error: e1 } = await supabase
        .from('receipts')
        .insert({
          store_name: form.store_name.trim(),
          purchased_at: form.purchased_at,
          purchased_time: form.purchased_time || null,
          subtotal: toNum(form.subtotal),
          vat: toNum(form.vat),
          discount: toNum(form.discount),
          total,
          category: form.category,
          image_path: path,
          needs_review: false,
          uncertain_fields: form.uncertain,
          is_sample: false,
        })
        .select('id')
        .single()
      if (e1) {
        await supabase.storage.from('receipts').remove([path])
        if (e1.code === '23505') throw new Error('이미 등록된 영수증이에요. (같은 상호·날짜·금액)')
        throw e1
      }

      const items = form.items
        .filter((i) => i.name.trim())
        .map((i) => ({
          receipt_id: rec.id,
          name: i.name.trim(),
          quantity: Number(i.quantity) || 1,
          unit_price: toNum(i.unit_price),
          amount: toNum(i.amount),
          category: i.category,
        }))
      if (items.length) {
        const { error: e2 } = await supabase.from('receipt_items').insert(items)
        if (e2) throw e2
      }
      navigate('/list')
    } catch (err) {
      setError(err.message || '저장 중 오류가 발생했어요.')
      setStage('review')
    }
  }

  function reset() {
    setStage('pick')
    setForm(null)
    setImg(null)
    setError('')
    setWarnings([])
  }

  if (stage === 'pick' || stage === 'analyzing') {
    return (
      <div>
        <h1>영수증 올리기</h1>
        <div className="card upload-box">
          {stage === 'analyzing' ? (
            <div className="analyzing">
              <div className="spinner" />
              <p>AI가 영수증을 읽고 있어요…</p>
              <p className="muted small">보통 5~15초 걸려요.</p>
            </div>
          ) : (
            <>
              <div className="upload-icon">🧾</div>
              <p>
                <b>영수증 사진</b>을 선택하거나 촬영하세요
              </p>
              <p className="muted small">
                글자가 선명하고 영수증 전체가 보이게 찍으면 정확도가 높아져요. (JPG·PNG·WebP)
              </p>
              <button className="btn primary" onClick={() => inputRef.current?.click()}>
                사진 선택
              </button>
              <input
                ref={inputRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={onFile}
              />
            </>
          )}
        </div>
        {error && <p className="notice danger">{error}</p>}
        <p className="muted small">
          🔒 사진은 AI 글자 인식을 위해 Google Gemini API로 전송돼요. 카드번호·전화번호 등 개인정보는
          가리고 올려 주세요.
        </p>
        <p className="muted small">
          🗓️ 영수증 상세 내역과 사진은 최근 {RETENTION_MONTHS + 1}개월만 보관해요. 이후에는 월 요약만 남기고
          자동 삭제되며, 삭제 전에 미리 안내해 드려요.
        </p>
      </div>
    )
  }

  return (
    <div>
      <h1>인식 결과 확인</h1>
      <p className="muted">AI가 읽은 내용이에요. 노란색 항목은 확신이 낮으니 꼭 확인하고 필요하면 고쳐 주세요.</p>

      {warnings.length > 0 && (
        <div className="notice warn">
          {warnings.map((w, i) => (
            <div key={i}>⚠️ {w}</div>
          ))}
        </div>
      )}

      <div className="review-grid">
        <div className="card">
          <img className="receipt-img" src={img.previewUrl} alt="업로드한 영수증" />
        </div>

        <div className="card">
          <div className="form-grid">
            <label className={uncertain('store_name') ? 'uncertain' : ''}>
              상호명 {uncertain('store_name') && <em>확인 필요</em>}
              <input value={form.store_name} onChange={(e) => set('store_name', e.target.value)} />
            </label>
            <label className={uncertain('purchased_at') ? 'uncertain' : ''}>
              결제 날짜 {uncertain('purchased_at') && <em>확인 필요</em>}
              <input type="date" value={form.purchased_at} onChange={(e) => set('purchased_at', e.target.value)} />
            </label>
            <label>
              결제 시간 (선택)
              <input value={form.purchased_time} placeholder="예: 12:34" onChange={(e) => set('purchased_time', e.target.value)} />
            </label>
            <label className={uncertain('category') ? 'uncertain' : ''}>
              카테고리 {uncertain('category') && <em>확인 필요</em>}
              <select value={form.category} onChange={(e) => set('category', e.target.value)}>
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              공급가액 (선택)
              <input type="number" value={form.subtotal} onChange={(e) => set('subtotal', e.target.value)} />
            </label>
            <label>
              부가세 (선택)
              <input type="number" value={form.vat} onChange={(e) => set('vat', e.target.value)} />
            </label>
            <label>
              할인 (선택)
              <input type="number" value={form.discount} onChange={(e) => set('discount', e.target.value)} />
            </label>
            <label className={uncertain('total') ? 'uncertain' : ''}>
              총 결제금액 {uncertain('total') && <em>확인 필요</em>}
              <input type="number" value={form.total} onChange={(e) => set('total', e.target.value)} />
            </label>
          </div>

          <h3 className={uncertain('items') ? 'uncertain-title' : ''}>
            구매 품목 {uncertain('items') && <em className="tag">확인 필요</em>}
          </h3>
          {form.items.length === 0 && <p className="muted small">인식된 품목이 없어요. 필요하면 직접 추가하세요.</p>}
          <div className="items-edit">
            {form.items.map((it, idx) => (
              <div className="item-row" key={idx}>
                <input className="grow" placeholder="품목명" value={it.name} onChange={(e) => setItem(idx, 'name', e.target.value)} />
                <input className="qty" type="number" min="1" value={it.quantity} onChange={(e) => setItem(idx, 'quantity', e.target.value)} />
                <input className="amt" type="number" placeholder="금액" value={it.amount} onChange={(e) => setItem(idx, 'amount', e.target.value)} />
                <button className="btn ghost small" onClick={() => removeItem(idx)} aria-label="품목 삭제">✕</button>
              </div>
            ))}
          </div>
          <button className="btn ghost small" onClick={addItem}>+ 품목 추가</button>

          <p className="muted small" style={{ marginTop: 12 }}>
            총 결제금액: <b>{won(toNum(form.total))}</b>
          </p>

          <label className="check">
            <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
            내용을 확인했어요
          </label>

          {error && <p className="notice danger">{error}</p>}
          <div className="row">
            <button className="btn primary" onClick={save} disabled={stage === 'saving'}>
              {stage === 'saving' ? '저장 중…' : '저장하기'}
            </button>
            <button className="btn ghost" onClick={reset} disabled={stage === 'saving'}>
              다시 올리기
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
