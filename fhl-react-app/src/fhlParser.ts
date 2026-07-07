export type FhlRow = {
  category: string;
  payload: string;
};

/**
 * Parse the provided .eml raw text.
 * Heuristic: extract the body section after the header and then
 * read lines like:
 *   FHL/4
 *   MBI/807-...
 *   OCI/AT/CNE/.../T/EOS...
 *
 * Each non-empty line is either:
 * - CATEGORY/PAYLOAD (payload may include '/'),
 * - or a payload continuation line starting with '/' (rare).
 */
export function parseFhlEml(emlText: string): FhlRow[] {
  // Split into lines using both LF/CRLF
  const lines = emlText.split(/\r?\n/);

  // Find the first blank line that is preceded (anywhere above it) by at least
  // one recognisable e-mail header keyword.  We scan the ENTIRE set of lines
  // above the blank rather than just a fixed window, so long header blocks are
  // handled correctly.
  const headerKeywords = /^(Received|Return-Path|Message-Id|Subject|From|To|Date|MIME-Version|Content-Type|ARC-|X-|Delivered-To):/i;

  let startIdx = 0;
  let foundHeader = false;

  for (let i = 0; i < lines.length; i++) {
    if (headerKeywords.test(lines[i])) foundHeader = true;

    if (lines[i].trim() === '' && foundHeader && i > 0) {
      // Peek ahead: if the next non-blank line looks like an FHL token, this is the separator
      let j = i + 1;
      while (j < lines.length && lines[j].trim() === '') j++;
      if (j < lines.length && /^[A-Z]{2,}\//.test(lines[j].trim())) {
        startIdx = i + 1;
        break;
      }
    }
  }

  // If we never found a header boundary but the file starts with FHL tokens,
  // just parse from the top.
  if (startIdx === 0 && lines.length > 0 && /^[A-Z]{2,}\//.test(lines[0].trim())) {
    startIdx = 0;
  }

  const bodyLines = lines.slice(startIdx);

  const rows: FhlRow[] = [];

  for (const rawLine of bodyLines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Skip residual e-mail header noise
    if (headerKeywords.test(line)) continue;
    if (line.startsWith('Precedence:') || line.startsWith('Mailing-list:') || line.startsWith('List-')) continue;

    // CATEGORY/PAYLOAD — category is 2+ uppercase alphanumeric chars
    const m = /^([A-Z0-9]{2,})\/(.*)$/.exec(line);
    if (m) {
      rows.push({ category: m[1], payload: m[2] });
      continue;
    }

    // Continuation lines start with '/'
    if (line.startsWith('/') && rows.length > 0) {
      const last = rows[rows.length - 1];
      last.payload = last.payload + line; // keep delimiter
      continue;
    }
  }

  return rows;
}
