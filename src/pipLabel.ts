const URL_PATTERN = /^https?:\/\//i;

export const isPipUrl = (pipName: string): boolean => URL_PATTERN.test(pipName.trim());

/** Что показывать в таблице: длинную ссылку заменяем коротким словом, текст оставляем как есть. */
export const pipDisplayLabel = (pipName: string | null | undefined): string => {
  if (!pipName) return '—';
  return isPipUrl(pipName) ? 'Ссылка ↗' : pipName;
};
