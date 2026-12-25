export interface LotAdministration {
  permissions: { cancel: boolean; resume: boolean; confirmRemoval: boolean };
  resources: { id: string; type: string; name: string }[];
  cancellation: { reason: string; cancelled_at: string } | null;
  lotVersion: number;
  styleVersion: number;
  routeChanged: boolean;
  recordedLocation: { known: boolean; type: string; id?: string; name: string };
  resumeBlockedReason?: string;
  remainingRoute: { process_name: string; station_name: string }[];
  completedWork: { process_name: string; station_name: string }[];
}
