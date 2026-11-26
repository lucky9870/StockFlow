import { useState, useEffect, useRef } from 'react';
import { NavLink, Outlet, useLocation, useNavigate, Link } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  Tags,
  Truck,
  ArrowLeftRight,
  ShoppingCart,
  BarChart3,
  Settings,
  LogOut,
  Bell,
  Search,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  CheckCheck,
  ChevronRight,
  AlertTriangle,
  AlertCircle,
  Info,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useSettings } from '@/context/SettingsContext';
import { searchApi } from '@/services/api';
import { timeAgo, formatCurrency } from '@/utils/formatters';
import { cn } from '@/utils/cn';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/inventory', label: 'Inventory', icon: Package },
  { to: '/categories', label: 'Categories', icon: Tags },
  { to: '/suppliers', label: 'Suppliers', icon: Truck },
  { to: '/stock-movements', label: 'Stock Movements', icon: ArrowLeftRight },
  { to: '/reorders', label: 'Reorder Management', icon: ShoppingCart },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings },
];

const ROUTE_META = {
  '/': { title: 'Dashboard', breadcrumb: ['Overview'] },
  '/inventory': { title: 'Inventory Management', breadcrumb: ['Operations', 'Inventory'] },
  '/categories': { title: 'Categories', breadcrumb: ['Catalog', 'Categories'] },
  '/suppliers': { title: 'Suppliers', breadcrumb: ['Supply Chain', 'Suppliers'] },
  '/stock-movements': { title: 'Stock Movements', breadcrumb: ['Audit Log', 'Stock Movements'] },
  '/reorders': { title: 'Reorder Management', breadcrumb: ['Supply Chain', 'Reorders & POs'] },
  '/reports': { title: 'Reports & Analytics', breadcrumb: ['Insights', 'Reports'] },
  '/settings': { title: 'Settings', breadcrumb: ['Workspace', 'Settings'] },
};

function SeverityIcon({ severity }) {
  if (severity === 'critical') return <AlertCircle className="h-4 w-4 text-rose-500 shrink-0" />;
  if (severity === 'warning') return <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />;
  return <Info className="h-4 w-4 text-blue-500 shrink-0" />;
}

export function MainLayout() {
  const { user, logout } = useAuth();
  const {
    settings,
    notifications,
    unreadCount,
    markNotificationRead,
    markAllNotificationsRead,
  } = useSettings();

  const location = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  // Global search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const searchRef = useRef(null);
  const searchInputRef = useRef(null);

  const meta = ROUTE_META[location.pathname] || { title: 'StockFlow', breadcrumb: ['Workspace'] };

  // Close mobile sidebar on route change
  useEffect(() => {
    setMobileOpen(false);
    setSearchOpen(false);
  }, [location.pathname]);

  // Keyboard shortcut Ctrl+K / Cmd+K for global search
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Click outside search dropdown
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Debounced global search
  useEffect(() => {
    if (searchQuery.trim().length < 2) {
      setSearchResults(null);
      return;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await searchApi.query(searchQuery.trim());
        setSearchResults(res.data);
        setSearchOpen(true);
      } catch {
        // silent
      } finally {
        setSearching(false);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const initials = (user?.name || 'U')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const SidebarContent = ({ isMobile = false }) => (
    <div className="flex h-full flex-col bg-[#0F172A] text-slate-300 select-none">
      {/* Brand header */}
      <div className="flex h-14 items-center justify-between border-b border-slate-800/80 px-3.5">
        <Link to="/" className="flex items-center gap-2.5 overflow-hidden">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-blue-600 text-white shadow-sm">
            <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
              <path d="m3.3 7 8.7 5 8.7-5" />
              <path d="M12 22V12" />
            </svg>
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <div className="text-sm font-semibold tracking-tight text-white">StockFlow</div>
              <div className="truncate text-[10px] text-slate-400">{settings.businessName}</div>
            </div>
          )}
        </Link>

        {isMobile ? (
          <button
            onClick={() => setMobileOpen(false)}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </button>
        ) : (
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        )}
      </div>

      {/* Navigation links */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-4">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              title={collapsed && !isMobile ? item.label : undefined}
              className={({ isActive }) =>
                cn(
                  'group flex items-center gap-3 rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors',
                  isActive
                    ? 'bg-slate-800 text-white shadow-sm'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100',
                  collapsed && !isMobile && 'justify-center px-2'
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
            </NavLink>
          );
        })}
      </nav>

      {/* Bottom user profile & logout */}
      <div className="border-t border-slate-800/80 p-3">
        <div className={cn('flex items-center gap-2.5', collapsed && !isMobile && 'justify-center')}>
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-700 text-xs font-semibold text-white">
            {initials}
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-white">{user?.name}</p>
              <p className="truncate text-[11px] text-slate-400">{user?.role}</p>
            </div>
          )}
          {(!collapsed || isMobile) && (
            <button
              onClick={handleLogout}
              title="Log out"
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-400"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
        {collapsed && !isMobile && (
          <button
            onClick={handleLogout}
            title="Log out"
            className="mt-2 flex w-full items-center justify-center rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-400"
          >
            <LogOut className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );

  const hasSearchHits =
    searchResults &&
    (searchResults.products?.length > 0 ||
      searchResults.suppliers?.length > 0 ||
      searchResults.categories?.length > 0 ||
      searchResults.purchaseOrders?.length > 0);

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden md:block shrink-0 border-r border-slate-800 transition-all duration-200 sticky top-0 h-screen',
          collapsed ? 'w-16' : 'w-60'
        )}
      >
        <SidebarContent />
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="fixed inset-0 bg-slate-950/50" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 w-64 max-w-[80vw] h-full">
            <SidebarContent isMobile />
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Navigation */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 md:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="min-w-0">
              <div className="hidden sm:flex items-center gap-1 text-[11px] text-slate-400">
                <span>StockFlow</span>
                {meta.breadcrumb.map((b) => (
                  <span key={b} className="flex items-center gap-1">
                    <ChevronRight className="h-3 w-3" />
                    <span>{b}</span>
                  </span>
                ))}
              </div>
              <h1 className="truncate text-sm font-semibold text-slate-900 sm:text-base">{meta.title}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Global Search */}
            <div ref={searchRef} className="relative hidden sm:block w-64 lg:w-80">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <input
                ref={searchInputRef}
                value={searchQuery}
                onFocus={() => {
                  if (searchResults) setSearchOpen(true);
                }}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search SKU, product, supplier... (Ctrl+K)"
                className="h-9 w-full rounded-md border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />

              {searchOpen && searchQuery.trim().length >= 2 && (
                <div className="absolute right-0 top-11 z-50 w-96 rounded-lg border border-slate-200 bg-white p-2 shadow-xl">
                  {searching ? (
                    <div className="px-3 py-4 text-center text-xs text-slate-500">Searching...</div>
                  ) : !hasSearchHits ? (
                    <div className="px-3 py-4 text-center text-xs text-slate-500">
                      No matching products, suppliers, or orders.
                    </div>
                  ) : (
                    <div className="max-h-80 space-y-2 overflow-y-auto text-xs">
                      {searchResults.products?.length > 0 && (
                        <div>
                          <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            Products
                          </div>
                          {searchResults.products.map((p) => (
                            <button
                              key={p._id}
                              onClick={() => {
                                setSearchOpen(false);
                                navigate(`/inventory?search=${encodeURIComponent(p.sku)}`);
                              }}
                              className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left hover:bg-slate-100"
                            >
                              <div>
                                <div className="font-medium text-slate-900">{p.name}</div>
                                <div className="text-[11px] text-slate-500">{p.sku}</div>
                              </div>
                              <div className="text-right">
                                <div className="font-medium tabular-nums text-slate-700">
                                  {p.currentStock} {p.unit}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {formatCurrency(p.sellingPrice, settings.currencySymbol)}
                                </div>
                              </div>
                            </button>
                          ))}
                        </div>
                      )}

                      {searchResults.suppliers?.length > 0 && (
                        <div>
                          <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            Suppliers
                          </div>
                          {searchResults.suppliers.map((s) => (
                            <button
                              key={s._id}
                              onClick={() => {
                                setSearchOpen(false);
                                navigate(`/suppliers?search=${encodeURIComponent(s.companyName)}`);
                              }}
                              className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left hover:bg-slate-100"
                            >
                              <span className="font-medium text-slate-900">{s.companyName}</span>
                              <span className="text-[11px] text-slate-500">{s.phone}</span>
                            </button>
                          ))}
                        </div>
                      )}

                      {searchResults.purchaseOrders?.length > 0 && (
                        <div>
                          <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            Purchase Orders
                          </div>
                          {searchResults.purchaseOrders.map((po) => (
                            <button
                              key={po._id}
                              onClick={() => {
                                setSearchOpen(false);
                                navigate('/reorders');
                              }}
                              className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left hover:bg-slate-100"
                            >
                              <span className="font-medium text-slate-900">{po.poNumber}</span>
                              <span className="text-[11px] text-slate-500">{po.status}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Notification Bell */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" className="relative h-9 w-9" aria-label="Notifications">
                  <Bell className="h-4 w-4 text-slate-600" />
                  {unreadCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-semibold text-white">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-80 sm:w-96 p-0">
                <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-900">Notifications</span>
                    {unreadCount > 0 && (
                      <span className="rounded-full bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                        {unreadCount} new
                      </span>
                    )}
                  </div>
                  {unreadCount > 0 && (
                    <button
                      onClick={markAllNotificationsRead}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:text-blue-700"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <div className="px-4 py-8 text-center text-xs text-slate-500">
                      All caught up! No stock alerts right now.
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n._id}
                        onClick={async () => {
                          if (!n.isRead) await markNotificationRead(n._id);
                          if (n.link) navigate(n.link);
                        }}
                        className={cn(
                          'flex cursor-pointer items-start gap-2.5 px-3 py-2.5 transition-colors hover:bg-slate-50',
                          !n.isRead && 'bg-blue-50/40'
                        )}
                      >
                        <SeverityIcon severity={n.severity} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-xs font-medium text-slate-900">{n.title}</p>
                            <span className="shrink-0 text-[10px] text-slate-400">{timeAgo(n.createdAt)}</span>
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-600">{n.message}</p>
                        </div>
                        {!n.isRead && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-blue-600" />}
                      </div>
                    ))
                  )}
                </div>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Profile Dropdown */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-left hover:bg-slate-50">
                  <div className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-[10px] font-semibold text-white">
                    {initials}
                  </div>
                  <div className="hidden lg:block leading-tight">
                    <div className="text-xs font-medium text-slate-900">{user?.name}</div>
                    <div className="text-[10px] text-slate-500">{user?.role}</div>
                  </div>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuLabel>
                  <div className="font-medium text-slate-900">{user?.name}</div>
                  <div className="text-[11px] font-normal text-slate-500">{user?.email}</div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => navigate('/settings')}>
                  <UserIcon className="h-4 w-4 text-slate-500" />
                  Profile & Settings
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleLogout} className="text-rose-600 focus:text-rose-700">
                  <LogOut className="h-4 w-4" />
                  Log out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6">
          <div className="mx-auto max-w-[1440px]">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
