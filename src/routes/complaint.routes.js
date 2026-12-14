import { Router } from 'express'
import { body, param, query } from 'express-validator'
import { validate } from '../middleware/validate.js'
import { requireAuth } from '../middleware/auth.js'
import { requireAdmin } from '../middleware/requireAdmin.js'
import { upload } from '../middleware/upload.js'
import {
  listComplaints,
  getComplaint,
  createComplaintHandler,
  updateComplaintStatus,
  submitFeedback,
} from '../controllers/complaint.controller.js'

const router = Router()

router.use(requireAuth)

router.get(
  '/',
  [query('status').optional().isIn(['all', 'accepted_rejected', 'pending', 'completed'])],
  validate,
  listComplaints
)

router.get('/:id', [param('id').notEmpty()], validate, getComplaint)

router.post(
  '/:id/feedback',
  [param('id').notEmpty(), body('feedback').trim().notEmpty().withMessage('Please write your feedback').isLength({ max: 1000 }).withMessage('Feedback can be at most 1000 characters')],
  validate,
  submitFeedback
)

router.post(
  '/',
  upload.fields([
    { name: 'beforeImage', maxCount: 1 }, // existing single-photo field (old app builds)
    { name: 'beforeImages', maxCount: 5 }, // new: several photos
  ]),
  [
    body('category').isIn(['road', 'light', 'water', 'waste', 'other']).withMessage('Choose a valid category'),
    body('title').trim().notEmpty().withMessage('Title is required'),
    body('description').trim().notEmpty().withMessage('Description is required'),
    body('ward').trim().notEmpty().withMessage('Ward / location is required'),
  ],
  validate,
  createComplaintHandler
)

// Ward-officer / admin action - only admins may move a complaint through its
// status lifecycle. requireAdmin runs after requireAuth (applied above via
// router.use), so this checks the caller's role on top of their session.
router.patch(
  '/:id/status',
  requireAdmin,
  upload.fields([
    { name: 'afterImage', maxCount: 1 }, // existing single-photo field
    { name: 'afterImages', maxCount: 5 }, // new: several photos
  ]),
  [
    param('id').notEmpty(),
    body('status').isIn(['accepted', 'rejected', 'pending', 'completed']).withMessage('Choose a valid status'),
    body('rejectReason').optional().trim(),
    body('completionMessage').optional().trim().isLength({ max: 1000 }).withMessage('Message can be at most 1000 characters'),
  ],
  validate,
  updateComplaintStatus
)

export default router
