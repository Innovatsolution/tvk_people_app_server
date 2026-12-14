// Optional helper: creates the Tamil places and wards 1-15 in Firestore (only if the collections are empty).
// Run once:  node scripts/seed-locations.js     (you can also add/edit the documents by hand in the Firebase console)
import 'dotenv/config'
import { db } from '../src/config/firebase.js'

const PLACES = ['ஆழ்வார்குறிச்சி', 'வள்ளுவர் நகர்', 'பரும்பு', 'வாகைகுளம்', 'செங்கானூர்', 'வேம்படி தெரு', 'செட்டிகுளம்', 'கல்யாணிபுரம்']

if (!(await db.collection('places').limit(1).get()).empty) console.log('places already has documents - skipped')
else {
  for (const [i, name] of PLACES.entries()) await db.collection('places').add({ name, order: i + 1, active: true })
  console.log(`created ${PLACES.length} places`)
}
if (!(await db.collection('wards').limit(1).get()).empty) console.log('wards already has documents - skipped')
else {
  for (let n = 1; n <= 15; n++) await db.collection('wards').add({ name: `வார்டு ${n}`, number: n, order: n, active: true })
  console.log('created wards 1-15')
}
process.exit(0)
