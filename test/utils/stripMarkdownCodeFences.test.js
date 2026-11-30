import stripMarkdownCodeFences from '../../src/utils/stripMarkdownCodeFences.js';

describe('stripMarkdownCodeFences', () => {
  const json = '{"USA":["United States"],"Canada":["Canada"]}';

  test('preserves raw JSON', () => {
    expect(stripMarkdownCodeFences(json)).toBe(json);
  });

  test('removes JSON-labelled Markdown code fences', () => {
    const input = `\`\`\`json\n${json}\n\`\`\``;
    expect(stripMarkdownCodeFences(input)).toBe(json);
  });

  test('removes unlabelled Markdown code fences', () => {
    const input = `\`\`\`\n${json}\n\`\`\``;
    expect(stripMarkdownCodeFences(input)).toBe(json);
  });

  test('handles case-insensitive JSON language labels', () => {
    const input = `\`\`\`JSON\n${json}\n\`\`\``;
    expect(stripMarkdownCodeFences(input)).toBe(json);
  });

  test('trims surrounding whitespace from raw JSON', () => {
    expect(stripMarkdownCodeFences(` \n${json}\n `)).toBe(json);
  });

  test('trims whitespace surrounding Markdown code fences', () => {
    const input = ` \n\`\`\`json\n${json}\n\`\`\`\n `;
    expect(stripMarkdownCodeFences(input)).toBe(json);
  });

  test('trims whitespace inside Markdown code fences', () => {
    const input = `\`\`\`json\n\n  ${json}  \n\n\`\`\``;
    expect(stripMarkdownCodeFences(input)).toBe(json);
  });

  test('preserves multiline JSON formatting', () => {
    const multilineJson = JSON.stringify(JSON.parse(json), null, 2);
    const input = `\`\`\`json\n${multilineJson}\n\`\`\``;
    expect(stripMarkdownCodeFences(input)).toBe(multilineJson);
  });

  test('preserves backticks within JSON string values', () => {
    const input = '{"term":["```example```"]}';
    expect(stripMarkdownCodeFences(input)).toBe(input);
  });

  test('preserves output with surrounding explanatory text', () => {
    const input = `Here is the JSON:\n\`\`\`json\n${json}\n\`\`\``;
    expect(stripMarkdownCodeFences(input)).toBe(input);
  });

  test('preserves output with an incomplete code fence', () => {
    const input = `\`\`\`json\n${json}`;
    expect(stripMarkdownCodeFences(input)).toBe(input);
  });

  test('does not attempt to repair malformed JSON', () => {
    const malformedJson = '{"USA":}';
    const input = `\`\`\`json\n${malformedJson}\n\`\`\``;
    expect(stripMarkdownCodeFences(input)).toBe(malformedJson);
  });

  test('handles an empty string', () => {
    expect(stripMarkdownCodeFences('')).toBe('');
  });

  test('handles a whitespace-only string', () => {
    expect(stripMarkdownCodeFences(' \n\t ')).toBe('');
  });
});
