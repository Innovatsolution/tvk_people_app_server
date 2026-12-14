// Pure helpers for the places / wards lists (no database access, so they are easy to test).
const text = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '')
const num = (v) => (Number.isFinite(Number(v)) && v !== '' && v !== null ? Number(v) : null)

export function toPlace(doc) {
  const d = typeof doc.data === 'function' ? doc.data() : doc
  const name = text(d?.name) || text(d?.title) || text(d?.placeName)
  if (!name || d?.active === false) return null
  return { id: doc.id, name, order: num(d.order) }
}

export function toWard(doc) {
  const d = typeof doc.data === 'function' ? doc.data() : doc
  const name = text(d?.name) || text(d?.title) || text(d?.wardName) || (num(d?.number) !== null ? `வார்டு ${num(d.number)}` : '')
  if (!name || d?.active === false) return null
  return { id: doc.id, name, number: num(d.number), order: num(d.order), placeId: text(d.placeId) || null }
}

// order first (when given), then number, then the name (numbers inside names sort naturally: வார்டு 2 before வார்டு 10)
export function sortLocations(list) {
  const key = (x) => [x.order ?? Infinity, x.number ?? Infinity]
  return [...list].sort((a, b) => {
    const [ao, an] = key(a)
    const [bo, bn] = key(b)
    if (ao !== bo) return ao < bo ? -1 : 1
    if (an !== bn) return an < bn ? -1 : 1
    return a.name.localeCompare(b.name, 'ta', { numeric: true })
  })
}


// Pulls places and wards out of one Firestore document. Supported shapes:
//   1) one document holding lists:   { places: ['ஆழ்வார்குறிச்சி', ...], wards: ['வார்டு 01', ...] }
//      (items may be plain text or { name, order, ... }; the list order is kept)
//   2) one document per item:        { name: '...' }   (kind = which collection it was found in)
export function expandLocationDoc(doc, kind) {
  const d = typeof doc.data === 'function' ? doc.data() : doc
  const out = { places: [], wards: [] }
  if (!d) return out
  const fromList = (list, make, into) => {
    list.forEach((item, i) => {
      const base = typeof item === 'object' && item ? item : { name: item }
      const made = make({ id: `${doc.id}:${i}`, data: () => ({ order: i + 1, ...base }) })
      if (made) into.push(made)
    })
  }
  const hasLists = Array.isArray(d.places) || Array.isArray(d.wards)
  if (Array.isArray(d.places)) fromList(d.places, toPlace, out.places)
  if (Array.isArray(d.wards)) fromList(d.wards, toWard, out.wards)
  if (!hasLists) {
    const one = kind === 'wards' ? toWard(doc) : toPlace(doc)
    if (one) out[kind === 'wards' ? 'wards' : 'places'].push(one)
  }
  return out
}
