import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Package,
  Boxes,
  AlertTriangle,
  AlertOctagon,
  IndianRupee,
  Plus,
  ArrowDownToLine,
  ArrowUpFromLine,
  ShoppingCart,
  ArrowRight,
  Clock,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip as RechartsTooltip,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  BarChart,
  Bar,
  Legend,
} from 'recharts';
import { toast } from 'sonner';
import { reportsApi, productsApi, categoriesApi, suppliersApi, aiApi } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { useSettings } from '@/context/SettingsContext';
import { formatCurrency, formatNumber, timeAgo, getUrgencyConfig } from '@/utils/formatters';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { StockStatusBadge } from '@/components/shared/StockStatusBadge';
import { ProductFormModal } from '@/components/shared/ProductFormModal';
import { StockOperationModal } from '@/components/shared/StockOperationModal';

export function DashboardPage() {
  const { canManage } = useAuth();
  const { settings } = useSettings();
  const navigate = useNavigate();

  const [days, setDays] = useState(7);
  const [data, setData] = useState(null);
  const [aiInsights, setAiInsights] = useState(null);
  const [loading, setLoading] = useState(true);
  const [aiRefreshing, setAiRefreshing] = useState(false);

  const [productModalOpen, setProductModalOpen] = useState(false);
  const [stockModal, setStockModal] = useState({ open: false, mode: 'in' });
  const [allProducts, setAllProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [suppliers, setSuppliers] = useState([]);

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const [dashRes, insRes] = await Promise.all([
        reportsApi.dashboard({ days }),
        aiApi.insights().catch(() => ({ data: null })),
      ]);
      setData(dashRes.data);
      setAiInsights(insRes.data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [days]);

  const refreshAiInsights = async () => {
    setAiRefreshing(true);
    try {
      const res = await aiApi.insights({ refresh: 'true' });
      setAiInsights(res.data);
      toast.success('AI insights refreshed.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setAiRefreshing(false);
    }
  };

  const fetchModalLookups = useCallback(async () => {
    try {
      const [prodRes, catRes, supRes] = await Promise.all([
        productsApi.list({ limit: 100 }),
        categoriesApi.list(),
        suppliersApi.list(),
      ]);
      setAllProducts(prodRes.data.items || []);
      setCategories(catRes.data || []);
      setSuppliers(supRes.data || []);
    } catch {
      // silent
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  useEffect(() => {
    fetchModalLookups();
  }, [fetchModalLookups]);

  const summary = data?.summary || {};
  const charts = data?.charts || {};
  const lists = data?.lists || {};
  const sym = settings.currencySymbol || '₹';

  const kpis = [
    {
      label: 'Total Products',
      value: formatNumber(summary.totalProducts),
      sub: `${formatNumber(summary.healthyStockCount)} healthy SKUs`,
      icon: Package,
      topBar: 'from-indigo-500 to-blue-500',
      cardBg: 'bg-gradient-to-br from-white to-indigo-50/40 border-indigo-100 dark:from-slate-900 dark:to-indigo-950/30 dark:border-indigo-900/50',
      iconBg: 'bg-gradient-to-br from-indigo-500 to-blue-600 text-white shadow-sm shadow-indigo-500/25',
    },
    {
      label: 'Total Stock Units',
      value: formatNumber(summary.totalStockUnits),
      sub: `${formatNumber(summary.pendingOrdersCount)} open POs`,
      icon: Boxes,
      topBar: 'from-cyan-500 to-teal-500',
      cardBg: 'bg-gradient-to-br from-white to-cyan-50/40 border-cyan-100 dark:from-slate-900 dark:to-cyan-950/30 dark:border-cyan-900/50',
      iconBg: 'bg-gradient-to-br from-cyan-500 to-teal-600 text-white shadow-sm shadow-cyan-500/25',
    },
    {
      label: 'Low Stock',
      value: formatNumber(summary.lowStockCount),
      sub: 'At or below threshold',
      icon: AlertTriangle,
      topBar: 'from-amber-400 to-orange-500',
      cardBg: 'bg-gradient-to-br from-white to-amber-50/50 border-amber-200/70 dark:from-slate-900 dark:to-amber-950/30 dark:border-amber-900/50',
      iconBg: 'bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-sm shadow-amber-500/25',
      valueColor: summary.lowStockCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-900 dark:text-white',
      pulse: summary.lowStockCount > 0 ? 'bg-amber-500' : null,
    },
    {
      label: 'Out of Stock',
      value: formatNumber(summary.outOfStockCount),
      sub: 'Immediate reorder needed',
      icon: AlertOctagon,
      topBar: 'from-rose-500 to-pink-600',
      cardBg: 'bg-gradient-to-br from-white to-rose-50/50 border-rose-200/70 dark:from-slate-900 dark:to-rose-950/30 dark:border-rose-900/50',
      iconBg: 'bg-gradient-to-br from-rose-500 to-pink-600 text-white shadow-sm shadow-rose-500/25',
      valueColor: summary.outOfStockCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white',
      pulse: summary.outOfStockCount > 0 ? 'bg-rose-500' : null,
    },
    {
      label: 'Inventory Value',
      value: formatCurrency(summary.totalInventoryValue, sym),
      sub: `Retail: ${formatCurrency(summary.totalRetailValue, sym)}`,
      icon: IndianRupee,
      topBar: 'from-emerald-500 to-green-500',
      cardBg: 'bg-gradient-to-br from-white to-emerald-50/50 border-emerald-200/70 dark:from-slate-900 dark:to-emerald-950/30 dark:border-emerald-900/50',
      iconBg: 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm shadow-emerald-500/25',
      valueColor: 'text-emerald-700 dark:text-emerald-400',
    },
  ];

  const insightsList = aiInsights?.insights || [];

  return (
    <div className="space-y-6">
      {/* Quick Actions Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-slate-500">
          Live stock visibility, multi-category valuation, and AI-powered reorder intelligence.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {canManage && (
            <Button
              size="sm"
              className="bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-sm hover:from-indigo-700 hover:to-blue-700 hover:-translate-y-0.5 transition-all"
              onClick={() => setProductModalOpen(true)}
            >
              <Plus className="h-3.5 w-3.5" />
              Add Product
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            className="border-emerald-200 bg-emerald-50/50 text-emerald-700 hover:bg-emerald-100/70 hover:-translate-y-0.5 transition-all"
            onClick={() => setStockModal({ open: true, mode: 'in' })}
          >
            <ArrowDownToLine className="h-3.5 w-3.5 text-emerald-600" />
            Stock In
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="border-amber-200 bg-amber-50/50 text-amber-700 hover:bg-amber-100/70 hover:-translate-y-0.5 transition-all"
            onClick={() => setStockModal({ open: true, mode: 'out' })}
          >
            <ArrowUpFromLine className="h-3.5 w-3.5 text-amber-600" />
            Stock Out
          </Button>
          {canManage && (
            <Button
              size="sm"
              variant="outline"
              className="border-indigo-200 bg-indigo-50/50 text-indigo-700 hover:bg-indigo-100/70 hover:-translate-y-0.5 transition-all"
              onClick={() => navigate('/reorders')}
            >
              <ShoppingCart className="h-3.5 w-3.5 text-indigo-600" />
              Create Reorder
            </Button>
          )}
          <Button
            size="sm"
            className="bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-sm shadow-violet-500/20 hover:from-violet-700 hover:to-fuchsia-700 hover:-translate-y-0.5 transition-all"
            onClick={() => navigate('/ai-insights')}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Ask AI
          </Button>
        </div>
      </div>

      {/* 5 Colorful KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {loading
          ? Array.from({ length: 5 }).map((_, i) => (
              <Card key={i}>
                <CardContent className="p-5 space-y-3">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-7 w-20" />
                  <Skeleton className="h-3 w-28" />
                </CardContent>
              </Card>
            ))
          : kpis.map((kpi) => {
              const Icon = kpi.icon;
              return (
                <Card
                  key={kpi.label}
                  className={`relative overflow-hidden ${kpi.cardBg} hover:-translate-y-0.5 hover:shadow-md transition-all duration-200`}
                >
                  <div className={`h-1 w-full bg-gradient-to-r ${kpi.topBar}`} />
                  <CardContent className="p-4 sm:p-5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-medium text-slate-600">{kpi.label}</span>
                        {kpi.pulse && (
                          <span className={`h-2 w-2 rounded-full ${kpi.pulse} animate-pulse`} />
                        )}
                      </div>
                      <div className={`flex h-8 w-8 items-center justify-center rounded-xl ${kpi.iconBg}`}>
                        <Icon className="h-4 w-4" />
                      </div>
                    </div>
                    <div
                      className={`mt-2.5 text-2xl font-bold tracking-tight tabular-nums ${
                        kpi.valueColor || 'text-slate-900'
                      }`}
                    >
                      {kpi.value}
                    </div>
                    <p className="mt-1 text-[11px] font-medium text-slate-500 truncate">{kpi.sub}</p>
                  </CardContent>
                </Card>
              );
            })}
      </div>

      {/* Dynamic AI Insights Section */}
      <Card className="overflow-hidden border-violet-200/80 bg-gradient-to-r from-violet-50/70 via-indigo-50/40 to-fuchsia-50/50 shadow-sm dark:border-violet-900/60 dark:from-violet-950/35 dark:via-slate-900 dark:to-fuchsia-950/25">
        <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between space-y-0">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white shadow-sm shadow-violet-500/25">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <CardTitle className="text-slate-900">AI Inventory Insights</CardTitle>
                <span className="inline-flex items-center gap-1 rounded-full bg-violet-600/10 px-2 py-0.5 text-[10px] font-semibold text-violet-700 ring-1 ring-violet-500/20 dark:bg-violet-500/20 dark:text-violet-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-violet-600 animate-pulse" />
                  {aiInsights?.aiMode === 'gemini' ? 'Gemini Live' : 'Smart Rules'}
                </span>
              </div>
              <CardDescription>
                Real-time actionable intelligence generated from your inventory &amp; movement records
              </CardDescription>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" className="bg-white/80" disabled={aiRefreshing} onClick={refreshAiInsights}>
              <RefreshCw className={`h-3.5 w-3.5 ${aiRefreshing ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            <Button
              size="sm"
              className="bg-violet-600 text-white hover:bg-violet-700"
              onClick={() => navigate('/ai-insights')}
            >
              Open Intelligence <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-28 w-full" />
              ))}
            </div>
          ) : insightsList.length === 0 ? (
            <p className="py-4 text-xs text-slate-500">
              No insights generated yet. Add products or movements to populate AI insights.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
              {insightsList.slice(0, 4).map((ins) => {
                const accentStrip =
                  ins.severity === 'critical'
                    ? 'border-l-4 border-l-rose-500'
                    : ins.severity === 'warning'
                    ? 'border-l-4 border-l-amber-500'
                    : 'border-l-4 border-l-indigo-500';
                return (
                  <div
                    key={ins.id}
                    className={`flex flex-col justify-between rounded-xl border border-slate-200/80 ${accentStrip} bg-white/95 p-4 shadow-sm hover:-translate-y-0.5 hover:shadow-md transition-all duration-200`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <Badge
                          variant={
                            ins.severity === 'critical'
                              ? 'danger'
                              : ins.severity === 'warning'
                              ? 'warning'
                              : 'info'
                          }
                        >
                          {ins.severity}
                        </Badge>
                        {ins.relevantProduct && (
                          <span className="truncate text-[10px] font-medium text-slate-400 max-w-[130px]">
                            {ins.relevantProduct}
                          </span>
                        )}
                      </div>
                      <h4 className="text-xs font-semibold text-slate-900 leading-snug">{ins.title}</h4>
                      <p className="text-[11px] leading-relaxed text-slate-500 line-clamp-3">
                        {ins.description}
                      </p>
                    </div>
                    <button
                      onClick={() => navigate(ins.actionPath || '/ai-insights')}
                      className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-violet-700 hover:text-violet-800"
                    >
                      {ins.suggestedAction || 'Inspect'}
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Donut: Inventory Value by Category */}
        <Card className="lg:col-span-4">
          <CardHeader className="pb-2">
            <CardTitle>Inventory Value by Category</CardTitle>
            <CardDescription>Cost valuation share across categories</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-64 w-full" />
            ) : (charts.categoryValuation || []).length === 0 ? (
              <div className="flex h-64 items-center justify-center text-xs text-slate-400">
                No category valuation data yet.
              </div>
            ) : (
              <div>
                <div className="relative h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={charts.categoryValuation}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={56}
                        outerRadius={80}
                        paddingAngle={3}
                      >
                        {charts.categoryValuation.map((entry, idx) => (
                          <Cell key={entry._id || idx} fill={entry.color || '#4F46E5'} stroke="#ffffff" strokeWidth={2} />
                        ))}
                      </Pie>
                      <RechartsTooltip
                        formatter={(value) => formatCurrency(value, sym)}
                        contentStyle={{ fontSize: '12px', borderRadius: '10px', borderColor: '#E2E8F0' }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                      Total
                    </span>
                    <span className="text-sm font-bold tabular-nums text-slate-900">
                      {formatCurrency(summary.totalInventoryValue, sym)}
                    </span>
                  </div>
                </div>
                <div className="mt-2 space-y-1.5 max-h-28 overflow-y-auto">
                  {charts.categoryValuation.slice(0, 6).map((cat) => (
                    <div key={cat.name} className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full shadow-sm"
                          style={{ backgroundColor: cat.color || '#4F46E5' }}
                        />
                        <span className="truncate text-slate-600">{cat.name}</span>
                      </div>
                      <span className="font-semibold tabular-nums text-slate-900">
                        {formatCurrency(cat.value, sym)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Gradient Area Chart: Stock Movement over 7/30 days */}
        <Card className="lg:col-span-8">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <div>
              <CardTitle>Stock Movement Trend</CardTitle>
              <CardDescription>Daily units received vs dispatched</CardDescription>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100/70 p-0.5">
              {[7, 30].map((d) => (
                <button
                  key={d}
                  onClick={() => setDays(d)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-all ${
                    days === d ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {d}D
                </button>
              ))}
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-72 w-full" />
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={charts.movementTrend || []} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                    <defs>
                      <linearGradient id="stockInFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10B981" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="stockOutFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#F59E0B" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      tickLine={false}
                      axisLine={{ stroke: '#E2E8F0' }}
                    />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={false} />
                    <RechartsTooltip
                      contentStyle={{ fontSize: '12px', borderRadius: '10px', borderColor: '#E2E8F0' }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Area
                      type="monotone"
                      dataKey="stockIn"
                      name="Stock In"
                      stroke="#10B981"
                      strokeWidth={2.5}
                      fill="url(#stockInFill)"
                      activeDot={{ r: 5 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="stockOut"
                      name="Stock Out"
                      stroke="#F59E0B"
                      strokeWidth={2.5}
                      fill="url(#stockOutFill)"
                      activeDot={{ r: 5 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Horizontal Bar Chart + Immediate Reorders */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader className="pb-2">
            <CardTitle>Low-Stock Products vs Threshold</CardTitle>
            <CardDescription>Current stock compared against minimum threshold</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-64 w-full" />
            ) : (charts.lowStockProducts || []).length === 0 ? (
              <div className="flex h-64 items-center justify-center text-xs text-slate-500">
                All products are currently above minimum stock thresholds.
              </div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={charts.lowStockProducts}
                    layout="vertical"
                    margin={{ top: 5, right: 16, left: 10, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis
                      dataKey="name"
                      type="category"
                      width={130}
                      tick={{ fontSize: 11, fill: '#334155' }}
                    />
                    <RechartsTooltip
                      contentStyle={{ fontSize: '12px', borderRadius: '10px', borderColor: '#E2E8F0' }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="currentStock" name="Current Stock" fill="#F43F5E" radius={[0, 4, 4, 0]} barSize={10} />
                    <Bar dataKey="minStockLevel" name="Min Threshold" fill="#6366F1" radius={[0, 4, 4, 0]} barSize={10} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Immediate Reorder Priority */}
        <Card className="lg:col-span-6">
          <CardHeader className="flex flex-row items-center justify-between pb-3 space-y-0">
            <div>
              <CardTitle>Immediate Reorder Priority</CardTitle>
              <CardDescription>Out-of-stock &amp; critical items needing purchase orders</CardDescription>
            </div>
            <Button variant="ghost" size="sm" className="text-indigo-600" onClick={() => navigate('/reorders')}>
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-2.5">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : (lists.immediateReorders || []).length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                No critical or high-urgency reorders right now.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {lists.immediateReorders.map((item) => (
                  <div key={item._id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-medium text-slate-900">{item.name}</p>
                        <span
                          className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-semibold ${getUrgencyConfig(
                            item.urgency
                          )}`}
                        >
                          {item.urgency}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {item.sku} · Stock: <span className="font-semibold text-rose-600">{item.currentStock}</span> / Min {item.minStockLevel} {item.unit}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-bold tabular-nums text-indigo-600">
                        +{item.recommendedQuantity} {item.unit}
                      </div>
                      <div className="text-[11px] tabular-nums text-slate-500">
                        Est. {formatCurrency(item.estimatedCost, sym)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Bottom Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3 space-y-0">
            <div>
              <CardTitle>Low-Stock Alerts</CardTitle>
              <CardDescription>Items requiring replenishment</CardDescription>
            </div>
            <Button variant="ghost" size="sm" className="text-amber-600" onClick={() => navigate('/inventory?status=Low+Stock')}>
              Inventory
            </Button>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-44 w-full" />
            ) : (lists.lowStockAlerts || []).length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">No active low-stock alerts.</p>
            ) : (
              <div className="space-y-3">
                {lists.lowStockAlerts.map((p) => (
                  <div key={p._id} className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-slate-900">{p.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {p.currentStock} {p.unit} remaining (min {p.minStockLevel})
                      </p>
                    </div>
                    <StockStatusBadge status={p.stockStatus} />
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3 space-y-0">
            <div>
              <CardTitle>Recent Stock Movements</CardTitle>
              <CardDescription>Latest audit log activity</CardDescription>
            </div>
            <Button variant="ghost" size="sm" className="text-cyan-600" onClick={() => navigate('/stock-movements')}>
              Audit log
            </Button>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-44 w-full" />
            ) : (lists.recentMovements || []).length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">No stock movements recorded yet.</p>
            ) : (
              <div className="space-y-3">
                {lists.recentMovements.slice(0, 6).map((m) => (
                  <div key={m._id} className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-slate-900">
                        {m.product?.name || 'Product'}
                      </p>
                      <p className="flex items-center gap-1 text-[11px] text-slate-500">
                        <span>{m.type}</span>
                        <span>·</span>
                        <Clock className="h-3 w-3" />
                        <span>{timeAgo(m.createdAt)}</span>
                      </p>
                    </div>
                    <Badge
                      variant={
                        m.type === 'Stock Out'
                          ? 'warning'
                          : m.type === 'Adjustment'
                          ? 'info'
                          : 'success'
                      }
                      className="tabular-nums shrink-0"
                    >
                      {m.previousStock} → {m.newStock}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3 space-y-0">
            <div>
              <CardTitle>Recently Added Products</CardTitle>
              <CardDescription>Latest SKUs in catalog</CardDescription>
            </div>
            <Button variant="ghost" size="sm" className="text-emerald-600" onClick={() => navigate('/inventory')}>
              All SKUs
            </Button>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-44 w-full" />
            ) : (lists.recentlyAddedProducts || []).length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">No products added yet.</p>
            ) : (
              <div className="space-y-3">
                {lists.recentlyAddedProducts.map((p) => (
                  <div key={p._id} className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-slate-900">{p.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {p.sku} · {p.category?.name || 'General'}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-semibold tabular-nums text-emerald-700">
                        {formatCurrency(p.sellingPrice, sym)}
                      </div>
                      <div className="text-[11px] tabular-nums text-slate-500">
                        {p.currentStock} {p.unit}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Modals */}
      <ProductFormModal
        open={productModalOpen}
        onOpenChange={setProductModalOpen}
        categories={categories}
        suppliers={suppliers}
        onSaved={() => {
          fetchDashboard();
          fetchModalLookups();
        }}
      />

      <StockOperationModal
        open={stockModal.open}
        onOpenChange={(open) => setStockModal((s) => ({ ...s, open }))}
        mode={stockModal.mode}
        products={allProducts}
        onSuccess={() => {
          fetchDashboard();
          fetchModalLookups();
        }}
      />
    </div>
  );
}
