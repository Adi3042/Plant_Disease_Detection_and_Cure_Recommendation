import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { ChangeEvent, DragEvent } from 'react'
import {
  AlertCircle, ArrowRight, Camera, CircleCheck, FlaskConical, ImagePlus, Leaf, LoaderCircle,
  LockKeyhole, Maximize2, ScanLine, Upload, X,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { verifiedResultGuide } from './catalog'
import { Credentials } from './AccountPages'
import { useAccount } from './auth'
import { clearGlow, positionGlow } from './motion'
import exampleImage from './leaf-example.webp'
import { cropOptions, requestPrediction, samplePrediction } from './prediction'
import type { Prediction } from './prediction'
import './prediction.css'

const photoMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp'])
const acceptedFiles = 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp'
const maximumBytes = 10_000_000

type SelectedPhoto =
  | { kind: 'file'; file: File; url: string }
  | { kind: 'sample'; url: string }

type Analysis =
  | { stage: 'idle' | 'processing' }
  | { stage: 'error'; message: string }
  | { stage: 'result'; prediction: Prediction }

function PredictionCard({ result, sample }: { result: Prediction; sample: boolean }) {
  const status = result.status
  const guide = !sample && status === 'likely'
    ? verifiedResultGuide(result.guide_id, result.leaf_class.id)
    : undefined
  const previewGuide = guide?.publication === 'preview'
  const Icon = status === 'healthy' ? CircleCheck : status === 'likely' ? Leaf : AlertCircle
  const title = status === 'uncertain'
    ? 'We couldn’t identify this leaf confidently'
    : sample ? 'This is what a healthy match looks like' : result.leaf_class.label

  return (
    <article className="info-panel prediction-panel" data-result={status}>
      <span className="feature-icon"><Icon size={22} aria-hidden="true" /></span>
      <p className="result-type">{sample ? 'Sample result · Illustration' : 'Local model check'}</p>
      <h2>{title}</h2>
      {status === 'uncertain' ? (
        <p>{result.reason === 'crop_mismatch'
          ? 'The best match differs from your selected crop. Check the crop and try another photo.'
          : 'Try a clearer photo of one leaf in good light.'}</p>
      ) : (
        <>
          {!sample && <p className="result-meta">{result.crop.label} · {status === 'healthy' ? 'Healthy match' : 'Possible match'}</p>}
          <p>{sample
            ? 'This example shows the result layout. Choose your own photo to try local analysis.'
            : status === 'healthy'
              ? 'This photo matches a healthy leaf class. Keep monitoring the plant for changes.'
              : guide
                ? previewGuide ? 'Compare your leaf with the guide preview.' : 'Compare your leaf with the reviewed guide.'
                : 'A reviewed guide for this result is pending.'}</p>
        </>
      )}
      <div className="result-links">
        <Link className="text-link" to={guide ? '/disease-library/' + guide.slug : '/disease-library'}>
          {guide ? (previewGuide ? 'Open guide preview' : 'Read the guide') : 'Browse the library'}
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </article>
  )
}

export function PhotoPicker({ full = false, onScannedPhoto }: {
  full?: boolean
  onScannedPhoto?: (url: string | undefined) => void
}) {
  const { account, loading } = useAccount()
  const accountId = account?.id
  const lastAccount = useRef(accountId)
  const dialog = useRef<HTMLDialogElement>(null)
  const dialogClose = useRef<HTMLButtonElement>(null)
  const [pendingSignIn, setPendingSignIn] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  const chooseButton = useRef<HTMLButtonElement>(null)
  const inFlight = useRef<AbortController | null>(null)
  const [preview, setPreview] = useState<SelectedPhoto | null>(null)
  const [ready, setReady] = useState(false)
  const [crop, setCrop] = useState('')
  const [analysis, setAnalysis] = useState<Analysis>({ stage: 'idle' })
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [dragging, setDragging] = useState(false)
  const [showCamera] = useState(() => window.matchMedia('(pointer: coarse)').matches)
  const sample = preview?.kind === 'sample'
  const analyzing = analysis.stage === 'processing'
  const previewUrl = preview?.kind === 'file' ? preview.url : null

  useEffect(() => () => {
    inFlight.current?.abort()
    inFlight.current = null
  }, [])

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  function resetAnalysis() {
    inFlight.current?.abort()
    inFlight.current = null
    setAnalysis({ stage: 'idle' })
    onScannedPhoto?.(undefined)
  }

  function select(photo: SelectedPhoto) {
    resetAnalysis()
    setError('')
    setReady(false)
    setMessage('Opening your photo.')
    setPreview(photo)
    setPendingSignIn(photo.kind === 'file' && !accountId)
  }

  function choose(files: FileList | null) {
    if (!files?.length) return
    if (files.length !== 1) {
      setError('Choose one leaf photo at a time.')
      return
    }
    const file = files.item(0)
    if (!file || !photoMimeTypes.has(file.type)) {
      setError('Choose a JPEG, PNG, or WebP photo.')
      return
    }
    if (file.size > maximumBytes) {
      setError('Choose a photo that is 10 MB or smaller.')
      return
    }
    select({ kind: 'file', file, url: URL.createObjectURL(file) })
  }

  function onInput(event: ChangeEvent<HTMLInputElement>) {
    choose(event.currentTarget.files)
    event.currentTarget.value = ''
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setDragging(false)
    choose(event.dataTransfer.files)
  }

  function remove() {
    resetAnalysis()
    setPreview(null)
    setPendingSignIn(false)
    setReady(false)
    setError('')
    setMessage('Photo removed.')
    chooseButton.current?.focus()
  }

  async function analyze() {
    if (!preview || !ready || inFlight.current) return
    setError('')
    if (preview.kind === 'sample') {
      setAnalysis({ stage: 'result', prediction: samplePrediction })
      setMessage('Sample result ready.')
      return
    }

    if (!accountId) {
      setPendingSignIn(true)
      return
    }
    const request = new AbortController()
    inFlight.current = request
    setAnalysis({ stage: 'processing' })
    setMessage('Analyzing your leaf…')
    const outcome = await requestPrediction(preview.file, crop, request.signal)
    if (inFlight.current !== request) return
    inFlight.current = null
    if ('error' in outcome) {
      setAnalysis({ stage: 'error', message: outcome.error })
      setMessage('')
      return
    }
    onScannedPhoto?.(preview.url)
    setAnalysis({ stage: 'result', prediction: outcome.prediction })
    setMessage(outcome.prediction.status === 'uncertain' ? 'Analysis complete. The result is uncertain.' : 'Analysis complete.')
  }

  const resumeAnalysis = useEffectEvent(() => {
    setPendingSignIn(false)
    dialog.current?.close()
    void analyze()
  })
  const clearPreviousAccount = useEffectEvent(() => {
    if (lastAccount.current && lastAccount.current !== accountId) remove()
    lastAccount.current = accountId
  })

  useEffect(() => {
    clearPreviousAccount()
  }, [accountId])

  useEffect(() => {
    if (!pendingSignIn || !ready || loading) return
    if (accountId) {
      resumeAnalysis()
    } else if (dialog.current && !dialog.current.open) {
      dialog.current.showModal()
      dialogClose.current?.focus()
    }
  }, [pendingSignIn, ready, loading, accountId])

  const displayedError = error || (analysis.stage === 'error' ? analysis.message : '')

  return (
    <div className={full ? 'detect-grid' : undefined}>
      <section className="photo-picker" aria-label="Preview a leaf photo">
        <div
          className="drop-zone"
          data-dragging={dragging}
          onDragOver={(event) => {
            event.preventDefault()
            event.dataTransfer.dropEffect = 'copy'
            setDragging(true)
          }}
          onDragLeave={(event) => {
            if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) {
              setDragging(false)
            }
          }}
          onDrop={onDrop}
        >
          <input ref={input} type="file" accept={acceptedFiles} hidden onChange={onInput} />
          {showCamera && <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={onInput} />}
          {preview && (
            <div className="photo-preview" data-processing={analyzing}>
              <img
                key={preview.url}
                src={preview.url}
                alt={sample ? 'Illustrated sample leaf' : 'Your selected leaf photo'}
                onLoad={() => {
                  setReady(true)
                  setMessage(sample ? 'Sample ready. Show its example result.' : 'Photo ready. Choose Analyze leaf to continue.')
                }}
                onError={() => {
                  resetAnalysis()
                  setPreview(null)
                  setPendingSignIn(false)
                  setReady(false)
                  setMessage('')
                  setError('We couldn’t open this photo. Try another JPEG, PNG, or WebP.')
                }}
              />
              <button type="button" className="icon-button remove-photo" onClick={remove} aria-label="Remove photo">
                <X size={19} aria-hidden="true" />
              </button>
            </div>
          )}
          <div className="drop-controls">
            <span className="feature-icon upload-icon"><ImagePlus size={22} aria-hidden="true" /></span>
            <div className="upload-copy">
              <strong>{preview?.kind === 'file' ? preview.file.name : sample ? 'Illustrated sample' : 'Drop a leaf photo here'}</strong>
              <small>JPEG, PNG, or WebP · Up to 10 MB</small>
            </div>
            <button
              ref={chooseButton} className="button primary choose-photo" type="button"
              onPointerMove={positionGlow} onPointerLeave={clearGlow}
              onClick={() => input.current?.click()}
            >
              {sample ? 'Upload my photo' : preview ? 'Replace photo' : 'Choose photo'} <Upload size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="picker-actions">
          {showCamera && <button type="button" className="text-link" onClick={() => camera.current?.click()}>
            <Camera size={16} aria-hidden="true" /> Use camera
          </button>}
          <button type="button" className="text-link" onClick={() => select({ kind: 'sample', url: exampleImage })}>
            <FlaskConical size={16} aria-hidden="true" /> Try a sample
          </button>
        </div>
        {preview && (
          <div className="analysis-controls">
            {!sample && (
              <label className="crop-field">Crop (optional)
                <select value={crop} onChange={(event) => {
                  setCrop(event.currentTarget.value)
                  resetAnalysis()
                  setMessage('Crop selection updated.')
                }}>
                  <option value="">Unknown crop</option>
                  {cropOptions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
              </label>
            )}
            <button className="button primary analysis-button" type="button" disabled={!ready || analyzing} onClick={analyze}>
              {analyzing && <LoaderCircle className="analysis-spinner" size={17} aria-hidden="true" />}
              {analyzing ? 'Analyzing…' : sample ? 'Show sample result' : analysis.stage === 'error' ? 'Try again' : 'Analyze leaf'}
            </button>
          </div>
        )}
        <p className={message ? 'photo-feedback' : 'sr-only'} role="status">{message}</p>
        {displayedError && <p className="photo-feedback error-feedback" role="alert">
          <AlertCircle size={16} aria-hidden="true" /> {displayedError}
        </p>}
        <p className="picker-note"><LockKeyhole size={14} aria-hidden="true" /> The preview stays in your browser until analysis starts.</p>
        <dialog ref={dialog} className="example-dialog sign-in-dialog" aria-labelledby="scan-sign-in-title"
          onClose={() => { setPendingSignIn(false); chooseButton.current?.focus() }}>
          <div className="dialog-heading">
            <h2 id="scan-sign-in-title">Sign in to get insights</h2>
            <button ref={dialogClose} className="icon-button" type="button" aria-label="Close sign-in"
              onClick={() => dialog.current?.close()}><X size={21} aria-hidden="true" /></button>
          </div>
          <p>Sign in and Leaf Lab will analyze your selected photo automatically.</p>
          {pendingSignIn && <Credentials inDialog />}
        </dialog>
      </section>
      {analysis.stage === 'result' ? (
        <PredictionCard result={analysis.prediction} sample={sample} />
      ) : full && (
        <article className="info-panel prediction-panel">
          <span className="feature-icon"><ScanLine size={22} aria-hidden="true" /></span>
          <h2>Frame one leaf</h2>
          <p>Use good light and keep the leaf in focus. Try the sample to see the result layout.</p>
          <Link className="text-link" to="/faq">See photo tips <ArrowRight size={16} aria-hidden="true" /></Link>
        </article>
      )}
    </div>
  )
}

export function PhotoExample({ scannedPhoto }: { scannedPhoto?: string }) {
  const source = scannedPhoto ?? exampleImage
  const dialog = useRef<HTMLDialogElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const close = useRef<HTMLButtonElement>(null)

  function openExample() {
    dialog.current?.showModal()
    close.current?.focus()
  }

  return (
    <>
      <figure className="leaf-figure" data-scanned={!!scannedPhoto}>
        <img src={source} alt={scannedPhoto ? 'Your analyzed leaf photo' : 'Green leaf with clear branching veins, centered against a dark background'}
          fetchPriority={scannedPhoto ? 'auto' : 'high'} width="992" height="1240" />
        {!scannedPhoto && <span className="frame-guide" aria-hidden="true"><i /><i /><i /><i /></span>}
        <figcaption>
          <span><ScanLine size={17} aria-hidden="true" /> {scannedPhoto ? 'Analyzed photo' : 'Framing example'}</span>
          <button ref={opener} className="icon-button zoom-button" type="button" onClick={openExample} aria-label={scannedPhoto ? 'Enlarge analyzed photo' : 'Enlarge example photo'}>
            <Maximize2 size={18} aria-hidden="true" />
          </button>
        </figcaption>
      </figure>
      <dialog ref={dialog} className="example-dialog" aria-labelledby="example-title" onClose={() => opener.current?.focus()}>
        <div className="dialog-heading">
          <h2 id="example-title">{scannedPhoto ? 'Analyzed photo' : 'Framing example'}</h2>
          <button ref={close} className="icon-button" type="button" onClick={() => dialog.current?.close()} aria-label={scannedPhoto ? 'Close analyzed photo' : 'Close example'}>
            <X size={21} aria-hidden="true" />
          </button>
        </div>
        <img src={source} alt={scannedPhoto ? 'Your analyzed leaf photo' : 'A single green leaf fills the frame and its veins are clearly visible'} />
        {!scannedPhoto && <p>Center one leaf and keep its surface in focus. This generated image illustrates framing.</p>}
      </dialog>
    </>
  )
}
