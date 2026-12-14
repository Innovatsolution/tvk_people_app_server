import { asyncHandler } from '../utils/asyncHandler.js'
import { getCurrentAppVersion } from '../repositories/appVersion.repository.js'

// Where the new APK is downloaded from (the Firestore document can override it with its own apkUrl).
const DEFAULT_APK_URL = process.env.APP_APK_URL
  || 'https://github.com/Innovatsolution/tvk_people_app_server/raw/refs/heads/main/apk/' + encodeURIComponent('மக்கள் நலன்.apk')

// GET /api/app-version  (public - the app asks this when it opens, before login)
// -> { version: "1.2" | null, apkUrl, force, message }
export const getAppVersion = asyncHandler(async (req, res) => {
  const doc = await getCurrentAppVersion()
  const version = doc && doc.version != null ? String(doc.version).trim() : ''
  res.json({
    version: version || null,
    apkUrl: String(doc?.apkUrl || '').trim() || DEFAULT_APK_URL,
    force: doc?.force === true,
    message: String(doc?.message || '').trim() || null,
  })
})
