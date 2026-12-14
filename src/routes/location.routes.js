import { Router } from 'express'
import { getPlaces, getWards } from '../controllers/location.controller.js'
import { getAppVersion } from '../controllers/appVersion.controller.js'

const router = Router()
// Read-only lists used by the registration form; they hold no personal data.
router.get('/places', getPlaces)
router.get('/wards', getWards)
router.get('/app-version', getAppVersion) // latest app version, for the in-app update popup

export default router
