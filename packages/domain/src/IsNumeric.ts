import isNumber from "is-number";

/** Whether a value is numeric: a finite number, or a non-blank string that holds one. */
export const isNumeric = (value: unknown): boolean => isNumber(value);
