/**
 * Money held in integer cents, with VAT and instalment arithmetic.
 *
 * Every operation is an `Effect` whose failures are tagged errors; nothing here
 * is Promise-based.
 */
import { Effect, Schema } from "effect";

/**
 * An amount of money in whole cents. Only non-negative safe integers are valid,
 * so negative and fractional amounts are rejected when a value is decoded.
 */
export const Money = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)).pipe(Schema.brand("Money"));
export type Money = typeof Money.Type;

/** The amount is not a non-negative integer number of cents, or a result left the safe range. */
export class InvalidMoney extends Schema.TaggedError<InvalidMoney>()("InvalidMoney", {
  message: Schema.String,
}) {}

/** The VAT rate is not a non-negative percentage with at most two decimals. */
export class InvalidVatRate extends Schema.TaggedError<InvalidVatRate>()("InvalidVatRate", {
  input: Schema.String,
  message: Schema.String,
}) {}

/** The discount rate is not a percentage from 0 to 100 with at most two decimals. */
export class InvalidDiscountRate extends Schema.TaggedError<InvalidDiscountRate>()(
  "InvalidDiscountRate",
  {
    input: Schema.String,
    message: Schema.String,
  },
) {}

/** The number of instalments is not a positive integer. */
export class InvalidInstalmentCount extends Schema.TaggedError<InvalidInstalmentCount>()(
  "InvalidInstalmentCount",
  {
    input: Schema.String,
    message: Schema.String,
  },
) {}

const decodeMoney = Schema.decodeUnknownEffect(Money);

/** Validate an untrusted value as an amount of money in integer cents. */
export const parseMoney = (input: unknown): Effect.Effect<Money, InvalidMoney> =>
  decodeMoney(input).pipe(Effect.mapError((error) => new InvalidMoney({ message: error.message })));

const RatePercent = Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0));
const decodeRatePercent = Schema.decodeUnknownEffect(RatePercent);

const DiscountPercent = Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 100 }));
const decodeDiscountPercent = Schema.decodeUnknownEffect(DiscountPercent);

const InstalmentCount = Schema.Int.check(Schema.isGreaterThanOrEqualTo(1));
const decodeInstalmentCount = Schema.decodeUnknownEffect(InstalmentCount);

/** Hundredths of a percent in one percent: the finest rate `addVat` accepts. */
const HUNDREDTHS_PER_PERCENT = 100;
/** 100% in hundredths of a percent. */
const FULL_RATE = 10_000;
/** Tolerance for the floating-point error of a rate such as 7.7 times 100. */
const RATE_EPSILON = 1e-6;

/**
 * Add VAT to an amount. The VAT is `amount * ratePercent / 100`, rounded half-up
 * to the nearest cent, and the result is the amount plus that VAT.
 *
 * `ratePercent` is a non-negative percentage with at most two decimals (for
 * example `20`, `5.5` or `7.7`). The calculation is done on integers, so ties
 * are rounded exactly.
 */
export const addVat = Effect.fnUntraced(function* (
  amount: Money,
  ratePercent: number,
): Effect.fn.Return<Money, InvalidVatRate | InvalidMoney> {
  const rate = yield* decodeRatePercent(ratePercent).pipe(
    Effect.mapError(
      (error) => new InvalidVatRate({ input: String(ratePercent), message: error.message }),
    ),
  );
  const hundredths = Math.round(rate * HUNDREDTHS_PER_PERCENT);
  if (Math.abs(rate * HUNDREDTHS_PER_PERCENT - hundredths) > RATE_EPSILON) {
    return yield* new InvalidVatRate({
      input: String(ratePercent),
      message: "The VAT rate must have at most two decimals",
    });
  }
  // vat = amount * hundredths / FULL_RATE, rounded half-up:
  // floor((2 * amount * hundredths + FULL_RATE) / (2 * FULL_RATE)).
  const numerator = 2 * amount * hundredths + FULL_RATE;
  if (!Number.isSafeInteger(numerator)) {
    return yield* new InvalidMoney({ message: "The VAT result exceeds the safe integer range" });
  }
  const divisor = 2 * FULL_RATE;
  const vat = (numerator - (numerator % divisor)) / divisor;
  return yield* parseMoney(amount + vat);
});

/**
 * Apply a percentage discount to an amount. The discount is
 * `amount * discountPercent / 100`, rounded half-up to the nearest cent, and the
 * result is the amount minus that discount.
 *
 * `discountPercent` is a percentage from 0 to 100 inclusive with at most two
 * decimals (for example `10`, `12.5` or `33.33`). The calculation is done on
 * integers, so ties are rounded exactly.
 */
export const applyDiscount = Effect.fnUntraced(function* (
  amount: Money,
  discountPercent: number,
): Effect.fn.Return<Money, InvalidDiscountRate | InvalidMoney> {
  const rate = yield* decodeDiscountPercent(discountPercent).pipe(
    Effect.mapError(
      (error) =>
        new InvalidDiscountRate({ input: String(discountPercent), message: error.message }),
    ),
  );
  const hundredths = Math.round(rate * HUNDREDTHS_PER_PERCENT);
  if (Math.abs(rate * HUNDREDTHS_PER_PERCENT - hundredths) > RATE_EPSILON) {
    return yield* new InvalidDiscountRate({
      input: String(discountPercent),
      message: "The discount rate must have at most two decimals",
    });
  }
  // discount = amount * hundredths / FULL_RATE, rounded half-up:
  // floor((2 * amount * hundredths + FULL_RATE) / (2 * FULL_RATE)).
  const numerator = 2 * amount * hundredths + FULL_RATE;
  if (!Number.isSafeInteger(numerator)) {
    return yield* new InvalidMoney({ message: "The discount exceeds the safe integer range" });
  }
  const divisor = 2 * FULL_RATE;
  const discount = (numerator - (numerator % divisor)) / divisor;
  return yield* parseMoney(amount - discount);
});

/**
 * Split an amount into `parts` instalments that sum exactly to the amount.
 *
 * Every instalment is `floor(amount / parts)` cents and the whole remainder is
 * added to the first one. With more parts than cents the later instalments are
 * zero.
 */
export const splitInstalments = Effect.fnUntraced(function* (
  amount: Money,
  parts: number,
): Effect.fn.Return<ReadonlyArray<Money>, InvalidInstalmentCount | InvalidMoney> {
  const count = yield* decodeInstalmentCount(parts).pipe(
    Effect.mapError(
      (error) => new InvalidInstalmentCount({ input: String(parts), message: error.message }),
    ),
  );
  const remainder = amount % count;
  const base = (amount - remainder) / count;
  const instalments = Array.from({ length: count }, (_, index) =>
    index === 0 ? base + remainder : base,
  );
  return yield* Effect.forEach(instalments, parseMoney);
});
