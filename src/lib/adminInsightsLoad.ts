/**
 * 본사 고객 인사이트 — 지점별 행을 NAS 에서 읽어 온다 (12-08).
 * 서버에 새 집계 API 를 두지 않고 이미 있는 `/api/admin/data/:branchId/:collection`(슈퍼어드민 전용, 한 번에 200행)을
 * 끝까지 넘겨 읽는다 → 서버 재배포 없이 바로 쓴다. 지점이 수십 곳을 넘어 느려지면 서버 집계로 옮긴다(NEXT-ACTION 에 적음).
 */
import { fetchAdminAnalytics, fetchAdminBranchData } from './adminApi';
import { adminListUsers } from './authApi';
import type { BranchRaw, Row } from './customerInsightsRule';

const PAGE = 200;
/** 한 지점·한 종류에서 읽는 행의 상한 — 넘으면 집계가 일부라는 것을 화면에 알린다 */
const MAX_ROWS_PER_COLLECTION = 20_000;

// 서버 정렬은 updated_at 하나뿐이라(같은 트랜잭션에 저장된 행은 시각이 같다) OFFSET 으로 넘기면 같은 행을 두 번 읽거나
// 건너뛸 수 있다 — 읽는 중에 지점이 기록을 고쳐도 그렇다. id 로 중복을 지우고, 모자라면 '일부만 집계'로 알린다 (리뷰 MED-1).
// 서버에 ORDER BY updated_at DESC, id 를 더하는 근본 고침은 서버 재배포 때 함께(NEXT-ACTION).
export async function readAll(branchId: string, collection: string): Promise<{ rows: Row[]; truncated: boolean }> {
  const byId = new Map<string, Row>();
  let offset = 0;
  let total = 0;
  for (;;) {
    const page = await fetchAdminBranchData(branchId, collection, { limit: PAGE, offset });
    total = Math.max(total, page.total);
    for (const r of page.rows) if (r.data && typeof r.data === 'object') byId.set(String(r.id), r.data as Row);
    offset += page.rows.length;
    if (page.rows.length === 0 || offset >= page.total) break;
    if (offset >= MAX_ROWS_PER_COLLECTION) return { rows: [...byId.values()], truncated: true };
  }
  return { rows: [...byId.values()], truncated: byId.size < total };
}

export interface InsightsLoadResult {
  branches: BranchRaw[];
  /** 상한에 걸려 일부만 읽은 지점 이름 */
  truncated: string[];
  loadedAt: string;
}

export interface BranchTarget { branchId: string; branchName: string; address: string | null }

/** 집계 대상 지점 — 승인된 계정이 있는 지점만(신청만 하고 승인 전·거부된 지점 제외). 샵별 상세 통계도 같은 기준을 쓴다 */
export async function loadApprovedBranches(): Promise<BranchTarget[]> {
  const [{ branches }, users] = await Promise.all([fetchAdminAnalytics(), adminListUsers()]);
  // 지점 주소 — 지점 관리자(또는 그 지점의 아무 계정)가 가입 때 적은 매장 주소
  const addressOf = new Map<string, string>();
  for (const u of users) {
    const id = u.branchId || u.id;
    if (u.shopAddress && (!addressOf.has(id) || u.role === 'admin')) addressOf.set(id, u.shopAddress);
  }
  // 승인된 계정이 있는 지점만 — 신청만 하고 승인 전·거부된 지점이 집계에 섞이지 않게(8차 어드민 점검과 같은 기준)
  const approved = new Set(users.filter(u => u.status === undefined || u.status === 'approved').map(u => u.branchId || u.id));
  return branches.filter(b => approved.has(b.branchId)).map(b => ({
    branchId: b.branchId,
    branchName: b.branchName || b.branchId.slice(0, 8),
    address: addressOf.get(b.branchId) ?? null,
  }));
}

/** 모든 지점의 고객·상담·시술·회차권 행을 읽는다. onProgress(끝난 지점 수, 전체) */
export async function loadInsightsData(onProgress?: (done: number, total: number) => void): Promise<InsightsLoadResult> {
  const targets = await loadApprovedBranches();
  const out: BranchRaw[] = [];
  const truncated: string[] = [];
  let done = 0;
  onProgress?.(0, targets.length);
  for (const b of targets) {
    const [customers, consultations, treatments, customerPrograms] = await Promise.all([
      readAll(b.branchId, 'customers'),
      readAll(b.branchId, 'consultations'),
      readAll(b.branchId, 'treatment_logs'),
      readAll(b.branchId, 'customer_programs'),
    ]);
    const name = b.branchName;
    if ([customers, consultations, treatments, customerPrograms].some(x => x.truncated)) truncated.push(name);
    out.push({
      branchId: b.branchId,
      branchName: name,
      address: b.address,
      customers: customers.rows,
      consultations: consultations.rows,
      treatments: treatments.rows,
      customerPrograms: customerPrograms.rows,
    });
    done += 1;
    onProgress?.(done, targets.length);
  }
  return { branches: out, truncated, loadedAt: new Date().toISOString() };
}
