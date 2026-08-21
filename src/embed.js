/*
 * Entry point for the embeddable build: the same app, mounted into a host
 * page's element instead of owning the document.
 *
 * Vue is external here and expected on `window.Vue`, so a page embedding
 * several tools loads one copy of the framework between them.
 */

import { createApp } from 'vue'
import App from './App.vue'
import './embed.css'

const DEFAULT_TARGET = '#hackdiet'

/**
 * Where to mount, in order of decreasing explicitness: the argument, the
 * `data-mount` attribute on the script tag that loaded this bundle, then the
 * default element id.
 */
function resolveTarget(target) {
  if (target) return typeof target === 'string' ? document.querySelector(target) : target

  const script = document.querySelector('script[data-hackdiet-mount]')
  const selector = script?.getAttribute('data-hackdiet-mount')

  return document.querySelector(selector || DEFAULT_TARGET)
}

/**
 * Mount the tracker. Returns the Vue app, or null when the host page has no
 * element to mount into — a missing container is the host's markup to fix, not
 * grounds for throwing inside their page.
 */
export function mount(target) {
  const el = resolveTarget(target)

  if (!el) {
    console.error(
      `Hacker's Diet: no element to mount into (looked for "${DEFAULT_TARGET}"). ` +
        'Add the container, or point at another one with data-hackdiet-mount on the script tag.'
    )
    return null
  }

  const app = createApp(App)
  app.mount(el)
  return app
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => mount())
} else {
  mount()
}
