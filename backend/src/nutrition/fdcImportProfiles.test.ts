import { describe, expect, it } from "vitest";
import { mapFoodDataTypeToSource, parseIncludeProfiles } from "./fdcImportProfiles.js";

describe("fdc import include profiles", () => {
  it("parses include profiles with aliases", () => {
    const profiles = parseIncludeProfiles("foundation,legacy,fndds");

    expect(Array.from(profiles).sort()).toEqual(["foundation", "sr_legacy", "survey"]);
  });

  it("maps included data types to source tags", () => {
    const profiles = parseIncludeProfiles("foundation,sr_legacy");

    expect(mapFoodDataTypeToSource("foundation_food", profiles)).toBe("usda_fdc_foundation");
    expect(mapFoodDataTypeToSource("sr_legacy_food", profiles)).toBe("usda_fdc_sr_legacy");
    expect(mapFoodDataTypeToSource("survey_fndds_food", profiles)).toBeNull();
  });

  it("throws for unknown include profile", () => {
    expect(() => parseIncludeProfiles("foundation,invalid")).toThrow("Unsupported include profile");
  });
});
