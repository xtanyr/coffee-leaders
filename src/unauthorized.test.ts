import { notifyIfUnauthorized, setUnauthorizedHandler } from './unauthorized';

const httpError = (status: number, url: string) => ({ response: { status }, config: { url } });

afterEach(() => setUnauthorizedHandler(null));

test('a 401 from a data endpoint calls the handler', () => {
  const handler = jest.fn();
  setUnauthorizedHandler(handler);

  notifyIfUnauthorized(httpError(401, '/leaders'));

  expect(handler).toHaveBeenCalledTimes(1);
});

test('a 401 from the auth endpoints does not (wrong code is handled by the form)', () => {
  const handler = jest.fn();
  setUnauthorizedHandler(handler);

  notifyIfUnauthorized(httpError(401, '/auth/login'));
  notifyIfUnauthorized(httpError(401, '/auth/check'));

  expect(handler).not.toHaveBeenCalled();
});

test('other statuses and network errors do not call the handler', () => {
  const handler = jest.fn();
  setUnauthorizedHandler(handler);

  notifyIfUnauthorized(httpError(500, '/leaders'));
  notifyIfUnauthorized(httpError(429, '/auth/login'));
  notifyIfUnauthorized({ request: {}, message: 'Network Error' });
  notifyIfUnauthorized(undefined);

  expect(handler).not.toHaveBeenCalled();
});

test('without a registered handler a 401 is harmless', () => {
  expect(() => notifyIfUnauthorized(httpError(401, '/leaders'))).not.toThrow();
});
