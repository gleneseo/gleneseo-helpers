import {
  Array,
  Config,
  Console,
  Duration,
  Effect,
  Option,
  Random,
} from "effect";
import banner from "./banner.js";
import printBanner from "./print-banner.js";

const hideCursor = "\u001B[?25l";
const showCursor = "\u001B[?25h";
const clearBelow = "\u001B[J";
const moveUp = (rows: number) => `\u001B[${String(rows)}A`;

const framesPerSecond = 60;
const totalFrames = framesPerSecond;
const frameInterval = Duration.millis(1000 / framesPerSecond);

// Shares of the animation: a column's start delay grows by `waveShare` across
// the width, plus up to `jitterShare` at random, and each column then falls for
// `fallShare`
const waveShare = 0.45;
const jitterShare = 0.1;
const fallShare = 0.45;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/**
 * The standard "ease out bounce" curve, mapping progress in [0, 1] to a
 * position in [0, 1] that reaches 1 after a few decaying bounces
 */
const easeOutBounce = (progress: number) => {
  const n = 7.5625;
  const d = 2.75;
  if (progress < 1 / d) {
    return n * progress * progress;
  }
  if (progress < 2 / d) {
    const t = progress - 1.5 / d;
    return n * t * t + 0.75;
  }
  if (progress < 2.5 / d) {
    const t = progress - 2.25 / d;
    return n * t * t + 0.9375;
  }
  const t = progress - 2.625 / d;
  return n * t * t + 0.984375;
};

/**
 * Splits the static banner into the blank lines above and below the art and the
 * art itself, which the animation moves
 */
const splitBanner = (text: string) => {
  const lines = text.split("\n");
  const isArt = (line: string) => line.trim() !== "";
  const first = lines.findIndex(isArt);
  const last = lines.findLastIndex(isArt);
  return {
    above: lines.slice(0, first),
    art: lines.slice(first, last + 1),
    below: lines.slice(last + 1),
  };
};

const { above, art, below } = splitBanner(banner);
const width = Math.max(...art.map((line) => line.length));
const artRows = art.map((line) => line.padEnd(width));

/**
 * Builds the banner's lines at the given progress of the animation, where each
 * column drops from above to its resting place according to its own delay
 */
const frameAt = (progress: number, jitters: readonly number[]) => {
  const rows = Array.makeBy(art.length, () => Array.replicate(" ", width));
  for (const [x, jitter] of jitters.entries()) {
    const delay = (x / width) * waveShare + jitter * jitterShare;
    const fallen = easeOutBounce(clamp01((progress - delay) / fallShare));
    const shift = Math.round((1 - fallen) * (art.length + 2));
    for (const [y, line] of artRows.entries()) {
      const row = rows[y - shift];
      if (row !== undefined) {
        row[x] = line.charAt(x);
      }
    }
  }
  return [
    ...above,
    ...rows.map((row) => row.join("").trimEnd()),
    ...below,
  ].join("\n");
};

/**
 * Plays a short drop and bounce animation of the banner on standard error, and
 * leaves the static banner and the cursor on the line below it
 *
 * Like the static banner it prints nothing when standard error is not a
 * terminal, and it prints the static banner when `TERM` is `dumb`, since that
 * terminal can't move the cursor. The animation draws in place over the
 * banner's lines, and the cursor is shown again when it ends, fails or is
 * interrupted
 *
 * @returns An effect that resolves once the animation has finished
 */
const printAnimatedBanner: Effect.Effect<void> = Effect.suspend(() => {
  if (!process.stderr.isTTY) {
    return Effect.void;
  }
  return Effect.gen(function* () {
    const term = yield* Config.String("TERM").pipe(Config.option, Effect.orDie);
    if (Option.contains(term, "dumb")) {
      return yield* printBanner(false);
    }

    const jitters = yield* Effect.all(Array.replicate(Random.next, width));
    // The last frame is the static banner itself, so the animation's constants
    // can't leave it differing from it
    const drawn = (frame: number) =>
      frame === totalFrames ? banner : frameAt(frame / totalFrames, jitters);
    const bannerRows = banner.split("\n").length;
    yield* Effect.acquireUseRelease(
      Console.error(hideCursor + frameAt(0, jitters)),
      () =>
        Effect.forEach(Array.range(1, totalFrames), (frame) =>
          Effect.sleep(frameInterval).pipe(
            Effect.andThen(
              Console.error(moveUp(bannerRows) + clearBelow + drawn(frame)),
            ),
          ),
        ),
      // The cursor sits on the line below the banner, so the newline that
      // `Console.error` adds would leave a blank line: moving up first cancels
      // it out
      () => Console.error(moveUp(1) + showCursor),
    );
  });
});

export default printAnimatedBanner;
