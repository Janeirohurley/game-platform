/** What the page and the backup program (see /backup) say to each other. Types only: the program ships without the site. */

export type CopyKind = "auto" | "main" | "avant" | "import";
export type PlaceKind = "sftp" | "s3" | "webdav" | "drive" | "onedrive" | "dropbox";

export interface Rhythm {
  on: boolean;
  /** Hours between two copies. */
  every: 1 | 3 | 6 | 12 | 24;
  /** « 02:00 » in Burundi: one of the copies leaves at this time. */
  at: string;
  /** Every copy during this many days, then one a day until `keepDays`. */
  keepAll: number;
  keepDays: number;
}

/** Somebody downloads the copy by hand. */
export interface Reminder {
  on: boolean;
  /** Days between two downloads. */
  every: 1 | 7 | 30;
  at: string;
}

export interface BackupSettings {
  rhythm: Rhythm;
  reminder: Reminder;
}

export interface Copy {
  name: string;
  /** ISO date of what is inside. */
  at: string;
  kind: CopyKind;
  size: number;
  /** « here », and the ids of the other places. */
  places: string[];
}

export interface Place {
  id: string;
  kind: PlaceKind;
  label: string;
  folder: string;
  /** Null: not tried yet. */
  ok: boolean | null;
  checkedAt: string | null;
  /** First failure of this outage. */
  downSince: string | null;
  error: string | null;
  /** Copies which wait to leave. */
  waiting: number;
}

export interface Job {
  kind: "restore" | "undo";
  copy: string | null;
  step: string;
  state: "running" | "done" | "failed";
  error: string | null;
  startedAt: string;
}

export interface BackupState {
  settings: BackupSettings;
  copies: Copy[];
  places: Place[];
  nextAt: string | null;
  /** The last copy failed. */
  error: string | null;
  copying: boolean;
  /** Since when a copy waits to be downloaded by hand. */
  downloadDue: string | null;
  downloadedAt: string | null;
  /** The key was shown once, so somebody could keep it. */
  keySaved: boolean;
  job: Job | null;
  /** The state before the last return, still there. */
  undoUntil: string | null;
}

export interface Losses {
  movements: number;
  accounts: number;
  matches: number;
  deposits: number;
  exclusions: number;
  /** Paid matches being played now. */
  playing: number;
  /** Already paid for real: they will ask to be paid again. */
  paid: { who: string; points: number; at: string }[];
}

/** What a place needs, by kind. */
export type NewPlace = { label: string; folder: string } & (
  | { kind: "sftp"; host: string; port: number; user: string; hostKey: string }
  | { kind: "s3"; endpoint: string; region: string; bucket: string; accessKey: string; secretKey: string }
  | { kind: "webdav"; url: string; user: string; password: string }
  | { kind: "drive" | "onedrive" | "dropbox"; answer: string }
);
