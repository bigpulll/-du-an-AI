import { Component, lazy, type ReactNode, Suspense, useEffect, useRef, useState } from 'react'
import type { AgentId } from '../shared/types'
import { time, useNow, usd } from './lib/format'
import { useLive } from './lib/live'
import { href, type PageId, PAGES, usePage } from './lib/route'
import { Approvals } from './pages/Approvals'
import { Costs } from './pages/Costs'
import { AssignDialog, KeyDialog, TaskDialog } from './pages/dialogs'
import { Logs } from './pages/Logs'
import { Orders } from './pages/Orders'
import { Overview } from './pages/Overview'
import { BudgetMeter, NewTask, OpenTask, type PageProps } from './pages/parts'
import { Search } from './pages/Search'
import { Staff } from './pages/Staff'
import { Tasks } from './pages/Tasks'

// Chỉ tải three.js khi mở trang này.
const OfficePage = lazy(() => import('./office/OfficePage'))

const DATA_PAGES: Record<Exclude<PageId, 'van-phong-3d'>, (props: PageProps) => ReactNode> = {
  'tong-quan': Overview,
  lenh: Orders,
  'nhan-su-ai': Staff,
  'cong-viec': Tasks,
  'cho-duyet': Approvals,
  'chi-phi': Costs,
  'nhat-ky': Logs,
}
const PAGE_IDS = Object.keys(PAGES) as PageId[]
/** Bốn trang hay dùng nằm ngay thanh dưới trên điện thoại, còn lại trong "Thêm". */
const MOBILE: PageId[] = ['tong-quan', 'lenh', 'cho-duyet', 'van-phong-3d']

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
  const [assigning, setAssigning] = useState<AgentId | null>(null)
  const [taskId, setTaskId] = useState<number | null>(null)
  const more = useRef<HTMLDetailsElement>(null)
  const main = useRef<HTMLElement>(null)
  const pending = data ? data.approvals.filter((approval) => approval.status === 'pending').length + data.handoffs.length + data.orders.filter((order) => order.questions.length).length : 0

  useEffect(() => {
    document.title = `${PAGES[page]} | Công ty AI`
    more.current?.removeAttribute('open')
    main.current?.scrollTo(0, 0)
  }, [page])

  const DataPage = page === 'van-phong-3d' ? null : DATA_PAGES[page]
  return (
    <OpenTask.Provider value={setTaskId}><NewTask.Provider value={setAssigning}>
      <div className="layout">
        <aside>
          <p className="brand">Công ty AI</p>
          <nav aria-label="Menu chính">{PAGE_IDS.map((id) => <NavLink key={id} id={id} page={page} pending={pending} />)}</nav>
          {data && (
            <a className="aside-budget" href={href('chi-phi')}>
              <span>Hôm nay</span>
              <span>{usd(data.costs.spentUsd)} / {usd(data.costs.limitUsd)}</span>
              <BudgetMeter costs={data.costs} />
            </a>
          )}
        </aside>
        <header className="bar">
          <p className="brand">Công ty AI</p>
          <Search data={data} />
          <button type="button" className="button primary" disabled={!data} onClick={() => setAssigning('pm')}>Giao việc</button>
        </header>
        {link === 'lost' && data ? (
          <p className="banner" role="status">Mất kết nối với backend, đang tự nối lại. Số liệu dưới đây là bản gần nhất.</p>
        ) : data?.mode.missingKey ? (
          <p className="banner" role="status">Chưa có API key nên agent chưa làm việc được. <button type="button" className="link" onClick={() => setAssigning('pm')}>Xem cách đặt key</button></p>
        ) : data?.mode.quotaResetAt ? (
          <p className="banner" role="status">Đã hết lượt gọi {data.mode.provider} hôm nay. Các việc đang chờ tự chạy tiếp khoảng {time(data.mode.quotaResetAt, now)} nếu web vẫn mở.</p>
        ) : null}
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
                <OfficePage paused={assigning !== null || taskId !== null} />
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
      {assigning && data?.mode.missingKey && <KeyDialog missingKey={data.mode.missingKey} workspace={data.workspace} onClose={() => setAssigning(null)} />}
      {assigning && data && !data.mode.missingKey && <AssignDialog data={data} initial={assigning} onClose={() => setAssigning(null)} onCreated={(id, agentId) => { setAssigning(null); if (agentId === 'pm') location.hash = href('lenh'); else setTaskId(id) }} />}
      {taskId !== null && data && <TaskDialog key={taskId} id={taskId} data={data} now={now} onClose={() => setTaskId(null)} />}
    </NewTask.Provider></OpenTask.Provider>
  )
}
