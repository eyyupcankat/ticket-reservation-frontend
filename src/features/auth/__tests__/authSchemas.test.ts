import { describe, expect, it } from "vitest";
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  normalizeOptionalPhoneNumber,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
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

  describe("forgotPasswordSchema", () => {
    it("geçerli e-postayı kırparak kabul eder, geçersiz e-postayı reddeder", () => {
      const valid = forgotPasswordSchema.safeParse({
        email: "  taraftar@superlig.test  ",
      });
      expect(valid.success).toBe(true);
      if (valid.success) {
        expect(valid.data.email).toBe("taraftar@superlig.test");
      }

      const invalid = forgotPasswordSchema.safeParse({
        email: "gecersiz",
      });
      expect(invalid.success).toBe(false);
    });
  });

  describe("resetPasswordSchema", () => {
    const validReset = {
      email: "taraftar@superlig.test",
      otpCode: "123456",
      newPassword: "NewPassword1",
      confirmNewPassword: "NewPassword1",
    };

    it("geçerli 6 haneli OTP ve güçlü yeni şifreyi kabul eder", () => {
      expect(resetPasswordSchema.safeParse(validReset).success).toBe(true);
    });

    it("6 haneli olmayan veya harf içeren OTP kodunu reddeder", () => {
      expect(
        resetPasswordSchema.safeParse({ ...validReset, otpCode: "12345" })
          .success,
      ).toBe(false);
      expect(
        resetPasswordSchema.safeParse({ ...validReset, otpCode: "12AB56" })
          .success,
      ).toBe(false);
    });

    it("zayıf şifreyi ve eşleşmeyen yeni şifre tekrarını reddeder", () => {
      expect(
        resetPasswordSchema.safeParse({
          ...validReset,
          newPassword: "weak",
          confirmNewPassword: "weak",
        }).success,
      ).toBe(false);

      const mismatch = resetPasswordSchema.safeParse({
        ...validReset,
        confirmNewPassword: "NewPassword2",
      });
      expect(mismatch.success).toBe(false);
      if (!mismatch.success) {
        expect(
          mismatch.error.flatten().fieldErrors.confirmNewPassword,
        ).toContain("Şifreler eşleşmiyor.");
      }
    });
  });

  describe("changePasswordSchema", () => {
    const validChange = {
      currentPassword: "OldPassword1",
      otpCode: "654321",
      newPassword: "NewPassword1",
      confirmNewPassword: "NewPassword1",
    };

    it("geçerli mevcut şifre, 6 haneli OTP ve farklı güçlü şifreyi kabul eder", () => {
      expect(changePasswordSchema.safeParse(validChange).success).toBe(true);
    });

    it("yeni şifrenin mevcut şifreyle aynı olmasını reddeder", () => {
      const samePassword = changePasswordSchema.safeParse({
        ...validChange,
        newPassword: "OldPassword1",
        confirmNewPassword: "OldPassword1",
      });

      expect(samePassword.success).toBe(false);
      if (!samePassword.success) {
        expect(samePassword.error.flatten().fieldErrors.newPassword).toContain(
          "Yeni şifre mevcut şifrenizden farklı olmalıdır.",
        );
      }
    });

    it("boş mevcut şifre ve geçersiz OTP kodunu reddeder", () => {
      const result = changePasswordSchema.safeParse({
        ...validChange,
        currentPassword: "",
        otpCode: "12",
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        const fields = result.error.flatten().fieldErrors;
        expect(fields.currentPassword).toBeDefined();
        expect(fields.otpCode).toBeDefined();
      }
    });
  });

  describe("updateProfileSchema", () => {
    it("geçerli ad soyad ve formatlı telefon numarasını kabul eder, adı kırpar", () => {
      const result = updateProfileSchema.safeParse({
        name: "  Mehmet Yıldız  ",
        phoneNumber: "+90 (532) 111-22-33",
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.name).toBe("Mehmet Yıldız");
      }
    });

    it("boş bırakılan telefon numarasını geçerli kabul eder", () => {
      expect(
        updateProfileSchema.safeParse({
          name: "Mehmet Yıldız",
          phoneNumber: "",
        }).success,
      ).toBe(true);
      expect(
        updateProfileSchema.safeParse({
          name: "Mehmet Yıldız",
          phoneNumber: "   ",
        }).success,
      ).toBe(true);
    });

    it("kısa/boş/aşırı uzun ad soyad ve geçersiz telefon numarasını reddeder", () => {
      const shortName = updateProfileSchema.safeParse({
        name: "A",
        phoneNumber: "",
      });
      expect(shortName.success).toBe(false);

      const blankName = updateProfileSchema.safeParse({
        name: "   ",
        phoneNumber: "",
      });
      expect(blankName.success).toBe(false);

      const tooLongName = updateProfileSchema.safeParse({
        name: "A".repeat(101),
        phoneNumber: "",
      });
      expect(tooLongName.success).toBe(false);

      const badPhone = updateProfileSchema.safeParse({
        name: "Mehmet Yıldız",
        phoneNumber: "12345",
      });
      expect(badPhone.success).toBe(false);
      if (!badPhone.success) {
        expect(badPhone.error.flatten().fieldErrors.phoneNumber).toBeDefined();
      }
    });
  });
});
