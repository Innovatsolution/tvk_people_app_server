import { test } from 'node:test'
import assert from 'node:assert/strict'
import os from 'node:os'

process.chdir(os.tmpdir())
process.env.JWT_SECRET = 'unit-test'
process.env.FIREBASE_PROJECT_ID = 'unit-test'
process.env.FIREBASE_CLIENT_EMAIL = 'unit-test@unit-test.iam.gserviceaccount.com'
process.env.FIREBASE_PRIVATE_KEY = 'not-used-by-these-tests'

const { toPlace, toWard, sortLocations, expandLocationDoc } = await import('../src/utils/locations.js')

test('place: Tamil name kept, inactive / nameless docs dropped', () => {
  assert.deepEqual(toPlace({ id: 'a', data: () => ({ name: ' ஆழ்வார்குறிச்சி ', order: 1 }) }), { id: 'a', name: 'ஆழ்வார்குறிச்சி', order: 1 })
  assert.equal(toPlace({ id: 'b', data: () => ({ name: 'x', active: false }) }), null)
  assert.equal(toPlace({ id: 'c', data: () => ({}) }), null)
  assert.equal(toPlace({ id: 'd', data: () => ({ title: 'பரும்பு' }) }).name, 'பரும்பு')
})

test('ward: name, or built from number; optional placeId', () => {
  assert.equal(toWard({ id: '1', data: () => ({ number: 3 }) }).name, 'வார்டு 3')
  assert.equal(toWard({ id: '2', data: () => ({ name: 'வார்டு 4', placeId: 'p1' }) }).placeId, 'p1')
  assert.equal(toWard({ id: '3', data: () => ({ name: 'வார்டு 4', active: false }) }), null)
})

test('sorting: order, then number, then natural name order (2 before 10)', () => {
  const names = (l) => sortLocations(l).map((x) => x.name)
  assert.deepEqual(names([{ name: 'வார்டு 10' }, { name: 'வார்டு 2' }, { name: 'வார்டு 1' }]), ['வார்டு 1', 'வார்டு 2', 'வார்டு 10'])
  assert.deepEqual(names([{ name: 'b', number: 2 }, { name: 'a', number: 10 }]), ['b', 'a'])
  assert.deepEqual(names([{ name: 'z', order: 1 }, { name: 'a', order: 2 }, { name: 'm' }]), ['z', 'a', 'm'])
})

test('one document holding places[] and wards[] lists (Firebase console style)', () => {
  const doc = { id: 'abc', data: () => ({ places: ['ஆழ்வார்குறிச்சி', 'வள்ளுவர் நகர்'], wards: ['வார்டு 01', 'வார்டு 02', { name: 'வார்டு 03', active: false }, ' '] }) }
  const x = expandLocationDoc(doc, 'places')
  assert.deepEqual(sortLocations(x.places).map((p) => p.name), ['ஆழ்வார்குறிச்சி', 'வள்ளுவர் நகர்'])
  assert.deepEqual(sortLocations(x.wards).map((w) => w.name), ['வார்டு 01', 'வார்டு 02'])
  assert.equal(x.places[0].id, 'abc:0')
})

test('single-item documents still work in either collection', () => {
  assert.equal(expandLocationDoc({ id: 'p', data: () => ({ name: 'பரும்பு' }) }, 'places').places[0].name, 'பரும்பு')
  assert.equal(expandLocationDoc({ id: 'w', data: () => ({ number: 5 }) }, 'wards').wards[0].name, 'வார்டு 5')
})
