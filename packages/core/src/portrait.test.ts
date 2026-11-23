import { describe, expect, it } from "vitest";
import { PORTRAIT_MAX_LENGTH, portraitSchema } from "./portrait.ts";

describe("portrait", () => {
  it("accepte une image intégrée, ou rien", () => {
    expect(portraitSchema.safeParse("data:image/jpeg;base64,/9j/4AAQSkZJRg==").success).toBe(true);
    expect(portraitSchema.safeParse("data:image/png;base64,iVBORw0KGgo=").success).toBe(true);
    expect(portraitSchema.safeParse("").success).toBe(true);
  });

  it("refuse une adresse externe, un autre format ou une image trop lourde", () => {
    expect(portraitSchema.safeParse("https://example.test/chat.jpg").success).toBe(false);
    expect(portraitSchema.safeParse("data:image/svg+xml;base64,PHN2Zz4=").success).toBe(false);
    const heavy = `data:image/jpeg;base64,${"A".repeat(PORTRAIT_MAX_LENGTH)}`;
    expect(portraitSchema.safeParse(heavy).success).toBe(false);
  });
});
