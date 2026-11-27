import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TRACKED_FIELDS, trackedFieldsChanged, type TrackedSnapshot } from './leaderChanges';

const empty: TrackedSnapshot = {
  pipName: null,
  pipEndDate: null,
  pipSuccessChance: null,
  manualAttritionRisk: null,
  manualAttritionRisk6: null,
  manualAttritionRisk9: null,
  manualAttritionRisk12: null,
};

test('tracks exactly the seven fields', () => {
  assert.deepEqual([...TRACKED_FIELDS].sort(), Object.keys(empty).sort());
});

test('identical snapshots are not a change', () => {
  assert.equal(trackedFieldsChanged(empty, { ...empty }), false);
});

test('undefined and null are equal', () => {
  assert.equal(trackedFieldsChanged(empty, { ...empty, pipName: undefined }), false);
});

test('equal dates with different instances are not a change', () => {
  const a = { ...empty, pipEndDate: new Date('2026-01-01T00:00:00Z') };
  const b = { ...empty, pipEndDate: new Date('2026-01-01T00:00:00Z') };
  assert.equal(trackedFieldsChanged(a, b), false);
});

for (const field of TRACKED_FIELDS) {
  test(`change of ${field} is detected`, () => {
    const value =
      field === 'pipName' ? 'PIP' : field === 'pipEndDate' ? new Date('2026-02-02') : 0.5;
    assert.equal(trackedFieldsChanged(empty, { ...empty, [field]: value }), true);
  });
}

test('clearing a field is a change', () => {
  assert.equal(trackedFieldsChanged({ ...empty, manualAttritionRisk: 0.3 }, empty), true);
});

test('creation (before=null) without tracked values is not a change', () => {
  assert.equal(trackedFieldsChanged(null, empty), false);
});

test('creation (before=null) with a tracked value is a change', () => {
  assert.equal(trackedFieldsChanged(null, { ...empty, manualAttritionRisk6: 0.1 }), true);
});
