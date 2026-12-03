import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { won } from '../lib/format'

export default function ArchiveSummary() {
  const [rows, setRows] = useState([])

  useEffect(() => {
    let alive = true
    supabase
      .from('monthly_summaries')
      .select('month, receipt_count, total, by_category')
      .order('month', { ascending: false })
      .limit(24)
      .then(({ data, error }) => {
        if (alive && !error && data) setRows(data)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  if (rows.length === 0) return null // 테이블이 아직 없거나 요약이 없으면 아무것도 그리지 않음
  return (
    <div className="card zone">
      <h3>월별 요약 보관함</h3>
      <p className="muted small">보관 기간이 지나 상세 내역과 사진은 삭제됐고, 월 요약만 남아 있어요.</p>
      <table className="items">
        <thead>
          <tr><th>월</th><th>건수</th><th>총지출</th><th>최다 카테고리</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.month}>
              <td>{r.month.slice(0, 4)}년 {Number(r.month.slice(5))}월</td>
              <td>{r.receipt_count}건</td>
              <td>{won(r.total)}</td>
              <td>{r.by_category?.[0]?.name ?? '-'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
