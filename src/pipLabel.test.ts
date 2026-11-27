import { isPipUrl, pipDisplayLabel } from './pipLabel';

test('a long URL is shown as a short link label', () => {
  const url = 'https://skuratovuniversity.ispring.ru/app/admin-portal/development-plan/assigned/ad6cdb4b';
  expect(isPipUrl(url)).toBe(true);
  expect(pipDisplayLabel(url)).toBe('Ссылка ↗');
});

test('http URLs and URLs with surrounding spaces count as links', () => {
  expect(pipDisplayLabel('http://example.com/x')).toBe('Ссылка ↗');
  expect(pipDisplayLabel('  https://example.com/x  ')).toBe('Ссылка ↗');
});

test('a plain text name is shown unchanged', () => {
  expect(isPipUrl('План развития Иванов')).toBe(false);
  expect(pipDisplayLabel('План развития Иванов')).toBe('План развития Иванов');
});

test('empty or missing value is a dash', () => {
  expect(pipDisplayLabel('')).toBe('—');
  expect(pipDisplayLabel(null)).toBe('—');
  expect(pipDisplayLabel(undefined)).toBe('—');
});
