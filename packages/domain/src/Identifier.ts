import camelCase from "camelcase";

/** Turns a label such as "Foo Bar" or "foo-bar" into a camelCase identifier ("fooBar"). */
export const toIdentifier = (label: string): string => camelCase(label);
