export type QuantityUnit = 'KG' | 'PIECES';
export type AllocationMode =
  'FULL_REMAINDER' | 'EQUAL' | 'REDISTRIBUTE' | 'MANUAL';
export interface AllocationRequest {
  quantityUnit: QuantityUnit;
  totalQuantity: number;
  targetLotSize: number;
  mode: AllocationMode;
  quantities?: number[];
}
export interface AllocationDraft {
  quantityUnit: QuantityUnit | '';
  total: string;
  target: string;
  mode: AllocationMode;
  quantities: string[];
}
export const emptyAllocation = (
  unit: QuantityUnit | '' = 'KG',
): AllocationDraft => ({
  quantityUnit: unit,
  total: '',
  target: '',
  mode: 'FULL_REMAINDER',
  quantities: [],
});
export function minorQuantity(
  value: string,
  unit: QuantityUnit | '',
): number | null {
  const pattern = unit === 'KG' ? /^\d+(?:\.\d{1,2})?$/ : /^\d+$/;
  if (!unit || !pattern.test(value.trim())) return null;
  const [whole, fraction = ''] = value.trim().split('.');
  const amount =
    unit === 'KG'
      ? Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
      : Number(whole);
  return Number.isSafeInteger(amount) &&
    amount >= 0 &&
    amount <= 2147483647 * (unit === 'KG' ? 100 : 1)
    ? amount
    : null;
}
export function allocationPreview(draft: AllocationDraft) {
  const total = minorQuantity(draft.total, draft.quantityUnit),
    target = minorQuantity(draft.target, draft.quantityUnit);
  const divisor = draft.quantityUnit === 'KG' ? 100 : 1;
  if (total === null || target === null || total <= 0 || target <= 0)
    return {
      error:
        'Enter positive quantities. Pieces must be whole numbers; kg allows at most two decimals.',
      quantities: [] as number[],
      allocated: 0,
      unallocated: 0,
      valid: false,
      request: null,
    };
  let values: number[] = [];
  if (draft.mode === 'MANUAL') {
    const parsed = draft.quantities.map((value) =>
      minorQuantity(value, draft.quantityUnit),
    );
    if (
      !parsed.length ||
      parsed.length > 1000 ||
      parsed.some((value) => value === null || value <= 0)
    )
      return {
        error: 'Enter a positive quantity for every lot (maximum 1000 lots).',
        quantities: [],
        allocated: 0,
        unallocated: total / divisor,
        valid: false,
        request: null,
      };
    values = parsed as number[];
  } else {
    const count =
      draft.mode === 'REDISTRIBUTE'
        ? Math.max(1, Math.floor(total / target))
        : Math.ceil(total / target);
    if (count > 1000)
      return {
        error: 'At most 1000 lots can be allocated at once.',
        quantities: [],
        allocated: 0,
        unallocated: total / divisor,
        valid: false,
        request: null,
      };
    if (draft.mode === 'FULL_REMAINDER') {
      for (let left = total; left > 0;) {
        const amount = Math.min(left, target);
        values.push(amount);
        left -= amount;
      }
    } else {
      const base = Math.floor(total / count),
        remainder = total % count;
      values = Array.from(
        { length: count },
        (_, index) => base + (index < remainder ? 1 : 0),
      );
    }
  }
  const allocated = values.reduce((sum, value) => sum + value, 0);
  const quantities = values.map((value) => value / divisor);
  const request: AllocationRequest = {
    quantityUnit: draft.quantityUnit as QuantityUnit,
    totalQuantity: total / divisor,
    targetLotSize: target / divisor,
    mode: draft.mode,
    ...(draft.mode === 'MANUAL' ? { quantities } : {}),
  };
  return {
    error:
      allocated === total
        ? null
        : 'Lot quantities must add up exactly to the incoming quantity.',
    quantities,
    allocated: allocated / divisor,
    unallocated: (total - allocated) / divisor,
    valid: allocated === total,
    request,
  };
}
export function savedAllocation(
  raw: unknown,
  unit: QuantityUnit | '' = '',
): AllocationDraft {
  let value = raw;
  try {
    if (value && typeof value === 'object' && 'value' in value)
      value = value.value;
    if (typeof value === 'string') value = JSON.parse(value);
    if (
      value &&
      typeof value === 'object' &&
      'quantityUnit' in value &&
      'totalQuantity' in value &&
      'targetLotSize' in value &&
      'mode' in value
    ) {
      const plan = value as AllocationRequest;
      return {
        quantityUnit: plan.quantityUnit,
        total: String(plan.totalQuantity),
        target: String(plan.targetLotSize),
        mode: plan.mode,
        quantities: (plan.quantities ?? []).map(String),
      };
    }
  } catch {
    /* An unrecognised historical plan remains explicit rather than guessed. */
  }
  return emptyAllocation(unit);
}
export function formatQuantity(
  value: number | null | undefined,
  unit?: string | null,
) {
  return value == null
    ? 'Not recorded'
    : `${value.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${unit === 'KG' ? 'kg' : unit === 'PIECES' ? 'pieces' : '(unit not recorded)'}`;
}
