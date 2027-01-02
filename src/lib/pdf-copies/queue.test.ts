import { describe, expect, it } from "vitest";
import { Busy, createQueue } from "./queue";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const outcome = (work: Promise<unknown>) => work.then(String, (error: unknown) => (error instanceof Busy ? "busy" : "failed"));

describe("the queue for making copies", () => {
  it("does one at a time, in order", async () => {
    const inTurn = createQueue();
    let [running, most] = [0, 0];
    const order: number[] = [];
    await Promise.all(
      [1, 2, 3, 4].map((name) =>
        inTurn(async () => {
          most = Math.max(most, ++running);
          await wait(5);
          order.push(name);
          running--;
        }),
      ),
    );
    expect(most).toBe(1);
    expect(order).toEqual([1, 2, 3, 4]);
  });

  it("says busy when too many wait, and works again afterwards", async () => {
    const inTurn = createQueue({ waiting: 1 });
    const job = () => outcome(inTurn(async () => wait(10).then(() => "made")));
    expect(await Promise.all([job(), job(), job()])).toEqual(["made", "made", "busy"]);
    expect(await job()).toBe("made");
  });

  it("says busy to someone who waited too long, also while the processor was blocked", async () => {
    const inTurn = createQueue({ patience: 20 });
    const block = () => {
      const end = performance.now() + 60;
      while (performance.now() < end);
    };
    const first = outcome(inTurn(async () => block()));
    const second = outcome(inTurn(async () => "made"));
    expect([await first, await second]).toEqual(["undefined", "busy"]);
    expect(await outcome(inTurn(async () => "made"))).toBe("made");
  });

  it("goes on after one that failed", async () => {
    const inTurn = createQueue();
    const bad = outcome(inTurn(() => Promise.reject(new Error("no"))));
    const good = outcome(inTurn(async () => "made"));
    expect([await bad, await good]).toEqual(["failed", "made"]);
  });
});
