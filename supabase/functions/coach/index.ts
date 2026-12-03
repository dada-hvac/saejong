// Supabase Edge Function: coach
// 로그인한 사용자의 저장된 영수증을 "서버에서" 집계한 뒤, 그 결과만 근거로 Gemini가 답하게 합니다.
// 숫자 계산은 이 코드가 하고, AI는 설명과 제안만 합니다. (AI가 숫자를 지어내지 못하게 하는 구조)

import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const SYSTEM = `너는 '영수증AI'의 소비 코치야. 사용자의 질문에 한국어로, 친근하고 간결하게(6문장 이내) 답해.

반드시 지킬 규칙:
- 아래 DATA(JSON)에 있는 숫자와 사실만 근거로 답해. DATA에 없는 내용은 추측하지 말고 "저장된 영수증만으로는 알 수 없어요"라고 말해.
- 이번 달은 아직 진행 중이야. "지난달보다 늘었다/줄었다"를 말할 때는 this_month와 last_month_same_period를 비교하고, last_month_full(지난달 전체)과 직접 비교해서 줄었다고 말하지 마. 지난달 전체 값은 참고용으로만 언급해.
- 금액을 직접 계산하지 말고 DATA에 있는 값을 그대로 인용해. 절약 금액을 말할 때는 계산식을 함께 보여 주고 '추정'이라고 밝혀.
- data_notes에 데이터가 부족하다는 내용이 있으면 분석의 한계를 먼저 알려 줘.
- sample_data_included가 true이면 일부가 체험용 샘플 데이터라고 한 번 언급해 줘.
- archived_months 는 보관 기간이 지나 상세 내역이 삭제되고 월 요약만 남은 과거 달이야. 이 값만 그대로 인용하고, 세부 품목·개별 영수증은 "삭제되어 알 수 없어요"라고 말해.
- 투자, 대출, 세금 등 소비 분석을 벗어난 조언은 하지 마.
- 원화는 "12,300원"처럼 쉼표를 붙여 써.`

type Agg = { total: number; count: number }

function monthSummary(rows: any[]) {
  const byCategory: Record<string, Agg> = {}
  const stores: Record<string, Agg> = {}
  const items: Record<string, Agg> = {}
  let total = 0
  for (const r of rows) {
    const t = Number(r.total)
    total += t
    byCategory[r.category] ??= { total: 0, count: 0 }
    byCategory[r.category].total += t
    byCategory[r.category].count += 1
    stores[r.store_name] ??= { total: 0, count: 0 }
    stores[r.store_name].total += t
    stores[r.store_name].count += 1
    for (const it of r.receipt_items ?? []) {
      if (it.amount == null) continue
      items[it.name] ??= { total: 0, count: 0 }
      items[it.name].total += Number(it.amount)
      items[it.name].count += 1
    }
  }
  const top = (m: Record<string, Agg>, n: number) =>
    Object.entries(m)
      .sort((a, b) => b[1].total - a[1].total)
      .slice(0, n)
      .map(([name, v]) => ({ name, total_won: v.total, count: v.count }))
  return {
    receipt_count: rows.length,
    total_won: total,
    average_payment_won: rows.length ? Math.round(total / rows.length) : null,
    by_category: Object.entries(byCategory).map(([name, v]) => ({ name, total_won: v.total, count: v.count })),
    top_stores: top(stores, 5),
    top_items: top(items, 8),
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'POST 요청만 받아요.' }, 405)

  try {
    const { question } = await req.json()
    if (typeof question !== 'string' || !question.trim()) return json({ error: '질문을 입력해 주세요.' }, 400)
    if (question.length > 300) return json({ error: '질문은 300자 이내로 입력해 주세요.' }, 400)

    const key = Deno.env.get('GEMINI_API_KEY')
    if (!key) return json({ error: '서버에 AI 키가 설정되지 않았어요. (관리자 설정 필요)' }, 500)
    const model = Deno.env.get('GEMINI_MODEL') ?? 'gemini-3.1-flash-lite'

    // 요청한 사용자의 로그인 정보로 DB를 읽기 때문에 RLS가 적용돼 본인 데이터만 보입니다.
    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    })

    const kst = new Date(Date.now() + 9 * 3600 * 1000)
    const today = kst.toISOString().slice(0, 10)
    const thisKey = today.slice(0, 7)
    const [y, m] = thisKey.split('-').map(Number)
    const prevKey = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7)
    const since = new Date(Date.UTC(y, m - 3, 1)).toISOString().slice(0, 10)

    const { data: rows, error } = await supabase
      .from('receipts')
      .select('store_name, purchased_at, total, category, is_sample, receipt_items(name, amount)')
      .gte('purchased_at', since)
      .order('purchased_at', { ascending: false })
      .limit(1000)
    if (error) {
      console.error('db error', error)
      return json({ error: '저장된 영수증을 불러오지 못했어요. 로그인을 확인해 주세요.' }, 401)
    }

    const { data: archived } = await supabase
      .from('monthly_summaries')
      .select('month, receipt_count, total, by_category')
      .order('month', { ascending: false })
      .limit(12)

    if (!rows || rows.length === 0) {
      return json({
        answer: '아직 저장된 영수증이 없어서 분석할 수 없어요. 영수증을 올리거나 샘플 데이터로 체험해 보세요.',
      })
    }

    const dom = Number(today.slice(8, 10))
    const cur = rows.filter((r) => r.purchased_at.startsWith(thisKey))
    const prev = rows.filter((r) => r.purchased_at.startsWith(prevKey))
    // 이번 달은 진행 중이므로 지난달의 같은 기간(1일~오늘 날짜)과 비교할 수 있게 따로 집계합니다.
    const prevSame = prev.filter((r) => Number(r.purchased_at.slice(8, 10)) <= dom)

    const notes: string[] = []
    if (rows.length < 5) notes.push('저장된 영수증이 5건 미만이라 패턴 분석이 어려워요.')
    if (prev.length === 0) notes.push('지난달 기록이 없어 지난달과 비교할 수 없어요.')
    if (cur.length === 0) notes.push('이번 달 기록이 없어요.')

    const summary = {
      today,
      this_month_progress: `이번 달은 1일~${dom}일까지의 기록이에요(진행 중).`,
      this_month: { month: thisKey, ...monthSummary(cur) },
      last_month_same_period: { month: prevKey, days: `1~${dom}일`, ...monthSummary(prevSame) },
      last_month_full: { month: prevKey, ...monthSummary(prev) },
      recent_receipts: rows.slice(0, 40).map((r) => ({
        date: r.purchased_at,
        store: r.store_name,
        category: r.category,
        total_won: Number(r.total),
      })),
      sample_data_included: rows.some((r) => r.is_sample),
      archived_months: (archived ?? []).map((a: any) => ({
        month: a.month,
        receipt_count: a.receipt_count,
        total_won: Number(a.total),
        by_category: a.by_category,
      })),
      data_notes: notes,
    }

    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: [
          {
            role: 'user',
            parts: [{ text: `질문: ${question.trim()}\n\nDATA(JSON):\n${JSON.stringify(summary)}` }],
          },
        ],
        generationConfig: { temperature: 0.3, maxOutputTokens: 800 },
      }),
    })

    if (res.status === 429) return json({ error: 'AI 사용량 한도에 도달했어요. 잠시 후 다시 시도해 주세요.' }, 429)
    if (!res.ok) {
      console.error('gemini error', res.status, (await res.text()).slice(0, 500))
      return json({ error: 'AI 답변 중 오류가 발생했어요. 잠시 후 다시 시도해 주세요.' }, 502)
    }

    const data = await res.json()
    const parts = data?.candidates?.[0]?.content?.parts ?? []
    const answer = parts.filter((p: any) => !p.thought).map((p: any) => p.text ?? '').join('').trim()
    if (!answer) return json({ error: 'AI가 답변을 만들지 못했어요. 질문을 바꿔 다시 시도해 주세요.' }, 502)

    return json({ answer })
  } catch (err) {
    console.error('coach failed', err)
    return json({ error: '처리 중 오류가 발생했어요. 잠시 후 다시 시도해 주세요.' }, 500)
  }
})
