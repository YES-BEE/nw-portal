import { useTranslation } from 'react-i18next';
export function canEditLotQuantity(status: string) {
  return !['DISPATCHED', 'COMPLETED', 'CANCELLED'].includes(status);
}
export function canMapLotTrolley(status: string) {
  return ['READY', 'AT_STATION', 'READY_FOR_DISPATCH'].includes(status);
}
const statuses = [
  'READY',
  'AT_STATION',
  'IN_STORAGE',
  'DISPATCHED',
  'IN_PROCESS',
  'READY_FOR_DISPATCH',
  'COMPLETED',
  'CANCELLED',
] as const;
const locations = [
  'REMOVED',
  'TRANSIT',
  'TROLLEY',
  'PROCESS_AREA',
  'STORAGE',
  'COMPLETED',
  'CANCELLED',
] as const;
export function useLotLabels() {
  const { t } = useTranslation('translation');
  return {
    statusLabel: (value: string) => {
      const known = statuses.find((status) => status === value);
      return known ? t(`lots.statusValues.${known}`) : value;
    },
    locationLabel: (value: string | null, unitCode?: string | null) => {
      if (value === 'STORAGE' && unitCode)
        return t('lots.storageUnitLocation', { code: unitCode });
      if (!value) return t('common.notProvided');
      const known = locations.find((location) => location === value);
      return known ? t(`lots.locationValues.${known}`) : value;
    },
  };
}
