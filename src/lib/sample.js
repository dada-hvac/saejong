import { supabase } from './supabase'
import { toDateStr } from './format'

// 체험용 "샘플" 데이터입니다. 화면에 항상 '샘플' 표시가 붙고, 언제든 한 번에 삭제할 수 있어요.
// [상품명, 수량, 금액]
const VARIANTS = {
  cafe: [
    { store: '스타벅스 강남점', category: '카페·음료', items: [['아메리카노', 1, 4500]] },
    { store: '스타벅스 강남점', category: '카페·음료', items: [['카페라떼', 1, 5000], ['크루아상', 1, 4800]] },
    { store: '메가커피 역삼점', category: '카페·음료', items: [['아이스 아메리카노', 2, 4000]] },
  ],
  meal: [
    { store: '김밥천국 역삼점', category: '식비', items: [['김치찌개', 1, 8000], ['공기밥', 1, 1000]] },
    { store: '본죽 강남점', category: '식비', items: [['전복죽', 1, 12000]] },
    { store: '맘스터치 선릉점', category: '식비', items: [['싸이버거 세트', 1, 7500]] },
  ],
  delivery: [
    { store: 'BHC치킨 (배달)', category: '식비', items: [['후라이드치킨', 1, 19000], ['배달팁', 1, 3000]] },
    { store: '배달의민족 · 분식집', category: '식비', items: [['떡볶이', 1, 14000], ['튀김 모둠', 1, 5000], ['배달팁', 1, 3000]] },
  ],
  shopping: [
    { store: '올리브영 강남점', category: '쇼핑', items: [['선크림', 1, 18000], ['핸드크림', 1, 9000]] },
    { store: '다이소 역삼점', category: '생활용품', items: [['수납함', 2, 6000], ['세탁망', 1, 2000]] },
  ],
  pharmacy: [{ store: '온누리약국', category: '의료·건강', items: [['종합감기약', 1, 6000]] }],
  movie: [{ store: 'CGV 강남', category: '문화·여가', items: [['영화 관람권', 1, 14000]] }],
  transport: [{ store: '카카오T 택시', category: '교통', items: [['택시 요금', 1, 9800]] }],
}

// [며칠마다, 나머지, 종류] — 규칙적으로 생성해서 매번 같은 결과가 나옵니다.
const RULES = [
  [3, 0, 'cafe'],
  [4, 1, 'meal'],
  [9, 2, 'delivery'],
  [11, 4, 'shopping'],
  [17, 5, 'pharmacy'],
  [13, 6, 'movie'],
  [5, 0, 'transport'],
]

export function buildSample(today = new Date()) {
  const out = []
  for (let d = 0; d < 60; d++) {
    for (const [mod, rem, key] of RULES) {
      if (d % mod !== rem) continue
      const list = VARIANTS[key]
      const v = list[(d + mod) % list.length]
      const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - d)
      const total = v.items.reduce((s, it) => s + it[2], 0)
      out.push({
        store_name: v.store,
        purchased_at: toDateStr(date),
        total,
        category: v.category,
        items: v.items,
      })
    }
  }
  return out
}

export async function insertSample() {
  const samples = buildSample()
  const rows = samples.map((s) => ({
    store_name: s.store_name,
    purchased_at: s.purchased_at,
    total: s.total,
    category: s.category,
    needs_review: false,
    is_sample: true,
  }))
  const { data, error } = await supabase.from('receipts').insert(rows).select('id')
  if (error) throw error
  const items = []
  data.forEach((rec, idx) => {
    samples[idx].items.forEach(([name, quantity, amount]) => {
      items.push({
        receipt_id: rec.id,
        name,
        quantity,
        unit_price: Math.round(amount / quantity),
        amount,
        category: samples[idx].category,
      })
    })
  })
  const { error: e2 } = await supabase.from('receipt_items').insert(items)
  if (e2) throw e2
  return rows.length
}

export async function deleteSample() {
  const { error } = await supabase.from('receipts').delete().eq('is_sample', true)
  if (error) throw error
}
