import '@fontsource-variable/inter'
import '@fontsource-variable/doto/full.css'
import { lazy, StrictMode, Suspense, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { navigate, usePath } from './router'
import { Docs } from './site/Docs'
import { Landing } from './site/Landing'
import { SignIn } from './site/SignIn'
import './styles.css'

const App = lazy(() => import('./App').then((module) => ({ default: module.App })))
const Share = lazy(() => import('./site/Share').then((module) => ({ default: module.Share })))
const SHARE_PATH = /^\/share\/([\w-]+)$/
const SITE_PATHS = ['/', '/docs', '/login']

function Root() {
  const path = usePath()
  const isApp = path === '/app' || path.startsWith('/app/')
  const shareToken = SHARE_PATH.exec(path)?.[1]
  const isKnown = isApp || shareToken !== undefined || SITE_PATHS.includes(path)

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
  if (shareToken) {
    return (
      <Suspense fallback={<p className="boot">Loading…</p>}>
        <Share token={shareToken} />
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
