import { useMemo } from 'react'
import { useLive } from '../lib/live'
import { inOffice } from './agents'

export function useOffice() {
  const { data, link } = useLive()
  const agents = useMemo(() => inOffice(data?.agents ?? [], data?.approvals ?? []), [data])
  return { agents, link }
}
