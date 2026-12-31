export type CoverageState = 'covered' | 'undetected' | 'pending' | 'unavailable' | 'stale';
export interface PollState { last_success_at: string | null; last_error: string | null; last_fetch_at: string | null }
export const COVERAGE_LABELS: Record<CoverageState,string> = {
  covered: 'Con cobertura', undetected: 'Sin detección', pending: 'Pendiente',
  unavailable: 'Inaccesible', stale: 'Consulta vencida',
};
export function coverageState(covered: boolean, poll: PollState | undefined, firstSeenAt: string, now: Date): CoverageState {
  if (covered) return 'covered';
  if (!poll?.last_fetch_at) return 'pending';
  if (poll.last_error) return 'unavailable';
  const last = Date.parse(poll.last_success_at ?? '');
  if (!Number.isFinite(last) || last < Date.parse(firstSeenAt)) return 'pending';
  if (now.getTime()-last > 2*3600000) return 'stale';
  return 'undetected';
}
export function summarizeCoverage(states: CoverageState[]) {
  const covered = states.filter(s=>s==='covered').length;
  const undetected = states.filter(s=>s==='undetected').length;
  const audited = covered+undetected;
  return {covered,undetected,audited,unknown:states.length-audited,rate:audited?covered/audited:0};
}
