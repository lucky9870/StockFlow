import { useEffect, useState, useCallback } from 'react';
import {
  Search,
  ArrowDownToLine,
  ArrowUpFromLine,
  SlidersHorizontal,
  RotateCcw,
  Download,
  ChevronLeft,
  ChevronRight,
  ArrowLeftRight,
} from 'lucide-react';
import { toast } from 'sonner';
import { stockApi, productsApi } from '@/services/api';
import { formatDateTime, downloadCsvFromBlob } from '@/utils/formatters';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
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
import { Skeleton } from '@/components/ui/skeleton';
import { StockOperationModal } from '@/components/shared/StockOperationModal';
import { EmptyState } from '@/components/shared/EmptyState';

function movementVariant(type) {
  switch (type) {
    case 'Stock In':
    case 'Purchase Received':
      return 'success';
    case 'Stock Out':
      return 'warning';
    case 'Return':
      return 'info';
    case 'Adjustment':
      return 'default';
    default:
      return 'default';
  }
}

export function StockMovementsPage() {
  const [movements, setMovements] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [productFilter, setProductFilter] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);

  const [opModal, setOpModal] = useState({ open: false, mode: 'in' });

  const fetchProducts = useCallback(async () => {
    try {
      const res = await productsApi.list({ limit: 100 });
      setProducts(res.data.items || []);
    } catch {
      // silent
    }
  }, []);

  const fetchMovements = useCallback(async () => {
    setLoading(true);
    try {
      const res = await stockApi.movements({
        page,
        limit: 15,
        search: search.trim() || undefined,
        type: typeFilter !== 'all' ? typeFilter : undefined,
        productId: productFilter !== 'all' ? productFilter : undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
      setMovements(res.data.items || []);
      setPagination(res.data.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [page, search, typeFilter, productFilter, startDate, endDate]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  useEffect(() => {
    const t = setTimeout(fetchMovements, 180);
    return () => clearTimeout(t);
  }, [fetchMovements]);

  const handleExportCsv = async () => {
    try {
      const blob = await stockApi.exportMovementsCsv({
        search: search.trim() || undefined,
        type: typeFilter !== 'all' ? typeFilter : undefined,
        productId: productFilter !== 'all' ? productFilter : undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
      downloadCsvFromBlob(blob, 'stockflow-movements.csv');
      toast.success('Movements audit CSV downloaded');
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div className="space-y-4">
      {/* Operation Actions */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="primary" onClick={() => setOpModal({ open: true, mode: 'in' })}>
            <ArrowDownToLine className="h-3.5 w-3.5" />
            Stock In
          </Button>
          <Button size="sm" variant="outline" onClick={() => setOpModal({ open: true, mode: 'out' })}>
            <ArrowUpFromLine className="h-3.5 w-3.5 text-amber-600" />
            Stock Out
          </Button>
          <Button size="sm" variant="outline" onClick={() => setOpModal({ open: true, mode: 'adjustment' })}>
            <SlidersHorizontal className="h-3.5 w-3.5 text-blue-600" />
            Adjustment
          </Button>
          <Button size="sm" variant="outline" onClick={() => setOpModal({ open: true, mode: 'return' })}>
            <RotateCcw className="h-3.5 w-3.5 text-slate-600" />
            Return
          </Button>
        </div>

        <Button size="sm" variant="outline" onClick={handleExportCsv}>
          <Download className="h-3.5 w-3.5" />
          Export CSV
        </Button>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-3.5">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search SKU, reason, ref..."
                className="pl-8"
              />
            </div>

            <Select
              value={typeFilter}
              onValueChange={(v) => {
                setTypeFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="All Types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Movement Types</SelectItem>
                <SelectItem value="Stock In">Stock In</SelectItem>
                <SelectItem value="Stock Out">Stock Out</SelectItem>
                <SelectItem value="Adjustment">Adjustment</SelectItem>
                <SelectItem value="Return">Return</SelectItem>
                <SelectItem value="Purchase Received">Purchase Received</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={productFilter}
              onValueChange={(v) => {
                setProductFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="All Products" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Products</SelectItem>
                {products.map((p) => (
                  <SelectItem key={p._id} value={p._id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              aria-label="Start date"
            />
            <Input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              aria-label="End date"
            />
          </div>
        </CardContent>
      </Card>

      {/* Audit Table */}
      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : movements.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={ArrowLeftRight}
                title="No stock movements match these filters"
                description="Record a Stock In, Stock Out, Adjustment, or Return to see the full audit trail."
              />
            </div>
          ) : (
            <>
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date &amp; Time</TableHead>
                      <TableHead>Product</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Change</TableHead>
                      <TableHead>Prev → New</TableHead>
                      <TableHead>Reason</TableHead>
                      <TableHead>Reference #</TableHead>
                      <TableHead>User</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {movements.map((m) => {
                      const delta = m.newStock - m.previousStock;
                      const isPositive = delta >= 0;
                      return (
                        <TableRow key={m._id}>
                          <TableCell className="whitespace-nowrap text-xs text-slate-500">
                            {formatDateTime(m.createdAt)}
                          </TableCell>
                          <TableCell>
                            <div className="font-medium text-slate-900">{m.product?.name || 'Deleted Product'}</div>
                            <div className="font-mono text-[11px] text-slate-400">{m.product?.sku || ''}</div>
                          </TableCell>
                          <TableCell>
                            <Badge variant={movementVariant(m.type)}>{m.type}</Badge>
                          </TableCell>
                          <TableCell
                            className={`font-semibold tabular-nums ${
                              isPositive ? 'text-emerald-600' : 'text-rose-600'
                            }`}
                          >
                            {isPositive ? '+' : '−'}
                            {m.quantity} {m.product?.unit || ''}
                          </TableCell>
                          <TableCell className="tabular-nums text-xs text-slate-600">
                            <span className="text-slate-400">{m.previousStock}</span> →{' '}
                            <span className="font-semibold text-slate-900">{m.newStock}</span>
                          </TableCell>
                          <TableCell className="max-w-[220px] truncate text-xs text-slate-700">
                            {m.reason}
                          </TableCell>
                          <TableCell className="font-mono text-xs text-slate-500">
                            {m.referenceNumber || '—'}
                          </TableCell>
                          <TableCell className="text-xs text-slate-600">
                            <div>{m.user?.name || 'System'}</div>
                            <div className="text-[10px] text-slate-400">{m.user?.role || ''}</div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              <div className="divide-y divide-slate-100 md:hidden">
                {movements.map((m) => {
                  const delta = m.newStock - m.previousStock;
                  const isPositive = delta >= 0;
                  return (
                    <div key={m._id} className="p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-medium text-sm text-slate-900 truncate">
                            {m.product?.name || 'Deleted Product'}
                          </div>
                          <div className="text-[11px] text-slate-400">{formatDateTime(m.createdAt)}</div>
                        </div>
                        <Badge variant={movementVariant(m.type)}>{m.type}</Badge>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span
                          className={`font-semibold tabular-nums ${
                            isPositive ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {isPositive ? '+' : '−'}
                          {m.quantity} {m.product?.unit || ''} ({m.previousStock} → {m.newStock})
                        </span>
                        <span className="text-slate-500">{m.user?.name || 'System'}</span>
                      </div>
                      <p className="text-xs text-slate-600">{m.reason}</p>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </CardContent>

        {pagination.total > 0 && (
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
            <span>
              Showing <span className="font-medium text-slate-900">{movements.length}</span> of{' '}
              <span className="font-medium text-slate-900">{pagination.total}</span> records
            </span>
            <div className="flex items-center gap-1.5">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </Button>
              <span className="px-2 tabular-nums">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}
      </Card>

      <StockOperationModal
        open={opModal.open}
        onOpenChange={(open) => setOpModal((s) => ({ ...s, open }))}
        mode={opModal.mode}
        products={products}
        onSuccess={() => {
          fetchMovements();
          fetchProducts();
        }}
      />
    </div>
  );
}
