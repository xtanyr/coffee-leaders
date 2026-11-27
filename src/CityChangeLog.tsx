import React, { useEffect, useState } from 'react';
import { leaderChangesApi } from './api';

interface Props {
  city: string;
  /** Меняется после загрузки/сохранения данных, чтобы список обновился. */
  refreshKey: unknown;
}

type State =
  | { status: 'idle' | 'loading' | 'error' }
  | { status: 'ready'; city: string; dates: string[] };

const CityChangeLog: React.FC<Props> = ({ city, refreshKey }) => {
  const [state, setState] = useState<State>({ status: 'idle' });

  useEffect(() => {
    if (!city) {
      setState({ status: 'idle' });
      return;
    }
    let cancelled = false;
    // Keep the list during a refresh of the same city; never show another city's dates.
    setState((prev) => (prev.status === 'ready' && prev.city === city ? prev : { status: 'loading' }));
    leaderChangesApi
      .getRecent(city)
      .then((res) => {
        if (cancelled) return;
        const dates = res.data.map((entry) => new Date(entry.createdAt).toLocaleString('ru-RU'));
        setState({ status: 'ready', city, dates });
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'error' });
      });
    return () => {
      cancelled = true;
    };
  }, [city, refreshKey]);

  return (
    <section className="city-change-log">
      {!city ? (
        <p className="city-change-log-hint">
          Выберите город в фильтре, чтобы увидеть последние изменения
        </p>
      ) : (
        <>
          <h2 className="city-change-log-title">Последние изменения в городе {city}</h2>
          {state.status === 'error' && (
            <p className="city-change-log-hint">Не удалось загрузить изменения</p>
          )}
          {state.status === 'ready' &&
            (state.dates.length === 0 ? (
              <p className="city-change-log-hint">Изменений пока нет</p>
            ) : (
              <ul className="city-change-log-list">
                {state.dates.map((date, i) => (
                  <li key={i}>{date}</li>
                ))}
              </ul>
            ))}
        </>
      )}
    </section>
  );
};

export default CityChangeLog;
