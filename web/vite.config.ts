import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import catalog from './catalog-v0.4.json' with { type: 'json' }
import type { ClassEntry, Guide } from './catalog'

const proxy = { '/api': 'http://127.0.0.1:8000' }
const libraryModule = 'virtual:leaf-library'

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_LEAF_LAB_')
  const showPreviews = command === 'serve' || env.VITE_LEAF_LAB_GUIDE_PREVIEW === '1'

  return {
    plugins: [
      {
        name: 'leaf-lab-guide-publication',
        resolveId(id) {
          if (id === libraryModule) return '\0' + id
        },
        load(id) {
          if (id !== '\0' + libraryModule) return
          const guides = (catalog.guides as Guide[]).filter(({ publication, review }) => {
            if (publication === 'preview') return showPreviews
            return publication === 'published' && !!review.agronomic_reviewer?.trim()
              && !!review.agronomic_approval_on && review.agronomic_approval_on >= review.source_checked_on
          })
          const referenceAssets = (catalog.classes as ClassEntry[])
            .flatMap((entry) => entry.reference_photo ? [entry.reference_photo.asset] : [])
          const assets = [...new Set([
            ...referenceAssets,
            ...guides.flatMap((guide) => guide.photos.map((photo) => photo.asset)),
          ])]
          const imports = assets.map((asset, i) => 'import image' + i + ' from ' + JSON.stringify('/' + asset + '?url'))
          const entries = assets.map((asset, i) => JSON.stringify(asset) + ': image' + i)
          return [
            ...imports,
            'export const imageUrls = {' + entries.join(', ') + '}',
            'export const catalogData = ' + JSON.stringify({ ...catalog, guides }),
          ].join('\n')
        },
      },
      react(),
      tailwindcss(),
    ],
    server: { proxy },
    preview: { proxy },
  }
})
