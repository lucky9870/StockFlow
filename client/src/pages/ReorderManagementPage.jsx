import { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShoppingCart,
  Download,
  CheckCircle2,
  Send,
  Eye,
  XCircle,
  ClipboardCheck,
  AlertTriangle,
  Sparkles,
  ArrowRight,
} from 'lucide-react';
import { toast } from 'sonner';
import { reordersApi, suppliersApi } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { useSettings } from '@/context/SettingsContext';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  getUrgencyConfig,
  getPoStatusConfig,
  exportArrayToCsv,
} from '@/utils/formatters';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { StockStatusBadge } from '@/components/shared/StockStatusBadge';
import { EmptyState } from '@/components/shared/EmptyState';

export function ReorderManagementPage() {
  const { canManage } = useAuth();
  const { settings, refreshNotifications } = useSettings();
  const navigate = useNavigate();
  const sym = settings.currencySymbol || '₹';

  const [tab, setTab] = useState('suggestions');
  const [suggestions, setSuggestions] = useState([]);
  const [orders, setOrders] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);

  const [supplierFilter, setSupplierFilter] = useState('all');
  const [poStatusFilter, setPoStatusFilter] = useState('all');

  // Editable reorder quantities keyed by product._id
  const [customQtys, setCustomQtys] = useState({});
  const [selectedIds, setSelectedIds] = useState([]);

  // Create PO Modal
  const [createPoOpen, setCreatePoOpen] = useState(false);
  const [poInitialStatus, setPoInitialStatus] = useState('Pending');
  const [poNotes, setPoNotes] = useState('');
  const [creatingPo, setCreatingPo] = useState(false);

  // View / Edit PO Modal
  const [activePo, setActivePo] = useState(null);
  const [editPoItems, setEditPoItems] = useState({});
  const [poActionLoading, setPoActionLoading] = useState(false);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [sugRes, poRes, supRes] = await Promise.all([
        reordersApi.suggestions({
          supplier: supplierFilter !== 'all' ? supplierFilter : undefined,
        }),
        reordersApi.list({
          status: poStatusFilter !== 'all' ? poStatusFilter : undefined,
        }),
        suppliersApi.list(),
      ]);

      const sugs = sugRes.data || [];
      setSuggestions(sugs);
      setOrders(poRes.data || []);
      setSuppliers(supRes.data || []);

      // Initialize editable quantities
      const qtyMap = {};
      sugs.forEach((item) => {
        qtyMap[item._id] = item.recommendedQuantity;
      });
      setCustomQtys(qtyMap);
      setSelectedIds([]);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [supplierFilter, poStatusFilter]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const toggleSelect = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === suggestions.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(suggestions.map((s) => s._id));
    }
  };

  const selectedItems = useMemo(
    () => suggestions.filter((s) => selectedIds.includes(s._id)),
    [suggestions, selectedIds]
  );

  // Group selected items by supplier for clean PO generation
  const groupedBySupplier = useMemo(() => {
    const groups = new Map();
    for (const item of selectedItems) {
      const supId = item.supplier?._id || 'unknown';
      if (!groups.has(supId)) {
        groups.set(supId, {
          supplier: item.supplier,
          items: [],
          totalCost: 0,
        });
      }
      const qty = Math.max(1, Number(customQtys[item._id]) || item.recommendedQuantity || 1);
      const lineCost = qty * (item.costPrice || 0);
      const grp = groups.get(supId);
      grp.items.push({ ...item, orderQty: qty, lineCost });
      grp.totalCost += lineCost;
    }
    return Array.from(groups.values());
  }, [selectedItems, customQtys]);

  const handleGeneratePurchaseOrders = async () => {
    if (groupedBySupplier.length === 0) return;
    setCreatingPo(true);
    try {
      for (const group of groupedBySupplier) {
        await reordersApi.create({
          supplierId: group.supplier._id,
          status: poInitialStatus,
          notes: poNotes,
          items: group.items.map((i) => ({
            productId: i._id,
            quantity: i.orderQty,
            unitCost: i.costPrice,
          })),
        });
      }
      toast.success(
        `Created ${groupedBySupplier.length} purchase order(s) (${poInitialStatus}).`
      );
      setCreatePoOpen(false);
      setPoNotes('');
      refreshNotifications();
      await fetchAll();
      setTab('orders');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setCreatingPo(false);
    }
  };

  const handleExportReorderCsv = () => {
    const rows = selectedItems.length > 0 ? selectedItems : suggestions;
    if (rows.length === 0) {
      toast.info('No low-stock products to export');
      return;
    }
    exportArrayToCsv(
      [
        { label: 'SKU', value: (r) => r.sku },
        { label: 'Product Name', value: (r) => r.name },
        { label: 'Urgency', value: (r) => r.urgency },
        { label: 'Current Stock', value: (r) => r.currentStock },
        { label: 'Min Level', value: (r) => r.minStockLevel },
        { label: 'Recommended Order Qty', value: (r) => customQtys[r._id] ?? r.recommendedQuantity },
        { label: 'Unit', value: (r) => r.unit },
        { label: 'Supplier', value: (r) => r.supplier?.companyName || r.supplier?.name || '' },
        {
          label: 'Estimated Cost (INR)',
          value: (r) => ((customQtys[r._id] ?? r.recommendedQuantity) * (r.costPrice || 0)).toFixed(2),
        },
      ],
      rows,
      'stockflow-reorder-list.csv'
    );
    toast.success('Reorder list exported to CSV');
  };

  const openPoDetail = async (id) => {
    try {
      const res = await reordersApi.get(id);
      const po = res.data;
      setActivePo(po);
      const map = {};
      po.items.forEach((item) => {
        const pid = item.product?._id || item.product;
        map[pid] = item.quantity;
      });
      setEditPoItems(map);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleUpdatePoStatus = async (poId, nextStatus) => {
    setPoActionLoading(true);
    try {
      await reordersApi.update(poId, { status: nextStatus });
      toast.success(`Purchase order marked as ${nextStatus}.`);
      refreshNotifications();
      await fetchAll();
      if (activePo?._id === poId) {
        openPoDetail(poId);
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setPoActionLoading(false);
    }
  };

  const handleSavePoQuantities = async () => {
    if (!activePo) return;
    setPoActionLoading(true);
    try {
      const itemsPayload = activePo.items.map((item) => {
        const pid = item.product?._id || item.product;
        return {
          productId: pid,
          quantity: Math.max(1, Number(editPoItems[pid]) || item.quantity),
          unitCost: item.unitCost,
        };
      });
      await reordersApi.update(activePo._id, { items: itemsPayload });
      toast.success('Purchase order quantities updated.');
      await fetchAll();
      openPoDetail(activePo._id);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setPoActionLoading(false);
    }
  };

  const handleReceivePo = async (poId) => {
    setPoActionLoading(true);
    try {
      const res = await reordersApi.receive(poId);
      toast.success(res.message);
      refreshNotifications();
      await fetchAll();
      if (activePo?._id === poId) {
        openPoDetail(poId);
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setPoActionLoading(false);
    }
  };

  const totalEstimatedAll = suggestions.reduce((acc, item) => {
    const q = Number(customQtys[item._id] ?? item.recommendedQuantity) || 0;
    return acc + q * (item.costPrice || 0);
  }, 0);

  return (
    <div className="space-y-4">
      <Tabs value={tab} onValueChange={setTab}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <TabsList>
            <TabsTrigger value="suggestions">
              Low-Stock Suggestions ({suggestions.length})
            </TabsTrigger>
            <TabsTrigger value="orders">
              Purchase Orders & History ({orders.length})
            </TabsTrigger>
          </TabsList>

          {tab === 'suggestions' && (
            <div className="flex flex-wrap items-center gap-2">
              <Select value={supplierFilter} onValueChange={setSupplierFilter}>
                <SelectTrigger className="w-52">
                  <SelectValue placeholder="Filter by supplier" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Suppliers</SelectItem>
                  {suppliers.map((s) => (
                    <SelectItem key={s._id} value={s._id}>
                      {s.companyName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Button variant="outline" size="sm" onClick={handleExportReorderCsv}>
                <Download className="h-3.5 w-3.5" />
                Export Reorder List
              </Button>

              {canManage && (
                <Button
                  variant="primary"
                  size="sm"
                  disabled={selectedIds.length === 0}
                  onClick={() => setCreatePoOpen(true)}
                >
                  <ShoppingCart className="h-3.5 w-3.5" />
                  Create PO ({selectedIds.length})
                </Button>
              )}
            </div>
          )}

          {tab === 'orders' && (
            <Select value={poStatusFilter} onValueChange={setPoStatusFilter}>
              <SelectTrigger className="w-44">
                <SelectValue placeholder="All Statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All PO Statuses</SelectItem>
                <SelectItem value="Pending">Pending</SelectItem>
                <SelectItem value="Ordered">Ordered</SelectItem>
                <SelectItem value="Received">Received</SelectItem>
                <SelectItem value="Cancelled">Cancelled</SelectItem>
              </SelectContent>
            </Select>
          )}
        </div>

        {/* Tab 1: Reorder Suggestions */}
        <TabsContent value="suggestions" className="space-y-4">
          {suggestions.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs">
              <div className="flex items-center gap-2 text-slate-600">
                <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
                <span>
                  <strong className="text-slate-900">{suggestions.length}</strong> SKU(s) below threshold.
                  Estimated total restock budget:{' '}
                  <strong className="tabular-nums text-slate-900">
                    {formatCurrency(totalEstimatedAll, sym)}
                  </strong>
                </span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => navigate('/ai-insights?tab=reorders')}
                  className="inline-flex items-center gap-1 font-medium text-violet-700 hover:text-violet-800"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  View AI Demand Reasoning
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            </div>
          )}

          <Card>
            <CardContent className="p-0">
              {loading ? (
                <div className="space-y-3 p-5">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Skeleton key={i} className="h-11 w-full" />
                  ))}
                </div>
              ) : suggestions.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={ClipboardCheck}
                    title="No reorders needed right now"
                    description="Every active product is currently above its minimum stock threshold."
                  />
                </div>
              ) : (
                <>
                  <div className="hidden md:block">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-10">
                            <input
                              type="checkbox"
                              checked={suggestions.length > 0 && selectedIds.length === suggestions.length}
                              onChange={toggleSelectAll}
                              className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                            />
                          </TableHead>
                          <TableHead>Product</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Urgency</TableHead>
                          <TableHead>Current / Min</TableHead>
                          <TableHead>Reorder Qty</TableHead>
                          <TableHead>Supplier</TableHead>
                          <TableHead>Est. Cost</TableHead>
                          <TableHead>Open PO</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {suggestions.map((item) => {
                          const qtyVal = customQtys[item._id] ?? item.recommendedQuantity;
                          const estCost = (Number(qtyVal) || 0) * (item.costPrice || 0);
                          return (
                            <TableRow key={item._id} data-state={selectedIds.includes(item._id) ? 'selected' : undefined}>
                              <TableCell>
                                <input
                                  type="checkbox"
                                  checked={selectedIds.includes(item._id)}
                                  onChange={() => toggleSelect(item._id)}
                                  className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                                />
                              </TableCell>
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
                                <span className="font-semibold text-slate-900">{item.currentStock}</span>{' '}
                                <span className="text-slate-400">/ {item.minStockLevel} {item.unit}</span>
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1.5">
                                  <Input
                                    type="number"
                                    min="1"
                                    value={qtyVal}
                                    onChange={(e) =>
                                      setCustomQtys((prev) => ({
                                        ...prev,
                                        [item._id]: Math.max(0, Number(e.target.value)),
                                      }))
                                    }
                                    className="h-8 w-20 text-xs tabular-nums"
                                  />
                                  <span className="text-xs text-slate-500">{item.unit}</span>
                                </div>
                              </TableCell>
                              <TableCell className="max-w-[160px] truncate text-xs text-slate-700">
                                {item.supplier?.companyName || item.supplier?.name || '—'}
                              </TableCell>
                              <TableCell className="font-medium tabular-nums text-slate-900">
                                {formatCurrency(estCost, sym)}
                              </TableCell>
                              <TableCell className="text-xs">
                                {item.openOrder ? (
                                  <span className="inline-flex rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                                    {item.openOrder.poNumber} ({item.openOrder.status})
                                  </span>
                                ) : (
                                  <span className="text-slate-400">None</span>
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>

                  {/* Mobile Card List */}
                  <div className="divide-y divide-slate-100 md:hidden">
                    {suggestions.map((item) => {
                      const qtyVal = customQtys[item._id] ?? item.recommendedQuantity;
                      const estCost = (Number(qtyVal) || 0) * (item.costPrice || 0);
                      return (
                        <div key={item._id} className="p-4 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <input
                                type="checkbox"
                                checked={selectedIds.includes(item._id)}
                                onChange={() => toggleSelect(item._id)}
                                className="h-4 w-4 rounded border-slate-300 text-indigo-600 shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="font-semibold text-sm text-slate-900 truncate">{item.name}</div>
                                <div className="text-[11px] font-mono text-slate-400">{item.sku}</div>
                              </div>
                            </div>
                            <span
                              className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-medium shrink-0 ${getUrgencyConfig(
                                item.urgency
                              )}`}
                            >
                              {item.urgency}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-slate-600 tabular-nums">
                              Stock: <strong>{item.currentStock}</strong> / {item.minStockLevel} {item.unit}
                            </span>
                            <span className="font-semibold tabular-nums text-slate-900">
                              {formatCurrency(estCost, sym)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-xs text-slate-500">
                              {item.supplier?.companyName || '—'}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <Input
                                type="number"
                                min="1"
                                value={qtyVal}
                                onChange={(e) =>
                                  setCustomQtys((prev) => ({
                                    ...prev,
                                    [item._id]: Math.max(0, Number(e.target.value)),
                                  }))
                                }
                                className="h-8 w-20 text-xs tabular-nums"
                              />
                              <span className="text-xs text-slate-500">{item.unit}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 2: Purchase Orders & History */}
        <TabsContent value="orders">
          <Card>
            <CardContent className="p-0">
              {loading ? (
                <div className="space-y-3 p-5">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <Skeleton key={i} className="h-11 w-full" />
                  ))}
                </div>
              ) : orders.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={ShoppingCart}
                    title="No purchase orders yet"
                    description="Select low-stock items in the Suggestions tab to generate your first purchase order."
                  />
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>PO Number</TableHead>
                      <TableHead>Supplier</TableHead>
                      <TableHead>Items</TableHead>
                      <TableHead>Total Cost</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Created</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {orders.map((po) => (
                      <TableRow key={po._id}>
                        <TableCell className="font-mono text-xs font-semibold text-slate-900">
                          {po.poNumber}
                        </TableCell>
                        <TableCell>
                          <div className="text-sm font-medium text-slate-900">
                            {po.supplier?.companyName || po.supplier?.name || '—'}
                          </div>
                          <div className="text-[11px] text-slate-500">{po.supplier?.phone || ''}</div>
                        </TableCell>
                        <TableCell className="text-xs text-slate-600 tabular-nums">
                          {po.items?.length || 0} SKU(s)
                        </TableCell>
                        <TableCell className="font-semibold tabular-nums text-slate-900">
                          {formatCurrency(po.totalEstimatedCost, sym)}
                        </TableCell>
                        <TableCell>
                          <span
                            className={`inline-flex rounded border px-2 py-0.5 text-xs font-medium ${getPoStatusConfig(
                              po.status
                            )}`}
                          >
                            {po.status}
                          </span>
                        </TableCell>
                        <TableCell className="text-xs text-slate-500">
                          {formatDate(po.createdAt)}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button size="sm" variant="outline" onClick={() => openPoDetail(po._id)}>
                              <Eye className="h-3.5 w-3.5" />
                              Details
                            </Button>
                            {canManage && po.status === 'Pending' && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={poActionLoading}
                                onClick={() => handleUpdatePoStatus(po._id, 'Ordered')}
                              >
                                <Send className="h-3.5 w-3.5 text-blue-600" />
                                Mark Ordered
                              </Button>
                            )}
                            {canManage && (po.status === 'Pending' || po.status === 'Ordered') && (
                              <Button
                                size="sm"
                                variant="primary"
                                disabled={poActionLoading}
                                onClick={() => handleReceivePo(po._id)}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Receive
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Generate PO Modal */}
      <Dialog open={createPoOpen} onOpenChange={setCreatePoOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Create Purchase Order(s)</DialogTitle>
            <DialogDescription>
              Selected items are automatically grouped by supplier ({groupedBySupplier.length} PO
              {groupedBySupplier.length > 1 ? 's' : ''} will be created).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="max-h-60 space-y-3 overflow-y-auto">
              {groupedBySupplier.map((grp) => (
                <div key={grp.supplier?._id} className="rounded-lg border border-slate-200 p-3 text-xs">
                  <div className="flex items-center justify-between font-semibold text-slate-900">
                    <span>{grp.supplier?.companyName || grp.supplier?.name}</span>
                    <span className="tabular-nums">{formatCurrency(grp.totalCost, sym)}</span>
                  </div>
                  <div className="mt-2 space-y-1 text-slate-600">
                    {grp.items.map((item) => (
                      <div key={item._id} className="flex items-center justify-between">
                        <span>
                          {item.name} ({item.sku})
                        </span>
                        <span className="tabular-nums">
                          {item.orderQty} {item.unit} × {formatCurrency(item.costPrice, sym)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-1.5">
              <Label>Initial Status</Label>
              <Select value={poInitialStatus} onValueChange={setPoInitialStatus}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Pending">Pending (Draft / Awaiting Approval)</SelectItem>
                  <SelectItem value="Ordered">Ordered (Sent to Supplier)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="po-notes">Notes (Optional)</Label>
              <Textarea
                id="po-notes"
                rows={2}
                value={poNotes}
                onChange={(e) => setPoNotes(e.target.value)}
                placeholder="Delivery instructions or priority notes..."
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setCreatePoOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" disabled={creatingPo} onClick={handleGeneratePurchaseOrders}>
              {creatingPo ? 'Creating...' : 'Generate Purchase Order'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* PO Detail & Workflow Modal */}
      <Dialog open={Boolean(activePo)} onOpenChange={(o) => !o && setActivePo(null)}>
        <DialogContent className="max-w-2xl">
          {activePo && (
            <>
              <DialogHeader>
                <div className="flex items-center justify-between pr-6">
                  <div>
                    <DialogTitle className="font-mono">{activePo.poNumber}</DialogTitle>
                    <DialogDescription>
                      Supplier: {activePo.supplier?.companyName} · Created {formatDateTime(activePo.createdAt)}
                    </DialogDescription>
                  </div>
                  <span
                    className={`inline-flex rounded border px-2.5 py-0.5 text-xs font-medium ${getPoStatusConfig(
                      activePo.status
                    )}`}
                  >
                    {activePo.status}
                  </span>
                </div>
              </DialogHeader>

              <div className="rounded-lg border border-slate-200 overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Product</TableHead>
                      <TableHead>Qty</TableHead>
                      <TableHead>Unit Cost</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {activePo.items.map((item) => {
                      const pid = item.product?._id || item.product;
                      const currentQty = editPoItems[pid] ?? item.quantity;
                      return (
                        <TableRow key={pid}>
                          <TableCell>
                            <div className="font-medium text-slate-900">{item.productName}</div>
                            <div className="font-mono text-[11px] text-slate-400">{item.sku}</div>
                          </TableCell>
                          <TableCell>
                            {canManage && activePo.status === 'Pending' ? (
                              <Input
                                type="number"
                                min="1"
                                value={currentQty}
                                onChange={(e) =>
                                  setEditPoItems((prev) => ({
                                    ...prev,
                                    [pid]: Math.max(1, Number(e.target.value)),
                                  }))
                                }
                                className="h-8 w-20 text-xs tabular-nums"
                              />
                            ) : (
                              <span className="tabular-nums">
                                {item.quantity} {item.unit}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="tabular-nums">{formatCurrency(item.unitCost, sym)}</TableCell>
                          <TableCell className="text-right font-medium tabular-nums">
                            {formatCurrency(currentQty * item.unitCost, sym)}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <div>
                  {activePo.receivedAt ? (
                    <span className="text-emerald-700 font-medium">
                      Received on {formatDateTime(activePo.receivedAt)} by {activePo.receivedBy?.name || 'Manager'}
                    </span>
                  ) : activePo.orderedAt ? (
                    <span>Ordered on {formatDateTime(activePo.orderedAt)}</span>
                  ) : (
                    <span>Awaiting confirmation</span>
                  )}
                </div>
                <div className="text-sm font-semibold tabular-nums text-slate-900">
                  Total: {formatCurrency(activePo.totalEstimatedCost, sym)}
                </div>
              </div>

              {activePo.notes && (
                <div className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  Note: {activePo.notes}
                </div>
              )}

              <DialogFooter className="gap-2 sm:gap-2">
                {canManage && activePo.status === 'Pending' && (
                  <>
                    <Button
                      variant="outline"
                      disabled={poActionLoading}
                      onClick={() => handleUpdatePoStatus(activePo._id, 'Cancelled')}
                      className="text-rose-600 hover:text-rose-700"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Cancel PO
                    </Button>
                    <Button variant="outline" disabled={poActionLoading} onClick={handleSavePoQuantities}>
                      Save Quantities
                    </Button>
                    <Button
                      variant="outline"
                      disabled={poActionLoading}
                      onClick={() => handleUpdatePoStatus(activePo._id, 'Ordered')}
                    >
                      <Send className="h-3.5 w-3.5 text-blue-600" />
                      Mark Ordered
                    </Button>
                  </>
                )}

                {canManage && (activePo.status === 'Pending' || activePo.status === 'Ordered') && (
                  <Button
                    variant="primary"
                    disabled={poActionLoading}
                    onClick={() => handleReceivePo(activePo._id)}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Mark Received & Update Stock
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
