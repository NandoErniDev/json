import { JsonSyntaxError, describeAt, isDigit, isWhitespace } from './syntax';

export interface ScannedString {
  value: string;
  start: number;
  end: number;
}

export interface ScannedNumber {
  raw: string;
  start: number;
  end: number;
}

/** Read a double quoted string, validating escapes and control characters. */
export function scanString(text: string, position: number): ScannedString {
  const start = position;
  let pos = position + 1;
  let value = '';
  let chunkStart = pos;

  while (pos < text.length) {
    const code = text.charCodeAt(pos);

    if (code === 34) {
      value += text.slice(chunkStart, pos);
      pos += 1;
      return { value, start, end: pos };
    }

    if (code === 92) {
      value += text.slice(chunkStart, pos);
      const escapeStart = pos;
      pos += 1;
      if (pos >= text.length) {
        throw new JsonSyntaxError(
          'Unterminated escape sequence at the end of the document',
          escapeStart,
          1,
          'A backslash inside a string must be followed by a valid escape character.',
        );
      }
      const escape = text[pos];
      switch (escape) {
        case '"':
          value += '"';
          pos += 1;
          break;
        case '\\':
          value += '\\';
          pos += 1;
          break;
        case '/':
          value += '/';
          pos += 1;
          break;
        case 'b':
          value += '\b';
          pos += 1;
          break;
        case 'f':
          value += '\f';
          pos += 1;
          break;
        case 'n':
          value += '\n';
          pos += 1;
          break;
        case 'r':
          value += '\r';
          pos += 1;
          break;
        case 't':
          value += '\t';
          pos += 1;
          break;
        case 'u': {
          const hex = text.slice(pos + 1, pos + 5);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) {
            throw new JsonSyntaxError(
              'Invalid unicode escape sequence',
              escapeStart,
              Math.max(2, Math.min(6, pos + 1 - escapeStart)),
              'A unicode escape needs the letter u and exactly four hexadecimal digits.',
            );
          }
          value += String.fromCharCode(Number.parseInt(hex, 16));
          pos += 5;
          break;
        }
        default:
          throw new JsonSyntaxError(
            `Invalid escape sequence "\\${escape}"`,
            escapeStart,
            2,
            'Valid escapes are double quote, backslash, slash, b, f, n, r, t and uXXXX.',
          );
      }
      chunkStart = pos;
      continue;
    }

    if (code < 0x20) {
      if (code === 10 || code === 13) {
        throw new JsonSyntaxError(
          'Unterminated string — a line break appeared before the closing quote',
          start,
          Math.max(1, pos - start),
          'Strings cannot span lines. Add the missing closing quote or escape the line break.',
        );
      }
      const name = code === 9 ? 'tab' : 'control character';
      throw new JsonSyntaxError(
        `Unescaped ${name} inside a string`,
        pos,
        1,
        'Control characters inside strings must be escaped as a backslash sequence.',
      );
    }

    pos += 1;
  }

  throw new JsonSyntaxError(
    'Unterminated string — missing closing double quote',
    start,
    Math.max(1, pos - start),
    'Every string must end with a double quote on the same logical line.',
  );
}

/** Read a number, enforcing the JSON number grammar and its delimiters. */
export function scanNumber(text: string, position: number): ScannedNumber {
  const start = position;
  let pos = position;

  if (text[pos] === '-') {
    pos += 1;
    if (!isDigit(text[pos])) {
      throw new JsonSyntaxError(
        'Invalid number — a minus sign must be followed by a digit',
        start,
        Math.max(1, pos - start),
        'Write the full number, for example -12.',
      );
    }
  }

  const first = text[pos];
  if (first === '0') {
    pos += 1;
    if (isDigit(text[pos])) {
      throw new JsonSyntaxError(
        'Numbers cannot have leading zeros',
        start,
        pos - start + 1,
        'Write 7 instead of 07.',
      );
    }
  } else if (first >= '1' && first <= '9') {
    while (isDigit(text[pos])) pos += 1;
  } else {
    throw new JsonSyntaxError(
      `Invalid number — ${describeAt(text, pos)} cannot start a number`,
      start,
      Math.max(1, pos - start),
      'A number must start with - or a digit.',
    );
  }

  if (text[pos] === '.') {
    pos += 1;
    if (!isDigit(text[pos])) {
      throw new JsonSyntaxError(
        'Invalid number — the decimal point must be followed by a digit',
        start,
        Math.max(1, pos - start),
        'Write 1.5 rather than 1.',
      );
    }
    while (isDigit(text[pos])) pos += 1;
  }

  if (text[pos] === 'e' || text[pos] === 'E') {
    pos += 1;
    if (text[pos] === '+' || text[pos] === '-') pos += 1;
    if (!isDigit(text[pos])) {
      throw new JsonSyntaxError(
        'Invalid number — the exponent must contain at least one digit',
        start,
        Math.max(1, pos - start),
        'Write 1e6 or 1e-6.',
      );
    }
    while (isDigit(text[pos])) pos += 1;
  }

  const raw = text.slice(start, pos);
  const after = text[pos];
  if (after !== undefined && !isWhitespace(after) && after !== ',' && after !== ']' && after !== '}') {
    throw new JsonSyntaxError(
      `Unexpected ${describeAt(text, pos)} after the number ${raw}`,
      pos,
      1,
      'Numbers must be separated from other tokens by whitespace or punctuation.',
    );
  }

  return { raw, start, end: pos };
}

/** Read true, false or null and return the position after the literal. */
export function scanLiteral(
  text: string,
  position: number,
  literal: 'true' | 'false' | 'null',
): number {
  if (!text.startsWith(literal, position)) {
    let end = position;
    while (end < text.length && /[A-Za-z0-9_$]/.test(text[end])) end += 1;
    throw new JsonSyntaxError(
      `Invalid literal "${text.slice(position, Math.max(end, position + 1))}"`,
      position,
      Math.max(1, end - position),
      'The only bare literals in JSON are true, false and null.',
    );
  }

  const end = position + literal.length;
  const after = text[end];
  if (after !== undefined && !isWhitespace(after) && after !== ',' && after !== ']' && after !== '}') {
    throw new JsonSyntaxError(
      `Unexpected ${describeAt(text, end)} after "${literal}"`,
      end,
      1,
      'Separate this literal from the next token with whitespace or punctuation.',
    );
  }

  return end;
}
