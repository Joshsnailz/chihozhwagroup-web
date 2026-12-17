// Turns a reply written in Markdown into sentences that can be read aloud.
// Pure functions with no imports, so the tests call them directly.

// Built with the constructor: the compile target predates \p in a literal.
const HAS_WORDS = new RegExp("[\\p{L}\\p{N}]", "u");
const LOWER_CASE = new RegExp("\\p{Ll}", "u");

/** A link or image target, allowing one pair of brackets inside it. */
const TARGET = "\\((?:[^()]|\\([^()]*\\))*\\)";
const IMAGE = new RegExp(`!\\[([^\\]]*)\\]${TARGET}`, "g");
const LINK = new RegExp(`\\[([^\\]]*)\\]${TARGET}`, "g");

// A mark written with a backslash before it is meant as itself. It is moved
// out of the way (to a private-use character) while the marks are removed.
const ESCAPED = /\\([\\`*_{}[\]()#+\-.!>~|])/g;
const HELD = /[\uE000-\uE07F]/g;
const HOLD = 0xe000;

/** True when the text holds a letter or a digit: only such text can be spoken. */
export function hasWords(text: string) {
  return HAS_WORDS.test(text);
}

/**
 * Removes Markdown marks from a piece of a reply and leaves the words the
 * customer reads: a link becomes its text, an image its description, and
 * emphasis, code, heading, quote, list and table marks are dropped.
 */
export function stripMarkdown(text: string): string {
  return text
    .replace(ESCAPED, (_, mark: string) => String.fromCharCode(HOLD + mark.charCodeAt(0)))
    .replace(IMAGE, "$1")
    .replace(LINK, "$1")
    .replace(/<\/?[a-zA-Z][^>]*>/g, "")
    .replace(/^[ \t]*(?:>[ \t]?)+/gm, "")
    .replace(/^[ \t]*#{1,6}[ \t]+/gm, "")
    .replace(/^[ \t]*(?:[-*_][ \t]*){3,}$/gm, "")
    .replace(/^[ \t]*\|?[ \t]*:?-{2,}[ \t:|-]*$/gm, "")
    .replace(/^[ \t]*[-*+][ \t]+(?:\[[ xX]\][ \t]+)?/gm, "")
    .replace(/`+/g, "")
    .replace(/~~/g, "")
    .replace(/\*\*|__/g, "")
    .replace(/(^|[\s(["'])[*_]+(?=\S)/g, "$1")
    .replace(/(\S)[*_]+(?=[\s.,;:!?)\]"']|$)/g, "$1")
    .replace(/[ \t]*\|[ \t]*/g, ", ")
    .replace(/^(?:, )+|(?:, ?)+$/gm, "")
    .replace(HELD, (held) => String.fromCharCode(held.charCodeAt(0) - HOLD))
    .replace(/\s+/g, " ")
    .trim();
}

const FENCE = /^[ \t]*(?:```|~~~)/;
/** Only a list number so far ("1." or "- 2)"): the sentence has not begun. */
const LIST_NUMBER = /^[ \t]*(?:[-*+>][ \t]+)*\d{1,3}[.)]$/;
/** A full stop after one of these does not end a sentence. */
const SHORT_FORM = /(?:^|[\s(])(?:mr|mrs|ms|dr|prof|vs|e\.g|i\.e)\.$/i;

/**
 * The finished sentences of a reply, ready to be spoken, in order.
 *
 * `text` is the whole reply so far and `final` says it will not grow. A
 * sentence is finished when the start of the next one has arrived (so "£1.50"
 * and "e.g. this" are not cut), when its line has ended, or when the reply is
 * final. Each line of a list is a sentence. Code blocks are left out.
 */
export function cutSentences(text: string, final: boolean): string[] {
  const sentences: string[] = [];
  const keep = (piece: string) => {
    const words = stripMarkdown(piece);
    if (hasWords(words)) sentences.push(words);
  };

  const lines = text.split(/\r?\n/);
  let fenced = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const whole = final || i < lines.length - 1;
    if (FENCE.test(line)) {
      // The last line may still be growing into a fence: wait for its end.
      if (!whole) break;
      fenced = !fenced;
      continue;
    }
    if (fenced) continue;

    let start = 0;
    const ending = /[.!?…]+["'”’)\]*_]*\s+(?=\S)/g;
    let match: RegExpExecArray | null;
    while ((match = ending.exec(line))) {
      const next = match.index + match[0].length;
      if (LOWER_CASE.test(line[next])) continue;
      const piece = line.slice(start, next).trimEnd();
      if (LIST_NUMBER.test(piece)) continue;
      const oneStop = match[0][0] === "." && !/[.!?…]/.test(match[0][1]);
      if (oneStop && SHORT_FORM.test(line.slice(start, match.index + 1))) continue;
      keep(piece);
      start = next;
    }
    if (whole) keep(line.slice(start));
  }
  return sentences;
}

/**
 * Cuts text longer than `max` characters into parts no longer than `max`:
 * after a clause mark where one falls in the second half of what fits,
 * otherwise between words, otherwise where the limit falls. A part with no
 * letter or digit in it is left out.
 */
export function splitLong(text: string, max: number): string[] {
  const parts: string[] = [];
  let rest = text.trim();
  while (rest.length > max) {
    const fits = rest.slice(0, max + 1);
    let cut = -1;
    const clause = /[,;:—–]\s/g;
    let match: RegExpExecArray | null;
    while ((match = clause.exec(fits))) cut = match.index + 1;
    if (cut < max / 2) {
      const space = fits.lastIndexOf(" ");
      cut = space > 0 ? space : max;
      // Not between the two halves of one character.
      const before = rest.charCodeAt(cut - 1);
      if (space <= 0 && before >= 0xd800 && before <= 0xdbff) cut -= 1;
    }
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  parts.push(rest);
  return parts.filter(hasWords);
}

/**
 * Follows one reply as it streams in and says which sentences are new.
 *
 * The reply can change under it: the server may withdraw what it sent and
 * write the reply again, and the final text is the record. `update` compares
 * the sentences with those it gave before: `keep` is how many of the earlier
 * ones still stand, and `fresh` are the sentences after them. When `keep` is
 * less than the number given so far, the rest were withdrawn.
 */
export class SentenceFeed {
  private given: string[] = [];

  update(text: string, final: boolean): { keep: number; fresh: string[] } {
    const now = cutSentences(text, final);
    let keep = 0;
    while (keep < this.given.length && keep < now.length && this.given[keep] === now[keep]) {
      keep += 1;
    }
    this.given = now;
    return { keep, fresh: now.slice(keep) };
  }
}
