export const TRACKED_FIELDS = [
  'pipName',
  'pipEndDate',
  'pipSuccessChance',
  'manualAttritionRisk',
  'manualAttritionRisk6',
  'manualAttritionRisk9',
  'manualAttritionRisk12',
] as const;

export type TrackedField = (typeof TRACKED_FIELDS)[number];

export type TrackedSnapshot = {
  [K in TrackedField]?: string | number | Date | null;
};

const normalize = (value: string | number | Date | null | undefined) =>
  value instanceof Date ? value.getTime() : value ?? null;

/** true, если изменилось хоть одно отслеживаемое поле. before=null — создание. */
export function trackedFieldsChanged(
  before: TrackedSnapshot | null,
  after: TrackedSnapshot,
): boolean {
  return TRACKED_FIELDS.some(
    (field) => normalize(before?.[field]) !== normalize(after[field]),
  );
}
