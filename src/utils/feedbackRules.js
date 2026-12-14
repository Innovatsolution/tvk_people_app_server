// Feedback can be left on a COMPLETED complaint from the moment it is completed until FEEDBACK_WINDOW_DAYS
// (default 15) days later. It can be sent once per complaint.
export const FEEDBACK_WINDOW_DAYS = Math.max(0, Number(process.env.FEEDBACK_WINDOW_DAYS ?? process.env.FEEDBACK_WAIT_DAYS ?? 15) || 0)
const DAY_MS = 24 * 60 * 60 * 1000

const toDate = (v) => (!v ? null : v.toDate ? v.toDate() : new Date(v))

// When the complaint was completed (falls back to its last update / creation for older documents).
export function completedOn(complaint) {
  return toDate(complaint.statusTimestamps?.completedAt) || toDate(complaint.updatedAt) || toDate(complaint.createdAt)
}

// Last moment feedback is accepted.
export function feedbackClosesOn(complaint) {
  const done = completedOn(complaint)
  return done ? new Date(done.getTime() + FEEDBACK_WINDOW_DAYS * DAY_MS) : null
}

export function canGiveFeedback(complaint, now = new Date()) {
  if (complaint.status !== 'completed') return false
  if (String(complaint.feedback || '').trim()) return false // already sent
  const closes = feedbackClosesOn(complaint)
  return Boolean(closes) && now <= closes
}
