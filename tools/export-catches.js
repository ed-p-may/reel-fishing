// Run only in the original game's browser tab. Does not modify local storage.
(() => {
  const catches = JSON.parse(localStorage.getItem('bowl.log') ?? '[]')
  if (!Array.isArray(catches)) throw Error('Unexpected bowl.log format')
  const label = prompt('Browser and profile (use the same label each time, e.g. Safari home)')?.trim()
  if (!label) return
  const address = location.origin === 'null' ? location.href.split(/[?#]/)[0] : location.origin
  const source = label + ' | ' + address
  const count = catches.length
  if (!confirm('Export ' + count + ' catches from ' + source + '? Keep this file private.')) return
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([JSON.stringify({ source, count, catches }, null, 2)],
    { type: 'application/json' }))
  link.download = 'reel-fishing-' + count + '.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
})()
