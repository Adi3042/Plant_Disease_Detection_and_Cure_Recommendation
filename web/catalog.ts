import { catalogData, imageUrls } from 'virtual:leaf-library'

export type Crop = { id: string; label: string; aliases: string[] }
export type ClassEntry = {
  id: string; index: number; original_label: string; slug: string; label: string; crop_id: string
  kind: 'healthy' | 'disease' | 'under_review'; aliases: string[]; reference_photo?: GuidePhoto
}
export type GuidePhoto = {
  asset: string; alt: string; credit: string; title: string; source_url: string
  license: string; license_url: string; changes: string
}
type GuideSource = { title: string; publisher: string; url: string }
export type Guide = {
  slug: string; class_ids: string[]; publication: 'preview' | 'published'
  review: { source_checked_on: string; agronomic_approval_on: string | null; agronomic_reviewer: string | null; region: string }
  summary: string; symptoms: string[]; prevention: string[]; next_steps: string[]; seek_help: string
  sources: GuideSource[]; photos: GuidePhoto[]
}

export const catalog = catalogData as { version: string; crops: Crop[]; classes: ClassEntry[]; guides: Guide[] }
export const cropsById = new Map(catalog.crops.map((crop) => [crop.id, crop]))
export const classesBySlug = new Map(catalog.classes.map((entry) => [entry.slug, entry]))

export const visibleGuides = catalog.guides
const guidesBySlug = new Map(visibleGuides.map((guide) => [guide.slug, guide]))
const guidesByClass = new Map(visibleGuides.flatMap((guide) => guide.class_ids.map((id) => [id, guide] as const)))

export function guideForClass(classId: string) {
  return guidesByClass.get(classId)
}

export function verifiedResultGuide(slug: string | null, classId: string) {
  const guide = slug ? guidesBySlug.get(slug) : undefined
  return guide?.class_ids.includes(classId) ? guide : undefined
}

export function photoUrl(photo: GuidePhoto) {
  return imageUrls[photo.asset]
}

export function libraryTitle(slug: string) {
  return cropsById.get(slug)?.label ?? classesBySlug.get(slug)?.label
}

function normalize(value: string) {
  return value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^a-z0-9]+/g, ' ').trim()
}

export function searchLibrary(query: string, cropId: string, kind: string) {
  const terms = normalize(query).split(' ').filter(Boolean)
  return catalog.classes.filter((entry) => {
    if (cropId && entry.crop_id !== cropId) return false
    if (kind && entry.kind !== kind) return false
    const crop = cropsById.get(entry.crop_id)
    const names = normalize([entry.label, entry.original_label, ...entry.aliases, crop?.label ?? '', ...(crop?.aliases ?? [])].join(' '))
    return terms.every((term) => names.includes(term))
  })
}
