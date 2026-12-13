export const filterValues = ["all", "locked", "unlocked", "pinned"] as const;
export type AchievementFilter = (typeof filterValues)[number];

// Kept while Steam unmounts and reopens the Quick Access panel; a bad callback keeps the current one.
let current: AchievementFilter = "all";

export function getFilter(): AchievementFilter {
  return current;
}

export function selectFilter(selection: unknown): AchievementFilter | undefined {
  const value = selection && typeof selection === "object" && "data" in selection ? (selection as { data: unknown }).data : selection;
  if (typeof value !== "string" || !(filterValues as readonly string[]).includes(value)) return undefined;
  current = value as AchievementFilter;
  return current;
}
