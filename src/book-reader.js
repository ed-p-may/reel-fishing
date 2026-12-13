import { drawSeasonMaps } from './ecology-figures.js'
import { chapters } from './ecology-book.js'
import { anatomy, fishPlate } from './fish.js'
import { species } from './ecology.js'

export function bookReader(root, weather, fish, guide) {
  const survey = __SEASON_MAPS__
  const pages = chapters(weather, survey)
  const initial = pages.find(page => fish != null && page.fish === fish) ?? pages[0]
  root.innerHTML = `<div class="bookBar">
      <button class="bookMenu" aria-controls="bookIndex" aria-expanded="false">☰ Contents</button>
      <button class="toGuide">Field guide</button></div>
    <aside id="bookIndex" aria-label="Lake ecology contents">
      <input type="search" placeholder="Search the book" aria-label="Search the book">
      <div class="bookList"></div>
    </aside>
    <section class="bookPage" aria-labelledby="chapterTitle" tabindex="0"></section>`
  const index = root.querySelector('.bookList')
  const page = root.querySelector('.bookPage')
  const search = root.querySelector('input')
  const menu = root.querySelector('.bookMenu')
  root.querySelector('.toGuide').onclick = guide
  function toggle(open) {
    root.classList.toggle('showIndex', open)
    menu.setAttribute('aria-expanded', String(open))
    menu.textContent = open ? '‹ Return to page' : '☰ Contents'
  }
  menu.onclick = () => toggle(!root.classList.contains('showIndex'))
  const entries = pages.map((p, i) => {
    if (p.group !== pages[i - 1]?.group) {
      const heading = document.createElement('h3')
      heading.textContent = p.group
      index.append(heading)
    }
    const button = document.createElement('button')
    button.textContent = p.title
    button.dataset.page = p.id
    index.append(button)
    const text = [p.title, p.lead, p.body.replace(/<[^>]*>/g, ' ')].join(' ').replace(/\s+/g, ' ').toLowerCase()
    return { button, text }
  })
  const empty = document.createElement('p')
  empty.textContent = 'No matches. Try a fish name or “oxygen”.'
  index.append(empty)
  search.oninput = () => {
    const query = search.value.trim().toLowerCase()
    for (const { button, text } of entries) button.hidden = !text.includes(query)
    for (const heading of index.querySelectorAll('h3')) heading.hidden = !!query
    empty.hidden = entries.some(e => !e.button.hidden)
    index.scrollTop = 0
  }
  search.onkeydown = e => {
    if (e.key !== 'Enter' || e.isComposing) return
    const query = search.value.trim().toLowerCase()
    const match = entries.find(({ button }) => button.textContent.toLowerCase().includes(query))
    const first = match?.button ?? index.querySelector('button:not([hidden])')
    first?.click()
  }
  search.oninput()
  function read(p) {
    toggle(false)
    const i = pages.indexOf(p)
    const prev = pages[i - 1], next = pages[i + 1]
    page.innerHTML = `<h2 id="chapterTitle">${p.title}</h2>
      <p class="bookLead">${p.lead}</p>${p.body}
      <div class="bookTurn">
        ${prev ? `<button data-page="${prev.id}">‹ ${prev.title}</button>` : ''}
        ${next ? `<button class="bookNext" data-page="${next.id}">${next.title} ›</button>` : ''}
      </div>`
    if (p.fish != null) {
      drawSeasonMaps(page.querySelectorAll('.seasonMap'), survey, p.fish)
      const { min, max } = species[p.fish]
      try {
        fishPlate(page.querySelector('canvas'), anatomy(p.fish, (min + max) / 2))
      } catch {
        // The optional detail WebGL context may be unavailable.
        page.querySelector('.specimenPlate div').remove()
      }
    }
    for (const { button } of entries) {
      if (button.dataset.page === p.id) button.setAttribute('aria-current', 'page')
      else button.removeAttribute('aria-current')
    }
    const selected = entries[i].button
    if (selected.hidden) {
      search.value = ''
      search.oninput()
    }
    selected.scrollIntoView({ block: 'nearest' })
    page.scrollTop = 0
    page.focus({ preventScroll: true })
  }
  function navigate(e) {
    const button = e.target.closest('[data-page]')
    if (button) read(pages.find(p => p.id === button.dataset.page))
  }
  index.onclick = page.onclick = navigate
  read(initial)
  return () => root.classList.remove('showIndex')
}
