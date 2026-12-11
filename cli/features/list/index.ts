import { loadBundledCollection, readPackageMetadata } from "../../core/collection.ts";
import { CANONICAL_CSTACKED_CATEGORIES, compareUtf8, type DiscoveredSkill } from "../../core/inventory/index.ts";

export interface CategorySkillGroup {
  readonly category: string;
  readonly skills: readonly DiscoveredSkill[];
}

export interface BundledSkillListing {
  readonly packageName: string;
  readonly packageVersion: string;
  readonly totalCount: number;
  readonly groups: readonly CategorySkillGroup[];
  readonly skills: readonly DiscoveredSkill[];
}

export function listBundledSkills(packageRoot: string): BundledSkillListing {
  const metadata = readPackageMetadata(packageRoot);
  const skills = loadBundledCollection(packageRoot);

  const byCategory = Map.groupBy(skills, (skill) => skill.category);
  const orderedCategories: string[] = CANONICAL_CSTACKED_CATEGORIES.filter((category) => byCategory.has(category));
  const extraCategories = new Set(byCategory.keys()).difference(new Set(orderedCategories));
  orderedCategories.push(...Array.from(extraCategories).toSorted(compareUtf8));

  const groups: CategorySkillGroup[] = orderedCategories.map((category) => ({
    category,
    skills: (byCategory.get(category) ?? []).toSorted((a, b) => compareUtf8(a.id, b.id)),
  }));

  return {
    packageName: metadata.name,
    packageVersion: metadata.version,
    totalCount: skills.length,
    groups,
    skills,
  };
}
