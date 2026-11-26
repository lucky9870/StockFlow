import { useEffect, useMemo } from 'react';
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
import { stockApi } from '@/services/api';
import { useSettings } from '@/context/SettingsContext';

const MODE_META = {
  in: {
    title: 'Stock In',
    desc: 'Record incoming inventory units into your warehouse or store.',
    defaultReason: 'Supplier delivery / restock',
    btnLabel: 'Record Stock In',
  },
  out: {
    title: 'Stock Out',
    desc: 'Deduct units for sales, dispatch, or internal consumption.',
    defaultReason: 'Customer sale / dispatch',
    btnLabel: 'Record Stock Out',
  },
  adjustment: {
    title: 'Stock Adjustment',
    desc: 'Correct inventory count following a physical audit or damage write-off.',
    defaultReason: 'Physical inventory count adjustment',
    btnLabel: 'Apply Adjustment',
  },
  return: {
    title: 'Product Return',
    desc: 'Return sellable units back into inventory.',
    defaultReason: 'Customer return',
    btnLabel: 'Record Return',
  },
};

const schema = z.object({
  productId: z.string().min(1, 'Select a product'),
  quantity: z.coerce.number().min(0, 'Must be 0 or greater'),
  direction: z.enum(['increase', 'decrease']).default('increase'),
  reason: z.string().trim().min(2, 'Reason is required').max(240),
  referenceNumber: z.string().trim().max(80).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
});

export function StockOperationModal({
  open,
  onOpenChange,
  mode = 'in',
  products = [],
  defaultProductId = '',
  onSuccess,
}) {
  const { refreshNotifications } = useSettings();
  const meta = MODE_META[mode] || MODE_META.in;

  const {
    register,
    handleSubmit,
    control,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      productId: '',
      quantity: 1,
      direction: 'increase',
      reason: meta.defaultReason,
      referenceNumber: '',
      notes: '',
    },
  });

  useEffect(() => {
    if (open) {
      reset({
        productId: defaultProductId || products[0]?._id || '',
        quantity: 1,
        direction: 'increase',
        reason: MODE_META[mode]?.defaultReason || '',
        referenceNumber: '',
        notes: '',
      });
    }
  }, [open, mode, defaultProductId, products, reset]);

  const selectedProductId = watch('productId');
  const qty = Number(watch('quantity')) || 0;
  const direction = watch('direction');

  const selectedProduct = useMemo(
    () => products.find((p) => p._id === selectedProductId),
    [products, selectedProductId]
  );

  const projectedStock = useMemo(() => {
    if (!selectedProduct) return null;
    const cur = selectedProduct.currentStock;
    if (mode === 'in' || mode === 'return') return cur + qty;
    if (mode === 'out') return cur - qty;
    return direction === 'decrease' ? cur - qty : cur + qty;
  }, [selectedProduct, mode, qty, direction]);

  const onSubmit = async (values) => {
    if (values.quantity <= 0) {
      toast.error('Quantity must be greater than 0');
      return;
    }
    if (projectedStock !== null && projectedStock < 0) {
      toast.error('Operation would result in negative stock.');
      return;
    }

    try {
      if (mode === 'in') {
        await stockApi.stockIn(values);
      } else if (mode === 'out') {
        await stockApi.stockOut(values);
      } else if (mode === 'return') {
        await stockApi.returnStock(values);
      } else {
        await stockApi.adjustment(values);
      }
      toast.success(`${meta.title} recorded successfully.`);
      refreshNotifications();
      onSuccess?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{meta.title}</DialogTitle>
          <DialogDescription>{meta.desc}</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Product *</Label>
            <Controller
              name="productId"
              control={control}
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose a product" />
                  </SelectTrigger>
                  <SelectContent>
                    {products.map((p) => (
                      <SelectItem key={p._id} value={p._id}>
                        {p.name} ({p.sku}) — {p.currentStock} {p.unit}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            {errors.productId && <p className="text-xs text-rose-600">{errors.productId.message}</p>}
          </div>

          {mode === 'adjustment' && (
            <div className="space-y-1.5">
              <Label>Adjustment Direction *</Label>
              <Controller
                name="direction"
                control={control}
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="increase">Increase Stock (+)</SelectItem>
                      <SelectItem value="decrease">Decrease Stock (−)</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="op-qty">Quantity *</Label>
              <Input id="op-qty" type="number" min="1" {...register('quantity')} />
              {errors.quantity && <p className="text-xs text-rose-600">{errors.quantity.message}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="op-ref">Reference #</Label>
              <Input id="op-ref" placeholder="e.g., INV-1042" {...register('referenceNumber')} />
            </div>
          </div>

          {selectedProduct && (
            <div
              className={`rounded-md border px-3 py-2 text-xs ${
                projectedStock < 0
                  ? 'border-rose-200 bg-rose-50 text-rose-700'
                  : 'border-slate-200 bg-slate-50 text-slate-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <span>Current stock:</span>
                <span className="font-semibold tabular-nums">
                  {selectedProduct.currentStock} {selectedProduct.unit}
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between">
                <span>New stock after operation:</span>
                <span className="font-semibold tabular-nums">
                  {projectedStock} {selectedProduct.unit}
                </span>
              </div>
              {projectedStock < 0 && (
                <p className="mt-1 font-medium text-rose-600">
                  Stock cannot go below 0. Reduce quantity.
                </p>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="op-reason">Reason *</Label>
            <Input id="op-reason" {...register('reason')} />
            {errors.reason && <p className="text-xs text-rose-600">{errors.reason.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="op-notes">Notes (Optional)</Label>
            <Textarea id="op-notes" rows={2} placeholder="Additional audit notes..." {...register('notes')} />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={isSubmitting || (projectedStock !== null && projectedStock < 0)}
            >
              {isSubmitting ? 'Saving...' : meta.btnLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
