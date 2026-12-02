// Supabase Edge Function: analyze-receipt
// 영수증 사진을 Gemini에 보내 구조화된 JSON으로 받아옵니다.
// Gemini API 키는 Supabase의 Secrets(GEMINI_API_KEY)에만 저장되며, 브라우저로 나가지 않습니다.

const CATEGORIES = ['식비', '카페·음료', '교통', '쇼핑', '생활용품', '의료·건강', '문화·여가', '교육', '기타']

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const schema = {
  type: 'OBJECT',
  properties: {
    is_receipt: { type: 'BOOLEAN' },
    store_name: { type: 'STRING', nullable: true },
    purchased_at: { type: 'STRING', nullable: true },
    purchased_time: { type: 'STRING', nullable: true },
    subtotal: { type: 'INTEGER', nullable: true },
    vat: { type: 'INTEGER', nullable: true },
    discount: { type: 'INTEGER', nullable: true },
    total: { type: 'INTEGER', nullable: true },
    category: { type: 'STRING', enum: CATEGORIES },
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          quantity: { type: 'NUMBER' },
          unit_price: { type: 'INTEGER', nullable: true },
          amount: { type: 'INTEGER', nullable: true },
          category: { type: 'STRING', enum: CATEGORIES },
        },
        required: ['name', 'quantity', 'category'],
      },
    },
    uncertain_fields: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: ['is_receipt', 'category', 'items', 'uncertain_fields'],
}

const PROMPT = `너는 한국 영수증을 읽어 정확한 구조화 데이터로 바꾸는 도우미야.
첨부된 이미지가 영수증이면 아래 규칙으로 읽어서 JSON으로만 답해.

규칙:
- 이미지가 영수증이 아니면 is_receipt를 false로 하고 나머지는 비워 둬.
- 모든 금액은 원화 정수(콤마, 원 기호 없이)로 적어.
- purchased_at은 YYYY-MM-DD, purchased_time은 HH:MM 형식이야.
- 보이지 않거나 확신할 수 없는 값은 절대 추측해서 채우지 말고 null로 둬.
- 읽기는 했지만 흐릿하거나 애매해서 확신이 낮은 항목의 이름을 uncertain_fields에 넣어.
  사용할 수 있는 이름: store_name, purchased_at, total, items, category
- category는 상호명과 품목을 함께 보고 주어진 목록 중 하나를 골라. 애매하면 기타.
- items에는 구매한 품목을 한 줄씩 넣어. 수량이 안 보이면 1로 해.
- 카드번호, 전화번호, 사업자번호 같은 개인정보는 출력하지 마.`

const toInt = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : null)
const toStr = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)
const cat = (v: unknown) => (typeof v === 'string' && CATEGORIES.includes(v) ? v : '기타')

function validDate(v: unknown): string | null {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null
  const t = new Date(v + 'T00:00:00Z')
  if (Number.isNaN(t.getTime())) return null
  const year = t.getUTCFullYear()
  if (year < 2015) return null
  if (t.getTime() > Date.now() + 2 * 86400000) return null // 미래 날짜는 의심
  return v
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'POST 요청만 받아요.' }, 405)

  try {
    const body = await req.json()
    const b64 = body?.image_base64
    const mime = body?.mime_type ?? 'image/jpeg'

    if (typeof b64 !== 'string' || b64.length < 100) return json({ error: '이미지가 올바르지 않아요.' }, 400)
    if (b64.length > 6_000_000) return json({ error: '이미지가 너무 커요. 더 작은 사진으로 시도해 주세요.' }, 413)
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime)) {
      return json({ error: 'JPG, PNG, WebP 이미지만 분석할 수 있어요.' }, 400)
    }

    const key = Deno.env.get('GEMINI_API_KEY')
    if (!key) return json({ error: '서버에 AI 키가 설정되지 않았어요. (관리자 설정 필요)' }, 500)
    // 모델 이름은 Supabase Secrets의 GEMINI_MODEL 로 바꿀 수 있어요.
    const model = Deno.env.get('GEMINI_MODEL') ?? 'gemini-3.1-flash-lite'

    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: PROMPT }, { inline_data: { mime_type: mime, data: b64 } }] }],
        generationConfig: { temperature: 0, responseMimeType: 'application/json', responseSchema: schema },
      }),
    })

    if (res.status === 429) return json({ error: 'AI 사용량 한도에 도달했어요. 잠시 후 다시 시도해 주세요.' }, 429)
    if (!res.ok) {
      console.error('gemini error', res.status, (await res.text()).slice(0, 500))
      return json({ error: 'AI 분석 중 오류가 발생했어요. 잠시 후 다시 시도해 주세요.' }, 502)
    }

    const data = await res.json()
    const parts = data?.candidates?.[0]?.content?.parts ?? []
    const text = parts.filter((p: any) => !p.thought).map((p: any) => p.text ?? '').join('')

    let r: any
    try {
      r = JSON.parse(text)
    } catch {
      return json({ error: 'AI 응답을 해석하지 못했어요. 다시 시도해 주세요.' }, 502)
    }

    if (!r.is_receipt) {
      return json({ error: '영수증으로 보이지 않아요. 영수증 전체가 나온 사진으로 다시 시도해 주세요.' }, 422)
    }

    const warnings: string[] = []
    const uncertain = new Set<string>(
      Array.isArray(r.uncertain_fields) ? r.uncertain_fields.filter((x: unknown) => typeof x === 'string') : [],
    )

    const items = (Array.isArray(r.items) ? r.items : [])
      .map((i: any) => ({
        name: toStr(i?.name) ?? '',
        quantity: typeof i?.quantity === 'number' && i.quantity > 0 ? i.quantity : 1,
        unit_price: toInt(i?.unit_price),
        amount: toInt(i?.amount),
        category: cat(i?.category),
      }))
      .filter((i: any) => i.name)

    const receipt = {
      store_name: toStr(r.store_name),
      purchased_at: validDate(r.purchased_at),
      purchased_time: toStr(r.purchased_time),
      subtotal: toInt(r.subtotal),
      vat: toInt(r.vat),
      discount: toInt(r.discount),
      total: toInt(r.total),
      category: cat(r.category),
      items,
      uncertain_fields: [] as string[],
    }

    if (!receipt.store_name) {
      uncertain.add('store_name')
      warnings.push('상호명을 읽지 못했어요. 직접 입력해 주세요.')
    }
    if (!receipt.purchased_at) {
      uncertain.add('purchased_at')
      warnings.push('결제 날짜를 읽지 못했거나 올바르지 않아요. 직접 입력해 주세요.')
    }
    if (receipt.total == null) {
      uncertain.add('total')
      warnings.push('총 결제금액을 읽지 못했어요. 직접 입력해 주세요.')
    }

    // 품목 합계와 총액이 맞는지 검사 (할인·부가세 경우의 수 포함)
    if (receipt.total != null && items.length > 0 && items.every((i: any) => i.amount != null)) {
      const sum = items.reduce((s: number, i: any) => s + (i.amount ?? 0), 0)
      const d = receipt.discount ?? 0
      const v = receipt.vat ?? 0
      const candidates = [sum, sum - d, sum + v, sum + v - d]
      if (!candidates.some((c) => Math.abs(c - receipt.total!) <= 1)) {
        uncertain.add('items')
        warnings.push(
          `품목 합계(${sum.toLocaleString('ko-KR')}원)와 총 결제금액(${receipt.total.toLocaleString('ko-KR')}원)이 달라요. 품목과 금액을 확인해 주세요.`,
        )
      }
    }

    receipt.uncertain_fields = [...uncertain]
    return json({ receipt, warnings })
  } catch (err) {
    console.error('analyze-receipt failed', err)
    return json({ error: '처리 중 오류가 발생했어요. 잠시 후 다시 시도해 주세요.' }, 500)
  }
})
