// Shared file lists for the installer, doctor and tests.
export const SKILL = 'sian';

// Copied into ~/.agents/skills/sian and ~/.claude/skills/sian.
export const SKILL_FILES = ['SKILL.md', 'BASE_PROMPT.md', 'RUNNER.md', 'README.md', 'QUALITY.md', 'STUDENT_SCREEN_REVIEW.md', 'review.example.json', 'compare.mjs', 'fit.mjs', 'ds.mjs', 'IMAGE_TOOLS.md'];

// Language variants: installed under the plain name when --lang selects them.
export const LANGS = ['ko', 'en'];
export const LOCALIZED = {
  en: { 'SKILL.md': 'SKILL.en.md', 'BASE_PROMPT.md': 'BASE_PROMPT.en.md', 'IMAGE_TOOLS.md': 'IMAGE_TOOLS.en.md', 'README.md': 'README.en.md' },
};
export const localizedSource = (file, lang) => LOCALIZED[lang]?.[file] ?? file;

// Written by the installer next to the skill files.
export const GENERATED_FILES = ['LOCATION.md', 'PROFILE.md'];

// Everything the click editor and skill need at run time (tests excluded). Must match package.json "files".
export const RUNTIME_FILES = [
  'package.json', 'LICENSE', 'README.md', 'README.en.md', 'AGENTS.md', 'DESIGN.md', 'VERIFICATION.md',
  'SKILL.md', 'SKILL.en.md', 'BASE_PROMPT.md', 'BASE_PROMPT.en.md', 'IMAGE_TOOLS.md', 'IMAGE_TOOLS.en.md', 'RUNNER.md', 'QUALITY.md', 'STUDENT_SCREEN_REVIEW.md', 'review.example.json',
  'cli.mjs', 'commands.mjs', 'compare.mjs', 'doctor.mjs', 'ds.mjs', 'fit.mjs', 'install-skill.mjs', 'manifest.mjs', 'overlay.js', 'quality.mjs',
  'server.mjs', 'store.mjs', 'student-screen-review.mjs', 'examples/PROFILE.example.md',
];
