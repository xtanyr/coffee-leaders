// Called when the API answers 401 (access cookie missing, expired or revoked).
let handler: (() => void) | null = null;

export const setUnauthorizedHandler = (next: (() => void) | null) => {
  handler = next;
};

/** Pass any axios error. /auth/* handles its own 401s (wrong code); any other 401 means we are signed out. */
export const notifyIfUnauthorized = (error: any) => {
  if (error?.response?.status === 401 && !String(error.config?.url ?? '').startsWith('/auth')) {
    handler?.();
  }
};
