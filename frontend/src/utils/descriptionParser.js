/**
 * Tokenizes inline `**bold**` spans while preserving unclosed markers,
 * empty `****`, and any HTML-like text strictly as literal plain text.
 */
export function parseInlineSegments(text) {
  if (typeof text !== 'string' || text.length === 0) {
    return [];
  }

  const segments = [];
  let cursor = 0;

  while (cursor < text.length) {
    const openIdx = text.indexOf('**', cursor);
    if (openIdx === -1) {
      segments.push({ type: 'text', value: text.slice(cursor) });
      break;
    }

    const closeIdx = text.indexOf('**', openIdx + 2);
    if (closeIdx === -1) {
      segments.push({ type: 'text', value: text.slice(cursor) });
      break;
    }

    if (closeIdx === openIdx + 2) {
      segments.push({ type: 'text', value: text.slice(cursor, closeIdx + 2) });
      cursor = closeIdx + 2;
      continue;
    }

    if (openIdx > cursor) {
      segments.push({ type: 'text', value: text.slice(cursor, openIdx) });
    }

    segments.push({ type: 'bold', value: text.slice(openIdx + 2, closeIdx) });
    cursor = closeIdx + 2;
  }

  return segments;
}

/**
 * Safely parses common catalog Markdown (`##` / `###` headings, `- ` / `* `
 * bullet lists, `**bold**`, paragraphs, and line breaks) into structured blocks
 * without producing raw HTML.
 */
export function parseProductDescription(rawText) {
  if (typeof rawText !== 'string') {
    return [];
  }

  const normalized = rawText.replace(/\r\n?/g, '\n');
  if (!normalized.trim()) {
    return [];
  }

  const lines = normalized.split('\n');
  const blocks = [];
  let currentParagraphLines = [];
  let currentListItems = [];

  const flushParagraph = () => {
    if (currentParagraphLines.length > 0) {
      blocks.push({ type: 'paragraph', lines: currentParagraphLines });
      currentParagraphLines = [];
    }
  };

  const flushList = () => {
    if (currentListItems.length > 0) {
      blocks.push({ type: 'list', items: currentListItems });
      currentListItems = [];
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (!trimmed) {
      flushParagraph();
      flushList();
      continue;
    }

    const headingMatch = trimmed.match(/^(#{2,3})\s+(.+)$/);
    if (headingMatch) {
      flushParagraph();
      flushList();
      blocks.push({
        type: 'heading',
        level: headingMatch[1].length,
        segments: parseInlineSegments(headingMatch[2].trim()),
      });
      continue;
    }

    const bulletMatch = rawLine.match(/^\s*[-*]\s+(.+)$/);
    if (bulletMatch) {
      flushParagraph();
      currentListItems.push(parseInlineSegments(bulletMatch[1].trim()));
      continue;
    }

    flushList();
    currentParagraphLines.push(parseInlineSegments(trimmed));
  }

  flushParagraph();
  flushList();

  return blocks;
}
