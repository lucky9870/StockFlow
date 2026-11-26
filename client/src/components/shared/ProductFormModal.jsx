import { useEffect } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { productsApi } from '@/services/api';
import { useSettings } from '@/context/SettingsContext';

const UNITS = ['piece', 'kg', 'litre', 'box', 'pack', 'dozen', 'bottle', 'gram', 'meter'];

const productSchema = z.object({
  name: z.string().trim().min(1, 'Product name is required').max(140),
  sku: z.string().trim().min(2, 'SKU must be at least 2 characters').max(40),
  description: z.string().trim().max(1000).optional().default(''),
  category: z.string().min(1, 'Select a category'),
  supplier: z.string().min(1, 'Select a supplier'),
  currentStock: z.coerce.number().min(0, 'Stock cannot be negative'),
  minStockLevel: z.coerce.number().min(0, 'Minimum stock cannot be negative'),
  maxStockLevel: z.union([z.coerce.number().min(0), z.literal('')]).optional(),
  unit: z.enum(UNITS),
  costPrice: z.coerce.number().min(0, 'Cost price cannot be negative'),
  sellingPrice: z.coerce.number().min(0, 'Selling price cannot be negative'),
  barcode: z.string().trim().max(64).optional().default(''),
});

export function ProductFormModal({ open, onOpenChange, product, categories = [], suppliers = [], onSaved }) {
  const { settings, refreshNotifications } = useSettings();
  const isEditing = Boolean(product?._id);

  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(productSchema),
    defaultValues: {
      name: '',
      sku: '',
      description: '',
      category: '',
      supplier: '',
      currentStock: 0,
      minStockLevel: settings.defaultLowStockThreshold || 10,
      maxStockLevel: '',
      unit: 'piece',
      costPrice: 0,
      sellingPrice: 0,
      barcode: '',
    },
  });

  useEffect(() => {
    if (open) {
      if (product) {
        reset({
          name: product.name || '',
          sku: product.sku || '',
          description: product.description || '',
          category: product.category?._id || product.category || '',
          supplier: product.supplier?._id || product.supplier || '',
          currentStock: product.currentStock ?? 0,
          minStockLevel: product.minStockLevel ?? 10,
          maxStockLevel: product.maxStockLevel ?? '',
          unit: product.unit || 'piece',
          costPrice: product.costPrice ?? 0,
          sellingPrice: product.sellingPrice ?? 0,
          barcode: product.barcode || '',
        });
      } else {
        reset({
          name: '',
          sku: '',
          description: '',
          category: categories[0]?._id || '',
          supplier: suppliers[0]?._id || '',
          currentStock: 0,
          minStockLevel: settings.defaultLowStockThreshold || 10,
          maxStockLevel: '',
          unit: 'piece',
          costPrice: 0,
          sellingPrice: 0,
          barcode: '',
        });
      }
    }
  }, [open, product, categories, suppliers, settings.defaultLowStockThreshold, reset]);

  const onSubmit = async (values) => {
    try {
      const payload = {
        ...values,
        sku: values.sku.toUpperCase(),
        maxStockLevel: values.maxStockLevel === '' ? null : Number(values.maxStockLevel),
        barcode: values.barcode?.trim() || undefined,
      };
      if (isEditing) {
        await productsApi.update(product._id, payload);
        toast.success(`Updated "${values.name}"`);
      } else {
        await productsApi.create(payload);
        toast.success(`Added "${values.name}" to inventory`);
      }
      refreshNotifications();
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEditing ? 'Edit Product' : 'Add New Product'}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? 'Update product details, pricing, and stock thresholds.'
              : 'Create a new SKU in your inventory catalog.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="prod-name">Product Name *</Label>
              <Input id="prod-name" placeholder="e.g., Tata Tea Gold 500g" {...register('name')} />
              {errors.name && <p className="text-xs text-rose-600">{errors.name.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prod-sku">SKU (Unique) *</Label>
              <Input id="prod-sku" placeholder="e.g., SNK-TEA-027" className="uppercase" {...register('sku')} />
              {errors.sku && <p className="text-xs text-rose-600">{errors.sku.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label>Category *</Label>
              <Controller
                name="category"
                control={control}
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select category" />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((cat) => (
                        <SelectItem key={cat._id} value={cat._id}>
                          {cat.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.category && <p className="text-xs text-rose-600">{errors.category.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label>Supplier *</Label>
              <Controller
                name="supplier"
                control={control}
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select supplier" />
                    </SelectTrigger>
                    <SelectContent>
                      {suppliers.map((sup) => (
                        <SelectItem key={sup._id} value={sup._id}>
                          {sup.companyName || sup.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.supplier && <p className="text-xs text-rose-600">{errors.supplier.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prod-stock">Current Stock *</Label>
              <Input id="prod-stock" type="number" min="0" {...register('currentStock')} />
              {errors.currentStock && <p className="text-xs text-rose-600">{errors.currentStock.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prod-min">Minimum Stock Threshold *</Label>
              <Input id="prod-min" type="number" min="0" {...register('minStockLevel')} />
              {errors.minStockLevel && <p className="text-xs text-rose-600">{errors.minStockLevel.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prod-max">Maximum Stock Level (Optional)</Label>
              <Input id="prod-max" type="number" min="0" placeholder="Defaults to 2× min" {...register('maxStockLevel')} />
              {errors.maxStockLevel && <p className="text-xs text-rose-600">{errors.maxStockLevel.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label>Unit *</Label>
              <Controller
                name="unit"
                control={control}
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {UNITS.map((u) => (
                        <SelectItem key={u} value={u}>
                          {u}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prod-cost">Cost Price ({settings.currencySymbol || '₹'}) *</Label>
              <Input id="prod-cost" type="number" step="0.01" min="0" {...register('costPrice')} />
              {errors.costPrice && <p className="text-xs text-rose-600">{errors.costPrice.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prod-sell">Selling Price ({settings.currencySymbol || '₹'}) *</Label>
              <Input id="prod-sell" type="number" step="0.01" min="0" {...register('sellingPrice')} />
              {errors.sellingPrice && <p className="text-xs text-rose-600">{errors.sellingPrice.message}</p>}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="prod-barcode">Barcode (Optional)</Label>
              <Input id="prod-barcode" placeholder="EAN-13 / UPC barcode" {...register('barcode')} />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="prod-desc">Description</Label>
              <Textarea id="prod-desc" placeholder="Brief item specifications or pack size..." {...register('description')} />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Product'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
