# Discovery: invoice VAT calculation

Work item: wi-01M9T9QQWR78GYMSZP58DCQK3T (discovery phase).

This document records what the request "invoice VAT calculation" asks for and the business rule it must follow. It is
written before any code. It adds no requirement of its own: sections 2 to 5 restate the request and the project's
VAT rounding rule. Anything the request does not settle is listed in section 7 as an assumption or an open question,
never decided here.

Each point is marked as one of:

- **Request**: stated by the request.
- **Rule**: the project's rule, decided by the owner (VAT rounding, decision of 2026-12-14; project rules on money
  and VAT).
- **Verified**: observed in the repository at the base commit of this item.
- **Assumption**: a reading adopted so the work can proceed; the owner can overturn it.
- **Open question**: not settled by the request, the rule or the repository.

## 1. Purpose and scope

- **Request**: an invoice has lines. For each line the system computes the VAT, and for the invoice it computes the
  invoice VAT total.
- **Request**: the calculation is done in the domain and is exposed through the existing API.
- **Assumption** (A1): the users are independent real estate agents in Portugal, whose invoices carry IVA
  (VAT). The agent's commission is invoiced excluding IVA, so the VAT is an amount added on top of the net amount and
  also feeds the agent's IVA reserve.
- Out of scope of this document and of the request as stated: discounts, instalments, reserves for IRS and
  Segurança Social, invoice storage, and the choice of the applicable VAT rate for a given sale.

## 2. Inputs and outputs

### 2.1 Inputs, per invoice line

| Input | Meaning | Form |
|---|---|---|
| Quantity | How many units the line bills | A number of units (see A3) |
| Unit price | The price of one unit, excluding VAT | Integer cents |
| VAT rate | The rate that applies to the line | A percentage, for example `23` for 23% (see A4) |

- **Request**: each line is described by a quantity, a unit price and a VAT rate.
- **Rule**: the unit price is an amount of money, so it is held in integer cents (section 3). A unit price shown to a
  person as `0.10` (euro) is `10` cents inside the domain.
- The net amount of a line is `quantity x unit price`, in integer cents (assumption A2).

### 2.2 Outputs

| Output | Meaning | Form |
|---|---|---|
| Line VAT | The VAT of one line | Integer cents, one per invoice line |
| Invoice VAT total | The VAT of the whole invoice | Integer cents, the sum of the line VATs |

- **Request**: the outputs are each line's VAT and the invoice's VAT total.
- Both outputs are VAT amounts, not gross amounts: a line VAT is not the line net plus VAT, and the invoice VAT total
  is not the invoice total.

## 3. Money

- **Rule**: money amounts are integer cents in the domain. They are never floating point.
- This applies to every amount of the calculation: the unit price, the net amount of a line, each line VAT and the
  invoice VAT total.
- The only fractional quantity in the calculation is the unrounded VAT of a line (for example 2.3 cents, section 6).
  It exists only as an exact fraction of integers during the computation and is rounded to a whole cent before it is
  returned (section 4). It is never stored or returned as a floating-point number.
- **Verified**: `packages/domain/src/Money.ts` already holds `Money` as a non-negative integer number of cents and
  rounds VAT on integers.

## 4. Rounding rule

- **Rule**: VAT is computed per invoice line, on integer cents, and rounded half-up to a whole cent.
  Half-up means that a fractional part of exactly half a cent rounds up to the next cent (for example 0.5 cent
  becomes 1 cent, 2.5 cents becomes 3 cents), and any other fraction rounds to the nearest cent (2.3 cents becomes
  2 cents, 2.6 cents becomes 3 cents).
- **Rule**: the invoice VAT total is the sum of the line VATs, each already rounded. It is never the VAT of the
  invoice total (the sum of the net amounts) rounded once.
- Line VAT, in words: round half-up to a whole cent of `quantity x unit price x VAT rate / 100`.
- Invoice VAT total, in words: the sum over all lines of the line VAT.
- An invoice with no lines has an invoice VAT total of 0 (assumption A5).

## 5. Where the VAT is computed and how it is exposed

- **Rule and request**: the VAT is computed in the domain by a domain function that returns the VAT amount.
- **Rule**: the function returns the VAT amount itself. Its result is used as returned.
- **Request**: the VAT is exposed through the existing API (`packages/api`).
- **Rule**: the API never computes the VAT as the total minus the net. It never derives VAT by subtraction, and it
  does not do any rounding or VAT arithmetic of its own: it calls the domain function and reports what it returns.
- **Verified**: the domain already has `addVat` in `packages/domain/src/Money.ts`. It rounds half-up on integers, as
  required, but its result is the amount plus the VAT, not the VAT amount. A caller that wanted the VAT from `addVat`
  would have to subtract the net from the result, which is the derivation the rule forbids. The requirement is
  therefore a domain function that returns the VAT amount directly (how it is shaped is for the design phase).
- **Verified**: the existing API in `packages/api` currently serves only `GET /health`. It has no invoice or VAT
  route, so "exposed through the existing API" means adding VAT exposure to that API, not creating a second one
  (see question Q1).

## 6. Acceptance example

Three invoice lines, each with quantity 1, unit price 0.10 (10 cents) and VAT rate 23%.

| Line | Quantity | Unit price | VAT rate | Net | Exact VAT | Line VAT (rounded half-up) |
|---|---|---|---|---|---|---|
| 1 | 1 | 10 cents | 23% | 10 cents | 2.3 cents | 2 cents |
| 2 | 1 | 10 cents | 23% | 10 cents | 2.3 cents | 2 cents |
| 3 | 1 | 10 cents | 23% | 10 cents | 2.3 cents | 2 cents |

- **Per-line rounding (the rule)**: each line VAT is 2 cents, so the invoice VAT total is 2 + 2 + 2 = **6 cents**.
- **Total rounding (not the rule)**: the net total is 30 cents, its VAT is 30 x 23 / 100 = 6.9 cents, rounded to
  **7 cents**.
- The two methods differ by one cent. The accepted result is **6 cents**, and an implementation that returns 7 cents
  fails the example.
- The example shows both outputs: each line VAT is 2 cents, and the invoice VAT total is 6 cents.

## 7. Assumptions and open questions

None of these blocks the design phase. The owner can overturn an assumption; an open question is for the owner or,
where it is technical, for the design phase to answer and record.

### Assumptions

- **A1**: The calculation serves agents invoicing a commission excluding IVA, as the product's domain describes. The
  request itself does not name the user.
- **A2**: The VAT of a line is computed on the line net amount (`quantity x unit price`) in one rounding, not as the
  rounded VAT of one unit multiplied by the quantity. Basis: the rule says VAT is rounded per invoice line.
- **A3**: Quantity is a positive whole number. The request gives no unit of measure and no fractional quantity.
- **A4**: The VAT rate is given as a percentage with at most two decimals (for example `23`, `6`, `5.5`), the form the
  existing `addVat` accepts. The rate comes with the line; the calculation does not choose it.
- **A5**: An invoice with no lines has a VAT total of 0 cents.
- **A6**: Amounts are non-negative integers, as `Money` is today. Basis: the repository's `Money` type.
- **A7**: All lines are in one currency, the euro, and the amounts are exact cents.

### Open questions

- **Q1 (shape of the exposure)**: The existing API has no invoice route. The request does not say the route, the
  request and response shape, whether lines are sent in the request or read from stored invoices (the API has no
  application tables yet), or whether a single line's VAT and the invoice total are returned together. The design
  phase decides and records it; the accepted result is fixed by sections 2 to 6.
- **Q2 (credit notes and negative lines)**: Whether a line may be negative (a credit note or a correction) is not
  stated. A6 assumes not.
- **Q3 (fractional quantity)**: Whether a quantity such as 1.5 is allowed, and how it rounds, is not stated.
  A3 assumes not.
- **Q4 (permitted rates)**: Whether the calculation accepts any rate with at most two decimals or only a fixed list
  of rates is not stated. Rates for Portugal are not decided here.
- **Q5 (invalid input)**: The answer for an invalid quantity, price or rate (the error and, at the API, the status) is
  not stated. The existing domain returns tagged errors for invalid money and rates; whether the new function reuses
  them is for the design phase.
- **Q6 (other totals)**: Whether the API also returns the invoice net total and gross total is not stated. If it
  does, the VAT value still comes from the domain function and is never derived by subtraction (section 5).
- **Q7 (rate per line)**: Lines with different rates on one invoice are supported by the inputs of section 2.1. Whether
  the invoice must also show VAT broken down by rate is not stated.

## 8. Traceability

| Request point | Section of this document | Plan criterion |
|---|---|---|
| Inputs of a line: quantity, unit price, VAT rate; outputs: line VAT and invoice VAT total | 2 | 1 |
| Money is integer cents in the domain, never floating point | 3 | 2 |
| Per-line rounding half-up on integer cents; invoice VAT is the sum of line VATs | 4 | 3 |
| Computed by a domain function that returns the VAT amount; exposed through the existing API; never total minus net | 5 | 4 |
| Three lines of quantity 1 at 0.10 with 23% VAT: 6 cents against 7 cents | 6 | 5 |
| Only files under `docs/` change | whole item | 6 |
