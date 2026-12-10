import { describe, expect, it } from "vitest";
import { createIdempotencyKey } from "../idempotency";

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe("createIdempotencyKey", () => {
  it("geçerli RFC 4122 UUID v4 formatında anahtar üretir", () => {
    const key = createIdempotencyKey();
    expect(key).toMatch(UUID_V4_REGEX);
  });

  it("ardışık çağrılarda her deneme için benzersiz anahtarlar üretir", () => {
    const keys = new Set(Array.from({ length: 20 }, () => createIdempotencyKey()));
    expect(keys.size).toBe(20);
  });
});
