import '../../styles/theme.css'
import './secrets.css'

// The password window. Plain TypeScript, no libraries: less code near the password.
const find = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T

const input = find<HTMLInputElement>('secret')

window.secretPrompt.getDetails().then((details) => {
  document.title = details.title
  find('title').textContent = details.title
  // textContent shows text only. It never runs HTML.
  find('target').textContent = details.target
  find('label').textContent = details.label
  input.placeholder = details.label
  find('problem').textContent = details.problem ?? ''
})

find('form').addEventListener('submit', (event) => {
  event.preventDefault()
  const secret = input.value
  input.value = ''
  window.secretPrompt.submit(secret)
})

find('cancel').addEventListener('click', () => window.secretPrompt.cancel())
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') window.secretPrompt.cancel()
})
