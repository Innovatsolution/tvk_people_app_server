import { db } from '../config/firebase.js'
import { expandLocationDoc, sortLocations } from '../utils/locations.js'

// Places (ஊர் / பகுதி) and wards are managed directly in Firestore:
//   places/{any id} : { name: 'ஆழ்வார்குறிச்சி', order?: 1, active?: true }
//   wards/{any id}  : { name: 'வார்டு 1', number?: 1, order?: 1, active?: true, placeId?: '<places doc id>' }
// (`name` is also accepted as `title`; a ward with a `placeId` is only offered for that place.)
const placesCol = db.collection('places')
const wardsCol = db.collection('wards')

// Reads both collections: a document may hold lists (places: [...], wards: [...]) or be a single place / ward.
async function loadAll() {
  const [pSnap, wSnap] = await Promise.all([placesCol.get(), wardsCol.get()])
  const places = []
  const wards = []
  for (const doc of pSnap.docs) {
    const x = expandLocationDoc(doc, 'places')
    places.push(...x.places)
    wards.push(...x.wards)
  }
  for (const doc of wSnap.docs) {
    const x = expandLocationDoc(doc, 'wards')
    places.push(...x.places)
    wards.push(...x.wards)
  }
  return { places, wards }
}

export async function listPlaces() {
  const { places } = await loadAll()
  return sortLocations(places).map(({ id, name }) => ({ id, name }))
}

// placeId (optional): wards that belong to another place are left out; wards with no placeId are for every place.
export async function listWards(placeId) {
  const { wards } = await loadAll()
  return sortLocations(wards.filter((w) => !placeId || !w.placeId || w.placeId === placeId)).map(({ id, name, placeId: p }) => ({ id, name, placeId: p }))
}
