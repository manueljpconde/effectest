import { assert, describe, it } from "@effect/vitest";
import { toIdentifier } from "./Identifier.ts";

describe("toIdentifier", () => {
  it("turns a dashed label into an identifier", () => {
    assert.strictEqual(toIdentifier("foo-bar"), "fooBar");
  });

  it("turns a spaced, capitalised label into an identifier", () => {
    assert.strictEqual(toIdentifier("Foo Bar"), "fooBar");
  });

  it("keeps an empty label empty", () => {
    assert.strictEqual(toIdentifier(""), "");
  });
});
