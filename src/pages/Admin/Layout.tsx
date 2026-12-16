import { Outlet, useNavigate, useLocation, Link } from 'react-router-dom';
import { LayoutDashboard, Building2, LogIn, Users, LogOut, ChevronRight, CreditCard, Megaphone, BarChart2, Database, FileText, SlidersHorizontal, Sparkles, PieChart, Store } from 'lucide-react';
import clsx from 'clsx';
import { useAuth } from '../../contexts/AuthContext';
import { BLOCK_ADMIN_UI } from '../../lib/buildTarget';
import { resetFeatureFlags } from '../../lib/featureFlags';
import { clearLocalPhotoCacheForLogout, confirmLogoutDespiteKeepLocal } from '../../lib/photoStore';
import PasswordChangeGate from '../../components/PasswordChangeGate';
import ToastHost from '../../components/ui/ToastHost';
import ErrorBoundary from '../../components/ui/ErrorBoundary';
import { usePreloadReload } from '../../hooks/usePreloadReload';

// search가 있는 항목은 pathname+search까지 일치해야 활성 (통계 vs 전체 데이터 구분)
const adminNav = [
  { to: '/admin/dashboard', label: '관리자 대시보드', icon: LayoutDashboard },
  { to: '/admin/branches', label: '지점 관리', icon: Building2 },
  { to: '/admin/subscriptions', label: '구독/플랜 관리', icon: CreditCard },
  { to: '/admin/subscriptions?view=ai', label: 'AI 서비스 관리', icon: Sparkles }, // 코어 App.tsx 라우트를 늘리지 않기 위한 쿼리 뷰 (162)
  { to: '/admin/features', label: '기능 관리', icon: SlidersHorizontal },
  { to: '/admin/announcements', label: '공지사항', icon: Megaphone },
  { to: '/admin/login-logs', label: '로그인 기록', icon: LogIn },
  { to: '/admin/users', label: '사용자 관리', icon: Users },
  { to: '/admin/statistics', label: '통계 / 분석', icon: BarChart2 },
  { to: '/admin/statistics?view=branches', label: '샵별 상세 통계', icon: Store }, // 오너 12-16 — 기간별 지점 비교·직원 실적
  { to: '/admin/statistics?view=insights', label: '고객 인사이트', icon: PieChart },
  { to: '/admin/statistics?view=pnl', label: '지점 손익계산서', icon: FileText },
  { to: '/admin/statistics?view=data', label: '전체 데이터', icon: Database },
];

export default function AdminLayout() {
  usePreloadReload(); // 어드민 콘솔(웹 배포)도 옛 지연 청크(차트) 404면 1회 새로고침
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // 프로그램 분리: 일반(지점용) exe에서는 관리자 콘솔을 절대 표시하지 않는다
  if (BLOCK_ADMIN_UI) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6">
        <div className="max-w-md text-center space-y-4">
          <div className="w-14 h-14 bg-blue-600 rounded-2xl flex items-center justify-center mx-auto">
            <span className="text-white text-xl font-bold">T</span>
          </div>
          <h1 className="text-xl font-bold text-white">관리자 전용 기능입니다</h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            이 프로그램은 지점용 CRM입니다. 관리자 콘솔은
            <strong className="text-white"> 더마솔루션 어드민 </strong>
            프로그램에서 이용해주세요.
          </p>
          <button
            onClick={async () => { if (!confirmLogoutDespiteKeepLocal()) return; clearLocalPhotoCacheForLogout(); await logout(); navigate('/login'); }} // 지점 계정이 /admin을 직접 쳤을 때의 로그아웃 — 이 기기 보관 사진이 있으면 묻는다 (리뷰 2026-11-20)
            className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-white text-sm font-semibold rounded-xl transition-colors"
          >
            로그아웃하고 지점 계정으로 로그인
          </button>
        </div>
      </div>
    );
  }

  // 초대된 관리자: 임시 비밀번호 상태면 콘솔 진입 전 변경 강제
  // (mustChangePassword는 NAS 응답의 런타임 필드 — 코어 AuthContext 타입엔 없어 런타임으로 읽는다)
  if ((user as { mustChangePassword?: boolean } | null)?.mustChangePassword) {
    return <PasswordChangeGate />;
  }

  // 같은 pathname을 view 쿼리로 나눠 쓰는 항목들(통계/손익/전체 데이터)이 있으므로
  // view 값까지 정확히 일치할 때만 활성으로 본다 (한 번에 두 항목이 켜지는 문제 방지)
  const isNavActive = (to: string) => {
    const [path, search] = to.split('?');
    if (location.pathname !== path) return false;
    const wantsView = search ? new URLSearchParams(search).get('view') : null;
    const currentView = new URLSearchParams(location.search).get('view');
    return wantsView === currentView;
  };

  const handleLogout = async () => {
    resetFeatureFlags(); // 같은 기기에서 지점 계정 재로그인 시 플래그 잔류 방지
    clearLocalPhotoCacheForLogout();
    await logout();
    navigate('/admin/login');
  };

  return (
    <div className="min-h-screen bg-slate-950 lg:flex">
      {/* 폰 폭(lg 미만): 사이드바·4열 카드가 고정 폭이라 글자가 세로로 쪼개진다 — 숨기지 말고 이유를 말한다 (4차 UX 점검 2026-11-19) */}
      <div className="lg:hidden min-h-screen flex items-center justify-center p-6 text-center">
        <div className="max-w-xs">
          <p className="text-lg font-bold text-white mb-2">관리자 콘솔은 PC 화면에서 이용하세요</p>
          <p className="text-sm text-slate-300 leading-relaxed">가로 1024px 이상(PC·태블릿 가로) 화면에 맞춰져 있습니다. 폰에서는 지점용 CRM 앱만 지원합니다.</p>
        </div>
      </div>
      {/* Admin Sidebar */}
      <aside className="hidden lg:flex w-64 h-screen bg-slate-900 flex-col fixed left-0 top-0 z-30 border-r border-slate-700/50">
        {/* Logo */}
        <div className="px-5 py-5 border-b border-slate-700/50">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-blue-600 rounded-xl flex items-center justify-center shadow-lg">
              <span className="text-white text-sm font-bold">D</span>
            </div>
            <div>
              <p className="text-xs font-bold tracking-widest text-white leading-tight">DERMASOLUTION</p>
              <p className="text-xs text-blue-400 font-medium">관리자 콘솔</p>
            </div>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 py-4 overflow-y-auto">
          <p className="text-xs font-bold text-slate-400 uppercase tracking-widest px-3 mb-2">메뉴</p>
          <ul className="space-y-0.5">
            {adminNav.map(({ to, label, icon: Icon }) => {
              const active = isNavActive(to);
              return (
                <li key={to}>
                  <Link
                    to={to}
                    className={clsx(
                      'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all',
                      active
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                    )}
                  >
                    <Icon size={15} className={clsx('flex-shrink-0', active ? 'text-white' : 'text-slate-400')} />
                    <span className="flex-1">{label}</span>
                    {active && <ChevronRight size={12} className="text-white/50" />}
                  </Link>
                </li>
              );
            })}
          </ul>

          {/* 'CRM 메인으로' 링크 제거됨 — 슈퍼어드민은 코어 라우팅상 지점 화면 진입이 차단되어
              무반응 죽은 버튼이었음 (QA④ 지적). 프로그램 분리 방침상 어드민 콘솔에 불필요. */}
        </nav>

        {/* Bottom */}
        <div className="px-4 py-4 border-t border-slate-700/50">
          <div className="bg-slate-800 rounded-xl px-4 py-3 mb-3">
            <p className="text-xs font-bold text-white truncate">{user?.name || '관리자'}</p>
            <p className="text-xs text-slate-400 mt-0.5 truncate">{user?.email}</p>
            <div className="flex items-center gap-1.5 mt-1.5">
              <span className="w-1.5 h-1.5 bg-blue-400 rounded-full"></span>
              <span className="text-xs text-blue-400 font-medium">슈퍼어드민</span>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-sm text-slate-400 hover:bg-red-500/10 hover:text-red-400 transition-colors"
          >
            <LogOut size={14} />
            <span>로그아웃</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="hidden lg:block flex-1 ml-64 min-h-screen overflow-x-hidden bg-slate-950">
        <ToastHost />
        <ErrorBoundary resetKey={location.pathname + location.search}>
          <Outlet />
        </ErrorBoundary>
      </main>
    </div>
  );
}
