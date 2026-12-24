import test from "node:test";
import assert from "node:assert/strict";
import { makeVolume, percentOf, readingOf, stepOf, type Reading } from "./volume.ts";

const STEPS = [7, 15, 25, 150];
const turn = () => new Promise<void>((done) => setImmediate(done));

/** A pretend phone. Answers and news wait in line until the test lets them through, in any order. */
function phone(max: number, level: number, allow: (step: number, from: number) => number = (step) => step) {
  let at = 0;
  const sent: number[] = [];
  const answers: (() => void)[] = [];
  const news: Reading[] = [];
  const read = (): Reading => ({ level, max, at: ++at });
  const vol = makeVolume((step) => {
    sent.push(step);
    const was = level;
    level = allow(step, level);
    const answer = read();
    if (was !== level) news.push(read());
    return new Promise((done) => answers.push(() => done(answer)));
  });
  return {
    vol,
    sent,
    level: () => level,
    start: () => vol.hear(read()),
    /** A side button. The page hears of it later, with `hear`. */
    press(by: number) {
      level = Math.min(max, Math.max(0, level + by));
      news.push(read());
    },
    hear: () => news.splice(0).forEach(vol.hear),
    async answer() {
      answers.shift()?.();
      await turn();
    },
    /** Lets everything through until it is quiet. Fails when that never happens. */
    async rest() {
      for (let i = 0; answers.length || news.length; i++) {
        assert.ok(i < 20, "the slider and the phone keep answering each other");
        news.splice(0).forEach(vol.hear);
        answers.shift()?.();
        await turn();
      }
    },
  };
}

for (const max of STEPS) {
  test(`${max} steps: silence is only silence and the top is only the top`, () => {
    for (let s = 0; s <= max; s++) {
      const p = percentOf(s, max);
      assert.equal(p === 0, s === 0);
      assert.equal(p === 100, s === max);
      if (max <= 100) assert.equal(stepOf(p, max), s);
    }
    for (let p = 0; p <= 100; p++) assert.equal(stepOf(p, max) === 0, p === 0);
    assert.equal(stepOf(100, max), max);
  });

  test(`${max} steps: starting and hearing the phone never sends anything`, async () => {
    const p = phone(max, 3);
    assert.equal(p.vol.get(), null);
    p.vol.set(80);
    p.vol.by(5);
    p.vol.mute();
    p.start();
    for (let i = 0; i < max; i++) {
      p.press(1);
      p.hear();
      assert.equal(p.vol.get(), percentOf(p.level(), max));
    }
    await p.rest();
    assert.deepEqual(p.sent, []);
  });

  test(`${max} steps: a fast drag stays under the finger, with late answers`, async () => {
    const p = phone(max, 2);
    p.start();
    for (let to = 10; to <= 90; to++) {
      p.vol.set(to);
      assert.equal(p.vol.get(), to);
      if (to % 3 === 0) p.hear();
      assert.equal(p.vol.get(), to);
      if (to % 7 === 0) await p.answer();
      assert.equal(p.vol.get(), to);
    }
    await p.rest();
    assert.equal(p.vol.get(), 90);
    assert.equal(p.level(), stepOf(90, max));
    assert.ok(p.sent.length < 20, "steps in between are skipped");
  });

  test(`${max} steps: mute and unmute return to the same step`, async () => {
    for (let s = 1; s <= max; s++) {
      const p = phone(max, s);
      p.start();
      p.vol.mute();
      assert.equal(p.vol.get(), 0);
      await p.rest();
      assert.equal(p.level(), 0);
      p.vol.mute();
      await p.rest();
      assert.equal(p.level(), s);
      // The same with presses faster than the phone.
      p.vol.mute();
      p.vol.mute();
      await p.rest();
      assert.equal(p.level(), s);
    }
  });

  test(`${max} steps: the keys reach silence and the top, and always move`, async () => {
    const p = phone(max, 0);
    p.start();
    for (const [by, end] of [[5, max], [-5, 0]] as const) {
      for (let i = 0; p.level() !== end; i++) {
        assert.ok(i < max, "stuck");
        const was = p.level();
        p.vol.by(by);
        await p.rest();
        assert.equal(Math.sign(p.level() - was), Math.sign(by));
      }
    }
  });

  test(`${max} steps: a side button during a drag is not lost`, async () => {
    const p = phone(max, 2);
    p.start();
    p.vol.set(50);
    p.press(-1); // after our step reached the phone, before its answer reached the page
    p.vol.set(70);
    p.hear();
    await p.rest();
    assert.equal(p.level(), stepOf(50, max) - 1);
    assert.equal(p.vol.get(), percentOf(p.level(), max));
    p.vol.set(72); // the finger moves on
    await p.rest();
    assert.equal(p.vol.get(), 72);
  });
}

test("a press back to the old step is not taken for old news", async () => {
  const p = phone(15, 7);
  p.start();
  p.vol.set(53); // step 8
  p.press(-1); // back on 7
  p.hear();
  await p.rest();
  assert.equal(p.level(), 7);
  assert.equal(p.vol.get(), percentOf(7, 15));
  assert.deepEqual(p.sent, [8]);
});

test("an old reading changes nothing", () => {
  const vol = makeVolume(async () => null);
  vol.hear({ level: 9, max: 15, at: 5 });
  vol.hear({ level: 3, max: 15, at: 4 });
  assert.equal(vol.get(), 60);
});

test("unmute stays quiet when the volume from before is not known", async () => {
  const p = phone(15, 0);
  p.start();
  p.vol.mute();
  await p.rest();
  assert.equal(p.level(), 4);
});

test("a volume from before headphones is forgotten once something else was heard", async () => {
  const p = phone(15, 14);
  p.start();
  p.vol.mute();
  await p.rest();
  p.press(2);
  p.hear();
  p.press(-2);
  p.hear();
  p.vol.mute();
  await p.rest();
  assert.equal(p.level(), 4);
});

test("a fixed volume: the slider keeps showing it", async () => {
  const p = phone(15, 15, (_, from) => from);
  p.start();
  for (const ask of [() => p.vol.set(20), () => p.vol.mute(), () => p.vol.by(-5)]) {
    ask();
    await p.rest();
    assert.equal(p.vol.get(), 100);
  }
});

test("a headphone limit: the slider stops there without shaking, and works below it", async () => {
  const p = phone(15, 5, (step, from) => (step > 9 ? from : step));
  p.start();
  p.vol.set(80);
  await p.rest();
  assert.equal(p.vol.get(), percentOf(5, 15));
  const seen = new Set<number | null>();
  p.vol.subscribe(() => seen.add(p.vol.get()));
  for (let to = 81; to < 95; to++) {
    p.vol.set(to);
    await p.rest();
  }
  assert.deepEqual([...seen], [percentOf(5, 15)]);
  p.vol.set(40);
  await p.rest();
  assert.equal(p.vol.get(), 40);
  p.vol.set(45);
  assert.equal(p.vol.get(), 45);
  await p.rest();
});

test("a failed call shows the phone's volume and the next one works", async () => {
  let fail = true;
  let at = 1;
  const vol = makeVolume(async (level) => {
    if (fail) throw new Error("no");
    return { level, max: 15, at: ++at };
  });
  vol.hear({ level: 3, max: 15, at });
  vol.set(90);
  assert.equal(vol.get(), 90);
  await turn();
  assert.equal(vol.get(), 20);
  fail = false;
  vol.set(60);
  await turn();
  assert.equal(vol.get(), 60);
});

test("only whole readings in range are taken", () => {
  assert.deepEqual(readingOf({ level: 3, max: 15, at: 1 }), { level: 3, max: 15, at: 1 });
  for (const bad of [null, undefined, "3", {}, { level: 3, max: 0, at: 1 }, { level: 16, max: 15, at: 1 }, { level: 1.5, max: 15, at: 1 }, { level: -1, max: 15, at: 1 }])
    assert.equal(readingOf(bad), null);
});
