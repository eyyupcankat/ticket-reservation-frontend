import { describe, expect, it } from "vitest";
import {
  loginSchema,
  normalizeOptionalPhoneNumber,
  registerSchema,
} from "../schemas/authSchemas";

describe("authSchemas (Zod Doğrulama Şemaları)", () => {
  describe("loginSchema", () => {
    it("geçerli e-posta ve şifreyi kabul eder ve e-postayı kırpar", () => {
      const result = loginSchema.safeParse({
        email: "  taraftar@superlig.test  ",
        password: "any-non-empty-password",
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.email).toBe("taraftar@superlig.test");
      }
    });

    it("geçersiz e-posta ve boş şifreyi reddeder", () => {
      const result = loginSchema.safeParse({
        email: "gecersiz-eposta",
        password: "",
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        const fieldErrors = result.error.flatten().fieldErrors;
        expect(fieldErrors.email).toBeDefined();
        expect(fieldErrors.password).toBeDefined();
      }
    });
  });

  describe("registerSchema & normalizeOptionalPhoneNumber", () => {
    const validBase = {
      name: "Ahmet Taraftar",
      email: "ahmet@superlig.test",
      phoneNumber: "+90 555 123 45 67",
      password: "Password1",
      confirmPassword: "Password1",
      role: "USER" as const,
    };

    it("USER ve ORGANIZER rollerini geçerli bilgilerle kabul eder", () => {
      expect(registerSchema.safeParse(validBase).success).toBe(true);
      expect(
        registerSchema.safeParse({
          ...validBase,
          phoneNumber: "",
          role: "ORGANIZER",
        }).success,
      ).toBe(true);
    });

    it("ADMIN rolünün kayıt şemasından seçilmesini yasaklar", () => {
      const result = registerSchema.safeParse({
        ...validBase,
        role: "ADMIN",
      });

      expect(result.success).toBe(false);
    });

    it("zayıf şifreleri ve eşleşmeyen şifre tekrarını reddeder", () => {
      const weak = registerSchema.safeParse({
        ...validBase,
        password: "password",
        confirmPassword: "password",
      });
      expect(weak.success).toBe(false);

      const mismatch = registerSchema.safeParse({
        ...validBase,
        confirmPassword: "Password2",
      });
      expect(mismatch.success).toBe(false);
      if (!mismatch.success) {
        expect(mismatch.error.flatten().fieldErrors.confirmPassword).toContain(
          "Şifreler eşleşmiyor.",
        );
      }
    });

    it("opsiyonel telefonu normalize eder ve geçersiz telefonları reddeder", () => {
      expect(normalizeOptionalPhoneNumber("")).toBeUndefined();
      expect(normalizeOptionalPhoneNumber("   ")).toBeUndefined();
      expect(normalizeOptionalPhoneNumber("+90 (555) 123-45-67")).toBe(
        "+905551234567",
      );

      const invalidPhone = registerSchema.safeParse({
        ...validBase,
        phoneNumber: "123",
      });
      expect(invalidPhone.success).toBe(false);
    });
  });
});
