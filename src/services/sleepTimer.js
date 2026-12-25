export const SLEEP_MINUTES = Object.freeze([15, 30, 45, 60]);
export const SLEEP_CUSTOM_LIMITS = Object.freeze({ min: 1, max: 1440 });

export function normalizeSleepMinutes(value) {
  const minutes = Number(value);
  if (!Number.isInteger(minutes) || minutes < SLEEP_CUSTOM_LIMITS.min || minutes > SLEEP_CUSTOM_LIMITS.max) {
    throw new RangeError(`Introduce un número entero entre ${SLEEP_CUSTOM_LIMITS.min} y ${SLEEP_CUSTOM_LIMITS.max} minutos`);
  }
  return minutes;
}

/** Temporizador basado en una hora absoluta: no pierde precisión si la pestaña se suspende. */
export function createSleepTimer({
  onExpire = () => {},
  onChange = () => {},
  now = () => Date.now(),
  setTimeoutFn = globalThis.setTimeout.bind(globalThis),
  clearTimeoutFn = globalThis.clearTimeout.bind(globalThis),
  setIntervalFn = globalThis.setInterval.bind(globalThis),
  clearIntervalFn = globalThis.clearInterval.bind(globalThis),
} = {}) {
  let deadline = 0;
  let timeoutId = null;
  let intervalId = null;

  const remaining = () => Math.max(0, deadline - now());
  const clearSchedule = () => {
    if (timeoutId !== null) clearTimeoutFn(timeoutId);
    if (intervalId !== null) clearIntervalFn(intervalId);
    timeoutId = intervalId = null;
  };
  const emit = () => onChange({ deadline, remaining: remaining() });

  function expire() {
    if (!deadline) return;
    deadline = 0;
    clearSchedule();
    emit();
    onExpire();
  }

  function restore(nextDeadline) {
    clearSchedule();
    const value = Number(nextDeadline);
    deadline = Number.isFinite(value) && value > 0 ? value : 0;
    if (!deadline) { emit(); return 0; }
    if (remaining() <= 0) { expire(); return 0; }
    timeoutId = setTimeoutFn(expire, remaining());
    intervalId = setIntervalFn(emit, 1000);
    emit();
    return remaining();
  }

  function start(minutes) {
    if (!SLEEP_MINUTES.includes(minutes)) throw new RangeError('La duración debe ser 15, 30, 45 o 60 minutos');
    return restore(now() + minutes * 60_000);
  }

  function startCustom(minutes) {
    return restore(now() + normalizeSleepMinutes(minutes) * 60_000);
  }

  function cancel() {
    deadline = 0;
    clearSchedule();
    emit();
  }

  return {
    start,
    startCustom,
    cancel,
    restore,
    remaining,
    get deadline() { return deadline; },
    get active() { return deadline > 0 && remaining() > 0; },
  };
}
