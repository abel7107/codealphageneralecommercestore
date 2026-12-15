import { describe, expect, it } from "vitest";
import {
  utf8ByteLength,
  validateEmail,
  validateName,
  validatePassword,
  validatePrice,
  validateShippingFee,
  validateStock,
} from "../src/utils/validation.js";

describe("shared validation", () => {
  it("enforces the registration name and email rules", () => {
    expect(validateName("A")).toMatch(/at least 2/);
    expect(validateName("Ada Lovelace")).toBe("");
    expect(validateEmail("not-an-email")).toMatch(/valid email/i);
    expect(validateEmail("ada@example.com")).toBe("");
  });

  it("uses UTF-8 bytes for the backend password limits", () => {
    expect(utf8ByteLength("é")).toBe(2);
    expect(validatePassword("short")).toMatch(/8 bytes/);
    expect(validatePassword("correct horse battery")).toBe("");
    expect(validatePassword("😀".repeat(19))).toMatch(/72 bytes/);
  });

  it("validates product and settings numeric fields", () => {
    expect(validatePrice("0")).toMatch(/greater than 0/);
    expect(validatePrice("12.50")).toBe("");
    expect(validateStock("-1")).toMatch(/negative/);
    expect(validateStock("1.5")).toMatch(/whole number/);
    expect(validateShippingFee("-0.01")).toMatch(/negative/);
    expect(validateShippingFee("0")).toBe("");
  });
});
