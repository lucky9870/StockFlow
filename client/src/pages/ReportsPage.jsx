import { useEffect, useState, useCallback } from 'react';
import { Download } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
} from 'recharts';
import { toast } from 'sonner';
import { reportsApi } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { useSettings } from '@/context/SettingsContext';
import {
  formatCurrency,
  formatNumber,
  formatDateTime,
  formatDate,
  exportArrayToCsv,
  getUrgencyConfig,
  getPoStatusConfig,
} from '@/utils/formatters';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { StockStatusBadge } from '@/components/shared/StockStatusBadge';

export function ReportsPage() {
  const { canManage } = useAuth();
  const { settings } = useSettings();
  const sym = settings.currencySymbol || '₹';

  const [tab, setTab] = useState('valuation');
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));

  const [invReport, setInvReport] = useState(null);
  const [movReport, setMovReport] = useState(null);
  const [lowReport, setLowReport] = useState(null);
  const [poReport, setPoReport] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchReports = useCallback(async () => {
    setLoading(true);
    try {
      const dateParams = {
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      };
      const calls = [
        reportsApi.inventory(),
        reportsApi.movements(dateParams),
        reportsApi.lowStock(),
        canManage ? reportsApi.reorders(dateParams) : Promise.resolve({ data: null }),
      ];
      const [inv, mov, low, po] = await Promise.all(calls);
      setInvReport(inv.data);
      setMovReport(mov.data);
      setLowReport(low.data);
      setPoReport(po.data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, canManage]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  const handleExportCurrentTab = () => {
    if (tab === 'valuation' && invReport) {
      exportArrayToCsv(
        [
          { label: 'SKU', value: (r) => r.sku },
          { label: 'Product', value: (r) => r.name },
          { label: 'Category', value: (r) => r.category?.name || '' },
          { label: 'Supplier', value: (r) => r.supplier?.companyName || '' },
          { label: 'Stock', value: (r) => r.currentStock },
          { label: 'Cost Price', value: (r) => r.costPrice },
          { label: 'Selling Price', value: (r) => r.sellingPrice },
          { label: 'Total Cost Value', value: (r) => (r.currentStock * r.costPrice).toFixed(2) },
          { label: 'Total Retail Value', value: (r) => (r.currentStock * r.sellingPrice).toFixed(2) },
        ],
        invReport.products || [],
        'stockflow-inventory-valuation-report.csv'
      );
      toast.success('Valuation CSV exported');
    } else if (tab === 'movements' && movReport) {
      exportArrayToCsv(
        [
          { label: 'Date', value: (r) => formatDateTime(r.createdAt) },
          { label: 'Product', value: (r) => r.product?.name || '' },
          { label: 'SKU', value: (r) => r.product?.sku || '' },
          { label: 'Type', value: (r) => r.type },
          { label: 'Quantity', value: (r) => r.quantity },
          { label: 'Previous', value: (r) => r.previousStock },
          { label: 'New', value: (r) => r.newStock },
          { label: 'Reason', value: (r) => r.reason },
        ],
        movReport.movements || [],
        'stockflow-movements-report.csv'
      );
      toast.success('Movements CSV exported');
    } else if (tab === 'low-stock' && lowReport) {
      exportArrayToCsv(
        [
          { label: 'SKU', value: (r) => r.sku },
          { label: 'Product', value: (r) => r.name },
          { label: 'Status', value: (r) => r.stockStatus },
          { label: 'Urgency', value: (r) => r.urgency },
          { label: 'Current Stock', value: (r) => r.currentStock },
          { label: 'Min Level', value: (r) => r.minStockLevel },
          { label: 'Recommended Order Qty', value: (r) => r.recommendedQuantity },
          { label: 'Est Reorder Cost', value: (r) => r.estimatedCost },
          { label: 'Supplier', value: (r) => r.supplier?.companyName || '' },
        ],
        lowReport.items || [],
        'stockflow-low-stock-report.csv'
      );
      toast.success('Low-stock report CSV exported');
    } else if (tab === 'reorders' && poReport) {
      exportArrayToCsv(
        [
          { label: 'PO Number', value: (r) => r.poNumber },
          { label: 'Supplier', value: (r) => r.supplier?.companyName || '' },
          { label: 'Status', value: (r) => r.status },
          { label: 'Items Count', value: (r) => r.items?.length || 0 },
          { label: 'Total Cost', value: (r) => r.totalEstimatedCost },
          { label: 'Created Date', value: (r) => formatDate(r.createdAt) },
        ],
        poReport.orders || [],
        'stockflow-purchase-orders-report.csv'
      );
      toast.success('Purchase orders CSV exported');
    }
  };

  return (
    <div className="space-y-4">
      <Tabs value={tab} onValueChange={setTab}>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <TabsList className="flex-wrap h-auto">
            <TabsTrigger value="valuation">Inventory Valuation</TabsTrigger>
            <TabsTrigger value="movements">Stock Movements</TabsTrigger>
            <TabsTrigger value="low-stock">Low & Out-of-Stock</TabsTrigger>
            {canManage && <TabsTrigger value="reorders">Purchase & Reorders</TabsTrigger>}
          </TabsList>

          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-36"
              aria-label="Report start date"
            />
            <span className="text-xs text-slate-400">to</span>
            <Input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-36"
              aria-label="Report end date"
            />
            <Button variant="outline" size="sm" onClick={handleExportCurrentTab}>
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </Button>
          </div>
        </div>

        {/* 1. Inventory Valuation + Category & Supplier Breakdown */}
        <TabsContent value="valuation" className="space-y-4">
          {loading || !invReport ? (
            <Skeleton className="h-72 w-full" />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card>
                  <CardContent className="p-4">
                    <div className="text-xs text-slate-500">Total Cost Valuation</div>
                    <div className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">
                      {formatCurrency(invReport.summary.totalCostValue, sym)}
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <div className="text-xs text-slate-500">Potential Retail Value</div>
                    <div className="mt-1 text-2xl font-semibold tabular-nums text-blue-600">
                      {formatCurrency(invReport.summary.totalRetailValue, sym)}
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <div className="text-xs text-slate-500">Projected Gross Margin</div>
                    <div className="mt-1 text-2xl font-semibold tabular-nums text-emerald-600">
                      {formatCurrency(invReport.summary.potentialProfit, sym)}
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <div className="text-xs text-slate-500">Total Units Across SKUs</div>
                    <div className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">
                      {formatNumber(invReport.summary.totalUnits)}
                    </div>
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle>Category-wise Inventory Valuation</CardTitle>
                  <CardDescription>Cost value vs retail value per category</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={invReport.byCategory}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                        <RechartsTooltip formatter={(v) => formatCurrency(v, sym)} />
                        <Legend wrapperStyle={{ fontSize: '12px' }} />
                        <Bar dataKey="costValue" name="Cost Value" fill="#0F172A" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="retailValue" name="Retail Value" fill="#2563EB" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle>Category-wise Breakdown</CardTitle>
                  </CardHeader>
                  <CardContent className="p-0">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Category</TableHead>
                          <TableHead>SKUs</TableHead>
                          <TableHead>Units</TableHead>
                          <TableHead className="text-right">Cost Value</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {invReport.byCategory.map((c) => (
                          <TableRow key={c.name}>
                            <TableCell className="font-medium text-slate-900">{c.name}</TableCell>
                            <TableCell className="tabular-nums">{c.productCount}</TableCell>
                            <TableCell className="tabular-nums">{formatNumber(c.totalUnits)}</TableCell>
                            <TableCell className="text-right font-semibold tabular-nums">
                              {formatCurrency(c.costValue, sym)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle>Supplier-wise Inventory</CardTitle>
                  </CardHeader>
                  <CardContent className="p-0">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Supplier</TableHead>
                          <TableHead>SKUs</TableHead>
                          <TableHead>Units</TableHead>
                          <TableHead className="text-right">Cost Value</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {invReport.bySupplier.map((s) => (
                          <TableRow key={s.name}>
                            <TableCell className="font-medium text-slate-900">{s.name}</TableCell>
                            <TableCell className="tabular-nums">{s.productCount}</TableCell>
                            <TableCell className="tabular-nums">{formatNumber(s.totalUnits)}</TableCell>
                            <TableCell className="text-right font-semibold tabular-nums">
                              {formatCurrency(s.costValue, sym)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              </div>
            </>
          )}
        </TabsContent>

        {/* 2. Stock Movements Report */}
        <TabsContent value="movements" className="space-y-4">
          {loading || !movReport ? (
            <Skeleton className="h-72 w-full" />
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                {Object.entries(movReport.summaryByType || {}).map(([type, stat]) => (
                  <Card key={type}>
                    <CardContent className="p-4">
                      <div className="text-[11px] font-medium text-slate-500">{type}</div>
                      <div className="mt-1 text-xl font-semibold tabular-nums text-slate-900">
                        {formatNumber(stat.units)} <span className="text-xs font-normal text-slate-500">units</span>
                      </div>
                      <div className="text-[11px] text-slate-400">{stat.count} events</div>
                    </CardContent>
                  </Card>
                ))}
              </div>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle>Daily Stock Movement Activity</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={movReport.dailyTrend || []}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                        <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                        <RechartsTooltip />
                        <Legend wrapperStyle={{ fontSize: '12px' }} />
                        <Bar dataKey="stockIn" name="Stock In" fill="#10B981" radius={[3, 3, 0, 0]} />
                        <Bar dataKey="stockOut" name="Stock Out" fill="#F59E0B" radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Product</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Qty</TableHead>
                        <TableHead>Prev → New</TableHead>
                        <TableHead>Reason</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(movReport.movements || []).slice(0, 50).map((m) => (
                        <TableRow key={m._id}>
                          <TableCell className="text-xs text-slate-500">{formatDateTime(m.createdAt)}</TableCell>
                          <TableCell className="font-medium text-slate-900">{m.product?.name || '—'}</TableCell>
                          <TableCell className="text-xs">{m.type}</TableCell>
                          <TableCell className="tabular-nums font-medium">{m.quantity}</TableCell>
                          <TableCell className="tabular-nums text-xs">
                            {m.previousStock} → {m.newStock}
                          </TableCell>
                          <TableCell className="text-xs text-slate-600">{m.reason}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </>
          )}
        </TabsContent>

        {/* 3. Low & Out-of-Stock Report */}
        <TabsContent value="low-stock" className="space-y-4">
          {loading || !lowReport ? (
            <Skeleton className="h-72 w-full" />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                <Card>
                  <CardContent className="p-4">
                    <div className="text-xs text-slate-500">Total Alert SKUs</div>
                    <div className="mt-1 text-2xl font-semibold tabular-nums">
                      {lowReport.summary.totalAlertProducts}
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <div className="text-xs text-slate-500">Out of Stock</div>
                    <div className="mt-1 text-2xl font-semibold tabular-nums text-rose-600">
                      {lowReport.summary.outOfStockCount}
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <div className="text-xs text-slate-500">Low Stock</div>
                    <div className="mt-1 text-2xl font-semibold tabular-nums text-amber-600">
                      {lowReport.summary.lowStockCount}
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <div className="text-xs text-slate-500">Est. Restock Budget</div>
                    <div className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">
                      {formatCurrency(lowReport.summary.totalEstimatedReorderCost, sym)}
                    </div>
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Product</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Urgency</TableHead>
                        <TableHead>Stock / Min</TableHead>
                        <TableHead>Recommended Qty</TableHead>
                        <TableHead>Supplier</TableHead>
                        <TableHead className="text-right">Est. Cost</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(lowReport.items || []).map((item) => (
                        <TableRow key={item._id}>
                          <TableCell>
                            <div className="font-medium text-slate-900">{item.name}</div>
                            <div className="font-mono text-[11px] text-slate-400">{item.sku}</div>
                          </TableCell>
                          <TableCell>
                            <StockStatusBadge status={item.stockStatus} />
                          </TableCell>
                          <TableCell>
                            <span
                              className={`inline-flex rounded border px-2 py-0.5 text-xs font-medium ${getUrgencyConfig(
                                item.urgency
                              )}`}
                            >
                              {item.urgency}
                            </span>
                          </TableCell>
                          <TableCell className="tabular-nums text-xs">
                            {item.currentStock} / {item.minStockLevel} {item.unit}
                          </TableCell>
                          <TableCell className="tabular-nums font-medium text-blue-600">
                            +{item.recommendedQuantity} {item.unit}
                          </TableCell>
                          <TableCell className="text-xs text-slate-600">
                            {item.supplier?.companyName || '—'}
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums">
                            {formatCurrency(item.estimatedCost, sym)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </>
          )}
        </TabsContent>

        {/* 4. Purchase & Reorder Report */}
        {canManage && (
          <TabsContent value="reorders" className="space-y-4">
            {loading || !poReport ? (
              <Skeleton className="h-72 w-full" />
            ) : (
              <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                  <Card>
                    <CardContent className="p-4">
                      <div className="text-xs text-slate-500">Total Purchase Orders</div>
                      <div className="mt-1 text-2xl font-semibold tabular-nums">{poReport.summary.totalOrders}</div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="p-4">
                      <div className="text-xs text-slate-500">Total PO Value</div>
                      <div className="mt-1 text-2xl font-semibold tabular-nums">
                        {formatCurrency(poReport.summary.totalSpend, sym)}
                      </div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="p-4">
                      <div className="text-xs text-slate-500">Received Value</div>
                      <div className="mt-1 text-2xl font-semibold tabular-nums text-emerald-600">
                        {formatCurrency(poReport.summary.receivedSpend, sym)}
                      </div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="p-4">
                      <div className="text-xs text-slate-500">Pending / Ordered</div>
                      <div className="mt-1 text-2xl font-semibold tabular-nums text-amber-600">
                        {(poReport.summary.statusTotals.Pending || 0) +
                          (poReport.summary.statusTotals.Ordered || 0)}
                      </div>
                    </CardContent>
                  </Card>
                </div>

                <Card>
                  <CardContent className="p-0">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>PO Number</TableHead>
                          <TableHead>Supplier</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Items</TableHead>
                          <TableHead>Created</TableHead>
                          <TableHead className="text-right">Amount</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {(poReport.orders || []).map((po) => (
                          <TableRow key={po._id}>
                            <TableCell className="font-mono text-xs font-semibold">{po.poNumber}</TableCell>
                            <TableCell className="text-sm text-slate-800">{po.supplier?.companyName || '—'}</TableCell>
                            <TableCell>
                              <span
                                className={`inline-flex rounded border px-2 py-0.5 text-xs font-medium ${getPoStatusConfig(
                                  po.status
                                )}`}
                              >
                                {po.status}
                              </span>
                            </TableCell>
                            <TableCell className="tabular-nums text-xs">{po.items?.length || 0}</TableCell>
                            <TableCell className="text-xs text-slate-500">{formatDate(po.createdAt)}</TableCell>
                            <TableCell className="text-right font-semibold tabular-nums">
                              {formatCurrency(po.totalEstimatedCost, sym)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              </>
            )}
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
