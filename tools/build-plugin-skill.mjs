#!/usr/bin/env node
// Builds skills/sian/ for the Claude Code plugin: the English instructions under their plain names,
// plus the files the skill reads or runs. Plugins are installed worldwide, so the plugin ships English;
// npx installs pick ko or en per machine. Run after editing any source file: node tools/build-plugin-skill.mjs
// (test/install-skill.test.mjs fails when skills/sian/ is out of date).
import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { localizedSource } from '../manifest.mjs';

export const PLUGIN_LANG = 'en';
export const PLUGIN_SKILL_FILES = ['SKILL.md', 'BASE_PROMPT.md', 'IMAGE_TOOLS.md', 'RUNNER.md', 'QUALITY.md', 'STUDENT_SCREEN_REVIEW.md', 'review.example.json', 'compare.mjs', 'fit.mjs', 'ds.mjs'];

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const pluginSkillDir = join(root, 'skills', 'sian');
export const pluginSource = file => join(root, localizedSource(file, PLUGIN_LANG));

export async function buildPluginSkill() {
  await mkdir(pluginSkillDir, { recursive: true });
  for (const file of PLUGIN_SKILL_FILES) await copyFile(pluginSource(file), join(pluginSkillDir, file));
  return PLUGIN_SKILL_FILES;
}

export async function stalePluginFiles() {
  const stale = [];
  for (const file of PLUGIN_SKILL_FILES) {
    const [want, have] = await Promise.all([readFile(pluginSource(file)), readFile(join(pluginSkillDir, file)).catch(() => null)]);
    if (!have || !want.equals(have)) stale.push(file);
  }
  return stale;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = await buildPluginSkill();
  console.log(`skills/sian: ${files.length} files (${PLUGIN_LANG})`);
}
