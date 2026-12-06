import { dashboardLot, dashboardResponse } from './dashboard';
import type { DashboardLot } from '../features/dashboard/types';

export const displayUuid = (index: number) =>
  `00000000-0000-4000-8000-${index.toString(16).padStart(12, '0')}`;

export const displayLot: DashboardLot = {
  ...dashboardLot,
  id: displayUuid(1),
  style_id: displayUuid(2),
  current_location_id: displayUuid(3),
  current_station_id: displayUuid(3),
  current_process_id: displayUuid(5),
};
export const displaySummary = {
  ...dashboardResponse,
  metrics: {
    ...dashboardResponse.metrics,
    highestStationWorkload: {
      ...dashboardResponse.metrics.highestStationWorkload!,
      id: displayUuid(3),
    },
  },
  stations: {
    ...dashboardResponse.stations,
    items: dashboardResponse.stations.items.map((station, index) => ({
      ...station,
      id: displayUuid(index + 3),
    })),
  },
};
