import { parseDisplayArgs } from "../../shell/arguments.ts";
import type { CliCommand } from "../../shell/command.ts";
import { EXIT_SUCCESS } from "../../shell/options.ts";
import { listBundledSkills, type BundledSkillListing } from "./index.ts";

const LIST_HELP = [
  "Usage: cstacked list [options]",
  "",
  "List all bundled CStacked skills grouped by category.",
  "",
  "Options:",
  "  -h, --help  Show help",
  "",
].join("\n");

function formatListOutput(listing: BundledSkillListing): string {
  const lines: string[] = [`CStacked skills (${listing.totalCount}):`];
  for (const group of listing.groups) {
    lines.push("", `${group.category} (${group.skills.length}):`);
    for (const skill of group.skills) lines.push(`  ${skill.id}`);
  }
  lines.push("");
  return lines.join("\n");
}

export const listCommand: CliCommand = {
  name: "list",
  summary: "List bundled CStacked skills grouped by category",
  help: LIST_HELP,
  run(argv, { options, writeOut }) {
    if (parseDisplayArgs(argv).help) {
      writeOut(LIST_HELP);
      return EXIT_SUCCESS;
    }
    writeOut(formatListOutput(listBundledSkills(options.packageRoot)));
    return EXIT_SUCCESS;
  },
};
