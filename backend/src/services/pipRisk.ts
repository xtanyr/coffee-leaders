export const PIP_RISK_LEVELS = [10, 30, 50, 70, 90] as const;

export type PipRiskPercent = typeof PIP_RISK_LEVELS[number];

export type PipRiskHorizons = {
  manualAttritionRisk?: number | null;
  manualAttritionRisk6?: number | null;
  manualAttritionRisk9?: number | null;
  manualAttritionRisk12?: number | null;
};

const HORIZON_FIELDS = [
  'manualAttritionRisk',
  'manualAttritionRisk6',
  'manualAttritionRisk9',
  'manualAttritionRisk12',
] as const;

export function isAllowedPipRisk(value: unknown): value is PipRiskPercent {
  return typeof value === 'number' && PIP_RISK_LEVELS.includes(value as PipRiskPercent);
}

export function isValidPipRiskForSave(
  pipName: string | null | undefined,
  pipRiskPercent: number | null | undefined,
  existingPipName?: string | null,
  existingPipRiskPercent?: number | null,
): boolean {
  if (!pipName?.trim()) {
    return true;
  }

  if (isAllowedPipRisk(pipRiskPercent)) {
    return true;
  }

  return Boolean(existingPipName?.trim()) &&
    typeof pipRiskPercent === 'number' &&
    Number.isFinite(pipRiskPercent) &&
    Number.isInteger(pipRiskPercent) &&
    pipRiskPercent === existingPipRiskPercent;
}

export function normalizePipRiskHorizons<T extends PipRiskHorizons>(
  horizons: T,
  pipName: string | null | undefined,
  pipRiskPercent: number | null | undefined,
): T {
  const active = Boolean(pipName?.trim());
  const hasValidRisk =
    typeof pipRiskPercent === 'number' &&
    Number.isFinite(pipRiskPercent) &&
    pipRiskPercent >= 0 &&
    pipRiskPercent <= 100;

  if (!active || !hasValidRisk) {
    return horizons;
  }

  const baseline = pipRiskPercent / 100;
  const normalized: PipRiskHorizons = {};

  for (const field of HORIZON_FIELDS) {
    const value = horizons[field];
    const boundedValue =
      typeof value === 'number' && Number.isFinite(value)
        ? Math.max(0, Math.min(1, value))
        : baseline;
    normalized[field] = Math.max(baseline, boundedValue);
  }

  return { ...horizons, ...normalized };
}
