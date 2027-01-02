/*
 * Making a copy keeps the processor and up to some hundred megabytes of memory
 * busy. So each running server makes one at a time. A few others wait, and the
 * rest is told to try again.
 */

const mostWaiting = 3;
const patienceMs = 20_000;

export class Busy extends Error {
  override name = "Busy";
}

export function createQueue({ waiting: most = mostWaiting, patience = patienceMs } = {}) {
  let waiting = 0;
  let last: Promise<void> = Promise.resolve();

  return async function inTurn<T>(work: () => Promise<T>): Promise<T> {
    if (waiting > most) throw new Busy("Too many are waiting");
    waiting++;
    const before = last;
    let done = () => {};
    last = new Promise((resolve) => (done = resolve));
    // By the clock, when the turn comes: a timer would be late while a copy is made.
    const since = performance.now();
    try {
      await before;
      if (performance.now() - since > patience) throw new Busy("It took too long");
      return await work();
    } finally {
      waiting--;
      done();
    }
  };
}

/** The one queue of this server. */
export const inTurn = createQueue();
