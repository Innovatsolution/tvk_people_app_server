import { FieldValue } from '../config/firebase.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { ApiError } from '../utils/apiError.js'
import { generateComplaintId } from '../utils/idGenerator.js'
import { mapComplaint } from '../utils/mapComplaint.js'
import { canGiveFeedback, feedbackClosesOn, FEEDBACK_WINDOW_DAYS } from '../utils/feedbackRules.js'
import { processImageToBase64, processBeforeImages, processAfterImages, afterBudgetFor } from '../utils/imageProcessor.js'
import {
  createComplaint,
  findComplaintByDisplayId,
  listComplaintsByUser,
  updateComplaintByDocId,
} from '../repositories/complaint.repository.js'
import { findUserById } from '../repositories/user.repository.js'
import { notifyComplaintStage } from '../services/complaintNotifier.js'

const VALID_CATEGORIES = ['road', 'light', 'water', 'waste', 'other']
const VALID_STATUSES = ['accepted', 'rejected', 'pending', 'completed']

// Emails the stage change to the office address (MAIL_TO). Fire-and-forget: it runs
// after the response has gone out and can never fail or slow the request - see
// services/complaintNotifier.js.
function emailStage({ complaint, stage, previousStatus, changedBy }) {
  findUserById(complaint.userId)
    .catch(() => null)
    .then((requester) => notifyComplaintStage({ complaint, requester, stage, previousStatus, changedBy }))
}

// GET /api/complaints?status=all|accepted_rejected|pending|completed
export const listComplaints = asyncHandler(async (req, res) => {
  const { status } = req.query
  const complaints = await listComplaintsByUser(req.userId, status)
  res.json({ complaints: complaints.map(mapComplaint) })
})

// GET /api/complaints/:id  (:id is the human-readable TVK_AZK_0001 form)
export const getComplaint = asyncHandler(async (req, res) => {
  const complaint = await findComplaintByDisplayId(req.params.id)
  if (!complaint) throw ApiError.notFound('Complaint not found')
  if (complaint.userId !== req.userId) throw ApiError.forbidden()

  res.json({ complaint: mapComplaint(complaint) })
})

// POST /api/complaints/:id/feedback   body: { feedback }
// The owner can send feedback once, on a completed complaint, within FEEDBACK_WINDOW_DAYS of completion.
export const submitFeedback = asyncHandler(async (req, res) => {
  const complaint = await findComplaintByDisplayId(req.params.id)
  if (!complaint) throw ApiError.notFound('Complaint not found')
  if (complaint.userId !== req.userId) throw ApiError.forbidden()
  if (complaint.status !== 'completed') throw ApiError.badRequest('Feedback can only be sent for a completed complaint')
  if (String(complaint.feedback || '').trim()) throw ApiError.conflict('Feedback has already been sent for this complaint')
  if (!canGiveFeedback(complaint)) {
    const closes = feedbackClosesOn(complaint)
    throw ApiError.badRequest(`Feedback can only be sent within ${FEEDBACK_WINDOW_DAYS} days of completion${closes ? ` (it closed on ${closes.toISOString().slice(0, 10)})` : ''}`)
  }

  const updated = await updateComplaintByDocId(complaint.docId, {
    feedback: String(req.body.feedback).trim(),
    feedbackAt: FieldValue.serverTimestamp(),
  })
  res.json({ complaint: mapComplaint(updated) })
})

// POST /api/complaints  (multipart/form-data)
// fields: category, title, description, ward
// files:  beforeImage (one photo) and/or beforeImages (up to 5) - all optional
export const createComplaintHandler = asyncHandler(async (req, res) => {
  const { category, title, description, ward } = req.body

  if (!VALID_CATEGORIES.includes(category)) {
    throw ApiError.badRequest('Invalid category', [{ field: 'category', message: 'Choose a valid category' }])
  }

  const displayId = await generateComplaintId()
  // Accepts the old single field (beforeImage) and/or the new multi field (beforeImages).
  const files = [...(req.files?.beforeImage || []), ...(req.files?.beforeImages || [])]
  const images = await processBeforeImages(files)
  // One photo is stored exactly like before (a string); several are stored as a list.
  const beforeImageBase64 = images.length === 1 ? images[0] : null
  const beforeImages = images.length > 1 ? images : null

  const complaint = await createComplaint({
    displayId,
    userId: req.userId,
    category,
    title,
    description,
    ward,
    status: 'submitted', // awaiting ward officer review
    statusTimestamps: {},
    beforeImageBase64,
    beforeImages,
    afterImageBase64: null,
    completionMessage: null,
    rejectReason: null,
  })

  emailStage({ complaint, stage: 'submitted' })

  res.status(201).json({ complaint: mapComplaint(complaint) })
})

// PATCH /api/complaints/:id/status  (multipart/form-data)
// fields: status ('accepted' | 'rejected' | 'pending' | 'completed'), rejectReason?
// files:  afterImage (one photo) and/or afterImages (up to 5) - optional, typically attached when status = 'completed'
// Admin-only - see requireAdmin in complaint.routes.js.
export const updateComplaintStatus = asyncHandler(async (req, res) => {
  const { status, rejectReason, completionMessage } = req.body

  if (!VALID_STATUSES.includes(status)) {
    throw ApiError.badRequest('Invalid status', [{ field: 'status', message: 'Choose a valid status' }])
  }
  if (status === 'rejected' && !rejectReason) {
    throw ApiError.badRequest('rejectReason is required when rejecting a complaint')
  }

  const complaint = await findComplaintByDisplayId(req.params.id)
  if (!complaint) throw ApiError.notFound('Complaint not found')

  const patch = { status }

  if (status === 'accepted' || status === 'rejected') {
    patch['statusTimestamps.reviewedAt'] = FieldValue.serverTimestamp()
  }
  if (status === 'pending') {
    patch['statusTimestamps.reviewedAt'] = complaint.statusTimestamps?.reviewedAt || FieldValue.serverTimestamp()
    patch['statusTimestamps.pendingAt'] = FieldValue.serverTimestamp()
  }
  if (status === 'completed') {
    patch['statusTimestamps.completedAt'] = FieldValue.serverTimestamp()
    const files = [...(req.files?.afterImage || []), ...(req.files?.afterImages || [])]
    if (files.length) {
      const images = await processAfterImages(files, afterBudgetFor(complaint))
      // One photo is stored exactly as before (a string); several are stored as a list. The other shape is cleared.
      patch.afterImageBase64 = images.length === 1 ? images[0] : null
      patch.afterImages = images.length > 1 ? images : null
    }
    patch.completionMessage = String(completionMessage || '').trim() || null
  }
  if (status === 'rejected') {
    patch.rejectReason = rejectReason
  }

  const updated = await updateComplaintByDocId(complaint.docId, patch)

  emailStage({ complaint: updated, stage: status, previousStatus: complaint.status, changedBy: req.adminUser })

  res.json({ complaint: mapComplaint(updated) })
})
