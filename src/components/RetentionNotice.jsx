import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { nextDeletion } from '../lib/retention'

// 곧 삭제될 달에 (샘플이 아닌) 영수증이 있을 때만 보입니다. 오류가 나도 화면을 막지 않습니다.
export default function RetentionNotice() {
  const [info, setInfo] = useState(null)

  useEffect(() => {
    let alive = true
    const d = nextDeletion()
    supabase
      .from('receipts')
      .select('id', { count: 'exact', head: true })
      .eq('is_sample', false)
      .gte('purchased_at', d.monthStart)
      .lt('purchased_at', d.nextMonthStart)
      .then(({ count, error }) => {
        if (alive && !error && count > 0) setInfo({ month: d.month, count, deleteOn: d.deleteOn })
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  if (!info) return null
  return (
    <div className="notice warn">
      🗓️ <b>{Number(info.month.slice(5))}월</b> 영수증 {info.count}건의 상세 내역과 사진이{' '}
      <b>{info.deleteOn}</b>에 자동 삭제되고, <b>월 요약만</b> 남아요. 보관이 필요한 내용은 미리 확인해 두세요.{' '}
      <Link to="/list">지출 내역 보기</Link>
    </div>
  )
}
