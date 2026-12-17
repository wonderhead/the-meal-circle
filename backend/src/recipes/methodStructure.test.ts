import { describe, expect, it } from "vitest";
import {
  deriveActionTitle,
  isGenericMethodTitle,
  mergeInstructionsIntoActionBlocks,
  normalizeInstructionText,
} from "./methodStructure.js";

describe("methodStructure helpers", () => {
  it("normalizes instruction noise and generic-title detection", () => {
    expect(normalizeInstructionText("Step 1: <strong>Toast</strong> **spices**.")).toBe(
      "Toast spices."
    );
    expect(isGenericMethodTitle("Step 3")).toBe(true);
    expect(isGenericMethodTitle("Build the sauce")).toBe(false);
  });

  it("keeps short instruction lists at one step per instruction", () => {
    const blocks = mergeInstructionsIntoActionBlocks([
      "Butterfly the chicken.",
      "Marinate with yogurt and spices.",
      "Broil until charred.",
      "Rest and dice.",
    ]);

    expect(blocks).toHaveLength(4);
    expect(blocks.every((block) => !isGenericMethodTitle(block.title))).toBe(true);
    expect(blocks[0]).toMatchObject({
      body: "Butterfly the chicken.",
    });
  });

  it("merges long instruction lists into 4-6 action blocks while preserving order", () => {
    const blocks = mergeInstructionsIntoActionBlocks([
      "Butterfly the chicken breast into wide pieces.",
      "Season with salt, yogurt, chili powder, and garam masala.",
      "Then marinate for at least 2 hours.",
      "Broil on the top rack until lightly charred.",
      "Flip and continue broiling until charred in spots.",
      "Set aside while you prepare the sauce.",
      "In a processor, blend garlic, ginger, shallot, and jalapeno.",
      "Saute the aromatic paste in butter until fragrant.",
      "Add spices and toast briefly.",
      "Blend with tomatoes and return to the pan.",
      "Then simmer with peanut butter until smooth.",
      "Dice the chicken and simmer in sauce until cooked through.",
    ]);

    expect(blocks.length).toBeGreaterThanOrEqual(4);
    expect(blocks.length).toBeLessThanOrEqual(6);
    expect(blocks.every((block) => !isGenericMethodTitle(block.title))).toBe(true);
    expect(blocks.map((block) => block.body).join("\n")).toContain(
      "Butterfly the chicken breast into wide pieces."
    );
    expect(blocks.map((block) => block.body).join("\n")).toContain(
      "Dice the chicken and simmer in sauce until cooked through."
    );
  });

  it("derives imperative-style titles for known action cues", () => {
    expect(deriveActionTitle("Broil until the chicken is lightly charred.", 0)).toBe(
      "Cook the protein"
    );
    expect(deriveActionTitle("Blend tomatoes and aromatics until smooth.", 1)).toBe(
      "Blend the sauce"
    );
  });
});
