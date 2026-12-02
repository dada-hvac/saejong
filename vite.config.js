import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base: './' 는 GitHub Pages처럼 "사용자명.github.io/저장소명/" 주소에서도
// 파일 경로가 깨지지 않게 해 주는 설정입니다.
export default defineConfig({
  base: './',
  plugins: [react()],
})
