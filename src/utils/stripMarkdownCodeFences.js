/**
 * Removes surrounding Markdown code fences from an LLM output string.
 *
 * Supports both unlabelled and JSON-labeled code fences, with case-insensitive
 * language labels. Leading and trailing whitespace is removed regardless of
 * whether code fences are present.
 *
 * Does not extract JSON from surrounding explanatory text, validate
 * JSON syntax, or repair malformed JSON.
 * @param {string} output
 * Raw LLM output string.
 * @returns {string}
 * Trimmed output string with surrounding Markdown code fences removed, if
 * present.
 */
const stripMarkdownCodeFences = (output) =>
  output
    .trim()
    .replace(/^```(?:json)?\s*\n?([\s\S]*?)\s*```$/i, '$1')
    .trim();

export default stripMarkdownCodeFences;
