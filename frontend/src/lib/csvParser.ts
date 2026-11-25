const EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

export interface CsvParseResult {
  emails: string[];
  invalidCount: number;
}

export function parseEmailsFromText(text: string): CsvParseResult {
  // Split on commas, semicolons, tabs, newlines, or carriage returns
  const tokens = text
    .split(/[\r\n,;\t]+/)
    .map((t) => t.trim().replace(/^["']|["']$/g, ''))
    .filter((t) => t.length > 0);

  const validEmailsSet = new Set<string>();
  let invalidCount = 0;

  for (const token of tokens) {
    // Ignore common column headers
    const lower = token.toLowerCase();
    if (['email', 'emails', 'recipient', 'recipients', 'mail', 'to'].includes(lower)) {
      continue;
    }

    if (EMAIL_REGEX.test(token)) {
      validEmailsSet.add(lower);
    } else {
      invalidCount++;
    }
  }

  return {
    emails: Array.from(validEmailsSet),
    invalidCount,
  };
}

export async function parseEmailFile(file: File): Promise<CsvParseResult> {
  const text = await file.text();
  return parseEmailsFromText(text);
}
