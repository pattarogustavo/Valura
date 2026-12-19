/**
 * Races a promise against a timer. If `promise` doesn't settle within `ms`,
 * the returned promise rejects with a `TimeoutError` instead of hanging
 * forever — the original promise is left to resolve/reject on its own
 * later (and is simply ignored at that point).
 *
 * Needed because React Native's fetch has no built-in timeout: a network
 * call made right as the app comes back from the background (before the
 * OS has fully re-established connectivity) can sit open indefinitely
 * with neither a response nor an error, which otherwise means "await"ing
 * it blocks forever.
 */
export class TimeoutError extends Error {
  constructor(ms: number) {
    super(`Timed out after ${ms}ms`);
    this.name = 'TimeoutError';
  }
}

export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new TimeoutError(ms)), ms);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (err)   => { clearTimeout(timer); reject(err); }
    );
  });
}
