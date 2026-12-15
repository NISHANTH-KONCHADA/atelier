import '@fontsource-variable/inter'
import '@fontsource/instrument-serif/400.css'
import '@fontsource/instrument-serif/400-italic.css'
import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { usePath } from './router'
import { Docs } from './site/Docs'
import { Landing } from './site/Landing'
import { SignIn } from './site/SignIn'
import './styles.css'

const App = lazy(() => import('./App').then((module) => ({ default: module.App })))

function Root() {
  const path = usePath()
  if (path === '/app' || path.startsWith('/app/')) {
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
