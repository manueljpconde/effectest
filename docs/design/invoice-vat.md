# Design: invoice VAT calculation

Work item: wi-01M9TAR90MDCSAA7PBZF12TSCS (design phase).

This document specifies the domain functions that compute line VAT and the invoice VAT total, how the existing API
exposes them without computing VAT itself, where the code lives within the package boundaries, and the test that pins
the owner's acceptance example. It is the design that the build phase implements. It adds no requirement of its own:
the business rule is the project's VAT rounding rule, restated in section 2, and the acceptance example in section 5 is
the owner's example from the request.

Each statement is marked as one of:

- **Decision**: a technical choice this design makes, within the freedom the discovery phase left open.
- **Rule**: the project's rule, decided by the owner (VAT rounding; project rules on money and VAT).
- **Request**: stated by the request.
- **Verified**: observed in the repository at the base commit of this item.

The discovery document `docs/discovery/invoice-vat.md` records the inputs, outputs, rounding rule and acceptance
example; this design does not repeat its tables and adopts its assumptions A2 to A7. The open questions the design
phase must answer are resolved in sections 4 and 7, each with a **Decision**.

## 1. Purpose

The domain must expose two functions:

- **lineVat**: given one invoice line (quantity, unit price, VAT rate), return that line's VAT amount in integer cents.
- **invoiceVatTotal**: given the invoice's lines, return the invoice's VAT total in integer cents.

Both are pure functions over integer cents that live in the domain package. The existing API exposes them over HTTP and
never performs money arithmetic or rounding of its own.

## 2. The business rule

- **Rule**: VAT is computed per invoice line on integer cents and rounded half-up to a whole cent. Half-up means a
  fractional part of exactly half a cent rounds up (0.5 cent to 1 cent, 2.5 cents to 3 cents); any other fraction
  rounds to the nearest cent (2.3 cents to 2 cents, 2.6 cents to 3 cents).
- **Rule**: the invoice VAT total is the sum of the line VATs, each already rounded to a whole cent. It is never the
  VAT of the invoice total (the sum of the net amounts) rounded once.
- **Rule**: money amounts are integer cents in the domain and are never floating point.

## 3. Domain functions

Both functions are added to the existing `packages/domain/src/Money.ts` module, alongside `addVat`,
`applyDiscount` and `splitInstalments`, and follow that module's conventions: they are written with
`Effect.fnUntraced`, return an `Effect`, and raise the module's existing tagged errors on invalid input. Nothing here
is Promise-based and nothing is run inside the module.

### 3.1 The line input

- **Decision**: an invoice line is the record

  ```ts
  { quantity: number; unitPriceCents: Money; vatRatePercent: number }
  ```

  where `quantity` is a positive whole number (assumption A3), `unitPriceCents` is a `Money` amount in integer cents,
  and `vatRatePercent` is a percentage such as `23` for 23% (assumption A4). A quantity of `1` and a unit price of
  `0.10` are therefore `1` and `10` cents.

### 3.2 lineVat

- **Decision**: the signature is

  ```ts
  export const lineVat = Effect.fnUntraced(function* (
    line: { quantity: number; unitPriceCents: Money; vatRatePercent: number },
  ): Effect.fn.Return<Money, InvalidQuantity | InvalidVatRate | InvalidMoney> { /* ... */ })
  ```

  It returns only the VAT amount, never the gross amount. A caller that wanted the VAT from the existing `addVat`
  would have to subtract the net from its result, which is exactly the derivation the rule forbids; `lineVat` returns
  the VAT directly so no caller ever subtracts.

- **Decision**: the net amount of the line is `quantity * unitPriceCents`, an exact integer number of cents. The VAT is
  computed on that net amount in a single rounding step (assumption A2: the line VAT is not the rounded VAT of one
  unit multiplied by the quantity).

### 3.3 The VAT rate representation

- **Decision**: the rate parameter is a finite non-negative percentage with at most two decimal places, the same form
  the existing `addVat` accepts. It is validated the same way: the rate is multiplied by 100 and must land on a whole
  number of hundredths of a percent within a tolerance that only absorbs the floating-point error of a two-decimal
  rate such as `7.7 * 100`; a rate with more precision is rejected with `InvalidVatRate`. The rate is a percentage
  scale, not a money amount, so its decimal form never violates the "money is integer cents" rule; the money amounts
  (unit price, net amount, VAT) are all integers.

### 3.4 The rounding arithmetic

- **Decision**: the line VAT is the exact fraction `net * hundredths / 10000`, where `hundredths` is the validated
  whole number of hundredths of a percent (`23` percent becomes `2300`), rounded half-up to a whole cent. The
  computation is done entirely on integers, exactly as `addVat` already does, so a tie is rounded exactly and no
  intermediate VAT value is ever stored or returned as a floating-point number:

  ```
  numerator = 2 * net * hundredths + FULL_RATE      // FULL_RATE = 10000
  divisor   = 2 * FULL_RATE
  lineVat   = (numerator - (numerator % divisor)) / divisor
  ```

  For the owner's example (`net = 10`, `hundredths = 2300`): `numerator = 2 * 10 * 2300 + 10000 = 56000`,
  `divisor = 20000`, and `lineVat = (56000 - 16000) / 20000 = 2` cents. (Rounding the total instead — `net = 30`, so
  `numerator = 2 * 30 * 2300 + 10000 = 148000` — gives `(148000 - (148000 % 20000)) / 20000 = 7` cents; see
  section 5.)

- **Decision**: a result that leaves the safe integer range fails with `InvalidMoney`, mirroring `addVat`.

### 3.5 invoiceVatTotal

- **Decision**: the signature is

  ```ts
  export const invoiceVatTotal = Effect.fnUntraced(function* (
    lines: ReadonlyArray<{ quantity: number; unitPriceCents: Money; vatRatePercent: number }>,
  ): Effect.fn.Return<Money, InvalidQuantity | InvalidVatRate | InvalidMoney> { /* ... */ })
  ```

  It maps each line to its `lineVat` and returns their sum. It performs no further rounding: each line VAT is already
  rounded to a whole cent, and the total is the plain sum of those rounded amounts. It never computes the VAT of the
  sum of the net amounts. An invoice with no lines has a total of `0` cents (assumption A5).

## 4. How the existing API exposes them

- **Verified**: the existing API (`packages/api`) serves one endpoint, `GET /health`, through `HttpRouter` in
  `packages/api/src/Server.ts`, with a request handler built with `Effect.fn` and a Postgres-backed service in
  `packages/api/src/Database.ts`. It has no invoice route and no application tables.

- **Decision** (answers discovery Q1): the API gains a single new endpoint, `POST /invoices/vat`, in
  `packages/api/src/`. The request body is decoded with a `Schema` into the line records of section 3.1, and the
  response is encoded with a `Schema` from the domain's returned values. Lines travel in the request body, not from
  stored invoices, because there are no application tables.

- **Decision** (request and response shape):

  ```
  POST /invoices/vat
  body:     { "lines": [ { "quantity": 1, "unitPriceCents": 10, "vatRatePercent": 23 }, ... ] }
  200 body: { "lines": [ { "vatCents": 2 }, ... ], "vatTotalCents": 6 }
  ```

  The handler is an `Effect.gen` that decodes the body, computes each line VAT with the domain's `lineVat` and the
  total with the domain's `invoiceVatTotal`, and encodes the response. The error mapping reuses the domain's tagged
  errors: an invalid quantity, price or rate decodes or fails as a `400`, per the request's own error model (discovery
  Q5).

- **Decision**: the handler performs no arithmetic. It calls `lineVat` for each line and `invoiceVatTotal` once, and
  reports exactly what they return. It never derives a VAT value by subtracting net from gross or total from net, and
  it does no rounding of its own. The only code that computes, sums or rounds VAT is the domain module.

## 5. The acceptance test

- **Decision**: the build phase adds the test to `packages/domain/src/Money.test.ts`, using `@effect/vitest` as that
  file already does. It asserts, in `it.effect` blocks:

  1. **Line VAT**: `lineVat` of one line `{ quantity: 1, unitPriceCents: 10, vatRatePercent: 23 }` is `2` cents.
  2. **Invoice VAT total (the rule)**: `invoiceVatTotal` of three such lines is `6` cents, and each returned line VAT
     is `2` cents.
  3. **The two methods differ**: the owner's example is asserted against the wrong method, so an implementation that
     rounded the total would fail. The test states that the sum of the net amounts is `30` cents, and that the VAT of
     that total on the wrong method — the same integer half-up scheme of section 3.4 applied to the net total,
     `numerator = 2 * 30 * 2300 + 10000 = 148000`, so `(numerator - numerator % 20000) / 20000 = 7` — is `7` cents,
     which is not `6`; the expected invoice VAT total is therefore `6`, not `7`.
  4. **The API never subtracts**: a test at the API boundary (in `packages/api`, using the same in-memory HTTP
     technique as the existing `Health.test.ts`) posts the three lines and asserts the response carries
     `vatTotalCents: 6` and three `vatCents` of `2`, verifying the API reports the domain's values verbatim.

The owner's example: three lines of quantity 1, unit price 0.10 (10 cents), VAT rate 23%.

| Method | Computation | Result |
|---|---|---|
| Per-line rounding (the rule) | each line: 2.3 cents rounds half-up to 2 cents; total = 2 + 2 + 2 | **6 cents** |
| Total rounding (not the rule) | net total 30 cents; 30 x 23 / 100 = 6.9 cents, rounds half-up to 7 cents | 7 cents |

The two methods differ by one cent. The accepted invoice VAT total is **6 cents**; an implementation that returns
7 cents fails the example.

## 6. Package placement

- **Decision**: all money arithmetic and rounding lives in `packages/domain` (`packages/domain/src/Money.ts`), the
  package that already owns `Money`, `addVat`, `applyDiscount` and `splitInstalments`. Nothing outside it computes,
  sums or rounds VAT.

- **Decision** (against the team's boundaries, in dependency order `domain`, `api`, `server`, `client-core`, `web`):
  - `domain` (verified, exists as `packages/domain`): the `lineVat` and `invoiceVatTotal` functions and their tagged
    errors. It imports nothing from the other packages.
  - `api` (verified, exists as `packages/api`): the HTTP contract for `POST /invoices/vat` — the request and response
    `Schema`s, the route registration and the handler that calls the domain functions. It imports `domain` only.
  - `server` (verified, the wiring the existing `packages/api` already performs): the `HttpRouter`/`NodeHttpServer`
    layer that serves the `api` contract and provides the Postgres layer. It imports `api` and `domain`; it holds no
    VAT logic.
  - `client-core` and `web` (not yet present in the repository): consume the API's response for display only. Neither
    computes, sums nor rounds VAT, so the rule cannot leak into the client. No file for these packages changes in
    this design phase.

- **Decision**: only files under `docs/` change in this design phase. The functions, the endpoint and the test are
  specified here and implemented by the build phase.

## 7. Decisions that close discovery questions

- **Q1 (shape of the exposure)** — resolved in section 4: one `POST /invoices/vat` endpoint, lines in the body, both
  the per-line VAT and the total returned together.
- **Q5 (invalid input)** — resolved in section 4: the API maps the domain's tagged errors to `400`; the domain
  reuses `InvalidVatRate`, `InvalidMoney` and adds an `InvalidQuantity` error for a non-positive or non-whole
  quantity.
- **Q6 (other totals)** — the endpoint returns only VAT amounts. If a later request wants the net and gross totals,
  those still come from the domain and the VAT value still comes from `lineVat`/`invoiceVatTotal`, never by
  subtraction.
- **Q7 (rate per line)** — each line carries its own rate, so lines of different rates on one invoice are supported by
  the line record; the total is still the sum of each line's rounded VAT.
- **Q2, Q3, Q4** (credit notes, fractional quantity, permitted rates) — the design keeps the discovery assumptions
  (no negative lines, whole quantities, any rate with at most two decimals). They are not changed here.

## 8. Traceability

| Plan criterion | Section |
|---|---|
| A domain function returns each line's VAT in integer cents, given quantity, unit price and VAT rate | 3.1, 3.2 |
| A domain function returns the invoice VAT total as the sum of the line VATs, never the VAT of the invoice total | 3.5 |
| Line VAT computed on integer cents, rounded half-up to a whole cent, with the VAT rate represented so no money amount is floating point | 3.3, 3.4 |
| The existing API exposes each line's VAT and the invoice VAT total from the domain function, never total minus net | 4 |
| All money arithmetic and rounding in the domain package, respecting the package boundaries | 6 |
| A test where rounding each line and rounding the total differ: three lines of quantity 1 at 0.10 with 23% VAT | 5 |
| Only files under `docs/` change | 6 |
