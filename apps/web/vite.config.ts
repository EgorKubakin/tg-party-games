import { defineConfig } from 'vite'

// The local two-tab test must work without reaching Telegram.
export default defineConfig({
  server: { strictPort: true },
  plugins: [{
    name: 'telegram-sdk',
    apply: 'build',
    transformIndexHtml() {
      return [{
        tag: 'script',
        attrs: { src: 'https://telegram.org/js/telegram-web-app.js?65' },
        injectTo: 'head-prepend',
      }]
    },
  }],
})
