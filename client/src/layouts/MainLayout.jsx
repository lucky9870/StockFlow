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
  Sparkles,
  Calendar,
  Sun,
  Moon,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useSettings } from '@/context/SettingsContext';
import { useTheme } from '@/context/ThemeContext';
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
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { Button } from '@/components/ui/button';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true, iconColor: 'text-sky-400', activeBg: 'bg-gradient-to-r from-indigo-600/90 to-blue-600/80' },
  { to: '/inventory', label: 'Inventory', icon: Package, iconColor: 'text-emerald-400', activeBg: 'bg-gradient-to-r from-emerald-600/90 to-teal-600/80' },
  { to: '/categories', label: 'Categories', icon: Tags, iconColor: 'text-purple-400', activeBg: 'bg-gradient-to-r from-purple-600/90 to-indigo-600/80' },
  { to: '/suppliers', label: 'Suppliers', icon: Truck, iconColor: 'text-amber-400', activeBg: 'bg-gradient-to-r from-amber-600/90 to-orange-600/80' },
  { to: '/stock-movements', label: 'Stock Movements', icon: ArrowLeftRight, iconColor: 'text-cyan-400', activeBg: 'bg-gradient-to-r from-cyan-600/90 to-blue-600/80' },
  { to: '/reorders', label: 'Reorder Management', icon: ShoppingCart, iconColor: 'text-rose-400', activeBg: 'bg-gradient-to-r from-rose-600/90 to-orange-600/80' },
  { to: '/reports', label: 'Reports', icon: BarChart3, iconColor: 'text-blue-400', activeBg: 'bg-gradient-to-r from-blue-600/90 to-indigo-600/80' },
  { to: '/ai-insights', label: 'AI Insights', icon: Sparkles, isAi: true, iconColor: 'text-fuchsia-400', activeBg: 'bg-gradient-to-r from-violet-600 to-fuchsia-600' },
  { to: '/settings', label: 'Settings', icon: Settings, iconColor: 'text-slate-400', activeBg: 'bg-slate-800' },
];

const ROUTE_META = {
  '/': { title: 'Dashboard', breadcrumb: ['Overview'], pillColor: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  '/inventory': { title: 'Inventory', breadcrumb: ['Operations', 'Inventory'], pillColor: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  '/categories': { title: 'Categories', breadcrumb: ['Catalog', 'Categories'], pillColor: 'bg-purple-50 text-purple-700 border-purple-200' },
  '/suppliers': { title: 'Suppliers', breadcrumb: ['Supply Chain', 'Suppliers'], pillColor: 'bg-amber-50 text-amber-700 border-amber-200' },
  '/stock-movements': { title: 'Stock Movements', breadcrumb: ['Audit Log', 'Movements'], pillColor: 'bg-cyan-50 text-cyan-700 border-cyan-200' },
  '/reorders': { title: 'Reorder Management', breadcrumb: ['Supply Chain', 'Reorders & POs'], pillColor: 'bg-rose-50 text-rose-700 border-rose-200' },
  '/reports': { title: 'Reports & Analytics', breadcrumb: ['Insights', 'Reports'], pillColor: 'bg-blue-50 text-blue-700 border-blue-200' },
  '/ai-insights': { title: 'Inventory Intelligence', breadcrumb: ['AI Suite', 'AI Insights'], pillColor: 'bg-violet-50 text-violet-700 border-violet-200' },
  '/ai-assistant': { title: 'Inventory Intelligence', breadcrumb: ['AI Suite', 'AI Assistant'], pillColor: 'bg-violet-50 text-violet-700 border-violet-200' },
  '/settings': { title: 'Settings', breadcrumb: ['Workspace', 'Settings'], pillColor: 'bg-slate-100 text-slate-700 border-slate-200' },
};

function SeverityIcon({ severity }) {
  if (severity === 'critical') return <AlertCircle className="h-4 w-4 text-rose-500 shrink-0" />;
  if (severity === 'warning') return <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />;
  return <Info className="h-4 w-4 text-indigo-500 shrink-0" />;
}

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function MainLayout() {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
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

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const searchRef = useRef(null);
  const searchInputRef = useRef(null);

  const meta = ROUTE_META[location.pathname] || { title: 'StockFlow', breadcrumb: ['Workspace'] };
  const todayLabel = new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  const firstName = (user?.name || 'there').split(' ')[0];

  useEffect(() => {
    setMobileOpen(false);
    setSearchOpen(false);
  }, [location.pathname]);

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

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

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

  const SidebarContent = ({ isMobile = false }) => {
    const isNarrow = collapsed && !isMobile;

    return (
      <div className="flex h-full flex-col bg-gradient-to-b from-[#0B1120] via-[#0F172A] to-[#0B1120] text-slate-300 select-none">
        {/* Brand Header */}
        <div className="flex h-14 items-center justify-between border-b border-slate-800/80 px-3">
          <Link to="/" className="flex items-center gap-2.5 overflow-hidden group">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 text-white shadow-md shadow-indigo-500/25 transition-transform group-hover:scale-105">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
                <path d="m3.3 7 8.7 5 8.7-5" />
                <path d="M12 22V12" />
              </svg>
            </div>
            {!isNarrow && (
              <div className="min-w-0">
                <div className="text-sm font-bold tracking-tight text-white">StockFlow</div>
                <div className="truncate text-[10px] text-slate-400">{settings.businessName}</div>
              </div>
            )}
          </Link>

          {isMobile ? (
            <button
              onClick={() => setMobileOpen(false)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              aria-label="Close menu"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <button
              onClick={() => setCollapsed((c) => !c)}
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const linkNode = (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'group flex items-center justify-between rounded-xl px-2.5 py-2 text-[13px] font-medium transition-all duration-150',
                    isActive
                      ? `${item.activeBg} text-white shadow-md shadow-slate-950/30`
                      : 'text-slate-400 hover:bg-slate-800/60 hover:text-white hover:translate-x-0.5',
                    isNarrow && 'justify-center px-2 hover:translate-x-0'
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={cn(
                          'h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-110',
                          isActive ? 'text-white' : item.iconColor
                        )}
                      />
                      {!isNarrow && <span className="truncate">{item.label}</span>}
                    </span>
                    {!isNarrow && item.isAi && (
                      <span
                        className={cn(
                          'rounded-full px-1.5 py-0.5 text-[10px] font-semibold tracking-wide',
                          isActive
                            ? 'bg-white/20 text-white'
                            : 'bg-gradient-to-r from-violet-500/25 to-fuchsia-500/25 text-fuchsia-300 ring-1 ring-fuchsia-500/30'
                        )}
                      >
                        AI
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            );

            if (isNarrow) {
              return (
                <Tooltip key={item.to}>
                  <TooltipTrigger asChild>{linkNode}</TooltipTrigger>
                  <TooltipContent side="right">{item.label}</TooltipContent>
                </Tooltip>
              );
            }
            return linkNode;
          })}
        </nav>

        {/* Bottom User Profile & Logout */}
        <div className="border-t border-slate-800/80 p-3">
          <div className={cn('flex items-center gap-2.5', isNarrow && 'justify-center')}>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-xs font-semibold text-white shadow-sm">
              {initials}
            </div>
            {!isNarrow && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-white">{user?.name}</p>
                <p className="truncate text-[11px] text-indigo-300/80">{user?.role}</p>
              </div>
            )}
            {!isNarrow && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={handleLogout}
                    aria-label="Log out"
                    className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-500/15 hover:text-rose-400"
                  >
                    <LogOut className="h-4 w-4" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top">Log out</TooltipContent>
              </Tooltip>
            )}
          </div>
          {isNarrow && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  onClick={handleLogout}
                  aria-label="Log out"
                  className="mt-2 flex w-full items-center justify-center rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-500/15 hover:text-rose-400"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="right">Log out</TooltipContent>
            </Tooltip>
          )}
        </div>
      </div>
    );
  };

  const hasSearchHits =
    searchResults &&
    (searchResults.products?.length > 0 ||
      searchResults.suppliers?.length > 0 ||
      searchResults.categories?.length > 0 ||
      searchResults.purchaseOrders?.length > 0);

  return (
    <TooltipProvider delayDuration={150}>
      <div className="flex min-h-screen">
        {/* Desktop Sidebar */}
        <aside
          className={cn(
            'hidden md:block shrink-0 border-r border-slate-800 transition-all duration-200 sticky top-0 h-screen',
            collapsed ? 'w-16' : 'w-[236px]'
          )}
        >
          <SidebarContent />
        </aside>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex md:hidden">
            <div
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
              onClick={() => setMobileOpen(false)}
            />
            <div className="relative z-10 h-full w-64 max-w-[80vw] shadow-2xl">
              <SidebarContent isMobile />
            </div>
          </div>
        )}

        {/* Main Content Shell */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Navigation */}
          <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/85 px-4 backdrop-blur-md sm:px-6">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setMobileOpen(true)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 md:hidden"
                aria-label="Open menu"
              >
                <Menu className="h-5 w-5" />
              </button>

              <div className="min-w-0">
                <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-slate-400">
                  <span className="font-medium text-indigo-600">{getGreeting()}, {firstName}</span>
                  <span>·</span>
                  {meta.breadcrumb.map((b, idx) => (
                    <span key={b} className="flex items-center gap-1">
                      {idx > 0 && <ChevronRight className="h-3 w-3" />}
                      <span className={idx === meta.breadcrumb.length - 1 ? 'text-slate-600 font-medium' : ''}>
                        {b}
                      </span>
                    </span>
                  ))}
                </div>
                <div className="flex items-center gap-2.5">
                  <h1 className="truncate text-base font-bold tracking-tight text-slate-900">
                    {meta.title}
                  </h1>
                  {(location.pathname === '/ai-insights' || location.pathname === '/ai-assistant') && (
                    <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 px-2.5 py-0.5 text-[10px] font-semibold text-white shadow-sm">
                      <Sparkles className="h-3 w-3" /> Live AI
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-2.5">
              {/* Date indicator */}
              <div className="hidden xl:flex items-center gap-1.5 rounded-lg border border-indigo-100 bg-indigo-50/60 px-2.5 py-1.5 text-xs font-medium text-indigo-700">
                <Calendar className="h-3.5 w-3.5 text-indigo-500" />
                <span>{todayLabel}</span>
              </div>

              {/* Global Search */}
              <div ref={searchRef} className="relative hidden sm:block w-56 lg:w-72">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-indigo-400" />
                <input
                  ref={searchInputRef}
                  value={searchQuery}
                  onFocus={() => {
                    if (searchResults) setSearchOpen(true);
                  }}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search SKU, product... (Ctrl+K)"
                  className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50/80 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 transition-all focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />

                {searchOpen && searchQuery.trim().length >= 2 && (
                  <div className="absolute right-0 top-11 z-50 w-96 rounded-xl border border-slate-200 bg-white p-2 shadow-xl animate-fade-up">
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
                            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-600">
                              Products
                            </div>
                            {searchResults.products.map((p) => (
                              <button
                                key={p._id}
                                onClick={() => {
                                  setSearchOpen(false);
                                  navigate(`/inventory?search=${encodeURIComponent(p.sku)}`);
                                }}
                                className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left hover:bg-indigo-50/60"
                              >
                                <div>
                                  <div className="font-medium text-slate-900">{p.name}</div>
                                  <div className="text-[11px] text-slate-500">{p.sku}</div>
                                </div>
                                <div className="text-right">
                                  <div className="font-medium tabular-nums text-slate-700">
                                    {p.currentStock} {p.unit}
                                  </div>
                                  <div className="text-[11px] text-emerald-600 font-medium">
                                    {formatCurrency(p.sellingPrice, settings.currencySymbol)}
                                  </div>
                                </div>
                              </button>
                            ))}
                          </div>
                        )}

                        {searchResults.suppliers?.length > 0 && (
                          <div>
                            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-amber-600">
                              Suppliers
                            </div>
                            {searchResults.suppliers.map((s) => (
                              <button
                                key={s._id}
                                onClick={() => {
                                  setSearchOpen(false);
                                  navigate(`/suppliers?search=${encodeURIComponent(s.companyName)}`);
                                }}
                                className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left hover:bg-amber-50/60"
                              >
                                <span className="font-medium text-slate-900">{s.companyName}</span>
                                <span className="text-[11px] text-slate-500">{s.phone}</span>
                              </button>
                            ))}
                          </div>
                        )}

                        {searchResults.purchaseOrders?.length > 0 && (
                          <div>
                            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-rose-600">
                              Purchase Orders
                            </div>
                            {searchResults.purchaseOrders.map((po) => (
                              <button
                                key={po._id}
                                onClick={() => {
                                  setSearchOpen(false);
                                  navigate('/reorders');
                                }}
                                className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left hover:bg-rose-50/60"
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

              {/* Theme Switcher */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={toggleTheme}
                    className="h-9 w-9"
                    aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                  >
                    {isDark ? (
                      <Sun className="h-4 w-4 text-amber-400" />
                    ) : (
                      <Moon className="h-4 w-4 text-indigo-600" />
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{isDark ? 'Light mode' : 'Dark mode'}</TooltipContent>
              </Tooltip>

              {/* Notification Bell */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="icon" className="relative h-9 w-9" aria-label="Notifications">
                    <Bell className="h-4 w-4 text-slate-600" />
                    {unreadCount > 0 && (
                      <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-gradient-to-r from-rose-500 to-pink-600 px-1 text-[10px] font-bold text-white shadow-sm animate-pulse">
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-80 sm:w-96 p-0 rounded-xl">
                  <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5">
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
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:text-indigo-700"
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
                            'flex cursor-pointer items-start gap-2.5 px-3.5 py-2.5 transition-colors hover:bg-slate-50',
                            !n.isRead && 'bg-indigo-50/40'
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
                          {!n.isRead && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-indigo-600" />}
                        </div>
                      ))
                    )}
                  </div>
                </DropdownMenuContent>
              </DropdownMenu>

              {/* Profile Dropdown */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left transition-all hover:border-indigo-200 hover:bg-indigo-50/30">
                    <div className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-[10px] font-semibold text-white">
                      {initials}
                    </div>
                    <div className="hidden lg:block leading-tight">
                      <div className="text-xs font-medium text-slate-900">{user?.name}</div>
                      <div className="text-[10px] text-indigo-600 font-medium">{user?.role}</div>
                    </div>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52 rounded-xl">
                  <DropdownMenuLabel>
                    <div className="font-medium text-slate-900">{user?.name}</div>
                    <div className="text-[11px] font-normal text-slate-500">{user?.email}</div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => navigate('/ai-insights')}>
                    <Sparkles className="h-4 w-4 text-violet-500" />
                    AI Inventory Intelligence
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => navigate('/settings')}>
                    <UserIcon className="h-4 w-4 text-slate-500" />
                    Profile &amp; Settings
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
            <div key={location.pathname} className="mx-auto max-w-[1440px] animate-fade-up">
              <Outlet />
            </div>
          </main>
        </div>
      </div>
    </TooltipProvider>
  );
}
