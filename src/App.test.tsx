import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import App from './App';

jest.mock('./api', () => ({
  leadersApi: { getAll: () => Promise.resolve({ data: [] }) },
  coffeeShopsApi: { getAll: () => Promise.resolve({ data: [] }) },
  auditApi: { getEntries: () => Promise.resolve({ data: [] }) },
  analyticsApi: { getAttritionReport: () => Promise.resolve({ data: null }) },
}));

test('uses ИПВ in the leader table and development plan form', async () => {
  render(<App />);

  expect(
    await screen.findByText((_, element) =>
      element !== null &&
      element.classList.contains('metric-label') &&
      element.textContent?.includes('ИПВ') === true
    )
  ).toBeInTheDocument();
  expect(screen.getByRole('columnheader', { name: 'ИПВ' })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /Добавить Лидера/i }));

  expect(screen.getByText('План развития (ИПВ)')).toBeInTheDocument();
  expect(screen.getByText('Ссылка на ИПВ')).toBeInTheDocument();
  expect(screen.getByText('Дата окончания ИПВ')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Завершить ИПВ' })).toBeInTheDocument();
  expect(screen.queryByText(/ИПР/)).not.toBeInTheDocument();
});

test('PIP risk initializes all horizons and keeps higher manual risks when the floor changes', async () => {
  render(<App />);

  fireEvent.click(await screen.findByRole('button', { name: /Добавить Лидера/i }));
  fireEvent.change(screen.getByPlaceholderText('Например: Улучшение показателей продаж'), {
    target: { value: 'ИПВ лидера' },
  });

  const pipRisk = screen.getByRole('combobox', { name: 'Риск ухода с позиции по итогам ИПВ' });
  expect(pipRisk).toBeRequired();
  expect(Array.from((pipRisk as HTMLSelectElement).options).map(option => option.textContent)).toEqual([
    'Выберите уровень риска',
    'Очень низкий — 10%',
    'Низкий — 30%',
    'Средний — 50%',
    'Высокий — 70%',
    'Очень высокий — 90%',
  ]);

  fireEvent.change(pipRisk, { target: { value: '50' } });

  const risk3 = screen.getByLabelText('Риск ухода на 3 мес (0-1)');
  const risk6 = screen.getByLabelText('Риск ухода на 6 мес (0-1)');
  const risk9 = screen.getByLabelText('Риск ухода на 9 мес (0-1)');
  const risk12 = screen.getByLabelText('Риск ухода на 12 мес (0-1)');
  expect(risk3).toHaveValue(0.5);
  expect(risk6).toHaveValue(0.5);
  expect(risk9).toHaveValue(0.5);
  expect(risk12).toHaveValue(0.5);

  fireEvent.change(risk3, { target: { value: '0.9' } });
  fireEvent.change(risk9, { target: { value: '0.2' } });
  expect(risk9).toHaveValue(0.5);
  fireEvent.change(pipRisk, { target: { value: '70' } });

  expect(risk3).toHaveValue(0.9);
  expect(risk6).toHaveValue(0.7);
  expect(risk9).toHaveValue(0.7);
  expect(risk12).toHaveValue(0.7);
  expect(screen.getByText('План выполняется формально, рейтинг стоит или падает')).toBeInTheDocument();

  fireEvent.change(pipRisk, { target: { value: '50' } });
  expect(risk3).toHaveValue(0.9);
  expect(risk6).toHaveValue(0.7);
  expect(risk9).toHaveValue(0.7);
  expect(risk12).toHaveValue(0.7);
});

test('closing a PIP preserves its four horizon risk values', async () => {
  render(<App />);

  fireEvent.click(await screen.findByRole('button', { name: /Добавить Лидера/i }));
  fireEvent.change(screen.getByPlaceholderText('Например: Улучшение показателей продаж'), {
    target: { value: 'ИПВ лидера' },
  });
  fireEvent.change(screen.getByRole('combobox', { name: 'Риск ухода с позиции по итогам ИПВ' }), {
    target: { value: '70' },
  });
  fireEvent.change(screen.getByLabelText('Риск ухода на 3 мес (0-1)'), {
    target: { value: '0.85' },
  });

  fireEvent.click(screen.getByRole('button', { name: 'Завершить ИПВ' }));

  expect(screen.getByPlaceholderText('Например: Улучшение показателей продаж')).toHaveValue('');
  expect(screen.getByLabelText('Риск ухода на 3 мес (0-1)')).toHaveValue(0.85);
  expect(screen.getByLabelText('Риск ухода на 6 мес (0-1)')).toHaveValue(0.7);
});
