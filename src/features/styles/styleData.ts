import type { ProcessConfiguration } from '../processes/types';
import { savedAllocation } from '../lots/lotAllocation';
import type {
  StyleDetailsResponse,
  StyleProcessOption,
  StyleRouteResponse,
} from './types';

export function styleDisplayQuantity(
  style: StyleDetailsResponse,
): number | null {
  if (style.status !== 'DRAFT') return style.total_quantity;
  const plan = savedAllocation(style.lot_allocation, style.quantity_unit ?? '');
  const total = Number(plan.total);
  if (Number.isFinite(total) && total > 0) return total;
  if (style.lot_count > 0 && style.lot_quantity != null) {
    const legacyTotal = style.lot_count * style.lot_quantity;
    if (Number.isFinite(legacyTotal) && legacyTotal > 0) return legacyTotal;
  }
  return null;
}
export function styleProcesses(
  options: StyleProcessOption[],
): ProcessConfiguration[] {
  return options.map((process) => ({
    id: process.id,
    name: process.name,
    station: process.stationNumber,
    description: '',
    mode: 'process',
    processTag: '',
    devices: [],
  }));
}
export function orderedStyleProcesses(route: StyleRouteResponse): string[] {
  return route.flatMap((entry) =>
    entry.processes.map((process) => process.processId),
  );
}
