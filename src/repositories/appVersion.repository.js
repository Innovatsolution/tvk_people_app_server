import { db } from '../config/firebase.js'

// Firestore: collection "current_version", one document, e.g. { version: "1.2" }
// Optional extra fields on that document: apkUrl (download link), force (true = no "Later" button), message (text for the popup).
const col = db.collection('current_version')

export async function getCurrentAppVersion() {
  const snap = await col.limit(1).get()
  if (snap.empty) return null
  return snap.docs[0].data()
}
