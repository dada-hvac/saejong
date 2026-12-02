import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { errorMessage } from '../lib/format'

const SUGGESTIONS = [
  '이번 달 소비를 요약해 줘',
  '지난달과 비교해서 달라진 점이 뭐야?',
  '카페 지출을 줄이면 얼마나 아낄 수 있어?',
  '가장 돈을 많이 쓴 품목은 뭐야?',
]

export default function Coach() {
  const [messages, setMessages] = useState([
    {
      role: 'ai',
      text: '안녕하세요! 저장된 영수증 데이터를 바탕으로 소비를 분석해 드려요. 데이터에 없는 내용은 추측하지 않고 알려 드릴게요.',
    },
  ])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const endRef = useRef(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  async function ask(question) {
    const q = question.trim()
    if (!q || busy) return
    setInput('')
    setMessages((m) => [...m, { role: 'user', text: q }])
    setBusy(true)
    try {
      const { data, error } = await supabase.functions.invoke('coach', { body: { question: q } })
      if (error) throw new Error(await errorMessage(error))
      setMessages((m) => [...m, { role: 'ai', text: data.answer }])
    } catch (err) {
      setMessages((m) => [...m, { role: 'ai', text: `⚠️ ${err.message}`, error: true }])
    }
    setBusy(false)
  }

  return (
    <div>
      <h1>AI 절약 코치</h1>
      <div className="chips">
        {SUGGESTIONS.map((s) => (
          <button key={s} className="chip" onClick={() => ask(s)} disabled={busy}>
            {s}
          </button>
        ))}
      </div>

      <div className="card chat">
        {messages.map((m, i) => (
          <div key={i} className={`bubble ${m.role} ${m.error ? 'err' : ''}`}>
            {m.text}
          </div>
        ))}
        {busy && <div className="bubble ai muted">분석하는 중…</div>}
        <div ref={endRef} />
      </div>

      <form
        className="chat-input"
        onSubmit={(e) => {
          e.preventDefault()
          ask(input)
        }}
      >
        <input
          value={input}
          maxLength={300}
          placeholder="예: 이번 달 배달 음식에 얼마나 썼어?"
          onChange={(e) => setInput(e.target.value)}
        />
        <button className="btn primary" disabled={busy || !input.trim()}>
          보내기
        </button>
      </form>
      <p className="muted small">
        숫자는 저장된 영수증에서 계산한 값이에요. 절약 금액은 지금 소비 패턴을 기준으로 한 추정치예요.
      </p>
    </div>
  )
}
