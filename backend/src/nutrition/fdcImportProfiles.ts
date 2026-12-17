import { cleanText } from "../shared/text.js";

export type FdcIncludeProfile = "foundation" | "sr_legacy" | "survey";

type FoodDataType = "foundation_food" | "sr_legacy_food" | "survey_fndds_food";

type SourceTag =
  | "usda_fdc_foundation"
  | "usda_fdc_sr_legacy"
  | "usda_fdc_survey";

const PROFILE_TO_DATA_TYPE: Record<FdcIncludeProfile, FoodDataType> = {
  foundation: "foundation_food",
  sr_legacy: "sr_legacy_food",
  survey: "survey_fndds_food",
};

const DATA_TYPE_TO_SOURCE: Record<FoodDataType, SourceTag> = {
  foundation_food: "usda_fdc_foundation",
  sr_legacy_food: "usda_fdc_sr_legacy",
  survey_fndds_food: "usda_fdc_survey",
};

export const DEFAULT_FDC_INCLUDE_PROFILES: FdcIncludeProfile[] = [
  "foundation",
  "sr_legacy",
  "survey",
];

const INCLUDE_ALIASES: Record<string, FdcIncludeProfile> = {
  foundation: "foundation",
  f: "foundation",
  sr_legacy: "sr_legacy",
  srlegacy: "sr_legacy",
  legacy: "sr_legacy",
  survey: "survey",
  fndds: "survey",
};

export const parseIncludeProfiles = (rawInclude: string | undefined) => {
  if (!rawInclude) {
    return new Set<FdcIncludeProfile>(DEFAULT_FDC_INCLUDE_PROFILES);
  }

  const requested = rawInclude
    .split(",")
    .map((entry) => cleanText(entry).toLowerCase())
    .filter(Boolean);

  if (requested.length === 0) {
    return new Set<FdcIncludeProfile>(DEFAULT_FDC_INCLUDE_PROFILES);
  }

  const profiles = new Set<FdcIncludeProfile>();

  requested.forEach((entry) => {
    const mapped = INCLUDE_ALIASES[entry];
    if (!mapped) {
      throw new Error(
        `Unsupported include profile: ${entry}. Allowed: ${DEFAULT_FDC_INCLUDE_PROFILES.join(", ")}`
      );
    }

    profiles.add(mapped);
  });

  return profiles;
};

export const getIncludedFoodDataTypes = (profiles: Set<FdcIncludeProfile>) =>
  new Set(Array.from(profiles).map((profile) => PROFILE_TO_DATA_TYPE[profile]));

export const mapFoodDataTypeToSource = (
  dataTypeRaw: string,
  profiles: Set<FdcIncludeProfile>
): SourceTag | null => {
  const dataType = cleanText(dataTypeRaw).toLowerCase() as FoodDataType;
  const source = DATA_TYPE_TO_SOURCE[dataType];

  if (!source) {
    return null;
  }

  const includedTypes = getIncludedFoodDataTypes(profiles);
  if (!includedTypes.has(dataType)) {
    return null;
  }

  return source;
};
