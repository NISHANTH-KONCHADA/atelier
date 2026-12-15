import '@fontsource-variable/inter'
import '@fontsource/instrument-serif/400.css'
import '@fontsource/instrument-serif/400-italic.css'
import { lazy, StrictMode, Suspense, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { navigate, usePath } from './router'
import { Docs } from './site/Docs'
import { Landing } from './site/Landing'
import { SignIn } from './site/SignIn'
import './styles.css'

const App = lazy(() => import('./App').then((module) => ({ default: module.App })))
const SITE_PATHS = ['/', '/docs', '/login']

function Root() {
  const path = usePath()
  const isApp = path === '/app' || path.startsWith('/app/')
  const isKnown = isApp || SITE_PATHS.includes(path)

  useEffect(() => {
    if (!isKnown) navigate('/', true)
  }, [isKnown])

  if (isApp) {
    return (
      <Suspense fallback={<p className="boot">Loading…</p>}>
        <App />
      </Suspense>
    )
  }
  if (path === '/docs') return <Docs />
  if (path === '/login') return <SignIn />
  return <Landing />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)
