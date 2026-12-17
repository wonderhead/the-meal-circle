import { cleanText } from "../shared/text.js";

export type MethodActionBlock = {
  title: string;
  body: string;
};

const TRANSITION_CUE_PATTERN = /\b(then|meanwhile|for the|to serve|finally|once)\b/i;
const TRANSITION_CUE_AT_START_PATTERN =
  /^(?:then|meanwhile|for the|to serve|finally|once)\b/i;

const TITLE_CONNECTOR_WORDS = new Set([
  "a",
  "an",
  "and",
  "as",
  "at",
  "for",
  "from",
  "in",
  "into",
  "of",
  "on",
  "or",
  "the",
  "to",
  "with",
]);

const ACTION_TITLE_PATTERNS: Array<{ pattern: RegExp; title: string }> = [
  { pattern: /\b(marinate|season|rub|coat|massage)\b/i, title: "Season and marinate" },
  { pattern: /\b(chop|slice|dice|mince|prep|prepare)\b/i, title: "Prep the ingredients" },
  { pattern: /\b(broil|bake|roast|grill|char|sear)\b/i, title: "Cook the protein" },
  { pattern: /\b(saute|sauté|fry|sweat|toast)\b/i, title: "Build the aromatic base" },
  { pattern: /\b(blend|puree|purée|process|whisk)\b/i, title: "Blend the sauce" },
  { pattern: /\b(simmer|boil|reduce)\b/i, title: "Simmer and reduce" },
  { pattern: /\b(combine|mix|fold|stir|assemble)\b/i, title: "Combine and finish" },
  { pattern: /\b(serve|plate|garnish)\b/i, title: "Finish and serve" },
];

const stripMarkdownEmphasis = (value: string) =>
  value.replace(/\*\*(.*?)\*\*/g, "$1").replace(/__(.*?)__/g, "$1");

const stripInstructionPrefix = (value: string) =>
  value.replace(/^(?:step\s*\d+\s*[:.)-]?\s*|\d+\s*[:.)-]\s*|[-*•]+\s*)/i, "");

const hasTransitionCue = (value: string) => TRANSITION_CUE_PATTERN.test(value);

const startsWithTransitionCue = (value: string) =>
  TRANSITION_CUE_AT_START_PATTERN.test(value.toLowerCase());

const targetBlockCountForInstructionCount = (instructionCount: number) => {
  if (instructionCount <= 4) {
    return instructionCount;
  }

  if (instructionCount <= 8) {
    return 4;
  }

  if (instructionCount <= 12) {
    return 5;
  }

  return 6;
};

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

const buildBalancedBoundaries = (instructionCount: number, targetBlockCount: number) => {
  const boundaries: number[] = [];
  let previousBoundary = 0;

  for (let boundaryIndex = 1; boundaryIndex < targetBlockCount; boundaryIndex += 1) {
    const rawBoundary = Math.round((boundaryIndex * instructionCount) / targetBlockCount);
    const minimumBoundary = previousBoundary + 1;
    const maximumBoundary = instructionCount - (targetBlockCount - boundaryIndex);
    const nextBoundary = clamp(rawBoundary, minimumBoundary, maximumBoundary);
    boundaries.push(nextBoundary);
    previousBoundary = nextBoundary;
  }

  return boundaries;
};

const moveBoundariesTowardTransitionCues = (
  instructions: string[],
  boundaries: number[],
  maxDistance = 2
) => {
  const shiftedBoundaries: number[] = [];
  let previousBoundary = 0;

  for (let boundaryIndex = 0; boundaryIndex < boundaries.length; boundaryIndex += 1) {
    const rawBoundary = boundaries[boundaryIndex] ?? previousBoundary + 1;
    const minimumBoundary = previousBoundary + 1;
    const maximumBoundary = instructions.length - (boundaries.length - boundaryIndex);
    const boundedRawBoundary = clamp(rawBoundary, minimumBoundary, maximumBoundary);

    const candidateBoundaries: Array<{ boundary: number; score: number }> = [];
    for (
      let candidate = Math.max(minimumBoundary, boundedRawBoundary - maxDistance);
      candidate <= Math.min(maximumBoundary, boundedRawBoundary + maxDistance);
      candidate += 1
    ) {
      const candidateInstruction = instructions[candidate] ?? "";
      if (!hasTransitionCue(candidateInstruction)) {
        continue;
      }

      let score = Math.abs(candidate - boundedRawBoundary);
      if (startsWithTransitionCue(candidateInstruction)) {
        score -= 0.25;
      }

      candidateBoundaries.push({ boundary: candidate, score });
    }

    if (!candidateBoundaries.length) {
      shiftedBoundaries.push(boundedRawBoundary);
      previousBoundary = boundedRawBoundary;
      continue;
    }

    candidateBoundaries.sort((first, second) => first.score - second.score);
    const selectedBoundary = candidateBoundaries[0]?.boundary ?? boundedRawBoundary;
    const boundedSelection = clamp(selectedBoundary, minimumBoundary, maximumBoundary);
    shiftedBoundaries.push(boundedSelection);
    previousBoundary = boundedSelection;
  }

  return shiftedBoundaries;
};

const splitInstructionsByBoundaries = (instructions: string[], boundaries: number[]) => {
  const chunks: string[][] = [];
  let startIndex = 0;

  for (const boundary of boundaries) {
    chunks.push(instructions.slice(startIndex, boundary));
    startIndex = boundary;
  }

  chunks.push(instructions.slice(startIndex));
  return chunks.filter((chunk) => chunk.length > 0);
};

const toTitleCaseWord = (word: string, index: number) => {
  const lowered = word.toLowerCase();
  if (index > 0 && TITLE_CONNECTOR_WORDS.has(lowered)) {
    return lowered;
  }

  return lowered.charAt(0).toUpperCase() + lowered.slice(1);
};

const toTitleCase = (value: string) =>
  value
    .split(" ")
    .filter(Boolean)
    .map((word, index) => toTitleCaseWord(word, index))
    .join(" ");

const deriveLeadTitlePhrase = (value: string) => {
  const firstSentence = cleanText(value.split(/(?<=[.!?])\s+/)[0] ?? "");
  if (!firstSentence) {
    return "";
  }

  const withoutTransitionPrefix = firstSentence.replace(
    /^(?:then|meanwhile|for the|to serve|finally|once)\b[:,\s-]*/i,
    ""
  );
  const normalized = cleanText(withoutTransitionPrefix.replace(/[^a-z0-9\s'-]+/gi, " "));
  if (!normalized) {
    return "";
  }

  const words = normalized.split(" ").filter(Boolean).slice(0, 6);
  return toTitleCase(words.join(" "));
};

const dedupeActionTitles = (steps: MethodActionBlock[]) => {
  const titleCounts = new Map<string, number>();

  return steps.map((step) => {
    const key = step.title.toLowerCase();
    const seenCount = titleCounts.get(key) ?? 0;
    titleCounts.set(key, seenCount + 1);

    if (seenCount === 0) {
      return step;
    }

    return {
      ...step,
      title: `${step.title} (${seenCount + 1})`,
    };
  });
};

export const normalizeInstructionText = (value: string) => {
  const noHtml = value.replace(/<[^>]+>/g, " ");
  const noMarkdownEmphasis = stripMarkdownEmphasis(noHtml);
  const withoutPrefix = stripInstructionPrefix(noMarkdownEmphasis);
  return cleanText(withoutPrefix);
};

export const isGenericMethodTitle = (title: string) => /^step\s*\d+\s*$/i.test(cleanText(title));

export const deriveActionTitle = (blockText: string, index: number) => {
  const cleaned = cleanText(blockText);
  if (!cleaned) {
    return `Action block ${index + 1}`;
  }

  for (const entry of ACTION_TITLE_PATTERNS) {
    if (entry.pattern.test(cleaned)) {
      return entry.title;
    }
  }

  const leadTitlePhrase = deriveLeadTitlePhrase(cleaned);
  if (leadTitlePhrase) {
    return leadTitlePhrase;
  }

  return `Cook and finish (${index + 1})`;
};

export const mergeInstructionsIntoActionBlocks = (instructions: string[]): MethodActionBlock[] => {
  const cleanedInstructions = instructions.map((step) => normalizeInstructionText(step)).filter(Boolean);
  if (!cleanedInstructions.length) {
    return [];
  }

  const targetBlockCount = targetBlockCountForInstructionCount(cleanedInstructions.length);
  if (targetBlockCount === cleanedInstructions.length) {
    const directSteps = cleanedInstructions.map((instruction, index) => ({
      title: deriveActionTitle(instruction, index),
      body: instruction,
    }));
    return dedupeActionTitles(directSteps);
  }

  const balancedBoundaries = buildBalancedBoundaries(cleanedInstructions.length, targetBlockCount);
  const cueAdjustedBoundaries = moveBoundariesTowardTransitionCues(
    cleanedInstructions,
    balancedBoundaries
  );
  const blocks = splitInstructionsByBoundaries(cleanedInstructions, cueAdjustedBoundaries);

  const actionBlocks = blocks.map((blockSteps, index) => {
    const body = blockSteps.join("\n\n");
    return {
      title: deriveActionTitle(body, index),
      body,
    };
  });

  return dedupeActionTitles(actionBlocks);
};
