/** Error raised by the JSON scanner with a character offset and optional hint. */
export class JsonSyntaxError extends Error {
  constructor(
    message: string,
    readonly offset: number,
    readonly length: number,
    readonly hint?: string,
  ) {
    super(message);
    this.name = 'JsonSyntaxError';
  }
}

export const isWhitespace = (char: string): boolean =>
  char === ' ' || char === '\n' || char === '\r' || char === '\t';

export const isDigit = (char: string | undefined): boolean =>
  char !== undefined && char >= '0' && char <= '9';

export const isIdentifierStart = (char: string): boolean =>
  (char >= 'a' && char <= 'z') ||
  (char >= 'A' && char <= 'Z') ||
  char === '_' ||
  char === '$';

export const describeAt = (text: string, offset: number): string => {
  if (offset >= text.length) return 'the end of the document';
  const char = text[offset];
  if (char === '\n') return 'a line break';
  if (char === '\r') return 'a carriage return';
  if (char === '\t') return 'a tab';
  if (char === ' ') return 'a space';
  if (char === "'") return "a single quote (')";
  if (char.charCodeAt(0) < 0x20) return 'a control character';
  return `"${char}"`;
};

/** 1-based line and column of a character offset. */
export function locate(text: string, offset: number): { line: number; column: number } {
  const limit = Math.max(0, Math.min(offset, text.length));
  let line = 1;
  let lineStart = 0;
  for (let index = 0; index < limit; index += 1) {
    const code = text.charCodeAt(index);
    if (code === 10) {
      line += 1;
      lineStart = index + 1;
    } else if (code === 13) {
      if (text.charCodeAt(index + 1) === 10 && index + 1 < limit) index += 1;
      line += 1;
      lineStart = index + 1;
    }
  }
  return { line, column: limit - lineStart + 1 };
}

/** UTF-8 byte length without allocating an encoder buffer. */
export function byteLength(text: string): number {
  let bytes = 0;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff && index + 1 < text.length) {
      const next = text.charCodeAt(index + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4;
        index += 1;
      } else {
        bytes += 3;
      }
    } else bytes += 3;
  }
  return bytes;
}

export function countLines(text: string): number {
  if (text.length === 0) return 0;
  let lines = 1;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code === 10) lines += 1;
    else if (code === 13) {
      lines += 1;
      if (text.charCodeAt(index + 1) === 10) index += 1;
    }
  }
  return lines;
}
