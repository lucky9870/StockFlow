import { useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Search,
  Plus,
  Download,
  Eye,
  Pencil,
  Trash2,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Package,
  Truck,
  ArrowDownToLine,
  ArrowUpFromLine,
  FolderInput,
} from 'lucide-react';
import { toast } from 'sonner';
import { productsApi, categoriesApi, suppliersApi } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { useSettings } from '@/context/SettingsContext';
import {
  formatCurrency,
  formatDateTime,
  downloadCsvFromBlob,
} from '@/utils/formatters';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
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
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { StockStatusBadge } from '@/components/shared/StockStatusBadge';
import { ProductFormModal } from '@/components/shared/ProductFormModal';
import { StockOperationModal } from '@/components/shared/StockOperationModal';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { EmptyState } from '@/components/shared/EmptyState';

export function InventoryPage() {
  const { canManage } = useAuth();
  const { settings, refreshNotifications } = useSettings();
  const [searchParams, setSearchParams] = useSearchParams();
  const sym = settings.currencySymbol || '₹';

  const [products, setProducts] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0, limit: 12 });
  const [loading, setLoading] = useState(true);

  const [categories, setCategories] = useState([]);
  const [suppliers, setSuppliers] = useState([]);

  // Filters
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [categoryFilter, setCategoryFilter] = useState(searchParams.get('category') || 'all');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || 'all');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(1);

  // Selection & Modals
  const [selectedIds, setSelectedIds] = useState([]);
  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [detailProduct, setDetailProduct] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkReassignOpen, setBulkReassignOpen] = useState(false);
  const [bulkCategoryId, setBulkCategoryId] = useState('');
  const [stockOpModal, setStockOpModal] = useState({ open: false, mode: 'in', productId: '' });

  const fetchLookups = useCallback(async () => {
    try {
      const [catRes, supRes] = await Promise.all([categoriesApi.list(), suppliersApi.list()]);
      setCategories(catRes.data || []);
      setSuppliers(supRes.data || []);
    } catch {
      // silent
    }
  }, []);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await productsApi.list({
        page,
        limit: 12,
        search: search.trim() || undefined,
        category: categoryFilter !== 'all' ? categoryFilter : undefined,
        stockStatus: statusFilter !== 'all' ? statusFilter : undefined,
        sortBy,
        sortOrder,
      });
      setProducts(res.data.items || []);
      setPagination(res.data.pagination || { page: 1, totalPages: 1, total: 0, limit: 12 });
      setSelectedIds([]);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [page, search, categoryFilter, statusFilter, sortBy, sortOrder]);

  useEffect(() => {
    fetchLookups();
  }, [fetchLookups]);

  useEffect(() => {
    const t = setTimeout(fetchProducts, 180);
    return () => clearTimeout(t);
  }, [fetchProducts]);

  // Open product detail if ?product=<id> query param is present
  useEffect(() => {
    const prodId = searchParams.get('product');
    if (prodId) {
      openDetails(prodId);
      searchParams.delete('product');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const openDetails = async (id) => {
    setDetailLoading(true);
    setDetailProduct({ _id: id });
    try {
      const res = await productsApi.get(id);
      setDetailProduct(res.data);
    } catch (err) {
      toast.error(err.message);
      setDetailProduct(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSort = (field) => {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
    setPage(1);
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === products.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(products.map((p) => p._id));
    }
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]));
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await productsApi.delete(deleteTarget._id);
      toast.success(`Deleted "${deleteTarget.name}"`);
      setDeleteTarget(null);
      refreshNotifications();
      fetchProducts();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeleting(false);
    }
  };

  const handleBulkDelete = async () => {
    setDeleting(true);
    try {
      const res = await productsApi.bulk({ action: 'delete', productIds: selectedIds });
      toast.success(res.message);
      setBulkDeleteOpen(false);
      refreshNotifications();
      fetchProducts();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeleting(false);
    }
  };

  const handleBulkReassign = async () => {
    if (!bulkCategoryId) {
      toast.error('Please select a target category');
      return;
    }
    try {
      const res = await productsApi.bulk({
        action: 'reassign_category',
        productIds: selectedIds,
        categoryId: bulkCategoryId,
      });
      toast.success(res.message);
      setBulkReassignOpen(false);
      fetchProducts();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleExportCsv = async (onlySelected = false) => {
    try {
      const blob = await productsApi.exportCsv({
        search: search.trim() || undefined,
        category: categoryFilter !== 'all' ? categoryFilter : undefined,
        stockStatus: statusFilter !== 'all' ? statusFilter : undefined,
        ids: onlySelected && selectedIds.length > 0 ? selectedIds.join(',') : undefined,
      });
      downloadCsvFromBlob(blob, 'stockflow-inventory.csv');
      toast.success('Inventory CSV downloaded');
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, SKU, barcode..."
              className="pl-8"
            />
          </div>

          <Select
            value={categoryFilter}
            onValueChange={(v) => {
              setCategoryFilter(v);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-44">
              <SelectValue placeholder="All Categories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Categories</SelectItem>
              {categories.map((c) => (
                <SelectItem key={c._id} value={c._id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={statusFilter}
            onValueChange={(v) => {
              setStatusFilter(v);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-40">
              <SelectValue placeholder="All Statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="In Stock">In Stock</SelectItem>
              <SelectItem value="Low Stock">Low Stock</SelectItem>
              <SelectItem value="Out of Stock">Out of Stock</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => handleExportCsv(false)}>
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
          {canManage && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setEditingProduct(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              Add Product
            </Button>
          )}
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-2.5 text-xs">
          <span className="font-medium text-blue-900">
            {selectedIds.length} product(s) selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => handleExportCsv(true)}>
              <Download className="h-3.5 w-3.5" />
              Export Selected
            </Button>
            {canManage && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setBulkCategoryId(categories[0]?._id || '');
                    setBulkReassignOpen(true);
                  }}
                >
                  <FolderInput className="h-3.5 w-3.5" />
                  Move Category
                </Button>
                <Button size="sm" variant="destructive" onClick={() => setBulkDeleteOpen(true)}>
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Selected
                </Button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Inventory Table */}
      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Package}
                title="No products found"
                description="Try adjusting your search or filters, or add a new product to your inventory."
                action={
                  canManage && (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => {
                        setEditingProduct(null);
                        setFormOpen(true);
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Product
                    </Button>
                  )
                }
              />
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-10">
                        <input
                          type="checkbox"
                          checked={products.length > 0 && selectedIds.length === products.length}
                          onChange={toggleSelectAll}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                          aria-label="Select all products"
                        />
                      </TableHead>
                      <TableHead>
                        <button onClick={() => handleSort('name')} className="inline-flex items-center gap-1 hover:text-slate-900">
                          Product <ArrowUpDown className="h-3 w-3" />
                        </button>
                      </TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>
                        <button onClick={() => handleSort('currentStock')} className="inline-flex items-center gap-1 hover:text-slate-900">
                          Stock Level <ArrowUpDown className="h-3 w-3" />
                        </button>
                      </TableHead>
                      <TableHead>Cost / Sell</TableHead>
                      <TableHead>Supplier</TableHead>
                      <TableHead>
                        <button onClick={() => handleSort('stockStatus')} className="inline-flex items-center gap-1 hover:text-slate-900">
                          Status <ArrowUpDown className="h-3 w-3" />
                        </button>
                      </TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {products.map((prod) => {
                      const ratio =
                        prod.minStockLevel > 0
                          ? Math.min(100, Math.round((prod.currentStock / (prod.minStockLevel * 2)) * 100))
                          : prod.currentStock > 0
                          ? 100
                          : 0;
                      const barColor =
                        prod.stockStatus === 'Out of Stock'
                          ? 'bg-rose-500'
                          : prod.stockStatus === 'Low Stock'
                          ? 'bg-amber-500'
                          : 'bg-emerald-500';
                      return (
                        <TableRow key={prod._id} data-state={selectedIds.includes(prod._id) ? 'selected' : undefined}>
                          <TableCell>
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(prod._id)}
                              onChange={() => toggleSelect(prod._id)}
                              className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                              aria-label={`Select ${prod.name}`}
                            />
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2.5">
                              <div
                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-semibold text-white"
                                style={{ backgroundColor: prod.category?.color || '#4F46E5' }}
                              >
                                {prod.name.slice(0, 2).toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <button
                                  onClick={() => openDetails(prod._id)}
                                  className="font-medium text-slate-900 hover:text-indigo-600 text-left block truncate max-w-[220px]"
                                >
                                  {prod.name}
                                </button>
                                <div className="font-mono text-[11px] text-slate-400">{prod.sku}</div>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <span className="inline-flex items-center gap-1.5 text-xs text-slate-700">
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: prod.category?.color || '#64748B' }}
                              />
                              {prod.category?.name || '—'}
                            </span>
                          </TableCell>
                          <TableCell>
                            <div className="w-28 space-y-1">
                              <div className="flex items-center justify-between text-xs tabular-nums">
                                <span className="font-semibold text-slate-900">
                                  {prod.currentStock} {prod.unit}
                                </span>
                                <span className="text-[10px] text-slate-400">min {prod.minStockLevel}</span>
                              </div>
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                                <div className={`h-full rounded-full ${barColor}`} style={{ width: `${ratio}%` }} />
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="text-xs font-semibold tabular-nums text-slate-900">
                              {formatCurrency(prod.sellingPrice, sym)}
                            </div>
                            <div className="text-[11px] tabular-nums text-slate-400">
                              Cost {formatCurrency(prod.costPrice, sym)}
                            </div>
                          </TableCell>
                          <TableCell className="max-w-[140px] truncate text-xs text-slate-600">
                            {prod.supplier?.companyName || prod.supplier?.name || '—'}
                          </TableCell>
                          <TableCell>
                            <StockStatusBadge status={prod.stockStatus} />
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="inline-flex items-center gap-1">
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7"
                                title="View details"
                                onClick={() => openDetails(prod._id)}
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </Button>
                              {canManage && (
                                <>
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    className="h-7 w-7"
                                    title="Edit product"
                                    onClick={() => {
                                      setEditingProduct(prod);
                                      setFormOpen(true);
                                    }}
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </Button>
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    className="h-7 w-7 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                                    title="Delete product"
                                    onClick={() => setDeleteTarget(prod)}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile Card List */}
              <div className="divide-y divide-slate-100 md:hidden">
                {products.map((prod) => (
                  <div key={prod._id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(prod._id)}
                          onChange={() => toggleSelect(prod._id)}
                          className="h-4 w-4 rounded border-slate-300 text-indigo-600 shrink-0"
                        />
                        <div className="min-w-0">
                          <button
                            onClick={() => openDetails(prod._id)}
                            className="font-semibold text-sm text-slate-900 text-left truncate block"
                          >
                            {prod.name}
                          </button>
                          <div className="text-[11px] font-mono text-slate-400">
                            {prod.sku} · {prod.category?.name || '—'}
                          </div>
                        </div>
                      </div>
                      <StockStatusBadge status={prod.stockStatus} />
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs">
                      <div>
                        <div className="text-[10px] text-slate-400">Stock</div>
                        <div className="font-semibold tabular-nums">
                          {prod.currentStock} {prod.unit}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">Min Level</div>
                        <div className="tabular-nums text-slate-600">{prod.minStockLevel}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">Price</div>
                        <div className="font-semibold tabular-nums">{formatCurrency(prod.sellingPrice, sym)}</div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="truncate max-w-[180px]">{prod.supplier?.companyName || '—'}</span>
                      <div className="flex items-center gap-1">
                        <Button size="sm" variant="ghost" onClick={() => openDetails(prod._id)}>
                          View
                        </Button>
                        {canManage && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setEditingProduct(prod);
                              setFormOpen(true);
                            }}
                          >
                            Edit
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </CardContent>

        {/* Pagination */}
        {pagination.total > 0 && (
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
            <span>
              Showing <span className="font-medium text-slate-900">{products.length}</span> of{' '}
              <span className="font-medium text-slate-900">{pagination.total}</span> products
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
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

      {/* Product Details Modal */}
      <Dialog open={Boolean(detailProduct)} onOpenChange={(o) => !o && setDetailProduct(null)}>
        <DialogContent className="max-w-2xl">
          {detailLoading || !detailProduct?.name ? (
            <div className="space-y-3 py-6">
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : (
            <>
              <DialogHeader>
                <div className="flex items-center justify-between pr-6">
                  <div>
                    <DialogTitle>{detailProduct.name}</DialogTitle>
                    <DialogDescription className="mt-1 font-mono">
                      SKU: {detailProduct.sku}
                      {detailProduct.barcode ? ` · Barcode: ${detailProduct.barcode}` : ''}
                    </DialogDescription>
                  </div>
                  <StockStatusBadge status={detailProduct.stockStatus} />
                </div>
              </DialogHeader>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[11px] text-slate-500">Current Stock</div>
                  <div className="mt-0.5 text-lg font-semibold tabular-nums text-slate-900">
                    {detailProduct.currentStock} {detailProduct.unit}
                  </div>
                </div>
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[11px] text-slate-500">Min / Max</div>
                  <div className="mt-0.5 text-lg font-semibold tabular-nums text-slate-900">
                    {detailProduct.minStockLevel} / {detailProduct.maxStockLevel || detailProduct.minStockLevel * 2}
                  </div>
                </div>
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[11px] text-slate-500">Cost Price</div>
                  <div className="mt-0.5 text-lg font-semibold tabular-nums text-slate-900">
                    {formatCurrency(detailProduct.costPrice, sym)}
                  </div>
                </div>
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[11px] text-slate-500">Selling Price</div>
                  <div className="mt-0.5 text-lg font-semibold tabular-nums text-emerald-700">
                    {formatCurrency(detailProduct.sellingPrice, sym)}
                  </div>
                </div>
              </div>

              {detailProduct.description && (
                <p className="text-xs text-slate-600">{detailProduct.description}</p>
              )}

              {/* Supplier Card */}
              {detailProduct.supplier && (
                <div className="rounded-lg border border-slate-200 p-3.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                    <Truck className="h-4 w-4 text-slate-500" />
                    Supplier Information
                  </div>
                  <div className="mt-2 grid grid-cols-1 gap-1.5 text-xs text-slate-600 sm:grid-cols-2">
                    <div>
                      <span className="text-slate-400">Company:</span>{' '}
                      <span className="font-medium text-slate-800">{detailProduct.supplier.companyName}</span>
                    </div>
                    <div>
                      <span className="text-slate-400">Contact:</span>{' '}
                      {detailProduct.supplier.contactPerson || detailProduct.supplier.name}
                    </div>
                    <div>
                      <span className="text-slate-400">Email:</span> {detailProduct.supplier.email}
                    </div>
                    <div>
                      <span className="text-slate-400">Phone:</span> {detailProduct.supplier.phone}
                    </div>
                  </div>
                </div>
              )}

              {/* Quick stock buttons */}
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const id = detailProduct._id;
                    setDetailProduct(null);
                    setStockOpModal({ open: true, mode: 'in', productId: id });
                  }}
                >
                  <ArrowDownToLine className="h-3.5 w-3.5 text-emerald-600" />
                  Stock In
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const id = detailProduct._id;
                    setDetailProduct(null);
                    setStockOpModal({ open: true, mode: 'out', productId: id });
                  }}
                >
                  <ArrowUpFromLine className="h-3.5 w-3.5 text-amber-600" />
                  Stock Out
                </Button>
              </div>

              {/* Recent Movements */}
              <div>
                <h4 className="mb-2 text-xs font-semibold text-slate-900">Recent Stock Movements</h4>
                {(detailProduct.recentMovements || []).length === 0 ? (
                  <p className="text-xs text-slate-500">No movement history yet.</p>
                ) : (
                  <div className="max-h-48 overflow-y-auto rounded-md border border-slate-200 divide-y divide-slate-100">
                    {detailProduct.recentMovements.map((m) => (
                      <div key={m._id} className="flex items-center justify-between px-3 py-2 text-xs">
                        <div>
                          <div className="font-medium text-slate-800">{m.type} · {m.reason}</div>
                          <div className="text-[11px] text-slate-400">
                            {formatDateTime(m.createdAt)} by {m.user?.name || 'System'}
                          </div>
                        </div>
                        <Badge variant="outline" className="tabular-nums">
                          {m.previousStock} → {m.newStock}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Add/Edit Product Modal */}
      <ProductFormModal
        open={formOpen}
        onOpenChange={setFormOpen}
        product={editingProduct}
        categories={categories}
        suppliers={suppliers}
        onSaved={fetchProducts}
      />

      {/* Quick Stock In/Out */}
      <StockOperationModal
        open={stockOpModal.open}
        onOpenChange={(open) => setStockOpModal((s) => ({ ...s, open }))}
        mode={stockOpModal.mode}
        products={products}
        defaultProductId={stockOpModal.productId}
        onSuccess={fetchProducts}
      />

      {/* Single Delete Confirm */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete product?"
        description={`This will permanently delete "${deleteTarget?.name}" (${deleteTarget?.sku}) from your inventory catalog.`}
        confirmLabel="Delete Product"
        loading={deleting}
        onConfirm={handleDelete}
      />

      {/* Bulk Delete Confirm */}
      <ConfirmDialog
        open={bulkDeleteOpen}
        onOpenChange={setBulkDeleteOpen}
        title={`Delete ${selectedIds.length} products?`}
        description="This action cannot be undone. All selected products will be permanently removed."
        confirmLabel="Delete Selected"
        loading={deleting}
        onConfirm={handleBulkDelete}
      />

      {/* Bulk Reassign Category */}
      <Dialog open={bulkReassignOpen} onOpenChange={setBulkReassignOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Move {selectedIds.length} product(s)</DialogTitle>
            <DialogDescription>Select a destination category for the selected products.</DialogDescription>
          </DialogHeader>
          <Select value={bulkCategoryId} onValueChange={setBulkCategoryId}>
            <SelectTrigger>
              <SelectValue placeholder="Choose category" />
            </SelectTrigger>
            <SelectContent>
              {categories.map((c) => (
                <SelectItem key={c._id} value={c._id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setBulkReassignOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleBulkReassign}>
              Move Products
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
