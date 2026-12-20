const optionalCrops = [
  ['apple', 'Apple'], ['blueberry', 'Blueberry'], ['cherry', 'Cherry'], ['corn', 'Corn (maize)'],
  ['grape', 'Grape'], ['orange', 'Orange'], ['peach', 'Peach'], ['pepper', 'Bell pepper'],
  ['potato', 'Potato'], ['raspberry', 'Raspberry'], ['rice', 'Rice'], ['soybean', 'Soybean'],
  ['squash', 'Squash'], ['strawberry', 'Strawberry'], ['sugarcane', 'Sugarcane'], ['tomato', 'Tomato'],
] as const

export const cropOptions = optionalCrops

type Finding = { id: string; label: string }
type UncertainReason = 'weak_match' | 'crop_mismatch'

export type Prediction =
  | { status: 'healthy' | 'likely'; model_version: string; leaf_class: Finding; crop: Finding; guide_id: string | null }
  | { status: 'uncertain'; model_version: string; reason: UncertainReason }

export const samplePrediction: Prediction = {
  status: 'healthy',
  model_version: 'illustrated-demo',
  leaf_class: { id: 'sample-healthy', label: 'Healthy leaf' },
  crop: { id: 'sample', label: 'Illustrated leaf' },
  guide_id: null,
}

type Outcome = { prediction: Prediction } | { error: string }

const errorMessages: Readonly<Record<number, string>> = {
  400: 'We couldn’t read this photo or crop selection. Check both and try again.',
  413: 'Choose a photo up to 10 MB and under 20 megapixels.',
  415: 'Choose one still JPEG, PNG, or WebP photo.',
  429: 'Please wait a moment before analyzing another photo.',
}

const unavailable = 'Analysis is temporarily unavailable. Your photo is still selected.'
const disconnected = 'Check your connection, then try again.'

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function finding(value: unknown): value is Finding {
  return record(value) && typeof value.id === 'string' && typeof value.label === 'string'
}

function parseResult(value: unknown): Prediction | undefined {
  if (!record(value) || typeof value.model_version !== 'string') return
  const { status, model_version, reason, leaf_class, crop, guide_id } = value
  if (status === 'uncertain' && (reason === 'weak_match' || reason === 'crop_mismatch')) {
    return { status, model_version, reason }
  }
  if ((status === 'healthy' || status === 'likely') && finding(leaf_class) && finding(crop)) {
    return { status, model_version, leaf_class, crop, guide_id: typeof guide_id === 'string' ? guide_id : null }
  }
}

export async function requestPrediction(file: File, crop: string, signal: AbortSignal): Promise<Outcome> {
  const form = new FormData()
  const extension = file.type === 'image/jpeg' ? 'jpg' : file.type.slice('image/'.length)
  form.append('image', file, 'leaf.' + extension)
  if (crop) form.append('crop_id', crop)

  let response: Response
  try {
    response = await fetch('/api/v1/predictions', {
      method: 'POST',
      body: form,
      signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]),
    })
  } catch (error) {
    return { error: error instanceof DOMException && error.name === 'TimeoutError' ? unavailable : disconnected }
  }
  if (!response.ok) return { error: errorMessages[response.status] ?? unavailable }

  const json: unknown = await response.json().catch(() => null)
  const prediction = parseResult(json)
  return prediction ? { prediction } : { error: unavailable }
}
