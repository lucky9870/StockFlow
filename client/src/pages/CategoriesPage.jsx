import { useEffect, useState, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Search, Plus, Pencil, Trash2, Tags, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { categoriesApi } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { useSettings } from '@/context/SettingsContext';
import { formatCurrency } from '@/utils/formatters';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/shared/EmptyState';

const COLORS = ['#10B981', '#2563EB', '#8B5CF6', '#EC4899', '#F59E0B', '#06B6D4', '#6366F1', '#EF4444'];

const categorySchema = z.object({
  name: z.string().trim().min(1, 'Category name is required').max(60),
  description: z.string().trim().max(300).optional().default(''),
  color: z.string().default('#2563EB'),
});

export function CategoriesPage() {
  const { canManage } = useAuth();
  const { settings } = useSettings();
  const sym = settings.currencySymbol || '₹';

  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  // Smart delete state (handles reassignment if products > 0)
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [reassignId, setReassignId] = useState('');
  const [deleting, setDeleting] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(categorySchema),
    defaultValues: { name: '', description: '', color: '#2563EB' },
  });

  const selectedColor = watch('color');

  const fetchCategories = useCallback(async () => {
    setLoading(true);
    try {
      const res = await categoriesApi.list({ search: search.trim() || undefined });
      setCategories(res.data || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const t = setTimeout(fetchCategories, 180);
    return () => clearTimeout(t);
  }, [fetchCategories]);

  const openCreate = () => {
    setEditing(null);
    reset({ name: '', description: '', color: COLORS[0] });
    setFormOpen(true);
  };

  const openEdit = (cat) => {
    setEditing(cat);
    reset({ name: cat.name, description: cat.description || '', color: cat.color || '#2563EB' });
    setFormOpen(true);
  };

  const onSubmit = async (values) => {
    try {
      if (editing) {
        await categoriesApi.update(editing._id, values);
        toast.success(`Updated category "${values.name}"`);
      } else {
        await categoriesApi.create(values);
        toast.success(`Created category "${values.name}"`);
      }
      setFormOpen(false);
      fetchCategories();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const openDeleteModal = (cat) => {
    const others = categories.filter((c) => c._id !== cat._id);
    setReassignId(others[0]?._id || '');
    setDeleteTarget(cat);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    if (deleteTarget.productCount > 0 && !reassignId) {
      toast.error('Create another category first to reassign existing products.');
      return;
    }
    setDeleting(true);
    try {
      const res = await categoriesApi.delete(
        deleteTarget._id,
        deleteTarget.productCount > 0 ? { reassignToCategoryId: reassignId } : undefined
      );
      toast.success(res.message);
      setDeleteTarget(null);
      fetchCategories();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search categories..."
            className="pl-8"
          />
        </div>
        {canManage && (
          <Button variant="primary" size="sm" onClick={openCreate}>
            <Plus className="h-3.5 w-3.5" />
            Add Category
          </Button>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-36 w-full" />
          ))}
        </div>
      ) : categories.length === 0 ? (
        <EmptyState
          icon={Tags}
          title="No categories found"
          description="Organize your products into categories like Grocery, Electronics, or Stationery."
          action={
            canManage && (
              <Button variant="primary" size="sm" onClick={openCreate}>
                <Plus className="h-3.5 w-3.5" /> Add Category
              </Button>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((cat) => (
            <Card key={cat._id} className="overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
              <div className="h-1.5 w-full" style={{ backgroundColor: cat.color || '#4F46E5' }} />
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white shadow-sm"
                      style={{ backgroundColor: cat.color || '#4F46E5' }}
                    >
                      <Tags className="h-4 w-4" />
                    </div>
                    <h3 className="truncate text-sm font-semibold text-slate-900">{cat.name}</h3>
                  </div>

                  {canManage && (
                    <div className="flex items-center gap-1 shrink-0">
                      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => openEdit(cat)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                        onClick={() => openDeleteModal(cat)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>

                <p className="mt-2 line-clamp-2 min-h-[32px] text-xs text-slate-500">
                  {cat.description || 'No description provided.'}
                </p>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="tabular-nums">
                      {cat.productCount} {cat.productCount === 1 ? 'product' : 'products'}
                    </Badge>
                    {cat.lowStockCount > 0 && (
                      <Badge variant="warning" className="tabular-nums">
                        {cat.lowStockCount} low
                      </Badge>
                    )}
                  </div>
                  <span className="font-semibold tabular-nums text-slate-900">
                    {formatCurrency(cat.totalValue, sym)}
                  </span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Add/Edit Modal */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Category' : 'Add Category'}</DialogTitle>
            <DialogDescription>Group inventory SKUs for valuation and filtering.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="cat-name">Category Name *</Label>
              <Input id="cat-name" placeholder="e.g., Grocery" {...register('name')} />
              {errors.name && <p className="text-xs text-rose-600">{errors.name.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cat-desc">Description</Label>
              <Textarea id="cat-desc" rows={2} placeholder="What products belong here..." {...register('description')} />
            </div>

            <div className="space-y-1.5">
              <Label>Color Tag</Label>
              <div className="flex flex-wrap gap-2">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setValue('color', c)}
                    className={`h-7 w-7 rounded-full border-2 transition-transform ${
                      selectedColor === c ? 'scale-110 border-slate-900' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: c }}
                    aria-label={`Select color ${c}`}
                  />
                ))}
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={isSubmitting}>
                {isSubmitting ? 'Saving...' : editing ? 'Save Changes' : 'Create Category'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete / Reassign Modal */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete &ldquo;{deleteTarget?.name}&rdquo;?</DialogTitle>
            <DialogDescription>
              {deleteTarget?.productCount > 0
                ? `${deleteTarget.productCount} product(s) are currently assigned to this category.`
                : 'This category has no products assigned and can be deleted safely.'}
            </DialogDescription>
          </DialogHeader>

          {deleteTarget?.productCount > 0 && (
            <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-900">
              <div className="flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                <span>
                  Products must be reassigned to another category before &ldquo;{deleteTarget.name}&rdquo; can be deleted.
                </span>
              </div>
              <div className="space-y-1.5">
                <Label className="text-amber-900">Reassign products to *</Label>
                <Select value={reassignId} onValueChange={setReassignId}>
                  <SelectTrigger className="bg-white">
                    <SelectValue placeholder="Choose target category" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories
                      .filter((c) => c._id !== deleteTarget?._id)
                      .map((c) => (
                        <SelectItem key={c._id} value={c._id}>
                          {c.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="destructive" disabled={deleting} onClick={handleDelete}>
              {deleting
                ? 'Deleting...'
                : deleteTarget?.productCount > 0
                ? 'Reassign & Delete'
                : 'Delete Category'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
