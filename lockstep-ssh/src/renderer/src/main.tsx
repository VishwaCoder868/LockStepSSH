import './styles/main.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './app/App'

// theme.css makes the bars flatter while another window is in use, as GNOME does.
const showFocus = (): void => {
  document.documentElement.toggleAttribute('data-backdrop', !document.hasFocus())
}
window.addEventListener('focus', showFocus)
window.addEventListener('blur', showFocus)

// The terminal and editor measure their letters once. The fonts must be ready before that.
const fonts = ['400 15px "Ubuntu Sans Mono Variable"', '700 15px "Ubuntu Sans Mono Variable"']
Promise.allSettled(fonts.map((font) => document.fonts.load(font))).then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>
  )
})
