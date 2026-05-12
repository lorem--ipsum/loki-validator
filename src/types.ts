export interface SnapshotEntry {
  filename: string;
  has_reference: boolean;
  has_current: boolean;
  has_difference: boolean;
}

export type SnapshotStatus = "pending" | "approved" | "skipped";
