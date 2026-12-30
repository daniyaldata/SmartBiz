// The PIN, and how many wrong ones may be tried.
//
// After 5 wrong tries there is a wait, which gets longer each time. It is kept
// in the phone's secure storage, so closing the app doesn't end it.

const PIN_KEY      = 'smartbiz_pin';
const ENABLED_KEY  = 'smartbiz_pin_enabled';
const ATTEMPTS_KEY = 'smartbiz_pin_attempts';

export const PIN_LENGTH = 4;

const FREE_TRIES = 5;
const MINUTE = 60 * 1000;
const WAITS = [MINUTE / 2, MINUTE, 5 * MINUTE, 15 * MINUTE, 60 * MINUTE]; // from the 5th wrong try

const getWaitAfter = (failures) =>
  (failures < FREE_TRIES ? 0 : WAITS[Math.min(failures - FREE_TRIES, WAITS.length - 1)]);

export const createPinLock = (storage, now = Date.now) => {
  let on = false;

  const readAttempts = async () => {
    try {
      const { failures, until } = JSON.parse(await storage.getItemAsync(ATTEMPTS_KEY)) || {};
      return { failures: failures || 0, until: until || 0 };
    } catch (e) {
      if (e instanceof SyntaxError) return { failures: 0, until: 0 };
      throw e;
    }
  };
  const saveAttempts = (attempts) => storage.setItemAsync(ATTEMPTS_KEY, JSON.stringify(attempts));
  const clearAttempts = () => storage.deleteItemAsync(ATTEMPTS_KEY);

  // Milliseconds until a PIN may be tried
  const getWait = async () => {
    const { failures, until } = await readAttempts();
    const wait = Math.max(0, until - now());
    const longest = getWaitAfter(failures);
    if (wait <= longest) return wait;
    // The phone's clock was turned back. Start the wait again rather than add to it.
    await saveAttempts({ failures, until: now() + longest });
    return longest;
  };

  return {
    // Call when the app starts. Throws if the secure storage can't be read.
    load: async () => {
      on = await storage.getItemAsync(ENABLED_KEY) === 'true' && !!await storage.getItemAsync(PIN_KEY);
      return on;
    },
    isOn: () => on,

    set: async (pin) => {
      await clearAttempts();
      await storage.setItemAsync(PIN_KEY, pin);
      await storage.setItemAsync(ENABLED_KEY, 'true');
      on = true;
    },
    remove: async () => {
      await storage.deleteItemAsync(ENABLED_KEY);
      on = false;
      await storage.deleteItemAsync(PIN_KEY);
      await clearAttempts();
    },

    getWait,

    // Returns { ok, wait, triesLeft }. A try is counted before it is checked,
    // so that closing the app at the right moment can't undo it.
    check: async (pin) => {
      const waiting = await getWait();
      if (waiting) return { ok: false, wait: waiting, triesLeft: 0 };

      const failures = (await readAttempts()).failures + 1;
      const wait = getWaitAfter(failures);
      await saveAttempts({ failures, until: now() + wait });
      if (pin !== await storage.getItemAsync(PIN_KEY)) {
        return { ok: false, wait, triesLeft: Math.max(0, FREE_TRIES - failures) };
      }
      await clearAttempts();
      return { ok: true, wait: 0, triesLeft: FREE_TRIES };
    },

    // The owner proved who they are with the phone's own lock
    forgive: clearAttempts,
  };
};
