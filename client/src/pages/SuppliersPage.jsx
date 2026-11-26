import { useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Search, Plus, Eye, Pencil, Trash2, Truck, Mail, Phone, MapPin } from 'lucide-react';
import { toast } from 'sonner';
import { suppliersApi } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { useSettings } from '@/context/SettingsContext';
import { formatCurrency, formatDate, getPoStatusConfig } from '@/utils/formatters';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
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
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { EmptyState } from '@/components/shared/EmptyState';

const supplierSchema = z.object({
  name: z.string().trim().min(1, 'Supplier name is required'),
  companyName: z.string().trim().min(1, 'Company name is required'),
  contactPerson: z.string().trim().optional().default(''),
  email: z.string().trim().email('Valid email is required'),
  phone: z.string().trim().min(6, 'Valid phone is required'),
  address: z.string().trim().optional().default(''),
  notes: z.string().trim().optional().default(''),
});

export function SuppliersPage() {
  const { canManage } = useAuth();
  const { settings } = useSettings();
  const [searchParams] = useSearchParams();
  const sym = settings.currencySymbol || '₹';

  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(searchParams.get('search') || '');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [detailSupplier, setDetailSupplier] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(supplierSchema),
    defaultValues: {
      name: '',
      companyName: '',
      contactPerson: '',
      email: '',
      phone: '',
      address: '',
      notes: '',
    },
  });

  const fetchSuppliers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await suppliersApi.list({ search: search.trim() || undefined });
      setSuppliers(res.data || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const t = setTimeout(fetchSuppliers, 180);
    return () => clearTimeout(t);
  }, [fetchSuppliers]);

  const openCreate = () => {
    setEditing(null);
    reset({
      name: '',
      companyName: '',
      contactPerson: '',
      email: '',
      phone: '',
      address: '',
      notes: '',
    });
    setFormOpen(true);
  };

  const openEdit = (sup) => {
    setEditing(sup);
    reset({
      name: sup.name || '',
      companyName: sup.companyName || '',
      contactPerson: sup.contactPerson || '',
      email: sup.email || '',
      phone: sup.phone || '',
      address: sup.address || '',
      notes: sup.notes || '',
    });
    setFormOpen(true);
  };

  const openDetails = async (id) => {
    setDetailLoading(true);
    setDetailSupplier({ _id: id });
    try {
      const res = await suppliersApi.get(id);
      setDetailSupplier(res.data);
    } catch (err) {
      toast.error(err.message);
      setDetailSupplier(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const onSubmit = async (values) => {
    try {
      if (editing) {
        await suppliersApi.update(editing._id, values);
        toast.success(`Updated "${values.companyName}"`);
      } else {
        await suppliersApi.create(values);
        toast.success(`Added "${values.companyName}"`);
      }
      setFormOpen(false);
      fetchSuppliers();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await suppliersApi.delete(deleteTarget._id);
      toast.success(`Deleted "${deleteTarget.companyName}"`);
      setDeleteTarget(null);
      fetchSuppliers();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search suppliers, company, phone..."
            className="pl-8"
          />
        </div>
        {canManage && (
          <Button variant="primary" size="sm" onClick={openCreate}>
            <Plus className="h-3.5 w-3.5" />
            Add Supplier
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-11 w-full" />
              ))}
            </div>
          ) : suppliers.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Truck}
                title="No suppliers found"
                description="Add your wholesalers and vendors to streamline purchase orders."
                action={
                  canManage && (
                    <Button variant="primary" size="sm" onClick={openCreate}>
                      <Plus className="h-3.5 w-3.5" /> Add Supplier
                    </Button>
                  )
                }
              />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Company / Supplier</TableHead>
                  <TableHead>Contact Person</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Products</TableHead>
                  <TableHead>PO History</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {suppliers.map((sup) => (
                  <TableRow key={sup._id}>
                    <TableCell>
                      <button
                        onClick={() => openDetails(sup._id)}
                        className="text-left hover:text-blue-600"
                      >
                        <div className="font-medium text-slate-900">{sup.companyName}</div>
                        <div className="text-xs text-slate-500">{sup.name}</div>
                      </button>
                    </TableCell>
                    <TableCell className="text-xs text-slate-700">{sup.contactPerson || '—'}</TableCell>
                    <TableCell className="text-xs text-slate-600">{sup.email}</TableCell>
                    <TableCell className="text-xs tabular-nums text-slate-600">{sup.phone}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="tabular-nums">
                        {sup.productCount} SKUs
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs tabular-nums text-slate-600">
                      {sup.orderCount} POs ({formatCurrency(sup.totalOrderValue, sym)})
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => openDetails(sup._id)}>
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                        {canManage && (
                          <>
                            <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => openEdit(sup)}>
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                              onClick={() => setDeleteTarget(sup)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </>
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

      {/* Add/Edit Supplier Modal */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Supplier' : 'Add Supplier'}</DialogTitle>
            <DialogDescription>Store vendor contact details and payment/delivery notes.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="sup-name">Supplier Short Name *</Label>
                <Input id="sup-name" placeholder="e.g., Rajeshwari Agro" {...register('name')} />
                {errors.name && <p className="text-xs text-rose-600">{errors.name.message}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sup-company">Company Name *</Label>
                <Input id="sup-company" placeholder="e.g., Rajeshwari Agro Foods Pvt. Ltd." {...register('companyName')} />
                {errors.companyName && <p className="text-xs text-rose-600">{errors.companyName.message}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sup-contact">Contact Person</Label>
                <Input id="sup-contact" placeholder="e.g., Vikram Patel" {...register('contactPerson')} />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sup-phone">Phone Number *</Label>
                <Input id="sup-phone" placeholder="+91 98xxx xxxxx" {...register('phone')} />
                {errors.phone && <p className="text-xs text-rose-600">{errors.phone.message}</p>}
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="sup-email">Email *</Label>
                <Input id="sup-email" type="email" placeholder="orders@supplier.in" {...register('email')} />
                {errors.email && <p className="text-xs text-rose-600">{errors.email.message}</p>}
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="sup-addr">Address</Label>
                <Input id="sup-addr" placeholder="Warehouse / office address" {...register('address')} />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="sup-notes">Notes</Label>
                <Textarea id="sup-notes" rows={2} placeholder="Payment terms, delivery schedule..." {...register('notes')} />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={isSubmitting}>
                {isSubmitting ? 'Saving...' : editing ? 'Save Changes' : 'Add Supplier'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Supplier Details Modal */}
      <Dialog open={Boolean(detailSupplier)} onOpenChange={(o) => !o && setDetailSupplier(null)}>
        <DialogContent className="max-w-2xl">
          {detailLoading || !detailSupplier?.companyName ? (
            <div className="space-y-3 py-6">
              <Skeleton className="h-6 w-52" />
              <Skeleton className="h-28 w-full" />
            </div>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>{detailSupplier.companyName}</DialogTitle>
                <DialogDescription>{detailSupplier.name}</DialogDescription>
              </DialogHeader>

              <div className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-xs text-slate-600 sm:grid-cols-2">
                <div className="flex items-center gap-2">
                  <Mail className="h-3.5 w-3.5 text-slate-400" />
                  <span>{detailSupplier.email}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="h-3.5 w-3.5 text-slate-400" />
                  <span>{detailSupplier.phone}</span>
                </div>
                {detailSupplier.address && (
                  <div className="flex items-start gap-2 sm:col-span-2">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400 mt-0.5" />
                    <span>{detailSupplier.address}</span>
                  </div>
                )}
                {detailSupplier.notes && (
                  <div className="sm:col-span-2 border-t border-slate-200 pt-2 text-slate-500">
                    {detailSupplier.notes}
                  </div>
                )}
              </div>

              <div>
                <h4 className="mb-2 text-xs font-semibold text-slate-900">
                  Products Supplied ({detailSupplier.products?.length || 0})
                </h4>
                {(detailSupplier.products || []).length === 0 ? (
                  <p className="text-xs text-slate-500">No products linked to this supplier yet.</p>
                ) : (
                  <div className="max-h-44 overflow-y-auto rounded-md border border-slate-200 divide-y divide-slate-100">
                    {detailSupplier.products.map((p) => (
                      <div key={p._id} className="flex items-center justify-between px-3 py-2 text-xs">
                        <div>
                          <div className="font-medium text-slate-800">{p.name}</div>
                          <div className="text-[11px] text-slate-500">
                            {p.sku} · Cost {formatCurrency(p.costPrice, sym)}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="tabular-nums text-slate-700">
                            {p.currentStock} {p.unit}
                          </span>
                          <StockStatusBadge status={p.stockStatus} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h4 className="mb-2 text-xs font-semibold text-slate-900">
                  Purchase Order History ({detailSupplier.purchaseOrders?.length || 0})
                </h4>
                {(detailSupplier.purchaseOrders || []).length === 0 ? (
                  <p className="text-xs text-slate-500">No purchase orders placed yet.</p>
                ) : (
                  <div className="max-h-40 overflow-y-auto rounded-md border border-slate-200 divide-y divide-slate-100">
                    {detailSupplier.purchaseOrders.map((po) => (
                      <div key={po._id} className="flex items-center justify-between px-3 py-2 text-xs">
                        <div>
                          <div className="font-medium text-slate-800">{po.poNumber}</div>
                          <div className="text-[11px] text-slate-500">
                            {formatDate(po.createdAt)} · {po.items?.length || 0} item(s)
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-medium tabular-nums text-slate-900">
                            {formatCurrency(po.totalEstimatedCost, sym)}
                          </span>
                          <span className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${getPoStatusConfig(po.status)}`}>
                            {po.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete supplier?"
        description={`Delete "${deleteTarget?.companyName}"? Suppliers with active linked products cannot be deleted until products are reassigned.`}
        confirmLabel="Delete Supplier"
        loading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
