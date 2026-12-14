import { asyncHandler } from '../utils/asyncHandler.js'
import { listPlaces, listWards } from '../repositories/location.repository.js'

// GET /api/places  -> { places: [{ id, name }] }
export const getPlaces = asyncHandler(async (req, res) => {
  res.json({ places: await listPlaces() })
})

// GET /api/wards?placeId=...  -> { wards: [{ id, name, placeId }] }
export const getWards = asyncHandler(async (req, res) => {
  res.json({ wards: await listWards(String(req.query.placeId || '').trim()) })
})
