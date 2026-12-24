import { assert, describe, it } from "@effect/vitest";
import { isNumeric } from "./IsNumeric.ts";

describe("isNumeric", () => {
  it("accepts a number", () => {
    assert.isTrue(isNumeric(42));
  });

  it("accepts a numeric string", () => {
    assert.isTrue(isNumeric("42.5"));
  });

  it("rejects an empty string", () => {
    assert.isFalse(isNumeric(""));
  });

  it("rejects a non-numeric string", () => {
    assert.isFalse(isNumeric("forty-two"));
  });
});
