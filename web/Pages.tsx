import {
  ArrowDown, ArrowRight, ArrowUpRight, BookOpenText, Bug, Camera, CircleHelp,
  FileText, Microscope, ShieldCheck, Sprout,
} from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { PhotoExample, PhotoPicker } from './PhotoPanel'
import { catalog } from './catalog'
import { clearGlow, positionGlow } from './motion'

const projectUrl = 'https://github.com/Adi3042/Plant_Disease_Detection_and_Cure_Recommendation'
const paperTitle = 'Plant Disease Detection Using CNN and Keras Tuner: A Deep Learning-Based Approach'
const paperDoi = '10.1109/INDISCON66021.2025.11252071'
const paperUrl = 'https://doi.org/' + paperDoi
const datasetUrl = 'https://www.tensorflow.org/datasets/catalog/plant_village'
const baselineUrl = projectUrl + '/blob/redesign/docs/baseline/README.md'

const homeLinks = [
  { to: '/disease-library', title: 'Disease Library', description: 'Search crops and leaf conditions.', Icon: BookOpenText },
  { to: '/faq', title: 'Photo tips', description: 'Frame a clear, useful leaf photo.', Icon: Camera },
  { to: '/research', title: 'Research', description: 'Read the published CNN study.', Icon: Microscope },
]

function Card({ to, title, description, children }: {
  to: string; title: string; description: string; children: ReactNode
}) {
  return (
    <Link className="feature-card" to={to} onPointerMove={positionGlow} onPointerLeave={clearGlow}>
      <span className="feature-icon">{children}</span>
      <span className="card-copy"><strong>{title}</strong><small>{description}</small></span>
      <ArrowUpRight className="card-arrow" size={19} aria-hidden="true" />
    </Link>
  )
}

export function Home() {
  const [scannedPhoto, setScannedPhoto] = useState<string>()
  return (
    <>
      <div className="hero-scene">
        <div className="layout home-hero">
          <div className="hero-content">
            <h1>Analyze <em>a leaf.</em></h1>
            <p className="hero-intro">Start with a clear photo of one leaf. Check the framing or try the sample.</p>
            <PhotoPicker onScannedPhoto={setScannedPhoto} />
          </div>
          <PhotoExample scannedPhoto={scannedPhoto} />
        </div>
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
      <section className="layout home-contact" aria-labelledby="home-contact-heading">
        <div className="info-panel">
          <h2 id="home-contact-heading">Contact Us</h2>
          <p>Get help with an account, photo upload, or project issue.</p>
          <Link className="text-link" to="/contact">Contact options <ArrowRight size={16} aria-hidden="true" /></Link>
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

export function Detect() {
  return (
    <ContentPage title="Detect" intro="Choose a clear photo of one leaf or try the illustrated sample.">
      <PhotoPicker full />
    </ContentPage>
  )
}

export function Research() {
  return (
    <ContentPage title="Research" intro="The conference paper and the evidence behind Leaf Lab’s local classifier.">
      <article className="info-panel publication-panel">
        <span className="feature-icon"><FileText size={23} aria-hidden="true" /></span>
        <h2><cite>{paperTitle}</cite></h2>
        <p>Aditya Yadav, Adnan Riyaz and Snehlata</p>
        <p>2025 IEEE 6th India Council International Subsections Conference (INDISCON)</p>
        <p className="paper-doi">DOI {paperDoi}</p>
        <a className="button primary" href={paperUrl}>View paper on IEEE Xplore <ArrowUpRight size={17} aria-hidden="true" /></a>
      </article>

      <div className="project-panels">
        <section className="info-panel">
          <h2>Study approach</h2>
          <p>The paper describes a convolutional neural network tuned with Keras Tuner to classify healthy and diseased leaves from images. The study describes its data in the context of PlantVillage.</p>
          <p>The public TensorFlow Datasets catalog has 54,303 images in 38 categories. The repository audit treats that catalog as a separate source from the archive used for the local model export.</p>
          <a className="text-link" href={datasetUrl}>PlantVillage catalog <ArrowUpRight size={16} aria-hidden="true" /></a>
        </section>
        <section className="info-panel">
          <h2>Local model evidence</h2>
          <p>The notebook linked to the {catalog.classes.length}-class TFLite export records 28,041 images and an intended 80/10/10 split by batch. The exact training archive and split membership are missing from the repository.</p>
          <p>Field performance and rejection of unsupported images still need independent testing. A model match is a starting point for checking a leaf.</p>
          <a className="text-link" href={baselineUrl}>Model and dataset audit <ArrowUpRight size={16} aria-hidden="true" /></a>
        </section>
      </div>
    </ContentPage>
  )
}

export function About() {
  return (
    <ContentPage title="About" intro="Leaf Lab helps you compare a leaf photo with the classifier’s supported labels.">
      <div className="project-panels">
        <section className="info-panel">
          <span className="feature-icon"><Sprout size={23} aria-hidden="true" /></span>
          <h2>Project credits</h2>
          <dl className="project-credits">
            <div><dt>Project contributors</dt><dd>Aditya Yadav and Adnan Riyaz</dd></div>
            <div><dt>Academic mentor</dt><dd>Dr. Snehlata</dd></div>
          </dl>
          <Link className="text-link" to="/research">See the paper citation <ArrowRight size={16} aria-hidden="true" /></Link>
        </section>
        <section className="info-panel">
          <h2>What you can explore</h2>
          <p>Try the illustrated result or browse {catalog.classes.length} leaf labels across {catalog.crops.length} crops. If a reviewed guide is pending, the library points you to related entries or a local plant adviser.</p>
          <Link className="text-link" to="/disease-library">Browse the disease library <ArrowRight size={16} aria-hidden="true" /></Link>
        </section>
      </div>
    </ContentPage>
  )
}

export function Faq() {
  return (
    <ContentPage title="FAQ" intro="Get help with leaf photos, local analysis, and results.">
      <div className="questions">
        <details open>
          <summary>How should I frame the leaf?</summary>
          <p>Use good light, center one leaf, and keep the affected area in focus. A plain background makes framing easier.</p>
        </details>
        <details>
          <summary>Which photo formats can I use?</summary>
          <p>Choose one still JPEG, PNG, or WebP photo up to 10 MB. Local analysis also limits photos to 20 megapixels.</p>
        </details>
        <details>
          <summary>Why is analysis unavailable?</summary>
          <p>Real analysis requires the opted-in local API. Sign in to use the local API. Open the setup guide if you’re running Leaf Lab on your computer, or try the illustrated sample.</p>
          <a className="text-link" href={projectUrl + '/tree/redesign/api#run-the-workflow-locally'}>Local API setup <ArrowUpRight size={16} aria-hidden="true" /></a>
        </details>
        <details>
          <summary>What should I do with an uncertain result?</summary>
          <p>Try another clear photo of one leaf. If you selected a crop, check that it matches the photo. A possible match is a starting point for comparison. Ask a qualified local plant adviser if symptoms persist or spread.</p>
          <Link className="text-link" to="/disease-library">Browse the disease library <ArrowRight size={16} aria-hidden="true" /></Link>
        </details>
        <details>
          <summary>Where can I read the study?</summary>
          <p>The Research page links to the 2025 IEEE INDISCON publication and explains the local model’s evaluation limits.</p>
          <Link className="text-link" to="/research">Open Research <ArrowRight size={16} aria-hidden="true" /></Link>
        </details>
        <details>
          <summary>What happens to the photo I choose?</summary>
          <p>The preview stays in the browser. When you choose Analyze leaf, the local API processes the image for that request.</p>
          <Link className="text-link" to="/privacy">Read about photo privacy <ArrowRight size={16} aria-hidden="true" /></Link>
        </details>
      </div>
    </ContentPage>
  )
}

export function Support() {
  return (
    <ContentPage title="Support" intro="Get help using Leaf Lab or report an issue.">
      <div className="project-panels">
        <section className="info-panel">
          <span className="feature-icon"><Bug size={22} aria-hidden="true" /></span>
          <h2>Report an issue</h2>
          <p>GitHub issues are public. Include the page, the steps to reproduce the problem, what you expected, and your browser and device. Leave out personal details, private photos, and credentials.</p>
          <a className="button primary" href={projectUrl + '/issues'}>Open GitHub issues <ArrowUpRight size={17} aria-hidden="true" /></a>
        </section>
        <section className="info-panel">
          <h2>Help with a photo or result</h2>
          <p>Check the supported photo formats, local setup, and steps to try when the model is uncertain.</p>
          <Link className="text-link" to="/faq">Read the FAQ <ArrowRight size={16} aria-hidden="true" /></Link>
        </section>
      </div>
    </ContentPage>
  )
}

export function Contact() {
  return (
    <ContentPage title="Contact Us" intro="Get help with Leaf Lab or report a software issue.">
      <div className="project-panels">
        <section className="info-panel">
          <h2>Project feedback</h2>
          <p>Share bugs and suggestions in the public project tracker. Use a short description and leave out private photos or account details.</p>
          <a className="button primary" href={projectUrl + '/issues'}>Open GitHub issues <ArrowUpRight size={17} aria-hidden="true" /></a>
        </section>
        <section className="info-panel">
          <h2>Account and photo help</h2>
          <Link className="text-link" to="/faq">Read the FAQ <ArrowRight size={16} aria-hidden="true" /></Link>
          <Link className="text-link" to="/reset-password">Reset your password <ArrowRight size={16} aria-hidden="true" /></Link>
        </section>
      </div>
    </ContentPage>
  )
}

export function Privacy() {
  return (
    <ContentPage title="Privacy" intro="How the redesign handles photos, settings, and support.">
      <div className="project-panels">
        <section className="info-panel">
          <span className="feature-icon"><ShieldCheck size={23} aria-hidden="true" /></span>
          <h2>Your leaf photo</h2>
          <p>Choosing a photo opens a preview in your browser. Remove photo clears the selected image from the app. The illustrated sample runs entirely in the browser.</p>
          <p>Analyze leaf sends the photo and any crop you selected to the opted-in local API. It uses a generic upload filename and releases temporary upload data after the request. Photo storage is disabled.</p>
        </section>
        <section className="info-panel">
          <h2>Settings and support</h2>
          <p>The browser remembers your color theme on this device. Leaf Lab stores your account and optional profile details in MongoDB and uses a browser session cookie. Google handles sign-in when you choose that option.</p>
          <p>The support link opens GitHub. Any issue you post there is public.</p>
          <Link className="text-link" to="/support">Open Support <ArrowRight size={16} aria-hidden="true" /></Link>
        </section>
      </div>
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
