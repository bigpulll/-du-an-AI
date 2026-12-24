import { Component, lazy, type ReactNode, Suspense, useEffect, useRef, useState } from 'react'
import { useNow, usd } from './lib/format'
import { useLive } from './lib/live'
import { href, type PageId, PAGES, usePage } from './lib/route'
import { Approvals } from './pages/Approvals'
import { Costs } from './pages/Costs'
import { AssignDialog, TaskDialog } from './pages/dialogs'
import { Logs } from './pages/Logs'
import { Overview } from './pages/Overview'
import { BudgetMeter, OpenTask, type PageProps } from './pages/parts'
import { Search } from './pages/Search'
import { Staff } from './pages/Staff'
import { Tasks } from './pages/Tasks'

// Chỉ tải three.js khi mở trang này.
const OfficePage = lazy(() => import('./office/OfficePage'))

const DATA_PAGES: Record<Exclude<PageId, 'van-phong-3d'>, (props: PageProps) => ReactNode> = {
  'tong-quan': Overview,
  'nhan-su-ai': Staff,
  'cong-viec': Tasks,
  'cho-duyet': Approvals,
  'chi-phi': Costs,
  'nhat-ky': Logs,
}
const PAGE_IDS = Object.keys(PAGES) as PageId[]
/** Bốn trang hay dùng nằm ngay thanh dưới trên điện thoại, còn lại trong "Thêm". */
const MOBILE: PageId[] = ['tong-quan', 'cong-viec', 'cho-duyet', 'van-phong-3d']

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

function NavLink({ id, page, pending }: { id: PageId; page: PageId; pending: number }) {
  return (
    <a href={href(id)} aria-current={id === page ? 'page' : undefined}>
      {PAGES[id]}
      {id === 'cho-duyet' && pending > 0 && <span className="count" aria-label={`${pending} việc`}>{pending}</span>}
    </a>
  )
}

export function App() {
  const page = usePage()
  const { link, data } = useLive()
  const now = useNow()
  const [assigning, setAssigning] = useState(false)
  const [taskId, setTaskId] = useState<number | null>(null)
  const more = useRef<HTMLDetailsElement>(null)
  const main = useRef<HTMLElement>(null)
  const pending = data ? data.approvals.filter((approval) => approval.status === 'pending').length + data.handoffs.length : 0

  useEffect(() => {
    document.title = `${PAGES[page]} | Công ty AI`
    more.current?.removeAttribute('open')
    main.current?.scrollTo(0, 0)
  }, [page])

  const DataPage = page === 'van-phong-3d' ? null : DATA_PAGES[page]
  return (
    <OpenTask.Provider value={setTaskId}>
      <div className="layout">
        <aside>
          <p className="brand">Công ty AI</p>
          <nav aria-label="Menu chính">{PAGE_IDS.map((id) => <NavLink key={id} id={id} page={page} pending={pending} />)}</nav>
          {data && (
            <a className="aside-budget" href={href('chi-phi')}>
              <span>Hôm nay{data.mode.simulated && ', giả lập'}</span>
              <span>{usd(data.costs.spentUsd)}{data.costs.enforced && ` / ${usd(data.costs.limitUsd)}`}</span>
              {data.costs.enforced && <BudgetMeter costs={data.costs} simulated={data.mode.simulated} />}
            </a>
          )}
        </aside>
        <header className="bar">
          <p className="brand">Công ty AI</p>
          <Search data={data} />
          {data?.mode.simulated && <a className="simulated" href={href('chi-phi')} title="Agent đang trả lời mẫu. Chọn model thật bằng AI_PROVIDER trong .env">Giả lập</a>}
          <button type="button" className="button primary" disabled={!data} onClick={() => setAssigning(true)}>Giao việc</button>
        </header>
        {link === 'lost' && data && <p className="lost" role="status">Mất kết nối với backend, đang tự nối lại. Số liệu dưới đây là bản gần nhất.</p>}
        {DataPage ? (
          <main className="page" ref={main} key={page}>
            {data ? <DataPage data={data} now={now} /> : link === 'connecting' ? (
              <div className="notice" role="status">Đang tải dữ liệu…</div>
            ) : (
              <div className="notice" role="alert">
                <h2>Chưa nối được với backend</h2>
                <p>Mở cửa sổ dòng lệnh ở thư mục dự án và chạy <code>npm run dev</code>. Trang này sẽ tự hiện dữ liệu khi backend chạy.</p>
              </div>
            )}
          </main>
        ) : (
          <main className="stage">
            <PageErrorBoundary>
              <Suspense fallback={<div className="notice" role="status">Đang mở văn phòng…</div>}>
                <OfficePage paused={assigning || taskId !== null} />
              </Suspense>
            </PageErrorBoundary>
          </main>
        )}
        <nav className="bottom" aria-label="Menu chính">
          {MOBILE.map((id) => <NavLink key={id} id={id} page={page} pending={pending} />)}
          <details ref={more}>
            <summary aria-current={MOBILE.includes(page) ? undefined : 'page'}>Thêm</summary>
            <div>{PAGE_IDS.filter((id) => !MOBILE.includes(id)).map((id) => <NavLink key={id} id={id} page={page} pending={pending} />)}</div>
          </details>
        </nav>
      </div>
      {assigning && data && <AssignDialog data={data} onClose={() => setAssigning(false)} onCreated={(id) => { setAssigning(false); setTaskId(id) }} />}
      {taskId !== null && data && <TaskDialog key={taskId} id={taskId} data={data} now={now} onClose={() => setTaskId(null)} />}
    </OpenTask.Provider>
  )
}
