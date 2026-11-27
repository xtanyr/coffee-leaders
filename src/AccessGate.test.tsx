import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import AccessGate from './AccessGate';
import { authApi, setUnauthorizedHandler } from './api';

jest.mock('./api', () => ({
  authApi: { check: jest.fn(), login: jest.fn() },
  setUnauthorizedHandler: jest.fn(),
}));

const check = authApi.check as jest.Mock;
const login = authApi.login as jest.Mock;
const registerHandler = setUnauthorizedHandler as jest.Mock;

const httpError = (status: number) => ({ response: { status } });

const renderGate = () =>
  render(
    <AccessGate>
      <div>Секретные данные</div>
    </AccessGate>
  );

const typeCodeAndSubmit = (code: string) => {
  fireEvent.change(screen.getByLabelText('Кодовое слово'), { target: { value: code } });
  fireEvent.click(screen.getByRole('button', { name: 'Войти' }));
};

test('shows the app when the access check succeeds', async () => {
  check.mockResolvedValue({ data: { ok: true } });
  renderGate();

  expect(await screen.findByText('Секретные данные')).toBeInTheDocument();
  expect(screen.queryByLabelText('Кодовое слово')).not.toBeInTheDocument();
});

test('does not show the app while the check is running', () => {
  check.mockReturnValue(new Promise(() => {}));
  renderGate();

  expect(screen.queryByText('Секретные данные')).not.toBeInTheDocument();
  expect(screen.queryByLabelText('Кодовое слово')).not.toBeInTheDocument();
});

test('shows the code form, not the app, when the check answers 401', async () => {
  check.mockRejectedValue(httpError(401));
  renderGate();

  expect(await screen.findByLabelText('Кодовое слово')).toBeInTheDocument();
  expect(screen.queryByText('Секретные данные')).not.toBeInTheDocument();
});

test('a wrong code shows an error and keeps the app hidden', async () => {
  check.mockRejectedValue(httpError(401));
  login.mockRejectedValue(httpError(401));
  renderGate();
  await screen.findByLabelText('Кодовое слово');

  typeCodeAndSubmit('нет');

  expect(await screen.findByText('Неверное кодовое слово')).toBeInTheDocument();
  expect(login).toHaveBeenCalledWith('нет');
  expect(screen.queryByText('Секретные данные')).not.toBeInTheDocument();
});

test('too many attempts shows a wait message', async () => {
  check.mockRejectedValue(httpError(401));
  login.mockRejectedValue(httpError(429));
  renderGate();
  await screen.findByLabelText('Кодовое слово');

  typeCodeAndSubmit('нет');

  expect(await screen.findByText('Слишком много попыток, попробуйте позже')).toBeInTheDocument();
});

test('the correct code opens the app', async () => {
  check.mockRejectedValue(httpError(401));
  login.mockResolvedValue({ data: { ok: true } });
  renderGate();
  await screen.findByLabelText('Кодовое слово');

  typeCodeAndSubmit('кофе');

  expect(await screen.findByText('Секретные данные')).toBeInTheDocument();
});

test('the Войти button is disabled while the code is being checked', async () => {
  check.mockRejectedValue(httpError(401));
  login.mockReturnValue(new Promise(() => {}));
  renderGate();
  await screen.findByLabelText('Кодовое слово');

  typeCodeAndSubmit('кофе');

  await waitFor(() => expect(screen.getByRole('button', { name: 'Войти' })).toBeDisabled());
});

test('an empty code is not sent', async () => {
  check.mockRejectedValue(httpError(401));
  renderGate();
  await screen.findByLabelText('Кодовое слово');

  fireEvent.click(screen.getByRole('button', { name: 'Войти' }));

  expect(login).not.toHaveBeenCalled();
});

test('a 401 from the API while using the app returns to the code form', async () => {
  check.mockResolvedValue({ data: { ok: true } });
  renderGate();
  await screen.findByText('Секретные данные');

  const handler = registerHandler.mock.calls.filter(([fn]) => typeof fn === 'function').pop()![0];
  act(() => handler());

  expect(await screen.findByLabelText('Кодовое слово')).toBeInTheDocument();
  expect(screen.queryByText('Секретные данные')).not.toBeInTheDocument();
});

test('a network error keeps the app hidden and offers a retry', async () => {
  check.mockRejectedValueOnce(new Error('Network Error'));
  renderGate();

  expect(await screen.findByText('Нет связи с сервером')).toBeInTheDocument();
  expect(screen.queryByText('Секретные данные')).not.toBeInTheDocument();

  check.mockResolvedValue({ data: { ok: true } });
  fireEvent.click(screen.getByRole('button', { name: 'Повторить' }));

  expect(await screen.findByText('Секретные данные')).toBeInTheDocument();
});
