import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// ✅ 기존 GitHub Pages 라이브 배포(https://dada-hvac.github.io/saejong/#/)는
//    지금까지 base: './' 로 빌드되어 왔습니다. (2026-12-07 배포본 index.html 이 ./assets/... 를 가리킴)
//    이 값은 "사용자명.github.io/저장소명/" 주소에서도 파일 경로가 깨지지 않게 해 줍니다.
//
// ✅ Capacitor 안드로이드 앱(APK)도 앱 안(https://localhost/)에서 파일을 상대 경로로 읽어야 하므로
//    base: './' 가 필요합니다.
//
// → 그래서 평소 빌드는 기존 라이브 값을 그대로 쓰고,
//   앱 빌드(CAPACITOR_BUILD=true)일 때만 './' 로 명시적으로 고정합니다.
const WEB_BASE = './' // 기존 GitHub Pages 라이브 값 — 바꾸지 않습니다.

export default defineConfig(() => {
  const isCapacitorBuild = process.env.CAPACITOR_BUILD === 'true'
  return {
    base: isCapacitorBuild ? './' : WEB_BASE,
    plugins: [react()],
  }
})
