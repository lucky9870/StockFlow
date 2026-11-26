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
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip as RechartsTooltip,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  BarChart,
  Bar,
  Legend,
} from 'recharts';
import { toast } from 'sonner';
import { reportsApi, productsApi, categoriesApi, suppliersApi } from '@/services/api';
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
  const [loading, setLoading] = useState(true);

  // Quick action modal states
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [stockModal, setStockModal] = useState({ open: false, mode: 'in' });
  const [allProducts, setAllProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [suppliers, setSuppliers] = useState([]);

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await reportsApi.dashboard({ days });
      setData(res.data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [days]);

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
      accent: 'text-blue-600 bg-blue-50',
    },
    {
      label: 'Total Stock Units',
      value: formatNumber(summary.totalStockUnits),
      sub: `${formatNumber(summary.pendingOrdersCount)} open POs`,
      icon: Boxes,
      accent: 'text-slate-700 bg-slate-100',
    },
    {
      label: 'Low Stock Items',
      value: formatNumber(summary.lowStockCount),
      sub: 'At or below threshold',
      icon: AlertTriangle,
      accent: 'text-amber-600 bg-amber-50',
      valueColor: summary.lowStockCount > 0 ? 'text-amber-600' : 'text-slate-900',
    },
    {
      label: 'Out-of-Stock Items',
      value: formatNumber(summary.outOfStockCount),
      sub: 'Requires immediate reorder',
      icon: AlertOctagon,
      accent: 'text-rose-600 bg-rose-50',
      valueColor: summary.outOfStockCount > 0 ? 'text-rose-600' : 'text-slate-900',
    },
    {
      label: 'Inventory Value',
      value: formatCurrency(summary.totalInventoryValue, sym),
      sub: `Retail: ${formatCurrency(summary.totalRetailValue, sym)}`,
      icon: IndianRupee,
      accent: 'text-emerald-600 bg-emerald-50',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Quick Actions Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs text-slate-500">
            Real-time snapshot of stock levels, valuation, and reorder priorities.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canManage && (
            <Button size="sm" variant="primary" onClick={() => setProductModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Add Product
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={() => setStockModal({ open: true, mode: 'in' })}
          >
            <ArrowDownToLine className="h-3.5 w-3.5 text-emerald-600" />
            Stock In
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setStockModal({ open: true, mode: 'out' })}
          >
            <ArrowUpFromLine className="h-3.5 w-3.5 text-amber-600" />
            Stock Out
          </Button>
          {canManage && (
            <Button size="sm" variant="outline" onClick={() => navigate('/reorders')}>
              <ShoppingCart className="h-3.5 w-3.5 text-blue-600" />
              Create Reorder
            </Button>
          )}
        </div>
      </div>

      {/* 5 Summary Cards */}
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
                <Card key={kpi.label} className="transition-shadow hover:shadow-sm">
                  <CardContent className="p-4 sm:p-5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-500">{kpi.label}</span>
                      <div className={`flex h-7 w-7 items-center justify-center rounded-md ${kpi.accent}`}>
                        <Icon className="h-3.5 w-3.5" />
                      </div>
                    </div>
                    <div className={`mt-2 text-2xl font-semibold tracking-tight tabular-nums ${kpi.valueColor || 'text-slate-900'}`}>
                      {kpi.value}
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500 truncate">{kpi.sub}</p>
                  </CardContent>
                </Card>
              );
            })}
      </div>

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
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={charts.categoryValuation}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={78}
                        paddingAngle={2}
                      >
                        {charts.categoryValuation.map((entry, idx) => (
                          <Cell key={entry._id || idx} fill={entry.color || '#2563EB'} />
                        ))}
                      </Pie>
                      <RechartsTooltip
                        formatter={(value) => formatCurrency(value, sym)}
                        contentStyle={{ fontSize: '12px', borderRadius: '8px', borderColor: '#E2E8F0' }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-2 space-y-1.5 max-h-28 overflow-y-auto">
                  {charts.categoryValuation.slice(0, 6).map((cat) => (
                    <div key={cat.name} className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: cat.color || '#2563EB' }}
                        />
                        <span className="truncate text-slate-600">{cat.name}</span>
                      </div>
                      <span className="font-medium tabular-nums text-slate-900">
                        {formatCurrency(cat.value, sym)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Line: Stock Movement over 7/30 days */}
        <Card className="lg:col-span-8">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <div>
              <CardTitle>Stock Movement Trend</CardTitle>
              <CardDescription>Daily units received vs dispatched</CardDescription>
            </div>
            <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5">
              {[7, 30].map((d) => (
                <button
                  key={d}
                  onClick={() => setDays(d)}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                    days === d ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'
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
                  <LineChart data={charts.movementTrend || []} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      tickLine={false}
                      axisLine={{ stroke: '#E2E8F0' }}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <RechartsTooltip
                      contentStyle={{ fontSize: '12px', borderRadius: '8px', borderColor: '#E2E8F0' }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Line
                      type="monotone"
                      dataKey="stockIn"
                      name="Stock In"
                      stroke="#10B981"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                      activeDot={{ r: 5 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="stockOut"
                      name="Stock Out"
                      stroke="#F59E0B"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                      activeDot={{ r: 5 }}
                    />
                  </LineChart>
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
                      contentStyle={{ fontSize: '12px', borderRadius: '8px', borderColor: '#E2E8F0' }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="currentStock" name="Current Stock" fill="#EF4444" radius={[0, 4, 4, 0]} barSize={10} />
                    <Bar dataKey="minStockLevel" name="Min Threshold" fill="#94A3B8" radius={[0, 4, 4, 0]} barSize={10} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Products Needing Immediate Reorder */}
        <Card className="lg:col-span-6">
          <CardHeader className="flex flex-row items-center justify-between pb-3 space-y-0">
            <div>
              <CardTitle>Immediate Reorder Priority</CardTitle>
              <CardDescription>Out-of-stock & critical items needing purchase orders</CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/reorders')}>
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
                        <span className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-medium ${getUrgencyConfig(item.urgency)}`}>
                          {item.urgency}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {item.sku} · Stock: <span className="font-semibold text-slate-700">{item.currentStock}</span> / Min {item.minStockLevel} {item.unit}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-semibold tabular-nums text-blue-600">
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

      {/* Bottom Row: Low-Stock Alerts, Recent Stock Movements, Recently Added Products */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Low-Stock Alerts */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3 space-y-0">
            <div>
              <CardTitle>Low-Stock Alerts</CardTitle>
              <CardDescription>Items requiring replenishment</CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/inventory?status=Low+Stock')}>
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

        {/* Recent Stock Movements */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3 space-y-0">
            <div>
              <CardTitle>Recent Stock Movements</CardTitle>
              <CardDescription>Latest audit log activity</CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/stock-movements')}>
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

        {/* Recently Added Products */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3 space-y-0">
            <div>
              <CardTitle>Recently Added Products</CardTitle>
              <CardDescription>Latest SKUs in catalog</CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/inventory')}>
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
                      <div className="text-xs font-semibold tabular-nums text-slate-900">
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
