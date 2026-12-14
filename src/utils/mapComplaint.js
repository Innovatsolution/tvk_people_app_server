import { buildSteps } from './statusSteps.js'
import { getBeforeImages, getAfterImages } from './imageProcessor.js'
import { canGiveFeedback } from './feedbackRules.js'

function formatListDate(date) {
  if (!date) return null
  const d = date.toDate ? date.toDate() : new Date(date)
  const datePart = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
  const timePart = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
  return `${datePart} · ${timePart}`
}

// opts.allImages=false (admin list): only the first photo + a count, to keep the list response small.
export function mapComplaint(complaint, opts = {}) {
  const allImages = opts.allImages !== false
  const {
    displayId,
    category,
    title,
    description,
    ward,
    status,
    createdAt,
    statusTimestamps,
    rejectReason,
    completionMessage,
    feedback,
    feedbackAt,
  } = complaint
  const before = getBeforeImages(complaint)
  const after = getAfterImages(complaint)

  return {
    id: displayId,
    category,
    title,
    description,
    location: ward,
    date: formatListDate(createdAt),
    status,
    hasBeforeImage: before.length > 0,
    hasAfterImage: after.length > 0,
    // Already a data: URI (see utils/imageProcessor.js) - usable directly as an <img> src.
    beforeImageUrl: before[0] || null, // first photo (unchanged field for old clients)
    beforeImageUrls: allImages ? before : before.slice(0, 1), // list of photos
    beforeImageCount: before.length,
    afterImageUrl: after[0] || null, // first photo (unchanged field for old clients)
    afterImageUrls: allImages ? after : after.slice(0, 1),
    afterImageCount: after.length,
    rejectReason: rejectReason || null,
    completionMessage: completionMessage || null,
    // Citizen feedback after completion: empty (null) until the citizen sends it; older documents simply lack the field.
    feedback: String(feedback || '').trim() || null,
    feedbackDate: formatListDate(feedbackAt),
    canGiveFeedback: canGiveFeedback(complaint),
    steps: buildSteps(status, statusTimestamps),
  }
}
