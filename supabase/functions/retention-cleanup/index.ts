// Supabase Edge Function: retention-cleanup
// 보관 기간이 지난 영수증을 월 요약으로 남기고, 상세 내역·원본 이미지를 삭제합니다.
// 호출: GitHub Actions(매일) → 비밀 헤더(x-cron-secret) 로 보호. 사용자 브라우저에서는 호출하지 않습니다.
import { createClient } from 'npm:@supabase/supabase-js@2'

const RETENTION_MONTHS = 3 // src/lib/retention.js 와 동일하게 (최소 2)
const MAX_USERS_PER_RUN = 50
const CHUNK = 100

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

type Item = { name: string; total_won: number; count: number }
type Row = {
  id: string
  store_name: string
  purchased_at: string
  total: number
  category: string
  image_path: string | null
  is_sample: boolean
  receipt_items: { name: string; amount: number | null }[] | null
}

const sorted = (m: Map<string, Item>) => [...m.values()].sort((a, b) => b.total_won - a.total_won)
function addTo(m: Map<string, Item>, name: string, won: number) {
  const cur = m.get(name) ?? { name, total_won: 0, count: 0 }
  cur.total_won += won
  cur.count += 1
  m.set(name, cur)
}

function aggregate(rows: Row[]) {
  const cats = new Map<string, Item>()
  const stores = new Map<string, Item>()
  const items = new Map<string, Item>()
  let total = 0
  for (const r of rows) {
    const t = Number(r.total)
    total += t
    addTo(cats, r.category, t)
    addTo(stores, r.store_name, t)
    for (const it of r.receipt_items ?? []) if (it.amount != null) addTo(items, it.name, Number(it.amount))
  }
  return { receipt_count: rows.length, total, by_category: sorted(cats), top_stores: sorted(stores), top_items: sorted(items) }
}

function mergeList(a: Item[] = [], b: Item[] = [], limit?: number) {
  const m = new Map<string, Item>()
  for (const x of [...a, ...b]) {
    const cur = m.get(x.name) ?? { name: x.name, total_won: 0, count: 0 }
    cur.total_won += x.total_won
    cur.count += x.count
    m.set(x.name, cur)
  }
  const list = sorted(m)
  return limit ? list.slice(0, limit) : list
}

function combine(prev: any | null, cur: ReturnType<typeof aggregate>) {
  return {
    receipt_count: (prev?.receipt_count ?? 0) + cur.receipt_count,
    total: Number(prev?.total ?? 0) + cur.total,
    by_category: mergeList(prev?.by_category, cur.by_category),
    top_stores: mergeList(prev?.top_stores, cur.top_stores, 10),
    top_items: mergeList(prev?.top_items, cur.top_items, 10),
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405)

  const secret = Deno.env.get('CRON_SECRET')
  if (!secret || req.headers.get('x-cron-secret') !== secret) return json({ error: 'unauthorized' }, 401)

  const body = await req.json().catch(() => ({}))
  const dryRun = body?.dry_run === true // true 면 아무것도 지우지 않고 대상만 계산
  const onlyUser = typeof body?.only_user_id === 'string' ? body.only_user_id : null // 테스트용

  // service_role 키는 Supabase가 Edge Function에 자동 주입합니다. (GitHub·브라우저에는 절대 넣지 않음)
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  })

  // 한국시간 기준: 이번 달 1일에서 RETENTION_MONTHS 개월 전 1일 → 이보다 이전 날짜가 정리 대상
  const kst = new Date(Date.now() + 9 * 3600 * 1000)
  const cutoff = new Date(Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth() - RETENTION_MONTHS, 1))
    .toISOString()
    .slice(0, 10)

  let q = admin.from('receipts').select('user_id').lt('purchased_at', cutoff).limit(1000)
  if (onlyUser) q = q.eq('user_id', onlyUser)
  const { data: owners, error: e0 } = await q
  if (e0) return json({ error: e0.message }, 500)
  const userIds = [...new Set((owners ?? []).map((r: any) => r.user_id as string))].slice(0, MAX_USERS_PER_RUN)

  const report = {
    dry_run: dryRun,
    cutoff,
    users: userIds.length,
    months: [] as { month: string; receipts: number; images: number }[],
    receipts_removed: 0,
    images_removed: 0,
    failed: [] as string[],
  }

  for (const uid of userIds) {
    const { data: rows, error } = await admin
      .from('receipts')
      .select('id, store_name, purchased_at, total, category, image_path, is_sample, receipt_items(name, amount)')
      .eq('user_id', uid)
      .lt('purchased_at', cutoff)
      .limit(1000)
    if (error || !rows) {
      report.failed.push('select')
      continue
    }

    const byMonth = new Map<string, Row[]>()
    for (const r of rows as Row[]) {
      const k = r.purchased_at.slice(0, 7)
      byMonth.set(k, [...(byMonth.get(k) ?? []), r])
    }

    for (const [month, list] of byMonth) {
      const real = list.filter((r) => !r.is_sample)
      const paths = list.map((r) => r.image_path).filter(Boolean) as string[]

      if (!dryRun) {
        // ① 요약 저장 (이미 있으면 합산)
        if (real.length) {
          const { data: prev } = await admin
            .from('monthly_summaries')
            .select('receipt_count, total, by_category, top_stores, top_items')
            .eq('user_id', uid)
            .eq('month', month)
            .maybeSingle()
          const merged = combine(prev, aggregate(real))
          const { error: eu } = await admin
            .from('monthly_summaries')
            .upsert(
              { user_id: uid, month, ...merged, summarized_at: new Date().toISOString() },
              { onConflict: 'user_id,month' },
            )
          if (eu) {
            report.failed.push(`${month}:summary`)
            continue // 요약이 안 저장됐으면 원본을 지우지 않음
          }
        }
        // ② 이미지 삭제 (Storage API)
        let imagesFailed = false
        for (let i = 0; i < paths.length; i += CHUNK) {
          const { error: er } = await admin.storage.from('receipts').remove(paths.slice(i, i + CHUNK))
          if (er) imagesFailed = true
        }
        if (imagesFailed) {
          report.failed.push(`${month}:images`)
          continue
        }
        // ③ 영수증 행 삭제 (receipt_items 는 cascade)
        const ids = list.map((r) => r.id)
        let rowsFailed = false
        for (let i = 0; i < ids.length; i += CHUNK) {
          const { error: ed } = await admin.from('receipts').delete().in('id', ids.slice(i, i + CHUNK))
          if (ed) rowsFailed = true
        }
        if (rowsFailed) {
          report.failed.push(`${month}:delete`)
          continue
        }
      }

      report.months.push({ month, receipts: list.length, images: paths.length })
      report.receipts_removed += list.length
      report.images_removed += paths.length
    }
  }

  return json(report)
})
