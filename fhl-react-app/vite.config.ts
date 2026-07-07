import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  base: '/companion/',
  plugins: [react()],
  optimizeDeps: {
    include: ['prop-types', 'react-is', 'react-simple-maps']
  },
  build: {
    rollupOptions: {
      external: ['canvg', 'html2canvas', 'dompurify']
    },
    rolldownOptions: {
      external: ['canvg', 'html2canvas', 'dompurify']
    }
  }
})
