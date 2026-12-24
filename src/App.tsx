import { Component, lazy, Suspense, type ReactNode } from 'react'

// Chỉ tải three.js khi mở trang này.
const OfficePage = lazy(() => import('./office/OfficePage'))

class PageErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="notice" role="alert">
        <h2>Không mở được văn phòng 3D</h2>
        <p>Trình duyệt có thể đang tắt tăng tốc đồ hoạ (WebGL). Bật lại trong phần cài đặt, hoặc mở bằng trình duyệt khác.</p>
        <button type="button" className="button" onClick={() => location.reload()}>
          Tải lại trang
        </button>
      </div>
    )
  }
}

export function App() {
  return (
    <div className="shell">
      <header className="topbar">
        <h1>Văn phòng 3D</h1>
        <span>Công ty AI</span>
      </header>
      <main className="stage">
        <PageErrorBoundary>
          <Suspense fallback={<div className="notice" role="status">Đang mở văn phòng…</div>}>
            <OfficePage />
          </Suspense>
        </PageErrorBoundary>
      </main>
    </div>
  )
}
