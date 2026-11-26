import { getStockStatusConfig } from '@/utils/formatters';
import { cn } from '@/utils/cn';

export function StockStatusBadge({ status, className }) {
  const cfg = getStockStatusConfig(status);
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium',
        cfg.className,
        className
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', cfg.dot)} />
      {cfg.label}
    </span>
  );
}
