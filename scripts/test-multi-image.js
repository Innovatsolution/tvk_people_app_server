import { test } from 'node:test'
import assert from 'node:assert/strict'
import os from 'node:os'
import sharp from 'sharp'

process.chdir(os.tmpdir())
process.env.JWT_SECRET = 'unit-test'
process.env.FIREBASE_PROJECT_ID = 'unit-test'
process.env.FIREBASE_CLIENT_EMAIL = 'unit-test@unit-test.iam.gserviceaccount.com'
process.env.FIREBASE_PRIVATE_KEY = 'not-used-by-these-tests'

const { getBeforeImages, processBeforeImages, getAfterImages, processAfterImages, afterBudgetFor } = await import('../src/utils/imageProcessor.js')
const { mapComplaint } = await import('../src/utils/mapComplaint.js')
const { buildComplaintEmail } = await import('../src/services/complaintNotifier.js')

const photo = (w = 2400, h = 1800) =>
  sharp({ create: { width: w, height: h, channels: 3, noise: { type: 'gaussian', mean: 128, sigma: 60 } } }).jpeg().toBuffer()

test('getBeforeImages handles legacy string, list, and nothing', () => {
  assert.deepEqual(getBeforeImages({ beforeImageBase64: 'data:image/jpeg;base64,AA' }), ['data:image/jpeg;base64,AA'])
  assert.deepEqual(getBeforeImages({ beforeImages: ['a', 'b'] }), ['a', 'b'])
  assert.deepEqual(getBeforeImages({ beforeImageBase64: ['x'] }), ['x'])
  assert.deepEqual(getBeforeImages({}), [])
  assert.deepEqual(getBeforeImages(null), [])
})

test('1 photo keeps the old budget, 5 photos fit the shared budget', async () => {
  const buf = await photo()
  const one = await processBeforeImages([{ buffer: buf }])
  assert.equal(one.length, 1)
  assert.ok(one[0].length <= 350 * 1024)
  const five = await processBeforeImages(Array(7).fill({ buffer: buf }))
  assert.equal(five.length, 5) // capped at 5
  assert.ok(five.reduce((n, s) => n + s.length, 0) <= 520 * 1024)
})

test('mapComplaint: old string shape and new list shape, admin list is trimmed', () => {
  const legacy = mapComplaint({ displayId: 'A', beforeImageBase64: 'data:x' })
  assert.equal(legacy.beforeImageUrl, 'data:x')
  assert.deepEqual(legacy.beforeImageUrls, ['data:x'])
  const multi = { displayId: 'B', beforeImages: ['p1', 'p2', 'p3'], completionMessage: 'Done' }
  const full = mapComplaint(multi)
  assert.equal(full.beforeImageUrl, 'p1')
  assert.deepEqual(full.beforeImageUrls, ['p1', 'p2', 'p3'])
  assert.equal(full.completionMessage, 'Done')
  const slim = mapComplaint(multi, { allImages: false })
  assert.deepEqual(slim.beforeImageUrls, ['p1'])
  assert.equal(slim.beforeImageCount, 3)
})

test('email: every before photo attached; completion message only on completed', () => {
  const img = 'data:image/jpeg;base64,/9j/4AAQ'
  const c = { displayId: 'TVK_AZK_0001', title: 't', beforeImages: [img, img], afterImageBase64: img, completionMessage: 'Road fixed <b>' }
  const done = buildComplaintEmail({ complaint: c, stage: 'completed' })
  assert.equal(done.attachments.length, 3)
  assert.match(done.text, /Completion message:\nRoad fixed <b>/)
  assert.ok(!done.html.includes('Road fixed <b>')) // escaped
  const acc = buildComplaintEmail({ complaint: c, stage: 'accepted' })
  assert.ok(!acc.text.includes('Completion message'))
})

const { canGiveFeedback, feedbackClosesOn } = await import('../src/utils/feedbackRules.js')
test('feedback is open from completion for 15 days, once, only for completed complaints', () => {
  const day = 24 * 3600 * 1000
  const done = new Date('2026-11-01T10:00:00Z')
  const c = { status: 'completed', statusTimestamps: { completedAt: done } }
  assert.equal(canGiveFeedback(c, new Date(done.getTime() + 1000)), true) // right after completion
  assert.equal(canGiveFeedback(c, new Date(done.getTime() + 14 * day)), true)
  assert.equal(canGiveFeedback(c, new Date(done.getTime() + 16 * day)), false) // window closed
  assert.equal(canGiveFeedback({ ...c, feedback: 'Good' }, new Date(done.getTime() + day)), false)
  assert.equal(canGiveFeedback({ ...c, status: 'pending' }, new Date(done.getTime() + day)), false)
  // older documents without completedAt fall back to updatedAt
  assert.equal(canGiveFeedback({ status: 'completed', updatedAt: done }, new Date(done.getTime() + day)), true)
  assert.equal(feedbackClosesOn(c).toISOString(), '2026-11-16T10:00:00.000Z')
  assert.equal(mapComplaint({ displayId: 'X', status: 'completed' }).feedback, null)
})

test('after photos: string or list, shared budget next to the before photos, in the mapping and the email', async () => {
  assert.deepEqual(getAfterImages({ afterImageBase64: 'data:a' }), ['data:a'])
  assert.deepEqual(getAfterImages({ afterImages: ['x', 'y'] }), ['x', 'y'])
  assert.deepEqual(getAfterImages({}), [])
  // before photos already use space -> after photos get what is left (min 150KB, max 520KB)
  assert.equal(afterBudgetFor({}), 520 * 1024)
  assert.equal(afterBudgetFor({ beforeImages: ['x'.repeat(600 * 1024)] }), 360 * 1024)
  assert.equal(afterBudgetFor({ beforeImages: ['x'.repeat(900 * 1024)] }), 150 * 1024)
  const buf = await photo()
  const five = await processAfterImages(Array(6).fill({ buffer: buf }), 520 * 1024)
  assert.equal(five.length, 5)
  assert.ok(five.reduce((n, s) => n + s.length, 0) <= 520 * 1024)
  const m = mapComplaint({ displayId: 'Z', status: 'completed', afterImages: ['a1', 'a2'] })
  assert.equal(m.afterImageUrl, 'a1'); assert.deepEqual(m.afterImageUrls, ['a1', 'a2']); assert.equal(m.hasAfterImage, true)
  assert.deepEqual(mapComplaint({ displayId: 'Z', afterImages: ['a1', 'a2'] }, { allImages: false }).afterImageUrls, ['a1'])
  const legacy = mapComplaint({ displayId: 'L', afterImageBase64: 'data:old' })
  assert.equal(legacy.afterImageUrl, 'data:old'); assert.deepEqual(legacy.afterImageUrls, ['data:old'])
  const img = 'data:image/jpeg;base64,/9j/4AAQ'
  const mail = buildComplaintEmail({ complaint: { displayId: 'TVK_AZK_0009', title: 't', afterImages: [img, img, img] }, stage: 'completed' })
  assert.equal(mail.attachments.length, 3)
})
