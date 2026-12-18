import { z } from "zod";

export const JobStatusSchema = z.enum([
  "QUEUED",
  "ANALYZING",
  "PLANNING",
  "PRODUCING_MEDIA",
  "COMPOSING_GRAPHICS",
  "PRODUCING_VIDEO",
  "EVALUATING_QUALITY",
  "REPAIRING",
  "COMPLETED",
  "FAILED",
  "CANCELLED"
]);
export type JobStatus = z.infer<typeof JobStatusSchema>;

export const MAX_JOB_REPAIR_ATTEMPTS = 2;
export const MAX_JOB_TOTAL_ATTEMPTS = 3;

export const TERMINAL_JOB_STATUSES: ReadonlySet<JobStatus> = new Set<JobStatus>([
  "COMPLETED",
  "FAILED",
  "CANCELLED"
]);

export const ALLOWED_JOB_TRANSITIONS: Readonly<Record<JobStatus, readonly JobStatus[]>> = {
  QUEUED: ["ANALYZING", "CANCELLED", "FAILED"],
  ANALYZING: ["PLANNING", "FAILED"],
  PLANNING: ["PRODUCING_MEDIA", "FAILED"],
  PRODUCING_MEDIA: ["COMPOSING_GRAPHICS", "FAILED"],
  COMPOSING_GRAPHICS: ["PRODUCING_VIDEO", "EVALUATING_QUALITY", "FAILED"],
  PRODUCING_VIDEO: ["EVALUATING_QUALITY", "FAILED"],
  EVALUATING_QUALITY: ["COMPLETED", "REPAIRING", "FAILED"],
  REPAIRING: ["PRODUCING_MEDIA", "COMPOSING_GRAPHICS", "PRODUCING_VIDEO", "FAILED"],
  COMPLETED: [],
  FAILED: [],
  CANCELLED: []
};

export interface JobTransitionOptions {
  /**
   * Number of repair cycles already completed prior to this transition (0..2).
   * Transitioning from EVALUATING_QUALITY to REPAIRING requires repairCount < MAX_JOB_REPAIR_ATTEMPTS.
   */
  repairCount?: number;
}

export function isTerminalJobStatus(status: JobStatus): boolean {
  return TERMINAL_JOB_STATUSES.has(status);
}

export function canTransitionJobStatus(
  from: JobStatus,
  to: JobStatus,
  options: JobTransitionOptions = {}
): boolean {
  const allowedNext = ALLOWED_JOB_TRANSITIONS[from];
  if (!allowedNext.includes(to)) {
    return false;
  }

  if (from === "EVALUATING_QUALITY" && to === "REPAIRING") {
    const repairCount = options.repairCount ?? 0;
    if (repairCount < 0 || repairCount >= MAX_JOB_REPAIR_ATTEMPTS) {
      return false;
    }
  }

  return true;
}

export function assertValidJobTransition(
  from: JobStatus,
  to: JobStatus,
  options: JobTransitionOptions = {}
): void {
  if (!canTransitionJobStatus(from, to, options)) {
    const repairSuffix =
      options.repairCount !== undefined ? ` (repairCount=${options.repairCount})` : "";
    throw new Error(
      `Invalid GenerationJob state transition: ${from} -> ${to}${repairSuffix}`
    );
  }
}
