import { inputError } from "../errors.ts";
import { MAX_NESTING, nestingError } from "../nesting.ts";
import { outside, type Source } from "./common.ts";
import { LineReader, readKeywordLine, readLabel } from "./line-reader.ts";

/** Describes one participant of a sequence diagram. */
export interface Participant {
  id: string;
  label: string;
  line: number;
}

/** Describes one message that one participant sends to another. */
export interface MessageEvent {
  kind: "message";
  from: string;
  to: string;
  token: string;
  dashed: boolean;
  arrowhead: boolean;
  text: string;
  activateTarget: boolean;
  deactivateSource: boolean;
  line: number;
}

/** Describes one note that sits left of, right of or over participants. */
export interface NoteEvent {
  kind: "note";
  position: "left" | "right" | "over";
  ids: string[];
  text: string;
  line: number;
}

/** Describes one explicit activation of a participant. */
export interface ActivateEvent {
  kind: "activate";
  id: string;
  line: number;
}

/** Describes one explicit deactivation of a participant. */
export interface DeactivateEvent {
  kind: "deactivate";
  id: string;
  line: number;
}

/** Describes one labelled branch that a block event holds. */
export interface Branch {
  label: string;
  line: number;
  events: SeqEvent[];
}

/** Describes one loop, alt or par block that groups nested events. */
export interface BlockEvent {
  kind: "block";
  type: "loop" | "alt" | "par";
  line: number;
  branches: Branch[];
}

/** Unites every event that a sequence diagram can hold. */
export type SeqEvent = MessageEvent | NoteEvent | ActivateEvent | DeactivateEvent | BlockEvent;

/** Holds the participants and the events of a parsed sequence diagram. */
export interface SequenceModel {
  participants: Participant[];
  events: SeqEvent[];
}

/** One participant id: a letter or an underscore, then letters, digits and underscores, with hyphens between them. */
const ID_SOURCE = "[A-Za-z_][A-Za-z0-9_]*(?:-[A-Za-z0-9_]+)*";
const ACTIVATION_RE = new RegExp(`^(activate|deactivate)[ \\t]+(${ID_SOURCE})$`);
const END_RE = /^end$/;
const SUPPORTED_BLOCKS = ["loop", "alt", "par"] as const;
const BRANCH_WORDS = ["else", "and"] as const;
const UNSUPPORTED_BLOCKS = ["opt", "critical", "break", "rect"] as const;
const ANY_BLOCK = [...SUPPORTED_BLOCKS, ...UNSUPPORTED_BLOCKS];
const NOTE_PLACES = ["left of", "right of", "over"] as const;
const PARTICIPANT_WORDS = ["participant", "actor"] as const;
/** The arrows of a message, a longer arrow before its prefix. */
const ARROWS = ["-->>", "->>", "-->", "->"] as const;

/** Parses the lines of a sequence diagram into its participants and events. */
export function parseSequenceDiagram(src: Source): SequenceModel {
  const participants: Participant[] = [];
  const byId = new Map<string, Participant>();
  const active = new Map<string, number>();
  const rootEvents: SeqEvent[] = [];
  const blocks: BlockEvent[] = [];
  // The column of the line that opened each block, for the error of a block that no end line closes.
  const openedAt = new Map<BlockEvent, number>();
  let skipDepth = 0;

  const activeOf = (id: string): number => active.get(id) ?? 0;

  const ensure = (id: string, createdOn: number): void => {
    const existing = byId.get(id);
    if (existing) return;
    const participant: Participant = { id, label: id, line: createdOn };
    byId.set(id, participant);
    participants.push(participant);
  };

  const container = (): SeqEvent[] => {
    const top = blocks[blocks.length - 1];
    if (!top) return rootEvents;
    const branch = top.branches[top.branches.length - 1];
    return branch ? branch.events : rootEvents;
  };

  for (const row of src.lines) {
    const line = row.number;
    const text = row.text;

    if (skipDepth > 0) {
      if (readKeywordLine(text, ANY_BLOCK) !== undefined) skipDepth += 1;
      else if (text === "end") skipDepth -= 1;
      continue;
    }

    const p = readParticipant(text);
    if (p) {
      const { id, alias } = p;
      const existing = byId.get(id);
      if (existing) {
        if (alias !== undefined) existing.label = alias.trim();
      } else {
        const participant: Participant = { id, label: alias !== undefined ? alias.trim() : id, line };
        byId.set(id, participant);
        participants.push(participant);
      }
      continue;
    }

    let m = ACTIVATION_RE.exec(text);
    if (m) {
      const id = m[2]!;
      if (m[1] === "activate") {
        ensure(id, line);
        active.set(id, activeOf(id) + 1);
        container().push({ kind: "activate", id, line });
      } else if (activeOf(id) === 0) {
        outside(src, row, id + " is not active");
      } else {
        active.set(id, activeOf(id) - 1);
        container().push({ kind: "deactivate", id, line });
      }
      continue;
    }

    const note = readNote(text);
    if (note) {
      const { where, second } = note;
      if (where !== "over" && second !== undefined) {
        outside(src, row, "a note on the left or right names one participant");
        continue;
      }
      const ids: string[] = [note.first];
      if (second !== undefined) ids.push(second);
      for (const id of ids) ensure(id, line);
      container().push({
        kind: "note",
        position: where === "left of" ? "left" : where === "right of" ? "right" : "over",
        ids,
        text: note.body.trim(),
        line,
      });
      continue;
    }

    const opener = readKeywordLine(text, SUPPORTED_BLOCKS);
    if (opener) {
      const label = opener.rest.trim();
      const block: BlockEvent = {
        kind: "block",
        type: opener.word,
        line,
        branches: [{ label, line, events: [] }],
      };
      if (blocks.length >= MAX_NESTING) throw nestingError("sequence diagram", line, row.column);
      container().push(block);
      blocks.push(block);
      openedAt.set(block, row.column);
      continue;
    }

    const branch = readKeywordLine(text, BRANCH_WORDS);
    if (branch) {
      const word = branch.word;
      const needed = word === "else" ? "alt" : "par";
      const top = blocks[blocks.length - 1];
      if (!top || top.type !== needed) {
        outside(src, row, word + " has no open " + needed + " block");
        continue;
      }
      top.branches.push({ label: branch.rest.trim(), line, events: [] });
      continue;
    }

    if (END_RE.test(text)) {
      const top = blocks[blocks.length - 1];
      if (!top) {
        outside(src, row, "end has no open block");
        continue;
      }
      blocks.pop();
      continue;
    }

    if (readKeywordLine(text, UNSUPPORTED_BLOCKS) !== undefined) {
      outside(src, row, "a block is outside the supported grammar");
      skipDepth = 1;
      continue;
    }

    const message = readMessage(text);
    if (message) {
      const { from, token, marker, to } = message;
      const body = message.body.trim();
      if (body === "") {
        outside(src, row, "a message has no text");
        continue;
      }
      if (marker === "-" && activeOf(from) === 0) {
        outside(src, row, from + " is not active");
        continue;
      }
      ensure(from, line);
      ensure(to, line);
      let activateTarget = false;
      let deactivateSource = false;
      if (marker === "+") {
        active.set(to, activeOf(to) + 1);
        activateTarget = true;
      } else if (marker === "-") {
        active.set(from, activeOf(from) - 1);
        deactivateSource = true;
      }
      container().push({
        kind: "message",
        from,
        to,
        token,
        dashed: token.startsWith("--"),
        arrowhead: token.endsWith(">>"),
        text: body,
        activateTarget,
        deactivateSource,
        line,
      });
      continue;
    }

    outside(src, row, "a construct is outside the supported grammar");
  }

  let open = blocks.pop();
  while (open) {
    if (src.lenient) {
      src.warnings.push(
        "line " + open.line + ": the " + open.type + " block is not closed by an end line; it runs to the end of the source",
      );
    } else {
      throw inputError(open.line, "the " + open.type + " block is not closed by an end line", openedAt.get(open));
    }
    open = blocks.pop();
  }

  if (participants.length === 0) {
    throw inputError(src.headerLine, "the diagram holds no participant or message", src.headerColumn);
  }

  return { participants, events: rootEvents };
}

/** Reads `participant ID [as label]` or `actor ID [as label]`. Returns the id and the label text, if any. */
function readParticipant(text: string): { id: string; alias: string | undefined } | undefined {
  const r = new LineReader(text);
  if (r.oneOf(PARTICIPANT_WORDS) === undefined || r.blanks() === 0) return undefined;
  const id = r.id(true);
  if (id === undefined) return undefined;
  if (r.atEnd()) return { id, alias: undefined };
  if (r.blanks() === 0 || !r.literal("as") || r.blanks() === 0) return undefined;
  const alias = r.rest();
  return alias === undefined || alias === "" ? undefined : { id, alias };
}

/** Reads `Note left of|right of|over ID[, ID] : text`. */
function readNote(text: string): { where: (typeof NOTE_PLACES)[number]; first: string; second: string | undefined; body: string } | undefined {
  const r = new LineReader(text);
  if (!r.literal("Note") || r.blanks() === 0) return undefined;
  const where = r.oneOf(NOTE_PLACES);
  if (where === undefined || r.blanks() === 0) return undefined;
  const first = r.id(true);
  if (first === undefined) return undefined;
  r.blanks();
  let second: string | undefined;
  if (r.literal(",")) {
    r.blanks();
    second = r.id(true);
    if (second === undefined) return undefined;
  }
  const body = readLabel(r, 0);
  return body === undefined ? undefined : { where, first, second, body };
}

/**
 * Reads `ID [blanks] arrow [blanks] [+|-] [blanks] ID [blanks] : text`. Each run of blanks has one reader, so no
 * run can split in more than one way. The text can be empty.
 */
function readMessage(text: string): { from: string; token: string; marker: string; to: string; body: string } | undefined {
  const r = new LineReader(text);
  const from = r.id(true);
  if (from === undefined) return undefined;
  r.blanks();
  const token = r.oneOf(ARROWS);
  if (token === undefined) return undefined;
  r.blanks();
  const marker = r.oneOf(["+", "-"]) ?? "";
  if (marker !== "") r.blanks();
  const to = r.id(true);
  if (to === undefined) return undefined;
  r.blanks();
  if (!r.literal(":")) return undefined;
  const body = r.rest();
  return body === undefined ? undefined : { from, token, marker, to, body };
}
