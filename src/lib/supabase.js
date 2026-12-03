import './recovery' // ← 추가 (반드시 createClient 호출보다 먼저 실행되도록 맨 위)
import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

// 공개용 키만 사용합니다. 데이터 보호는 DB의 RLS(행 단위 보안)가 담당합니다.
export const configured = Boolean(url && key)
export const supabase = configured ? createClient(url, key) : null
