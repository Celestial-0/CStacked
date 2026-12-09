#!/usr/bin/env bun
import { readFileSync, readdirSync, statSync } from "node:fs";
import type { Stats } from "node:fs";
import { join } from "node:path";

const requiredSections = [
  "Goal",
  "Behavior",
  "Constraints",
  "Non-goals",
  "Decisions",
  "Risks",
  "Acceptance checks",
];
const defaultFilenamePattern = "(?<id>[^-]+)-[a-z0-9]+(?:-[a-z0-9]+)*\\.md";
const defaultIdPattern = "[0-9]+";
const defaultBlockerLabel = "Blocked by";
const usage = `Usage: bun scripts/validate-spec-tickets.ts --spec <file> --tickets <directory> [options]
Options:
  --section <heading>                    Required spec heading; repeat to replace defaults
  --id-pattern <regex>                   Ticket ID rule (default: ${defaultIdPattern})
  --ticket-filename-pattern <regex>       Filename rule with a named (?<id>...) group
  --blocker-label <label>                Ticket dependency line (default: ${defaultBlockerLabel})`;

type GraphOptions = {
  spec: string;
  tickets: string;
  sections: string[];
  idPattern: RegExp;
  idPatternSource: string;
  filenamePattern: RegExp;
  blockerLabel: string;
  blockerPrefix: RegExp;
  blockerLine: RegExp;
};

function errorDetail(error: unknown): string {
  if (error instanceof Error) return "code" in error && error.code != null ? String(error.code) : error.message;
  return String(error);
}

function normalizeHeading(value: string) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function linesOutsideFences(markdown: string) {
  let fence: string | undefined;
  return markdown.split(/\r?\n/).map((line) => {
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})/);
    if (fence) {
      if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length
        && !line.slice(marker[0].length).trim()) fence = undefined;
      return "";
    }
    if (marker) {
      fence = marker[1];
      return "";
    }
    return line;
  });
}

function headings(markdown: string) {
  const result = new Set<string>();
  for (const line of linesOutsideFences(markdown)) {
    const heading = line.match(/^ {0,3}#{1,6}\s+(.+?)\s*#*\s*$/);
    if (heading) result.add(normalizeHeading(heading[1]));
  }
  return result;
}

function parseArguments(args: string[]): GraphOptions | undefined {
  const options: Record<string, string> = {};
  const sections: string[] = [];
  const seen = new Set<string>();
  for (let index = 0; index < args.length;) {
    const name = args[index];
    const value = args[index + 1];
    if (!["--spec", "--tickets", "--section", "--id-pattern", "--ticket-filename-pattern", "--blocker-label"].includes(name)
      || !value || value.startsWith("--")) {
      return undefined;
    }
    if (name === "--section") {
      sections.push(value);
    } else {
      if (seen.has(name)) return undefined;
      seen.add(name);
      options[name] = value;
    }
    index += 2;
  }
  if (!options["--spec"] || !options["--tickets"]) return undefined;
  const idPatternSource = options["--id-pattern"] ?? defaultIdPattern;
  const filenamePatternSource = options["--ticket-filename-pattern"] ?? defaultFilenamePattern;
  const blockerLabel = (options["--blocker-label"] ?? defaultBlockerLabel).trim();
  if (!blockerLabel || /[:\r\n]/.test(blockerLabel) || !filenamePatternSource.includes("(?<id>")) return undefined;
  try {
    return {
      spec: options["--spec"],
      tickets: options["--tickets"],
      sections: sections.length ? sections : requiredSections,
      idPattern: new RegExp(`^(?:${idPatternSource})$`),
      idPatternSource,
      filenamePattern: new RegExp(`^(?:${filenamePatternSource})$`),
      blockerLabel,
      blockerPrefix: new RegExp(`^\\s*${escapeRegExp(blockerLabel)}(?=\\s|:|$)`, "i"),
      blockerLine: new RegExp(`^\\s*${escapeRegExp(blockerLabel)}\\s*:\\s*(.*?)\\s*$`, "i"),
    };
  } catch {
    return undefined;
  }
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function validate({ spec: specPath, tickets: ticketsPath, sections, idPattern, idPatternSource, filenamePattern, blockerLabel, blockerPrefix, blockerLine }: GraphOptions) {
  const errors: string[] = [];
  let spec: string;
  try {
    spec = readFileSync(specPath, "utf8");
  } catch (error) {
    errors.push(`${specPath}: cannot read spec file (${errorDetail(error)})`);
    return { errors, count: 0 };
  }
  const presentSections = headings(spec);
  for (const section of sections) {
    if (!presentSections.has(normalizeHeading(section))) {
      errors.push(`${specPath}: missing required section "${section}"`);
    }
  }

  let ticketDirectory: Stats;
  try {
    ticketDirectory = statSync(ticketsPath);
  } catch (error) {
    errors.push(`${ticketsPath}: cannot read ticket directory (${errorDetail(error)})`);
    return { errors, count: 0 };
  }
  if (!ticketDirectory.isDirectory()) {
    errors.push(`${ticketsPath}: ticket path must be a directory`);
    return { errors, count: 0 };
  }

  let filenames: string[];
  try {
    filenames = readdirSync(ticketsPath)
      .filter((filename) => /\.md$/i.test(filename))
      .sort((left, right) => left < right ? -1 : left > right ? 1 : 0);
  } catch (error) {
    errors.push(`${ticketsPath}: cannot list ticket files (${errorDetail(error)})`);
    return { errors, count: 0 };
  }
  if (!filenames.length) errors.push(`${ticketsPath}: no Markdown ticket files found`);
  const identifiers = new Map<string, string>();
  const blockerReferences = new Map<string, string[]>();
  for (const filename of filenames) {
    const path = join(ticketsPath, filename);
    const filenameMatch = filenamePattern.exec(filename);
    const id = filenameMatch?.groups?.id;
    if (id === undefined) {
      errors.push(`${path}: filename does not match --ticket-filename-pattern`);
      continue;
    }
    if (!idPattern.test(id)) {
      errors.push(`${path}: invalid ticket identifier "${id}"; it does not match --id-pattern "${idPatternSource}"`);
      continue;
    }
    if (identifiers.has(id)) {
      errors.push(`${path}: duplicate ticket identifier "${id}" also used by ${identifiers.get(id)}`);
      continue;
    }
    identifiers.set(id, path);
    let markdown: string;
    try {
      markdown = readFileSync(path, "utf8");
    } catch (error) {
      errors.push(`${path}: cannot read ticket file (${errorDetail(error)})`);
      continue;
    }
    const blockerLines = linesOutsideFences(markdown).filter((line) => blockerPrefix.test(line));
    if (blockerLines.length !== 1) {
      const status = blockerLines.length ? "malformed" : "missing";
      errors.push(`${path}: ${status} blocker line for "${blockerLabel}"; use "none" or comma-separated ticket identifiers`);
      continue;
    }
    const parsedBlockerLine = blockerLine.exec(blockerLines[0]);
    if (!parsedBlockerLine) {
      errors.push(`${path}: malformed blocker line for "${blockerLabel}"; use "none" or comma-separated ticket identifiers`);
      continue;
    }
    const blockerValue = parsedBlockerLine[1].trim();
    if (/^none$/i.test(blockerValue)) {
      blockerReferences.set(id, []);
      continue;
    }
    const references = blockerValue.split(",").map((reference) => reference.trim());
    if (!blockerValue || references.some((reference) => !idPattern.test(reference))
      || new Set(references).size !== references.length) {
      errors.push(`${path}: malformed blocker line for "${blockerLabel}"; use "none" or comma-separated ticket identifiers`);
      continue;
    }
    blockerReferences.set(id, references);
  }
  for (const [id, references] of blockerReferences) {
    for (const reference of references) {
      if (!identifiers.has(reference)) {
        errors.push(`${identifiers.get(id)}: blocker reference "${reference}" does not match a ticket identifier`);
      }
    }
  }
  const visitState = new Map<string, 1 | 2>();
  const traversal: string[] = [];
  const reportedCycles = new Set<string>();
  function visit(id: string) {
    visitState.set(id, 1);
    traversal.push(id);
    for (const dependency of blockerReferences.get(id) ?? []) {
      if (!identifiers.has(dependency)) continue;
      if (!visitState.has(dependency)) {
        visit(dependency);
      } else if (visitState.get(dependency) === 1) {
        const start = traversal.indexOf(dependency);
        const cycle = [...traversal.slice(start), dependency];
        const members = cycle.slice(0, -1);
        const rotation = members
          .map((_, index) => [...members.slice(index), ...members.slice(0, index)])
          .sort((left, right) => left.join("\0") < right.join("\0") ? -1 : left.join("\0") > right.join("\0") ? 1 : 0)[0];
        const signature = rotation.join("\0");
        if (!reportedCycles.has(signature)) {
          reportedCycles.add(signature);
          errors.push(`${identifiers.get(id)}: dependency cycle: ${cycle.join(" -> ")}`);
        }
      }
    }
    traversal.pop();
    visitState.set(id, 2);
  }
  for (const id of identifiers.keys()) {
    if (!visitState.has(id)) visit(id);
  }
  return { errors, count: filenames.length };
}

export type GraphResult = { status: 0 | 1 | 2; stdout: string; stderr: string };

/** Run the same parser, filesystem validation, and diagnostics as the CLI. */
export function runSpecTicketGraph(args: string[]): GraphResult {
  if (args.length === 1 && args[0] === "--help") {
    return { status: 0, stdout: `${usage}\n`, stderr: "" };
  }
  const options = parseArguments(args);
  if (!options) {
    return { status: 2, stdout: "", stderr: `${usage}\n` };
  }
  try {
    const result = validate(options);
    if (result.errors.length) {
      const errors = [...new Set(result.errors)].sort();
      return { status: 1, stdout: "", stderr: `FAIL spec/ticket graph (${errors.length} errors)\n${errors.join("\n")}\n` };
    }
    return { status: 0, stdout: `PASS spec/ticket graph: ${result.count} ticket(s) checked.\n`, stderr: "" };
  } catch (error) {
    return { status: 1, stdout: "", stderr: `FAIL spec/ticket graph: ${errorDetail(error)}\n` };
  }
}

if (import.meta.main) {
  const result = runSpecTicketGraph(process.argv.slice(2));
  process.stdout.write(result.stdout);
  process.stderr.write(result.stderr);
  process.exitCode = result.status;
}
