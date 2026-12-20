import { useEffect, useRef, useState } from 'react'
import type { DragEvent } from 'react'
import { ImagePlus, LockKeyhole, Maximize2, ScanLine, Upload, X } from 'lucide-react'
import exampleImage from './leaf-example.webp'

const photoMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp'])
const maximumBytes = 10_000_000

export function PhotoPicker() {
  const input = useRef<HTMLInputElement>(null)
  const chooseButton = useRef<HTMLButtonElement>(null)
  const [preview, setPreview] = useState<{ url: string; name: string } | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    const url = preview?.url
    return () => {
      if (url) URL.revokeObjectURL(url)
    }
  }, [preview])

  function choose(files: FileList | null) {
    if (!files?.length) return
    setMessage('')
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
    setError('')
    setMessage('Opening your photo.')
    setPreview({ url: URL.createObjectURL(file), name: file.name })
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setDragging(false)
    choose(event.dataTransfer.files)
  }

  function remove() {
    setPreview(null)
    setError('')
    setMessage('Photo removed.')
    chooseButton.current?.focus()
  }

  return (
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
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
          hidden
          onChange={(event) => {
            choose(event.currentTarget.files)
            event.currentTarget.value = ''
          }}
        />
        {preview && (
          <div className="photo-preview">
            <img
              key={preview.url}
              src={preview.url}
              alt="Your selected leaf photo"
              onLoad={() => setMessage('Photo ready to preview.')}
              onError={() => {
                setPreview(null)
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
            <strong>{preview ? preview.name : 'Drop a leaf photo here'}</strong>
            <small>JPEG, PNG, or WebP · Up to 10 MB</small>
          </div>
          <button ref={chooseButton} className="button primary choose-photo" type="button" onClick={() => input.current?.click()}>
            {preview ? 'Replace photo' : 'Choose photo'} <Upload size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
      <p className={message ? 'photo-feedback' : 'sr-only'} role="status">{message}</p>
      {error && <p className="photo-feedback error-feedback" role="alert">{error}</p>}
      <p className="picker-note"><LockKeyhole size={14} aria-hidden="true" /> Your photo stays in this browser.</p>
    </section>
  )
}

export function PhotoExample() {
  const dialog = useRef<HTMLDialogElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const close = useRef<HTMLButtonElement>(null)

  function openExample() {
    dialog.current?.showModal()
    close.current?.focus()
  }

  return (
    <>
      <figure className="leaf-figure">
        <img src={exampleImage} alt="Green leaf with clear branching veins, centered against a dark background" fetchPriority="high" width="992" height="1240" />
        <span className="frame-guide" aria-hidden="true"><i /><i /><i /><i /></span>
        <figcaption>
          <span><ScanLine size={17} aria-hidden="true" /> Framing example</span>
          <button ref={opener} className="icon-button zoom-button" type="button" onClick={openExample} aria-label="Enlarge example photo">
            <Maximize2 size={18} aria-hidden="true" />
          </button>
        </figcaption>
      </figure>
      <dialog ref={dialog} className="example-dialog" aria-labelledby="example-title" onClose={() => opener.current?.focus()}>
        <div className="dialog-heading">
          <h2 id="example-title">Framing example</h2>
          <button ref={close} className="icon-button" type="button" onClick={() => dialog.current?.close()} aria-label="Close example">
            <X size={21} aria-hidden="true" />
          </button>
        </div>
        <img src={exampleImage} alt="A single green leaf fills the frame and its veins are clearly visible" />
        <p>Center one leaf and keep its surface in focus. This generated image illustrates framing.</p>
      </dialog>
    </>
  )
}
