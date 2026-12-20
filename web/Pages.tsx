import {
  Apple, ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, BookOpenText, Bug, Camera, CircleHelp,
  FileText, Flower2, Grape, Layers3, Leaf, Microscope, ShieldCheck, Sprout, Wheat,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { PhotoExample, PhotoPicker } from './PhotoPanel'

const projectUrl = 'https://github.com/Adi3042/Plant_Disease_Detection_and_Cure_Recommendation'
const paperTitle = 'Plant Disease Detection Using CNN and Keras Tuner: A Deep Learning-Based Approach'
const paperUrl = 'https://doi.org/10.1109/INDISCON66021.2025.11252071'

const homeLinks = [
  { to: '/disease-library', title: 'Disease Library', description: 'Browse crop categories.', Icon: BookOpenText },
  { to: '/faq', title: 'Photo tips', description: 'Frame a clear, useful leaf photo.', Icon: Camera },
  { to: '/research', title: 'Research', description: 'Read the published CNN study.', Icon: Microscope },
]

const crops = [
  { id: 'apple', name: 'Apple', Icon: Apple },
  { id: 'corn', name: 'Corn', Icon: Wheat },
  { id: 'grape', name: 'Grape', Icon: Grape },
  { id: 'potato', name: 'Potato', Icon: Sprout },
  { id: 'strawberry', name: 'Strawberry', Icon: Flower2 },
  { id: 'tomato', name: 'Tomato', Icon: Layers3 },
]

function Card({ to, title, description, children }: {
  to: string; title: string; description: string; children: ReactNode
}) {
  return (
    <Link className="feature-card" to={to}>
      <span className="feature-icon">{children}</span>
      <span className="card-copy"><strong>{title}</strong><small>{description}</small></span>
      <ArrowUpRight className="card-arrow" size={19} aria-hidden="true" />
    </Link>
  )
}

export function Home() {
  return (
    <>
      <div className="layout home-hero">
        <div className="hero-content">
          <h1>Analyze <em>a leaf.</em></h1>
          <p className="hero-intro">Start with a clear photo of one leaf. Check its framing and focus in a private preview.</p>
          <PhotoPicker />
        </div>
        <PhotoExample />
      </div>
      <section className="layout home-explore" aria-labelledby="explore-heading">
        <div className="section-heading">
          <h2 id="explore-heading">Explore Leaf Lab</h2>
          <ArrowDown size={20} aria-hidden="true" />
        </div>
        <div className="card-grid">
          {homeLinks.map(({ to, title, description, Icon }) => (
            <Card key={to} to={to} title={title} description={description}><Icon size={22} aria-hidden="true" /></Card>
          ))}
        </div>
      </section>
    </>
  )
}

function ContentPage({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <div className="layout page-shell">
      <header className="page-heading">
        <h1>{title}</h1>
        <p>{intro}</p>
      </header>
      {children}
    </div>
  )
}

function StatusCard({ children }: { children: ReactNode }) {
  return <div className="info-panel">{children}</div>
}

export function Detect() {
  return (
    <ContentPage title="Detect" intro="Preview a leaf photo and check that the whole leaf is in focus.">
      <div className="detect-grid">
        <PhotoPicker />
        <StatusCard>
          <span className="feature-icon"><Leaf size={22} aria-hidden="true" /></span>
          <h2>Analysis is coming</h2>
          <p>You can preview photos now. Live predictions will open after model verification.</p>
          <Link className="text-link" to="/faq">See photo tips <ArrowRight size={16} aria-hidden="true" /></Link>
        </StatusCard>
      </div>
    </ContentPage>
  )
}

export function DiseaseLibrary() {
  return (
    <ContentPage title="Disease Library" intro="Explore crop categories while reviewed guides are in preparation.">
      <div className="card-grid">
        {crops.map(({ id, name, Icon }) => (
          <Card key={id} to={'/disease-library/' + id} title={name} description="Crop overview">
            <Icon size={22} aria-hidden="true" />
          </Card>
        ))}
      </div>
    </ContentPage>
  )
}

export function CropPage() {
  const { cropId } = useParams()
  const crop = crops.find(({ id }) => id === cropId)
  if (!crop) return <NotFound />

  return (
    <ContentPage title={crop.name} intro="We’re preparing a reviewed guide for this crop.">
      <Link className="button secondary" to="/disease-library"><ArrowLeft size={17} aria-hidden="true" /> Back to the library</Link>
    </ContentPage>
  )
}

export function Research() {
  return (
    <ContentPage title="Research" intro="The published study behind the leaf-image classifier.">
      <StatusCard>
        <span className="feature-icon"><FileText size={23} aria-hidden="true" /></span>
        <h2>{paperTitle}</h2>
        <p>Aditya Yadav, Adnan Riyaz and Snehlata · 2025 IEEE INDISCON</p>
        <a className="button primary" href={paperUrl}>View paper on IEEE Xplore <ArrowUpRight size={17} aria-hidden="true" /></a>
      </StatusCard>
    </ContentPage>
  )
}

export function About() {
  return (
    <ContentPage title="About" intro="Leaf Lab is a redesign around an existing plant disease classifier.">
      <StatusCard>
        <span className="feature-icon"><Sprout size={23} aria-hidden="true" /></span>
        <h2>Project contributors</h2>
        <p>Aditya Yadav and Adnan Riyaz developed the project. Dr. Snehlata was the academic mentor.</p>
        <Link className="text-link" to="/research">See the research citation <ArrowRight size={16} aria-hidden="true" /></Link>
      </StatusCard>
    </ContentPage>
  )
}

export function Faq() {
  return (
    <ContentPage title="FAQ" intro="Tips for choosing and previewing a leaf photo.">
      <div className="questions">
        <details open>
          <summary>How should I frame the leaf?</summary>
          <p>Use good light, center one leaf, and keep its surface in focus. A plain background makes framing easier.</p>
        </details>
        <details>
          <summary>Which photo formats can I use?</summary>
          <p>Choose one JPEG, PNG, or WebP photo up to 10 MB.</p>
        </details>
        <details>
          <summary>Can I get a prediction yet?</summary>
          <p>This version supports a local photo preview. Live predictions will follow model verification.</p>
        </details>
      </div>
    </ContentPage>
  )
}

export function Support() {
  return (
    <ContentPage title="Support" intro="Report a problem with Leaf Lab or find help with photo previews.">
      <StatusCard>
        <span className="feature-icon"><Bug size={22} aria-hidden="true" /></span>
        <h2>Report a problem</h2>
        <p>GitHub issues are public. Describe the issue using steps and device information.</p>
        <a className="button primary" href={projectUrl + '/issues'}>Open GitHub issues <ArrowUpRight size={17} aria-hidden="true" /></a>
      </StatusCard>
    </ContentPage>
  )
}

export function Privacy() {
  return (
    <ContentPage title="Privacy" intro="The photo preview runs locally in your browser.">
      <StatusCard>
        <span className="feature-icon"><ShieldCheck size={23} aria-hidden="true" /></span>
        <h2>Photo and theme preferences</h2>
        <p>This shell holds the selected photo in the current view. It keeps your theme preference on this device so it can apply it before the next page load.</p>
      </StatusCard>
    </ContentPage>
  )
}

export function NotFound() {
  return (
    <ContentPage title="Page not found" intro="This address doesn’t match a Leaf Lab page.">
      <Link className="button primary" to="/"><CircleHelp size={18} aria-hidden="true" /> Back to Home</Link>
    </ContentPage>
  )
}
