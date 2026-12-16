/**
 * 샵별 상세 통계 — 지점별 결제·시술·회차권·예약·제품 판매·고객 행을 NAS 에서 읽는다 (오너 2026-12-16).
 * 고객 인사이트와 같은 방식: 이미 있는 `/api/admin/data/:branchId/:collection` 을 끝까지 넘겨 읽어 서버 재배포 없이 쓴다.
 * 기간은 화면에서 바꾸므로 한 번 읽어 두고 집계만 다시 한다(branchStatsRule).
 */
import { loadApprovedBranches, readAll } from './adminInsightsLoad';
import type { BranchStatRaw } from './branchStatsRule';

export interface BranchStatsLoadResult {
  branches: BranchStatRaw[];
  /** 상한에 걸려 일부만 읽은 지점 이름 */
  truncated: string[];
  loadedAt: string;
}

export async function loadBranchStatsData(onProgress?: (done: number, total: number) => void): Promise<BranchStatsLoadResult> {
  const targets = await loadApprovedBranches();
  const out: BranchStatRaw[] = [];
  const truncated: string[] = [];
  let done = 0;
  onProgress?.(0, targets.length);
  for (const b of targets) {
    const parts = await Promise.all([
      readAll(b.branchId, 'payments'),
      readAll(b.branchId, 'treatment_logs'),
      readAll(b.branchId, 'customer_programs'),
      readAll(b.branchId, 'reservations'),
      readAll(b.branchId, 'product_sales'),
      readAll(b.branchId, 'customers'),
    ]);
    if (parts.some(p => p.truncated)) truncated.push(b.branchName);
    const [payments, treatments, customerPrograms, reservations, productSales, customers] = parts.map(p => p.rows);
    out.push({ branchId: b.branchId, branchName: b.branchName, payments, treatments, customerPrograms, reservations, productSales, customers });
    done += 1;
    onProgress?.(done, targets.length);
  }
  return { branches: out, truncated, loadedAt: new Date().toISOString() };
}
