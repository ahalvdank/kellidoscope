import { describe, expect, it } from "vitest";
import { emphasize, plainText } from "../src/lib/emphasis";

describe("emphasize", () => {
  it("splits bold spans into runs in order", () => {
    expect(emphasize("Led an **8-person team** that cut launch time **40–60%** in pilots.")).toEqual([
      { text: "Led an ", strong: false },
      { text: "8-person team", strong: true },
      { text: " that cut launch time ", strong: false },
      { text: "40–60%", strong: true },
      { text: " in pilots.", strong: false },
    ]);
  });

  it("returns one plain run when nothing is bold", () => {
    expect(emphasize("No figures here.")).toEqual([{ text: "No figures here.", strong: false }]);
  });

  it("starts with a bold run when the copy opens with one", () => {
    expect(emphasize("**$7M margin** at stake")[0]).toEqual({ text: "$7M margin", strong: true });
  });

  it("throws on an unclosed marker", () => {
    expect(() => emphasize("An **unclosed span")).toThrow("Unclosed **");
  });
});

describe("plainText", () => {
  it("drops the markers and keeps the words", () => {
    expect(plainText("cut copy effort **about 75%** with an LLM")).toBe("cut copy effort about 75% with an LLM");
  });
});
