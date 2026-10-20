import assert from 'node:assert/strict';
import test from 'node:test';
import { isAllowedPipRisk, isValidPipRiskForSave, normalizePipRiskHorizons } from './pipRisk';

test('accepts only the five configured PIP risk levels', () => {
  assert.deepEqual([10, 30, 50, 70, 90].map(isAllowedPipRisk), [true, true, true, true, true]);
  assert.equal(isAllowedPipRisk(50.5), false);
  assert.equal(isAllowedPipRisk(0), false);
  assert.equal(isAllowedPipRisk(100), false);
});

test('requires a configured risk when a PIP is first assigned and preserves unchanged legacy values', () => {
  assert.equal(isValidPipRiskForSave('Новый ИПВ', null), false);
  assert.equal(isValidPipRiskForSave('Новый ИПВ', 45), false);
  assert.equal(isValidPipRiskForSave('Старый ИПВ', 45, 'Старый ИПВ', 45), true);
  assert.equal(isValidPipRiskForSave('Старый ИПВ', 50, 'Старый ИПВ', 45), true);
  assert.equal(isValidPipRiskForSave('Старый ИПВ', 45, 'Старый ИПВ', null), false);
});

test('raises missing and lower horizon risks to the active PIP baseline', () => {
  assert.deepEqual(
    normalizePipRiskHorizons(
      {
        manualAttritionRisk: 0.9,
        manualAttritionRisk6: null,
        manualAttritionRisk9: 0.4,
        manualAttritionRisk12: 0.2,
      },
      'ИПВ лидера',
      50,
    ),
    {
      manualAttritionRisk: 0.9,
      manualAttritionRisk6: 0.5,
      manualAttritionRisk9: 0.5,
      manualAttritionRisk12: 0.5,
    },
  );
});

test('leaves horizon risks intact after closing a PIP', () => {
  const risks = {
    manualAttritionRisk: 0.85,
    manualAttritionRisk6: 0.7,
    manualAttritionRisk9: null,
    manualAttritionRisk12: 0.2,
  };

  assert.deepEqual(normalizePipRiskHorizons(risks, null, null), risks);
});
