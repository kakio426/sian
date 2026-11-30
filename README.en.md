# sian: image mock first, built to match, checked on real screens

[한국어](README.md) | English

Ask an AI coding agent to "make this screen better" and you get the same safe UI every time, and even a build that matches its mock often looks small and empty on a big monitor. `sian` (Korean for *design mock*) makes the agent **generate an image mock first, build to match it, overlay the real screen on the mock, then check text size and fill at real screen sizes and fix what fails**. It works in Codex and Claude Code. Codex uses its built-in image generation; Claude Code needs an [image tool](#image-generation) such as the Canva connector.

```sh
npx github:kakio426/sian
```

## Same screen, same prompt, different result

Every example starts from the same early-stage screen with one prompt: "Improve this screen", captured at real screen sizes (desktop 1920×1080, mobile 430×932). The middle column is the same agent improving the code directly, without sian. It was finished before any mock existed and is a genuine best effort, not a strawman.

![Landing page: before, plain AI agent, sian](docs/showcase/landing-en.jpg)

![Flower shop admin dashboard: before, plain AI agent, sian](docs/showcase/dashboard-en.jpg)

![Elementary science quiz: before, plain AI agent, sian](docs/showcase/quiz-en.jpg)

<img src="docs/showcase/mobile-en.jpg" width="640" alt="Habit tracker mobile app: before, plain AI agent, sian">

**Where the difference comes from.** Left alone, the agent keeps the original structure and dresses it in cards, gradients and emoji. With sian, an image model redesigns the whole screen first. The structure changes, and a visual that says what the product is shows up: a laptop with real notes, a flower shop, the experiment scene, morning light. The built screen is then compared with the mock and fixed until it matches.

**Where it barely helps.** Settings and form screens, where most of the content is fixed fields, gain little. In this example the mock drew extra sidebar menu items. sian never ships information the mock invented, so the sidebar stays sparse and the result is about even with the plain agent.

![Settings screen: before, plain AI agent, sian](docs/showcase/settings-en.jpg)

## Matching the mock isn't enough on a real screen

Our first builds matched the mock only at its own size (1280×720). Opened on a big monitor they sat small in one corner with small text. Same mock, same artwork, only the build rules changed:

![Dashboard: old rules vs current rules](docs/showcase/dashboard-fit-en.jpg)

![Landing page: old rules vs current rules](docs/showcase/landing-fit-en.jpg)

Checked at 10 target sizes (two desktop, two mobile), **the plain agent passed 1, sian with the old rules 2, and sian now 10**. Per-size numbers are on the [intro page](https://kakio426.github.io/sian/?lang=en#real-screens).

- Caveat: the thresholds are sian's own ([fit.mjs](#real-screen-check-fit)) and the plain agent was never told about them, so this is **a yardstick that favours sian**.
- Pixel difference from the mock went up (for example dashboard 2.26% → 7.12%) because text grew and spacing tightened for readability. Layout, colours and artwork match the mock.

We also tried **a project with a design system**. The plain agent read the tokens in the code and respected them on its own, so sian does not claim to be what keeps your design system. It adds the design system's look (radii, flat cards) to the mock step and an automatic off-token colour check.

How the examples were made, round-by-round numbers, what was fixed in each mock, and the limits are in [docs/showcase](docs/showcase/README.md).

## What it does

- Run it with no request and it analyses the current screen and proposes its own redesign. Add a request and it follows that.
- After the mock, it picks how to build it: **scene image**, **separated assets**, or **UI-first**. Pictures stay pictures, and text and controls are real, accessible HTML.
- Typos, garbled letters and invented facts in the mock are corrected to the real copy and logged.
- At each real screen size it checks **text size, how much of the width the content uses, empty bands and horizontal scroll**, and only passes when they hold.
- Completion is evidence-gated. It needs a side-by-side, an overlay and a resolved difference list against a scored rubric with per-item minimums. "Looks done" is not done.
- For screens students operate directly, it also checks student usability: the first action, answers vs. navigation, no early answer reveal, and feedback.

## Install

Requires Node 20+.

```sh
npx github:kakio426/sian
```

| Tool | Installed to | Run |
|---|---|---|
| Codex | `~/.agents/skills/sian` | `$sian improve this screen` |
| Claude Code | `~/.claude/skills/sian` | `/sian improve this screen` |

- One tool only: `npx github:kakio426/sian --target claude` (or `--target codex`)
- With team rules: `npx github:kakio426/sian --profile ./our-team.md`
- Instruction language: `--lang en` or `--lang ko`. A first install follows the system language (Korean gives ko, anything else en); updates keep the installed language. The Claude Code plugin ships the English instructions. Either way the agent replies in the language you write in.
- Update: run the same command again. Use `npx --yes github:kakio426/sian@main` to force the latest. The installed profile is kept.
- Check the install: `npx github:kakio426/sian doctor`

### As a Claude Code plugin

On Claude Code 2.1.275 or later you can install it as a plugin instead and manage updates from the plugin menu:

```text
/plugin install sian --marketplace kakio426/sian
```

On older versions run `/plugin marketplace add kakio426/sian`, then `/plugin install sian@kakio426`. A plugin install runs as `/sian:sian`, and also as `/sian` when no other command has that name. If you also installed with npx, bare `/sian` goes to the npx copy, so pick one. Codex has no plugins; use npx there.

### Image generation

The image mock is the point of sian, so it needs a real image generator. It never substitutes code or an HTML page for the mock.

- **Codex**: uses its built-in image generation. Nothing to connect.
- **Claude Code**: has no built-in image generation, so connect a tool.
  - **Canva connector**: every example above was made with it. Connect Canva under Settings → Connectors on claude.ai and Claude Code signed in to the same account can use it. Your Canva plan may limit how many images you can generate.
  - Any other image-generation MCP server (`claude mcp add …`) works too.
  - Without one, sian stops and tells you before analysing or building anything. Hand it a mock image made elsewhere and say "build this mock" to continue.
- Per-tool steps (getting full-size images out of Canva, supported aspect ratios, what to check with other MCPs) are in [IMAGE_TOOLS.md](IMAGE_TOOLS.md). The skill follows them.
- Check with `npx github:kakio426/sian doctor`.

## Usage

```text
/sian                          # improve the current screen (mock → build → compare)
/sian make the home page warmer  # follow a specific request
/sian mock only                # stop after the image mock and wait
/sian build this mock          # implement an approved mock
/sian turn this title into an image   # replace a label with a transparent lettering image
```

In Codex use `$sian` instead of `/sian`.

## Compare script

`compare.mjs` turns a mock and a capture into evidence. It has no dependencies. It reads PNG directly and converts JPEG/WebP with sips, ImageMagick or ffmpeg.

```sh
node compare.mjs mock.png capture.png --out ./compare-home
```

| Output | What it is |
|---|---|
| `side-by-side.png` | mock (left) and real screen (right) at the same size |
| `overlay.png` | semi-transparent overlay |
| `diff.png` | changed pixels in red, difference regions boxed as D1, D2… |
| `report.json` | input/output SHA-256, compared size, region positions and sizes (px and %), brightness direction, draft difference entries |

- If the aspect ratios differ by more than 1%, it stops with exit code 2 instead of stretching or cropping. Use `--fit contain` only when letterboxing is acceptable.
- Anti-aliasing, JPEG noise and sub-pixel shifts are ignored by default (`--shift 1`).
- Pixel metrics tell you where to look. They are not a score or a pass verdict.

## Real-screen check (fit)

A screen matched perfectly to its mock can still sit small in one corner of a real monitor, or use text that is too small. `fit.mjs` takes a capture and DOM text metrics for each target size and says pass or fail.

```sh
node fit.mjs --snippet                                  # code to run in the browser for text metrics
node fit.mjs capture-1920x1080.png --dom dom.json --out fit.json
```

Desktop thresholds: content spans at least 60% of the width, side gaps balanced within 15 points, at most 25% empty at the bottom, body text median at least 16px, at most 10% of text under 14px, nothing under 12px, no horizontal scroll. Mobile thresholds are stricter on width and slightly looser on body size. sian only counts a screen as done when every target size passes (default 1920×1080, 1366×768 and 390×844 for mobile). Text made larger than the mock to meet the floor is logged, not penalised.

## Design-system mode

In a product with set colours, fonts and components, a mock that ignores them is a problem. When a project has a design system, sian **proposes new structure and layout but takes colours, fonts, radii and component shapes from the design system**.

```sh
node ds.mjs scan <target screen folder> --out ds.json --brief ds-brief.md --sheet ds-sheet.html
node ds.mjs check ds.json <changed files…> --changed
```

- **scan** reads CSS variables (`:root`, shadcn style included), `<style>` blocks in HTML/Vue/Svelte, Tailwind config, token JSON (`$value`) and the component library in `package.json`, skipping build output and `node_modules`. When several apps in one repository are mixed, it warns you to narrow the scope to the target screen's folder.
- **brief / sheet**: `ds-brief.md` is the summary that goes into the mock prompt. `ds-sheet.html` shows the tokens on one page; capture it and pass it as a reference image for mock generation.
- **check** finds colour values in your code that are not tokens and names the nearest token. With `--changed` it only checks the lines changed since the last commit (git), so existing off-token colours don't block you. Pass allowed exceptions with `--allow`.
- In design-system mode the work only counts as done when this check passes. Differences from the mock caused by following the design system are logged, not penalised.

## Profiles

The public skill holds only general rules. Add brand, characters, your own QA harness or target screen sizes as a profile.

1. Install profile: `--profile ./my-team.md` is stored as `PROFILE.md` in the skill folder and survives updates.
2. Project profile: `.sian/PROFILE.md` in the target repo applies to that project and wins over the install profile.

Profiles can add or tighten rules but cannot weaken the image-first, evidence-gated core. See [examples/PROFILE.example.md](examples/PROFILE.example.md).

## Click editor

Click an element on your local preview, press **Change**, type one line (or nothing), and the request goes to the Codex or Claude Code chat you're in. The run goes mock → code → check on the real screen. **To image** turns a selected label into a lettering image.

- **Attach to any web app** (Next.js, Vite, React, Vue, server-rendered) without editing files: `node cli.mjs inject` prints a snippet and a bookmarklet. The agent runs the snippet in the page with its own browser tool, or you save the `javascript:` bookmarklet and click it on the page. It only works on the origin given in `--url`, and you re-attach after a full reload. Pages with a strict CSP that blocks external scripts can't be attached. Static HTML previews can still use `--preview-root` with `node cli.mjs attach`.
- **Codex**: the local server posts requests into the current chat with `codex queue`.
- **Claude Code**: start the server with `--agent claude`. The agent keeps `node cli.mjs wait` running in the background to pick requests up. In the desktop app the agent resumes automatically when a request arrives. In the terminal CLI, automatic resume from an idle chat is not documented. If it doesn't resume, say "check editor requests" and queued requests are delivered.

Details are in the Korean [README](README.md#브라우저-클릭-편집기) and [RUNNER.md](RUNNER.md).

## Limits

- Mocks take longer than a quick CSS tweak. For small fixes, just edit the code.
- Form-heavy screens gain little (see above).
- Generated assets can look soft, and fonts won't exactly match the mock.
- Completion checks verify that evidence exists and is consistent. Aesthetic judgement still comes from the agent looking at the real screen.
- Operating systems: the automated tests pass on macOS, Windows and Linux. Real use was checked on macOS; using it with Codex or Claude Code on Windows and Linux has not been checked by hand yet. On Windows, comparing JPEG or WebP needs ImageMagick (`magick`) or ffmpeg.

## License

MIT
