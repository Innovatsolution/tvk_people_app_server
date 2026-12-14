import sharp from 'sharp'
import { ApiError } from './apiError.js'

const MAX_DIMENSION = 1200 // px, longest edge - phone photos are far larger than needed for this use case
const QUALITY_STEPS = [75, 60, 45, 30] // JPEG quality attempts, highest first

// Each complaint document can hold up to two of these (before + after), plus
// its text fields, all under Firestore's 1 MiB per-document limit. Budgeting
// ~350KB base64 per image keeps two images comfortably under that with
// plenty of headroom for everything else (which is only a few KB of text).
const MAX_BASE64_BYTES = 350 * 1024

/**
 * Converts an uploaded image buffer into a base64 data URI, resizing and
 * compressing it as needed to fit MAX_BASE64_BYTES. Throws a friendly
 * ApiError if even the most aggressive compression doesn't fit (rare -
 * would need an unusually large/detailed source image).
 */
export async function processImageToBase64(buffer, maxBytes = MAX_BASE64_BYTES) {
  // A smaller byte budget (several photos on one complaint) also tries smaller dimensions.
  const dimensions = maxBytes >= MAX_BASE64_BYTES ? [MAX_DIMENSION] : [MAX_DIMENSION, 900, 700, 520]
  for (const dim of dimensions) {
    for (const quality of QUALITY_STEPS) {
      const output = await sharp(buffer)
        .rotate() // respect the original EXIF orientation before stripping metadata
        .resize({ width: dim, height: dim, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality, mozjpeg: true })
        .toBuffer()

      const base64 = output.toString('base64')
      if (base64.length <= maxBytes) {
        return `data:image/jpeg;base64,${base64}`
      }
    }
  }

  throw ApiError.badRequest(
    'This image is too large or detailed to store even after compression. Please try a smaller or simpler photo.'
  )
}

// All "before" photos of a complaint, as a list of data URIs. Handles BOTH storage shapes:
//   legacy / single photo : beforeImageBase64 = 'data:image/jpeg;base64,...' (a string)
//   several photos        : beforeImages      = ['data:...', 'data:...']   (a list)
export function getBeforeImages(complaint) {
  if (!complaint) return []
  const list = complaint.beforeImages
  if (Array.isArray(list)) {
    const clean = list.filter((x) => typeof x === 'string' && x)
    if (clean.length) return clean
  }
  const single = complaint.beforeImageBase64
  if (Array.isArray(single)) return single.filter((x) => typeof x === 'string' && x)
  return typeof single === 'string' && single ? [single] : []
}

export const MAX_BEFORE_IMAGES = 5
// Budget for all before photos together (Firestore's 1 MiB doc limit also has to fit the after photo + text).
export const BEFORE_TOTAL_BYTES = 520 * 1024

// Compresses 1..5 uploaded files. One photo keeps the old 350KB budget; several share BEFORE_TOTAL_BYTES.
export async function processBeforeImages(files) {
  const list = (files || []).slice(0, MAX_BEFORE_IMAGES)
  if (!list.length) return []
  const maxBytes = list.length === 1 ? MAX_BASE64_BYTES : Math.floor(BEFORE_TOTAL_BYTES / list.length)
  return Promise.all(list.map((f) => processImageToBase64(f.buffer, maxBytes)))
}

// All "after" photos of a complaint (same two storage shapes as the before photos):
//   afterImageBase64 = 'data:...' (a string, one photo)   or   afterImages = ['data:...', ...] (a list)
export function getAfterImages(complaint) {
  if (!complaint) return []
  const list = complaint.afterImages
  if (Array.isArray(list)) {
    const clean = list.filter((x) => typeof x === 'string' && x)
    if (clean.length) return clean
  }
  const single = complaint.afterImageBase64
  if (Array.isArray(single)) return single.filter((x) => typeof x === 'string' && x)
  return typeof single === 'string' && single ? [single] : []
}

export const MAX_AFTER_IMAGES = 5
// A Firestore document may hold 1 MiB: what the before photos use is subtracted, the rest (at most 520KB,
// at least 150KB) is shared by the after photos. One photo keeps the old 350KB cap when it fits.
const DOC_BUDGET = 960 * 1024
export function afterBudgetFor(complaint) {
  const used = getBeforeImages(complaint).reduce((n, x) => n + x.length, 0)
  return Math.max(150 * 1024, Math.min(BEFORE_TOTAL_BYTES, DOC_BUDGET - used))
}

export async function processAfterImages(files, totalBudget = BEFORE_TOTAL_BYTES) {
  const list = (files || []).slice(0, MAX_AFTER_IMAGES)
  if (!list.length) return []
  const maxBytes = Math.min(MAX_BASE64_BYTES, Math.floor(totalBudget / list.length))
  return Promise.all(list.map((f) => processImageToBase64(f.buffer, maxBytes)))
}
