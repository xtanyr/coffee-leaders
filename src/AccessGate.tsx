import React, { FormEvent, ReactNode, useCallback, useEffect, useState } from 'react';
import { authApi, setUnauthorizedHandler } from './api';
import './AccessGate.css';

type Status = 'checking' | 'locked' | 'open' | 'error';

const httpStatus = (error: unknown): number | undefined =>
  (error as { response?: { status?: number } } | null)?.response?.status;

const loginErrorMessage = (error: unknown): string => {
  const status = httpStatus(error);
  if (status === 401) return 'Неверное кодовое слово';
  if (status === 429) return 'Слишком много попыток, попробуйте позже';
  if (status === undefined) return 'Нет связи с сервером';
  return 'Что-то пошло не так, попробуйте ещё раз';
};

/** Shows the app only after the server confirms the access cookie; otherwise asks for the code word. */
function AccessGate({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('checking');
  const [code, setCode] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const runCheck = useCallback(async () => {
    setStatus('checking');
    try {
      await authApi.check();
      setStatus('open');
    } catch (error) {
      setStatus(httpStatus(error) === 401 ? 'locked' : 'error');
    }
  }, []);

  useEffect(() => {
    runCheck();
  }, [runCheck]);

  // Any 401 while the app is open (code changed, cookie expired) sends the user back to the form.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setCode('');
      setMessage(null);
      setStatus('locked');
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!code || submitting) return;
    setSubmitting(true);
    setMessage(null);
    try {
      await authApi.login(code);
      setCode('');
      setStatus('open');
    } catch (error) {
      setMessage(loginErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  if (status === 'open') {
    return <>{children}</>;
  }

  if (status === 'checking') {
    return (
      <div className="access-screen">
        <p className="access-hint">Проверка доступа…</p>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="access-screen">
        <div className="access-card">
          <p className="access-message" role="alert">Нет связи с сервером</p>
          <button type="button" className="access-button" onClick={runCheck}>
            Повторить
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="access-screen">
      <form className="access-card" onSubmit={handleSubmit}>
        <h1 className="access-title">Вход</h1>
        <label className="access-label" htmlFor="access-code">Кодовое слово</label>
        <input
          id="access-code"
          name="code"
          type="password"
          className="access-input"
          autoComplete="current-password"
          autoFocus
          required
          value={code}
          onChange={(event) => setCode(event.target.value)}
        />
        <button type="submit" className="access-button" disabled={submitting}>
          Войти
        </button>
        <p className="access-message" role="alert">{message}</p>
      </form>
    </div>
  );
}

export default AccessGate;
