import { Suspense, lazy, useEffect, useState } from 'react'
import { Overview } from './pages/Overview'
import { Tasks } from './pages/Tasks'

const Office = lazy(() => import('./pages/Office').then((m) => ({ default: m.Office })))

const PAGES = [
  { hash: '#/tong-quan', label: 'Tổng quan', icon: 'M3 5h14M3 10h14M3 15h9', view: <Overview /> },
  { hash: '#/van-phong', label: 'Văn phòng 3D', icon: 'M10 2.5 17 6.5v7L10 17.5 3 13.5v-7zM3 6.5l7 4 7-4M10 10.5v7', view: <Office /> },
  { hash: '#/cong-viec', label: 'Công việc', icon: 'M3 3.5h3.5v13H3zM8.25 3.5h3.5v8h-3.5zM13.5 3.5H17v10h-3.5z', view: <Tasks /> },
]

const currentPage = () => PAGES.find((p) => p.hash === window.location.hash) ?? PAGES[0]

export function App() {
  const [page, setPage] = useState(currentPage)

  useEffect(() => {
    const onChange = () => setPage(currentPage())
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])

  useEffect(() => {
    document.title = `${page.label} | Công Ty AI`
  }, [page])

  return (
    <div className="shell">
      <nav className="menu" aria-label="Menu chính">
        <p className="brand">Công Ty AI</p>
        <ul>
          {PAGES.map((p) => (
            <li key={p.hash}>
              <a href={p.hash} aria-current={p === page ? 'page' : undefined}>
                <svg viewBox="0 0 20 20" aria-hidden="true">
                  <path d={p.icon} />
                </svg>
                {p.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <main>
        <Suspense fallback={<p className="loading">Đang mở văn phòng…</p>}>{page.view}</Suspense>
      </main>
    </div>
  )
}
