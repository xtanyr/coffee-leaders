import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import CityChangeLog from './CityChangeLog';
import { leaderChangesApi } from './api';

jest.mock('./api', () => ({
  leaderChangesApi: { getRecent: jest.fn() },
}));

const getRecent = leaderChangesApi.getRecent as jest.Mock;

beforeEach(() => getRecent.mockReset());

const fmt = (iso: string) => new Date(iso).toLocaleString('ru-RU');

test('without a city shows a hint and does not call the API', () => {
  render(<CityChangeLog city="" refreshKey={0} />);
  expect(screen.getByText('Выберите город в фильтре, чтобы увидеть последние изменения')).toBeInTheDocument();
  expect(getRecent).not.toHaveBeenCalled();
});

test('shows the date and time of each change, newest first', async () => {
  getRecent.mockResolvedValue({
    data: [
      { id: 2, city: 'Омск', createdAt: '2026-11-27T08:30:00.000Z' },
      { id: 1, city: 'Омск', createdAt: '2026-11-20T05:00:00.000Z' },
    ],
  });
  render(<CityChangeLog city="Омск" refreshKey={0} />);
  expect(getRecent).toHaveBeenCalledWith('Омск');
  const items = await screen.findAllByRole('listitem');
  expect(items.map((li) => li.textContent)).toEqual([
    fmt('2026-11-27T08:30:00.000Z'),
    fmt('2026-11-20T05:00:00.000Z'),
  ]);
  expect(screen.getByRole('heading', { name: 'Последние изменения в городе Омск' })).toBeInTheDocument();
});

test('shows an empty state', async () => {
  getRecent.mockResolvedValue({ data: [] });
  render(<CityChangeLog city="Омск" refreshKey={0} />);
  expect(await screen.findByText('Изменений пока нет')).toBeInTheDocument();
});

test('shows an error message when the request fails', async () => {
  getRecent.mockRejectedValue(new Error('boom'));
  render(<CityChangeLog city="Омск" refreshKey={0} />);
  expect(await screen.findByText('Не удалось загрузить изменения')).toBeInTheDocument();
});

test('refetches when the city or the refresh key changes', async () => {
  getRecent.mockResolvedValue({ data: [] });
  const { rerender } = render(<CityChangeLog city="Омск" refreshKey={0} />);
  await waitFor(() => expect(getRecent).toHaveBeenCalledTimes(1));
  rerender(<CityChangeLog city="Омск" refreshKey={1} />);
  await waitFor(() => expect(getRecent).toHaveBeenCalledTimes(2));
  rerender(<CityChangeLog city="Томск" refreshKey={1} />);
  await waitFor(() => expect(getRecent).toHaveBeenLastCalledWith('Томск'));
});

test('ignores a late response for a previous city', async () => {
  let resolveOld: (v: unknown) => void = () => {};
  getRecent.mockImplementationOnce(() => new Promise((r) => { resolveOld = r; }));
  getRecent.mockResolvedValueOnce({ data: [{ id: 9, city: 'Томск', createdAt: '2026-11-01T00:00:00.000Z' }] });
  const { rerender } = render(<CityChangeLog city="Омск" refreshKey={0} />);
  rerender(<CityChangeLog city="Томск" refreshKey={0} />);
  expect(await screen.findAllByRole('listitem')).toHaveLength(1);
  resolveOld({ data: [] });
  await new Promise((r) => setTimeout(r, 0));
  expect(screen.getAllByRole('listitem')).toHaveLength(1);
});

test('does not show the previous city dates under the new city heading while loading', async () => {
  getRecent.mockResolvedValueOnce({ data: [{ id: 1, city: 'Омск', createdAt: '2026-11-27T08:30:00.000Z' }] });
  getRecent.mockImplementationOnce(() => new Promise(() => {}));
  const { rerender } = render(<CityChangeLog city="Омск" refreshKey={0} />);
  expect(await screen.findAllByRole('listitem')).toHaveLength(1);
  rerender(<CityChangeLog city="Томск" refreshKey={0} />);
  expect(screen.getByRole('heading', { name: 'Последние изменения в городе Томск' })).toBeInTheDocument();
  expect(screen.queryAllByRole('listitem')).toHaveLength(0);
});