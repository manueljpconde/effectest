import { assert, describe, it } from "@effect/vitest";
import { Effect, Schema } from "effect";
import { addVat, applyDiscount, parseMoney, splitInstalments } from "./Money.ts";

const money = (cents: number) => parseMoney(cents);
const total = (parts: ReadonlyArray<number>) => parts.reduce((sum, part) => sum + part, 0);
/** The `input` an error carries, or `undefined` when it has none. */
const inputOf = (error: object) => ("input" in error ? error.input : undefined);

describe("Money schema", () => {
  it.effect.each([0, 1, 99, 1999, Number.MAX_SAFE_INTEGER])("accepts %d cents", (cents) =>
    Effect.gen(function* () {
      const amount = yield* parseMoney(cents);
      assert.strictEqual(amount, cents);
    }),
  );

  it.effect.each([-1, -100, Number.MIN_SAFE_INTEGER])("rejects the negative amount %d", (cents) =>
    Effect.gen(function* () {
      const error = yield* parseMoney(cents).pipe(Effect.flip);
      assert.strictEqual(error._tag, "InvalidMoney");
    }),
  );

  it.effect.each([
    0.5,
    1.5,
    19.99,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.MAX_SAFE_INTEGER + 1,
  ])("rejects the non-integer amount %d", (cents) =>
    Effect.gen(function* () {
      const error = yield* parseMoney(cents).pipe(Effect.flip);
      assert.strictEqual(error._tag, "InvalidMoney");
    }),
  );

  it.effect.each([["10"], [null], [undefined], [{ cents: 10 }]])(
    "rejects the non-number input %j",
    (input) =>
      Effect.gen(function* () {
        const error = yield* parseMoney(input).pipe(Effect.flip);
        assert.strictEqual(error._tag, "InvalidMoney");
      }),
  );
});

describe("addVat", () => {
  it.effect.each([
    { cents: 1000, rate: 20, expected: 1200 },
    { cents: 1999, rate: 20, expected: 2399 },
    { cents: 1000, rate: 0, expected: 1000 },
    { cents: 1000, rate: 100, expected: 2000 },
    { cents: 1000, rate: 7.7, expected: 1077 },
    { cents: 1000, rate: 5.5, expected: 1055 },
  ])("adds $rate% to $cents cents: $expected", ({ cents, rate, expected }) =>
    Effect.gen(function* () {
      const gross = yield* addVat(yield* money(cents), rate);
      assert.strictEqual(gross, expected);
    }),
  );

  it.effect.each([
    { cents: 5, rate: 10, expected: 6 },
    { cents: 15, rate: 10, expected: 17 },
    { cents: 1, rate: 50, expected: 2 },
    { cents: 4, rate: 12.5, expected: 5 },
    { cents: 100, rate: 5.5, expected: 106 },
    { cents: 99, rate: 20, expected: 119 },
  ])("rounds the VAT of $cents cents at $rate% half-up: $expected", ({ cents, rate, expected }) =>
    Effect.gen(function* () {
      const gross = yield* addVat(yield* money(cents), rate);
      assert.strictEqual(gross, expected);
    }),
  );

  it.effect.each([
    { cents: 2, rate: 20, expected: 2 },
    { cents: 4, rate: 10, expected: 4 },
    { cents: 49, rate: 1, expected: 49 },
  ])("rounds a VAT below half a cent down: $cents cents at $rate%", ({ cents, rate, expected }) =>
    Effect.gen(function* () {
      const gross = yield* addVat(yield* money(cents), rate);
      assert.strictEqual(gross, expected);
    }),
  );

  it.effect("keeps a zero amount at zero", () =>
    Effect.gen(function* () {
      const gross = yield* addVat(yield* money(0), 20);
      assert.strictEqual(gross, 0);
    }),
  );

  it.effect("handles an amount of one cent", () =>
    Effect.gen(function* () {
      assert.strictEqual(yield* addVat(yield* money(1), 20), 1);
      assert.strictEqual(yield* addVat(yield* money(1), 50), 2);
      assert.strictEqual(yield* addVat(yield* money(1), 100), 2);
    }),
  );

  it.effect.each([-1, -0.01, Number.NaN, Number.POSITIVE_INFINITY, 5.555])(
    "rejects the rate %d with a typed error",
    (rate) =>
      Effect.gen(function* () {
        const error = yield* addVat(yield* money(1000), rate).pipe(Effect.flip);
        assert.strictEqual(error._tag, "InvalidVatRate");
      }),
  );

  it.effect("fails with a typed error when the result leaves the safe integer range", () =>
    Effect.gen(function* () {
      const error = yield* addVat(yield* money(Number.MAX_SAFE_INTEGER), 20).pipe(Effect.flip);
      assert.strictEqual(error._tag, "InvalidMoney");
    }),
  );
});

describe("applyDiscount", () => {
  it.effect.each([
    { cents: 1000, rate: 0, expected: 1000 },
    { cents: 1, rate: 0, expected: 1 },
    { cents: 0, rate: 0, expected: 0 },
    { cents: 1000, rate: 100, expected: 0 },
    { cents: 1, rate: 100, expected: 0 },
    { cents: 0, rate: 100, expected: 0 },
  ])("applies $rate% to $cents cents: $expected", ({ cents, rate, expected }) =>
    Effect.gen(function* () {
      const net = yield* applyDiscount(yield* money(cents), rate);
      assert.strictEqual(net, expected);
    }),
  );

  it.effect.each([
    { cents: 5, rate: 10, expected: 4 },
    { cents: 15, rate: 10, expected: 13 },
    { cents: 1, rate: 50, expected: 0 },
    { cents: 4, rate: 12.5, expected: 3 },
    { cents: 25, rate: 50, expected: 12 },
  ])(
    "rounds the discount of $cents cents at $rate% up on a tie: $expected",
    ({ cents, rate, expected }) =>
      Effect.gen(function* () {
        const net = yield* applyDiscount(yield* money(cents), rate);
        assert.strictEqual(net, expected);
      }),
  );

  it.effect.each([
    { cents: 1000, rate: 10, expected: 900 },
    { cents: 1000, rate: 12.5, expected: 875 },
    { cents: 1000, rate: 33.33, expected: 667 },
    { cents: 1999, rate: 7.7, expected: 1845 },
    { cents: 10_000, rate: 0.01, expected: 9999 },
  ])(
    "applies the two-decimal rate $rate% to $cents cents: $expected",
    ({ cents, rate, expected }) =>
      Effect.gen(function* () {
        const net = yield* applyDiscount(yield* money(cents), rate);
        assert.strictEqual(net, expected);
      }),
  );

  it.effect.each([5.555, 12.345, 0.001, 33.333])(
    "refuses the rate %d with three decimals",
    (rate) =>
      Effect.gen(function* () {
        const error = yield* applyDiscount(yield* money(1000), rate).pipe(Effect.flip);
        assert.strictEqual(error._tag, "InvalidDiscountRate");
        assert.strictEqual(inputOf(error), String(rate));
        assert.isTrue(error.message.length > 0);
      }),
  );

  it.effect.each([-1, -0.01, -100])("refuses the negative rate %d", (rate) =>
    Effect.gen(function* () {
      const error = yield* applyDiscount(yield* money(1000), rate).pipe(Effect.flip);
      assert.strictEqual(error._tag, "InvalidDiscountRate");
      assert.strictEqual(inputOf(error), String(rate));
      assert.isTrue(error.message.length > 0);
    }),
  );

  it.effect.each([100.01, 101, 1000])("refuses the rate %d above 100", (rate) =>
    Effect.gen(function* () {
      const error = yield* applyDiscount(yield* money(1000), rate).pipe(Effect.flip);
      assert.strictEqual(error._tag, "InvalidDiscountRate");
      assert.strictEqual(inputOf(error), String(rate));
      assert.isTrue(error.message.length > 0);
    }),
  );

  it.effect.each([Number.NaN, Number.POSITIVE_INFINITY])("refuses the non-finite rate %d", (rate) =>
    Effect.gen(function* () {
      const error = yield* applyDiscount(yield* money(1000), rate).pipe(Effect.flip);
      assert.strictEqual(error._tag, "InvalidDiscountRate");
    }),
  );

  it.effect("fails with a typed error when the intermediate leaves the safe integer range", () =>
    Effect.gen(function* () {
      const error = yield* applyDiscount(yield* money(Number.MAX_SAFE_INTEGER), 20).pipe(
        Effect.flip,
      );
      assert.strictEqual(error._tag, "InvalidMoney");
    }),
  );
});

describe("splitInstalments", () => {
  it.effect.each([
    { cents: 100, parts: 4, expected: [25, 25, 25, 25] },
    { cents: 10, parts: 3, expected: [4, 3, 3] },
    { cents: 1000, parts: 3, expected: [334, 333, 333] },
    { cents: 7, parts: 2, expected: [4, 3] },
    { cents: 5, parts: 1, expected: [5] },
  ])("splits $cents cents into $parts parts", ({ cents, parts, expected }) =>
    Effect.gen(function* () {
      const instalments = yield* splitInstalments(yield* money(cents), parts);
      assert.deepStrictEqual([...instalments], expected);
      assert.strictEqual(total(instalments), cents);
    }),
  );

  it.effect("puts the whole remainder on the first instalment", () =>
    Effect.gen(function* () {
      const [first, ...rest] = yield* splitInstalments(yield* money(1009), 5);
      assert.strictEqual(first, 205);
      assert.deepStrictEqual(rest, [201, 201, 201, 201]);
    }),
  );

  it.effect("splits a zero amount into zero instalments", () =>
    Effect.gen(function* () {
      const instalments = yield* splitInstalments(yield* money(0), 3);
      assert.deepStrictEqual([...instalments], [0, 0, 0]);
    }),
  );

  it.effect("splits one cent into one instalment", () =>
    Effect.gen(function* () {
      const instalments = yield* splitInstalments(yield* money(1), 1);
      assert.deepStrictEqual([...instalments], [1]);
    }),
  );

  it.effect("gives one cent to the first of several instalments", () =>
    Effect.gen(function* () {
      const instalments = yield* splitInstalments(yield* money(1), 3);
      assert.deepStrictEqual([...instalments], [1, 0, 0]);
    }),
  );

  it.effect("gives the later instalments nothing when there are more parts than cents", () =>
    Effect.gen(function* () {
      const instalments = yield* splitInstalments(yield* money(3), 5);
      assert.deepStrictEqual([...instalments], [3, 0, 0, 0, 0]);
      assert.strictEqual(total(instalments), 3);
    }),
  );

  it.effect.each([0, -1, 2.5, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects %d instalments with a typed error",
    (parts) =>
      Effect.gen(function* () {
        const error = yield* splitInstalments(yield* money(100), parts).pipe(Effect.flip);
        assert.strictEqual(error._tag, "InvalidInstalmentCount");
      }),
  );

  const Cents = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 1_000_000_000 }));
  const Parts = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 50 }));

  it.effect.prop(
    "always sums to the total with the remainder on the first instalment",
    [Cents, Parts],
    ([cents, parts]) =>
      Effect.gen(function* () {
        const instalments = yield* splitInstalments(yield* money(cents), parts);
        const [first = 0, ...rest] = instalments;
        const base = Math.floor(cents / parts);
        assert.strictEqual(instalments.length, parts);
        assert.strictEqual(total(instalments), cents);
        assert.strictEqual(first, base + (cents % parts));
        assert.isTrue(rest.every((part) => part === base));
      }),
  );
});

describe("API shape", () => {
  it.effect("returns Effects, never Promises", () =>
    Effect.gen(function* () {
      const amount = yield* money(100);
      const results: ReadonlyArray<unknown> = [
        parseMoney(100),
        addVat(amount, 20),
        applyDiscount(amount, 20),
        splitInstalments(amount, 3),
      ];
      assert.isTrue(results.every((result) => !(result instanceof Promise)));
      assert.isTrue(results.every((result) => Effect.isEffect(result)));
    }),
  );
});
