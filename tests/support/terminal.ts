import { ConfigProvider, Effect } from "effect";

/**
 * Runs the effect with `process.stderr.isTTY` set to the given value, and
 * restores the original value afterwards
 */
const withTTY = <A, E, R>(isTTY: boolean, effect: Effect.Effect<A, E, R>) =>
  Effect.acquireUseRelease(
    Effect.sync(() => {
      const original = process.stderr.isTTY;
      process.stderr.isTTY = isTTY;
      return original;
    }),
    () => effect,
    (original) =>
      Effect.sync(() => {
        process.stderr.isTTY = original;
      }),
  );

/**
 * Runs the effect with the `TERM` environment variable set to the given value
 *
 * The default config provider reads the process environment once, so the value
 * is provided through a config provider that is scoped to the effect, which
 * leaves the real environment untouched for other tests
 */
const withTerm = <A, E, R>(term: string, effect: Effect.Effect<A, E, R>) =>
  Effect.provideService(
    effect,
    ConfigProvider.ConfigProvider,
    ConfigProvider.fromEnv({ env: { ...process.env, TERM: term } }),
  );

export { withTerm, withTTY };
