import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight, BookOpenText, CameraOff, Check, CircleHelp, Leaf, Maximize2, Search, X,
} from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  catalog, classesBySlug, cropsById, guideForClass, photoUrl, searchLibrary, visibleGuides,
} from './catalog'
import type { ClassEntry, Guide, GuidePhoto } from './catalog'
import './library.css'

const libraryHash = '#disease-library'
type LibraryLink = (name: string, value: string) => { pathname: string; search: string; hash: string }
const kindLabel = { healthy: 'Healthy label', disease: 'Disease label', under_review: 'Label under review' }

function Photo({ photo }: { photo: GuidePhoto }) {
  const [failed, setFailed] = useState(false)
  const url = photoUrl(photo)
  if (!url || failed) {
    return <span className="library-photo-fallback"><CameraOff aria-hidden="true" size={20} /> {photo.alt}</span>
  }
  return <img alt={photo.alt} src={url} loading="lazy" decoding="async" onError={() => setFailed(true)} />
}

function FeaturedGuides({ to }: { to: LibraryLink }) {
  if (!visibleGuides.length) return null
  return (
    <section aria-labelledby="guide-heading" className="library-section">
      <div className="section-heading"><h2 id="guide-heading">Care guides</h2></div>
      <div className="guide-grid">
        {visibleGuides.map((guide) => {
          const entry = classesBySlug.get(guide.slug)
          if (!entry) return null
          const photo = guide.photos[0]
          return (
            <Link key={guide.slug} className="guide-card" to={to('entry', guide.slug)}>
              <div className="guide-card-image">
                {photo ? <Photo photo={photo} /> : <BookOpenText aria-hidden="true" size={27} />}
              </div>
              <div className="guide-card-copy">
                <div>
                  <strong>{entry.label}</strong>
                  <small>{guide.publication === 'preview' ? 'Guide preview' : 'Read guide'}</small>
                </div>
                <ArrowUpRight size={19} aria-hidden="true" />
              </div>
            </Link>
          )
        })}
      </div>
    </section>
  )
}

function ConditionLink({ entry, to }: { entry: ClassEntry; to: LibraryLink }) {
  const hasGuide = !!guideForClass(entry.id)
  const Icon = hasGuide ? BookOpenText : entry.kind === 'healthy' ? Check : Leaf
  return (
    <Link className="condition-link" to={to('entry', entry.slug)}>
      <span className="feature-icon"><Icon aria-hidden="true" size={18} /></span>
      <span className="condition-text">
        <strong>{entry.label}</strong>
        <small>{kindLabel[entry.kind]}{hasGuide ? ' · Guide available' : ''}</small>
      </span>
      <ArrowUpRight className="condition-arrow" aria-hidden="true" size={17} />
    </Link>
  )
}

export function DiseaseLibrary() {
  const { search, hash } = useLocation()
  const navigate = useNavigate()
  const params = new URLSearchParams(search)
  const activeEntry = classesBySlug.get(params.get('entry') ?? '')
  const query = params.get('q') ?? ''
  const chosenCrop = params.get('crop') ?? ''
  const selectedCrop = cropsById.has(chosenCrop) ? chosenCrop : ''
  const status = params.get('status')
  const kind = status === 'healthy' || status === 'disease' ? status : ''
  const matches = searchLibrary(query, selectedCrop, kind)
  const filtered = !!(query || kind || selectedCrop)

  const linkTo: LibraryLink = (name, value) => {
    const next = new URLSearchParams(params)
    if (value) next.set(name, value)
    else next.delete(name)
    if (name === 'crop') next.delete('entry')
    return { pathname: '/', search: next.toString(), hash: libraryHash }
  }

  function changeFilter(name: string, value: string) {
    void navigate({ ...linkTo(name, value), hash }, { replace: true })
  }

  function reset() {
    const next = new URLSearchParams(params)
    for (const key of ['q', 'crop', 'status']) next.delete(key)
    void navigate({ search: next.toString(), hash }, { replace: true })
  }

  return (
    <section className="layout page-shell library-shell" id="disease-library" tabIndex={-1} aria-labelledby="library-title">
      <header className="page-heading library-heading">
        <h2 id="library-title">Disease Library</h2>
        <p>Find a crop, compare symptoms, or browse the model’s leaf labels.</p>
      </header>

      <form className="library-filters" role="search" aria-label="Filter the disease library" onSubmit={(event) => event.preventDefault()}>
        <label className="library-field library-field-search">
          <span>Search conditions</span>
          <span className="library-search-input">
            <Search size={19} aria-hidden="true" />
            <input
              type="search" value={query} placeholder="e.g. tomato early blight"
              onChange={(event) => changeFilter('q', event.currentTarget.value)}
            />
          </span>
        </label>
        <div className="library-field">
          <label htmlFor="library-crop">Crop</label>
          <select id="library-crop" value={selectedCrop} onChange={(event) => changeFilter('crop', event.currentTarget.value)}>
            <option value="">All crops</option>
            {catalog.crops.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
          </select>
        </div>
        <div className="library-field">
          <label htmlFor="library-kind">Label type</label>
          <select id="library-kind" value={kind} onChange={(event) => changeFilter('status', event.currentTarget.value)}>
            <option value="">All labels</option>
            <option value="healthy">Healthy</option>
            <option value="disease">Disease</option>
          </select>
        </div>
        {filtered && matches.length > 0 && (
          <button className="button secondary library-clear" type="button" onClick={reset}>Clear filters</button>
        )}
      </form>

      {!filtered && <FeaturedGuides to={linkTo} />}

      <section aria-labelledby="conditions-heading" className="library-section">
        <div className="section-heading library-results-heading">
          <h2 id="conditions-heading">Conditions by crop</h2>
          <p role="status">{matches.length} {matches.length === 1 ? 'entry' : 'entries'}</p>
        </div>
        {!matches.length ? (
          <div className="info-panel library-empty">
            <span className="feature-icon"><CircleHelp size={23} aria-hidden="true" /></span>
            <h3>No matching entries</h3>
            <p>Try another crop, condition, or spelling.</p>
            <button className="button primary" type="button" onClick={reset}>Clear filters</button>
          </div>
        ) : catalog.crops.map((option) => {
          const entries = matches.filter((entry) => entry.crop_id === option.id)
          if (!entries.length) return null
          return (
            <section className="crop-group" key={option.id} aria-label={option.label}>
              <h3><Link to={linkTo('crop', option.id)}>{option.label}</Link></h3>
              <ul className="condition-grid">
                {entries.map((entry) => <li key={entry.id}><ConditionLink entry={entry} to={linkTo} /></li>)}
              </ul>
            </section>
          )
        })}
      </section>
      {activeEntry && <LibraryEntry key={activeEntry.slug} entry={activeEntry} to={linkTo}
        onDismiss={() => changeFilter('entry', '')} />}
    </section>
  )
}

function Gallery({ photos }: { photos: GuidePhoto[] }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  const [selected, setSelected] = useState<GuidePhoto | null>(null)
  if (!photos.length) {
    return <aside className="info-panel"><p>A reference photo is unavailable. Compare using the symptom descriptions.</p></aside>
  }

  return (
    <section className="guide-gallery" aria-label="Reference photo gallery">
      {photos.map((photo, index) => (
        <figure className="gallery-item" key={photo.asset}>
          <button type="button" className="gallery-image" aria-label={'Enlarge photo ' + (index + 1)} onClick={(event) => {
            trigger.current = event.currentTarget
            setSelected(photo)
            dialog.current?.showModal()
            close.current?.focus()
          }}>
            <Photo photo={photo} />
            <span className="gallery-zoom"><Maximize2 size={18} aria-hidden="true" /></span>
          </button>
          <figcaption>
            <span>{photo.credit}</span>
            <span><a href={photo.source_url}>Image source</a><a href={photo.license_url}>{photo.license}</a></span>
            <small>{photo.changes}</small>
          </figcaption>
        </figure>
      ))}
      <dialog
        ref={dialog} className="example-dialog gallery-dialog" aria-labelledby="gallery-dialog-title"
        onCancel={(event) => event.stopPropagation()}
        onClose={() => { setSelected(null); trigger.current?.focus() }}
      >
        <div className="dialog-heading">
          <h2 id="gallery-dialog-title">Reference photo</h2>
          <button className="icon-button" ref={close} type="button" aria-label="Close photo" onClick={() => dialog.current?.close()}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        {selected && <><Photo key={selected.asset} photo={selected} /><p>{selected.alt}</p></>}
      </dialog>
    </section>
  )
}

function GuideContent({ guide, reference }: { guide: Guide; reference?: GuidePhoto }) {
  const sections = [
    { title: 'Symptoms', items: guide.symptoms },
    { title: 'Prevention', items: guide.prevention },
    { title: 'What to do next', items: guide.next_steps },
  ]
  return (
    <>
      <div className="guide-body">
        <div className="guide-copy">
          {sections.map(({ title, items }) => (
            <section key={title}>
              <h2>{title}</h2>
              <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul>
            </section>
          ))}
          <section className="info-panel guide-advice">
            <h2>When to ask for help</h2>
            <p>{guide.seek_help}</p>
          </section>
        </div>
        <Gallery photos={guide.photos.length ? guide.photos : reference ? [reference] : []} />
      </div>
      <section className="guide-sources" aria-labelledby="guide-sources">
        <h2 id="guide-sources">Sources</h2>
        <p>Sources checked <time dateTime={guide.review.source_checked_on}>
          {new Intl.DateTimeFormat('en-IN', { dateStyle: 'long', timeZone: 'UTC' })
            .format(new Date(guide.review.source_checked_on + 'T00:00:00Z'))}
        </time>. {guide.review.region}</p>
        {guide.review.agronomic_approval_on && (
          <p>Approved by {guide.review.agronomic_reviewer} on <time dateTime={guide.review.agronomic_approval_on}>
            {guide.review.agronomic_approval_on}
          </time>.</p>
        )}
        <ul>
          {guide.sources.map((source) => (
            <li key={source.url}><a className="text-link" href={source.url}>
              {source.title} · {source.publisher} <ArrowUpRight size={15} aria-hidden="true" />
            </a></li>
          ))}
        </ul>
      </section>
    </>
  )
}

function LibraryEntry({ entry, to, onDismiss }: { entry: ClassEntry; to: LibraryLink; onDismiss: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  const guide = guideForClass(entry.id)
  const cropName = cropsById.get(entry.crop_id)?.label

  useEffect(() => {
    const panel = dialog.current
    const opener = document.activeElement
    const library = document.getElementById('disease-library')
    if (opener === document.body) library?.scrollIntoView({ behavior: 'instant' })
    panel?.showModal()
    close.current?.focus()
    return () => {
      panel?.close()
      if (opener instanceof HTMLElement && opener !== document.body && opener.isConnected) {
        opener.focus({ preventScroll: true })
      } else {
        library?.focus({ preventScroll: true })
      }
    }
  }, [])

  return (
    <dialog ref={dialog} className="library-dialog" aria-labelledby="entry-title"
      onCancel={(event) => { event.preventDefault(); onDismiss() }}>
      <article className="library-detail">
        <header className="page-heading guide-heading">
          <button ref={close} className="icon-button entry-close" type="button" aria-label="Close entry" onClick={onDismiss}>
            <X size={21} aria-hidden="true" />
          </button>
          <p className="guide-eyebrow">{cropName} · {kindLabel[entry.kind]}</p>
          <h2 id="entry-title">{entry.label}</h2>
          {guide && <p>{guide.summary}</p>}
        </header>
        {guide?.publication === 'preview' && (
          <p className="guide-preview-note"><BookOpenText size={18} aria-hidden="true" />
            Guide preview. Sources and image credits are checked. Agronomic approval is pending.
          </p>
        )}
        {guide ? <GuideContent guide={guide} reference={entry.reference_photo} /> : (
          <div className="guide-body">
            <section className="info-panel">
              <h2>Reviewed guide pending</h2>
              <p>{entry.kind === 'healthy'
                ? 'A healthy label describes the photo match. Keep monitoring for changes.'
                : 'Explore the crop’s other entries or ask a local plant adviser about the symptoms.'}</p>
              <Link className="text-link" to={to('crop', entry.crop_id)}>
                Browse {cropName} <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
            </section>
            {entry.reference_photo && <Gallery photos={[entry.reference_photo]} />}
          </div>
        )}
      </article>
    </dialog>
  )
}
