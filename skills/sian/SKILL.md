---
name: sian
description: Goes from a real image mock through implementation and browser comparison, and picks the build approach that fits the screen (scene image, separated assets, or UI-first). Run with no arguments to auto-improve the current target, or add a request to improve it based on that request. Also used to connect the image-based click editor, convert text into a transparent image, and implement an approved mock. On learning screens and general web UI, it puts shared components and whole-screen proportions and spacing first.
---

# From image mock to real screen

The user's request and the project's instructions take precedence over this skill. Decide each screen's new visual direction as an image first, then compare mock and implementation until the screen works for real. First identify the repo's source files and what is official versus demo. Preserve existing unfinished work and separate services.

## Project profile

At start, if any of the following profiles exist, read all of them and follow them in addition to this skill's rules. A later one takes precedence over an earlier one.

1. `PROFILE.md` in the installed skill folder (rules shared by a team or organization; added at install time with `--profile`)
2. `.sian/PROFILE.md` in the target repo (project-specific rules: brand, characters, review harness, screen sizes, etc.)

A profile can add or refine rules but cannot weaken the image mock requirement, evidence-based review, or completion conditions. If there is no profile, proceed with this skill alone.

## Run modes

- `$sian` (Codex) or `/sian` (Claude Code) alone: identify the target screen or selected area in the current chat and improve it automatically. Do not ask again what to improve. Confirm the target only when several sources or screens genuinely cannot be told apart. Run mock image generation → implementation → real browser review as one continuous pass.
- `$sian <requested change>` / `/sian <requested change>`: run the same loop based on the entered request. The user does not need to repeat "make an image mock and implement it" every time.
- 'mock only' / 'show me the mock first and I'll decide': make the image and wait for the user to apply it. Do not turn an explicit wait into automatic application.
- 'build this mock': start implementation and review from an existing image the user approved.
- 'convert to image': generate a transparent-background lettering image that draws the selected short string exactly, then replace only that label in the code. Preserve alt/aria-label, events, state, and the existing slot size.
- Editing directly in the browser: follow the installed local program's README.md and RUNNER.md. Codex puts requests into the current chat with the server's `--thread`. Claude Code runs the server with `--agent claude`, then keeps `cli.mjs wait` running in the background to receive requests (RUNNER.md, the 'Claude Code 연결' (Claude Code connection) section, in Korean). Run from the root of the installed repo. If the installed skill folder has LOCATION.md, check the actual repo and CLI path first. If installed as a Claude Code plugin, the run repo is `${CLAUDE_PLUGIN_ROOT}`. This path changes on update, so the editor server keeps its records with `--state "${CLAUDE_PLUGIN_DATA}/editor"` (outside a plugin install these placeholders are not substituted, so follow LOCATION.md). To attach the editor, run the code that `node cli.mjs inject` prints on the target screen with the browser tool (it attaches to any web app without file changes; re-attach after a reload). Use Change / To image buttons next to the element and a one-line input instead of a large panel. Do not skip image generation in favor of a simple CSS change.

A skill is an execution guide for a coding agent (Codex, Claude Code, etc.), not an always-on watcher process. Running with no arguments means the user does not have to write a separate design prompt. Do not keep changing the screen without any run signal, and do not claim polling is still alive after the conversation ends. In the click UI, the local server delivers requests into the same chat (Codex) or the agent fetches them with `wait` (Claude Code), and status is shown through real agent callbacks. If `wait` is not running, requests only pile up and are not processed, so do not say it is connected.

## Base prompt

Include BASE_PROMPT.md from the same folder in full in the image generation prompt. Build the additional information from the user's original request text, the screen's purpose and target users, real content and states, the viewport, and brand/character references. Record the prompt and reference paths actually sent to generation in the work log.

The agent does not decide the design solution before image generation. Do not add instructions on your own such as a left-right layout matching the existing screen, fixed size or position, enlarging only a specific area, keeping the existing button appearance, or forbidding a new composition. Pass only constraints the user explicitly set, together with their original wording. Treat 'improve this screen' as a request that allows redesigning the whole composition. A selected element is a point of interest; do not treat it as an instruction to freeze its surroundings.

Record shared components and code paths in implementation notes. Do not put them into the image generation prompt as layout constraints. Image generation proposes the visual solution, and the agent implements and verifies that mock.

## Start and scope

0. First check whether this session can generate images. Codex uses its built-in image generation. Claude Code has no built-in image generation, so check the tool list for a connected image generation tool that actually exists (the Canva connector's image generation, or another image generation MCP). For per-tool steps (how to get the full-size image, supported aspect ratios, how to pass reference images), follow IMAGE_TOOLS.md in the same folder. If there is no such tool and no mock image the user approved, say so right away and stop before analyzing or implementing the screen. In that message, explain how to connect one (claude.ai Settings → Connectors → connect Canva, or add an image generation MCP), and that if the user provides a mock image made elsewhere, work can continue with 'build this mock'. Do not substitute a screen drawn in code, HTML, or SVG for the mock.
1. Identify the user's target screen, the target repo, how to run it, related shared components, and the content and states. Read the project's AGENTS.md and CLAUDE.md and any specialist skills needed. Run the existing screen to examine at least the target state and features, and check a capture of the current screen or the image the user provided.
2. Record brand/character identity and the user's instructions. Record the existing layout and control sizes and positions only as implementation research; do not use them as fixed constraints for generation. If there are character illustrations or user-provided references, pass them to generation directly as references. An image mock that contains text is not ground truth to copy; the facts and states of the source content take precedence.
3. If the user already has an approved mock, do not generate a new one; go straight to step 5. If the user asked for the mock only, deliver only the image and do not touch code or deployment. If the user asked for mock through implementation, or asked for a design improvement, run the process below in one go. Add a separate approval step only when the user asks for it.

## Image mock

4. With the image generation tool confirmed in step 0 (Codex's built-in image generation, or the Canva connector or an image generation MCP connected to Claude Code, etc.), make a full-size mock following the steps and the aspect ratio table in IMAGE_TOOLS.md. Generate a screen mock that includes the real screen aspect ratio, the target state, existing references, and features, and show it to the user. State explicitly that the mock must not invent dates, unit names, activity content, or selection results, and correct errors in the generated image with source information during implementation. Where possible, reflect each major state in the mock. If generation fails partway (plan limit, expired login, etc.), report the cause as is and follow the guidance in step 0. If the install or tool state is in doubt, run `node install-skill.mjs doctor` in the LOCATION.md repo and tell the user the result. Do not claim you made an image without image generation.

   When you receive the mock, check its text before implementation. Correct typos and garbled letters to the source copy, and do not put information the mock invented (menus not in the list, subtitles, figures, names) into the real UI. Sample content inside product previews or scene illustrations can stay as sample content inside the image asset, but do not use it as real information on the screen. Record what you corrected or removed in the work log. If the mock inherited browser default styling (blue links, default buttons) or is a generic screen that could fit any service, generate once more with renewed emphasis on BASE_PROMPT's 'A screen unique to this service' criteria, and pick the better one.

## Consistency with adjacent screens

- Before generating the mock and before implementing, check the real screens that come before and after this one and the shared components. Pass related screens as visual references so color, illustration style, lighting, texture, and the tone of shared UI continue as one service, and compare the results.
- Do not copy features and content that exist only on a reference screen, such as choices or dialog boxes, into the current screen when they are unrelated. Build around the current screen's learning purpose and actual features.
- Check both the mock comparison and the adjacent-screen comparison in a real browser. If either comparison still shows a large mismatch, fix the cause and check again; do not report completion.

## Choosing the build approach and student usability

After generating the mock, look at the real content, changing states, screen aspect ratio, and interactions, choose a build approach, and record why. An approach the user specifies takes precedence. Approaches can be mixed. Do not sacrifice student usability for fidelity score or implementation convenience alone.

- **Scene image**: For a screen where the background, characters, and decoration stay fixed together, you can use the mock as is, or a finished scene image obtained from the mock. Place real buttons over the image, and connect changing information such as score, progress, and selection results as separate accessible elements. If wrong text or an answer is baked into the image, correct it with source information or cover it. Give transparent buttons an accessible name, keyboard operation, and a visible focus indicator. Place the image and the click areas on the same reference coordinates and aspect ratio, and verify their positions together under cropping, padding, and resizing. Actually check that tablet touch areas are large enough and do not overlap adjacent buttons.
- **Separated assets**: When characters or props move or change with state, separate the background and the elements you need. Check that position, size, and illustration style stay consistent across state transitions.
- **UI-first**: When there is a lot of text and lists, or the layout must reflow with screen width, build around real text and UI elements and use illustrations as suitable assets.

Check that the student can understand what to do now, can tell answer buttons from navigation buttons, does not see the answer in advance, and gets clear feedback and a clear next action. For items that do not apply, record why. For accessibility or usability adjustments that differ from the mock, record the specific reason, the impact, and comparison evidence.

## Real screen size and readability

Prevent results that are perfect at the one size the mock was matched to but sit small on one side of a real monitor. The rules below take precedence over mock fidelity.

- **Set the target screen sizes first.** If the profile has target sizes, follow them. Otherwise decide from project settings and usage context. With no information, default to desktop 1920×1080 and 1366×768, and mobile 390×844. Match the mock aspect ratio to the most important target size. An editor preview pane or a size that is convenient to capture is not a target size.
- **The mock is design intent, not fixed coordinates.** Use fluid layout such as flex or grid to fill the screen width or center content in balance. Do not give html, body, or the top-level screen a fixed px width or height. Absolute coordinates are allowed only in proportional units inside a reference box, such as decorations over an illustration or buttons inside a scene.
- **Fixed stages (game/scene screens)**: match the stage aspect ratio to the target screen aspect ratio, and set sizes and text inside the stage in stage-relative units (container query units, ratios) so they scale with the stage. Keep empty bands on the screen to 10% or less in each direction. If a band is large, redefine the stage aspect ratio or widen the background illustration.
- **The readability floor takes precedence over the mock.** Desktop body text 16px or larger (17–18px recommended at 1920 width), secondary text 14px or larger, no text under 12px, touch targets 44px or larger, mobile body text 15–16px or larger. Make text scale with the screen using rem and clamp(). If text in the mock is small, enlarge it and reduce the mock's spacing by the same amount.
- **Do not carry over the mock's wide spacing as is.** Image models often draw small text and wide spacing that look good in a thumbnail. Match information density to the real usage context.
- **Done only when the fit check passes at each target size.** Capture at that size. At the same size, run the code printed by `node <skill folder>/fit.mjs --snippet` in the browser and save the result, then run `node <skill folder>/fit.mjs capture.png --dom dom.json --out fit.json`. For screens that must fit on one screen without scrolling (quizzes, games, dashboards), add `--screen` to also catch vertical overflow. The check catches content bunched to one side, large empty areas, too much text under 14px, and horizontal scroll. Put the result in `viewports[].fit` in the review report.
- Compare against the mock (compare.mjs) at a target size with the same aspect ratio as the mock. Differences from enlarging text or reducing spacing to meet the readability floor are not penalized; record them in the difference list as 'readability adjustment'.

If the screen aspect ratio differs greatly, decide on a separate mock or a crop or scroll approach before implementing. For sizes with no reference mock, do not produce a fidelity score; review real interaction, readability, clipping, and coordinate alignment.

## Projects with a design system

- **Check first.** Read the design-system part of the profile, the project's DESIGN.md, design-system docs and Storybook, and the result of `node <skill folder>/ds.mjs scan <target screen folder> --out ds.json --brief ds-brief.md --sheet ds-sheet.html`. If the repository holds several apps and scan warns that sources are mixed, narrow the scope to the target screen's folder and scan again. If tokens or a component library exist, work in design-system mode.
- **Mock generation**: propose structure, hierarchy, layout and the key visual freely, but take colours, fonts, corner radii, shadows and component shapes from the design system. Put the contents of `ds-brief.md` into the prompt's "This task" section, and pass a browser capture of `ds-sheet.html` plus captures of existing screens of the same product as reference images. The design system wins over the colour guidance in BASE_PROMPT's "A screen unique to this service".
- **Implementation**: build with the existing components and tokens (CSS variables, Tailwind classes, theme values) and never type new colour values. If no component or variant fits the mock, do not improvise styles: record a design-system extension proposal (new variant or token) and build the closest form within the existing tokens.
- **Check**: run `node <skill folder>/ds.mjs check ds.json <changed files…> --changed` on the changed files. Done means zero off-token colours on the lines you added or changed. Off-token colours that were already there are recorded, not fixed (use `--since` when the baseline is the commit before the work started). Pass allowed exceptions with `--allow` and record why. Put the result in the review report's `designSystem`.
- Differences from the mock caused by following the design system (colours, radii, component shapes) are not penalised; record them in the difference list as "design-system adjustment".

## Image-asset-first implementation

- After generating the mock, first obtain the background, character, texture, frame, and decoration images needed for implementation. Extract or generate assets with direct reference to the mock, and keep illustrations that stay fixed together as one scene image.
- Preserve the illustrations with the chosen approach, scene image included. Do not imitate illustration texture and depth with CSS gradients, flat-color cards, or shapes for convenience. Use CSS for layout, responsiveness, and state. Connect real text, selection results, progress indicators, and click areas as accessible interactive elements.
- Reuse the features and states of shared components, but extend them so the mock's image-based appearance can be applied. Compare the mock and the real screen at the same size. If large differences in background, illustration, texture, depth, or proportions remain, do not mark it complete.

## Evidence-based fidelity evaluation

Repeat: pin the mock → capture the real screen → score each item with attached evidence → fix major differences → recapture and rescore. The score is a review score under the rubric below. Do not report it as an objective pixel match rate or as meaning “the image is 95% identical.”

| Item | Points | What to compare | Minimum per item |
|---|---:|---|---:|
| Overall composition and proportions | 30 | Area layout, position and size of key elements, share of the screen | 27 |
| Image reproduction | 30 | Background, characters, texture, lighting, crop | 27 |
| Spacing and alignment | 15 | Gaps between elements, padding, baselines (spacing reduced as a readability adjustment is not penalized) | 13.5 |
| Text | 15 | Weight, line breaks, line height, hierarchy. Size is compared at or above the readability floor (text enlarged to meet the floor is not penalized) | 13.5 |
| Color and detail | 10 | Color, borders, shadows, decoration | 9 |

### Comparison evidence and scoring

- Record the reference mock's file and hash, the target screen and state, the viewport, and the capture scale. Capture after fonts and images have loaded, with the same scene, state, and screen size. Align animations to the same comparable moment and record that condition.
- Every round, keep the real capture, a side-by-side image with the mock, and a semi-transparent overlay image, and open them yourself to check. Compose comparison images mechanically from the originals; do not redraw them with an image generation tool. Keep the full-screen comparison and use zoomed details as support.
- Make the comparison evidence with compare.mjs in the same folder: `node <skill folder>/compare.mjs mock.png capture.png --out result-dir`. It outputs a side-by-side (side-by-side.png), a semi-transparent overlay (overlay.png), a difference-region map (diff.png), and report.json (input and output hashes, compared size, position and size ratios of difference regions D1…). Exit code 2 means an aspect ratio mismatch. Do not stretch or crop; prepare the mock or the capture again. Use `--fit contain` only when you accept padding, and record that you did.
- The difference regions and pixel metrics in report.json are supporting evidence that tell you where to look. Do not use them as a score or a pass verdict. Look at each region directly in the comparison images and write what differs in the difference list (you can start from `differenceDrafts`). Separately look for text, texture, and color differences the regions did not catch. After a fix, run again under the same conditions and confirm the regions shrank.
- When measurable, record the position, size, and spacing of key elements as ratios of the screen or in pixels, and keep visual judgment separate from measured values. Also record separately any difference that affects student understanding or interaction.
- For each item, record the score, the observed evidence of match, the reasons for deductions, and the comparison image paths. Mark items whose evidence you could not confirm as unverified, and do not use the total for a pass verdict. Keep measured values separate from visual judgment, and do not pass on pixel difference metrics alone.
- Track each difference with an identifier, location, difference from the mock, severity, fix, before and after captures, and recheck result. Instead of “slightly different”, write “the main character is smaller than in the mock” or “the title wraps onto one more line”, and for measurable differences such as position, size, and spacing, include pixels or ratios.
- Give 100% of an item's points when no difference was found within the review scope, 90% or more when only small local differences remain, and under 90% when noticeable layout or appearance differences remain. Always attach evidence to item scores, and do not present values you did not measure precisely as measurements.
- Raise a score only for items whose improvement is confirmed in a new capture after a fix. Do not rescore an unchanged screen to pass it, crop out parts that hurt the comparison, stretch the capture, or change the reference mock, the point allocation, or the pass criteria to fit the implementation.
- For differences that come from correcting wrong mock text to the source content or from ensuring accessibility, record the evidence and impact separately. Do not use this as an excuse to exclude unrelated layout or appearance differences. If the user corrects the direction, record the new reference and the reason for the change, and review again.

### Fix order and completion verdict

- Each round, pick up to 3 of the highest-impact unresolved differences, fix them, then recapture and rescore. Resolve large composition and image differences first, then refine details. If there is no improvement, investigate the cause again (assets, layout, fonts, etc.) and change the implementation method. Do not pass on the number of rounds or the time spent alone.
- Completion requires all of the following: a total of 95 or higher, every item at 90% or more of its points, 0 critical visual differences, and passing function and accessibility checks. A missing key image, a major composition change, a stretched image, or clipped or overlapping content blocks completion regardless of the total. Also resolve large mismatches with adjacent screens.
- Evaluate each screen, state, and size that has a reference mock separately. Do not hide a low score in an average. For responsive sizes or extra states with no matching mock, do not invent a fidelity score; apply the existing responsive and behavior review. If a target state does not exist, record why.
- 95 is the default completion threshold. Do not leave already-found fixable differences in place just because the score is met. Keep fixing remaining differences and reviewing again. An explicit stop from the user, a mock-only request, or a real external failure follows the existing execution-responsibility rules. Do not report a result below the criteria as complete.
- In the review log, record the item scores and total for each round, the number of critical differences, the identifiers of fixed differences, remaining differences, comparison evidence, and function check results. In the final answer, link the final score to the mock, the real capture, the comparison results, and the review log. These rules are execution guidance; do not claim that a separate checking program has been implemented.

## Mock implementation check for student learning screens

Apply this only when creating or restructuring a learning screen (lesson, activity) that students operate directly. Do not apply it to general web UI. If the project has its own student screen review harness, complete that review as well. For each changed screen, define the material the student must see, the first action, and the state changes. Check the implementation assets for key illustrations, scenes, and frames, and the currently running screen. Keep a mock and a capture at the real aspect ratio and in the same state, a side-by-side, and an overlay, and resolve the differences. Shrinking or hiding material, replacing a key illustration with flat CSS, or mismatches in interaction, feedback, or records are failures for that screen. A mock that is only a structural reference, or missing evidence, is pending.

When working through the editor, add a student screen review record to `studentScreenReview` in the review report, in the format of STUDENT_SCREEN_REVIEW.md in the same folder. When working on a lesson directly, follow the project's automated checks and record template if it has them. When the activity type differs, such as observation, dialogue, or direct manipulation, record the checks that do not apply and why. Keep doing the step of opening the real screen to check its composition and states.

## Completion conditions and execution responsibility

- In the generation stage, propose designs freely. In the implementation stage, pin the registered reference mock's file and hash, and do not redesign color, layout, or size on your own. However, enlarging text, reducing spacing, and switching to fluid layout to meet the readability floor and fit the target screen are not redesign; record the reason. If the screen aspect ratio and the mock aspect ratio differ, do not squeeze it in implementation; resolve the mock before implementing.
- Do not copy features or characters from a previous screen into the current activity when they are unrelated. Carry over only illustration style, materials, lighting, and shared UI, adapted to the purpose.
- Implement after obtaining real image assets. Do not replace illustrations with repeated CSS overrides. Fix the cause and clean up duplicate rules.
- Keep the output of a side-by-side comparison of the reference mock and the implementation capture with the same scene, state, and screen size. Check composition, area proportions, spacing, text, images, adjacent screens, and shared UI each separately. Function checks cannot replace visual review. Complete only when the score, the per-item minimums, the critical-difference condition, and the behavior check conditions of the evidence-based fidelity evaluation above are all met.
- Keep the differences you find in a list. Change any item to resolved only with evidence of the fix and recheck. Do not end the request by listing unfinished work in the final answer. For work that can be resolved, give a short progress update and continue.
- End as incomplete only on an explicit stop from the user, a mock-only request, or a real external failure. Waiting for image generation, a single tool failure, or a needed CSS adjustment is not a reason to stop. For a real failure, record the failure evidence, the alternatives tried, and the action needed, specifically.
- Before completion, pass the fit check at the target screen sizes (at least two), test before-selection, wrong answer, correct answer, navigation, and keyboard, and write the reason for items that do not apply. Link the approved mock, the real capture, the comparison results, and the review log in the final result.
- Editor work must pass the review → complete check in RUNNER.md. Direct chat runs also leave the same review log. The check verifies that the evidence exists and is consistent. It does not automatically guarantee aesthetic quality or that the model ends the conversation.

## Implementation and comparison loop

5. Trace the actual sources of the code and assets and implement the mock's screen composition. Implement the mock faithfully while reusing existing shared components and the design system first. Extend component variants or composition where the mock needs it. Do not revert the mock to the old layout to fit existing code. Preserve learning copy, answers, selection state, lock conditions, navigation, and keyboard accessibility. Connect values that actually change to product state, not test data. Generate only the new illustrations you need, and follow the repo's asset management and generation provenance records.
6. Run it locally and actually operate it up to the state the user will see. Following the evidence-based fidelity evaluation above, check the side-by-side and semi-transparent overlay of the mock and the real capture, and record item scores and differences. Also check for clipping, overlap, and readability at other resolutions. Fix up to 3 of the highest-impact differences, then recapture and rescore in the same state.
7. If there are problems, or the completion conditions of the evidence-based fidelity evaluation are not met, repeat step 6. Do not pass quality on the number of rounds alone. If unresolved aesthetic choices or external constraints need the user's judgment, explain specifically what you found and the possible options. If the user corrects the direction, iterate against the new reference right away.
8. Run the appropriate build and function checks. Actually open the exact modified screen and state in the requested browser and keep it open. Report what you checked and what you could not check, and the official source, demo, commit, and publication status, as separate items. Do not deploy beyond the existing approved scope.

## Required visual and behavior review criteria

- Compare the mock and the real screen side by side with the same scene, screen size, and selection state, and record the differences and whether each was resolved. If large differences remain, do not mark it complete.
- At each target screen size, use the fit check to confirm that content is not bunched to one side in a fixed box, that there are no large empty bands or empty areas, and that text is large enough.
- Compare each image's source and displayed aspect ratio to confirm there is no horizontal or vertical stretching. For crops, consider content loss and context, and make sure photos, people, and text are not cut off or covered.
- Actually operate the before-selection, during-selection, wrong answer, correct answer/complete, undo, and locked/unlocked states, and check text and illustration alignment, size, spacing, feedback, and button behavior. For states that do not apply, record why.
- Check text wrapping, image aspect ratio, scrolling, and overlap at different screen widths. Do not use the result of pressing only the correct answer as a substitute for visual review.
- If auto-refresh was requested, send the task-complete signal in a real browser and confirm together that the page refreshes, the changed source applies, the original scene and progress state are restored, and repeated refreshes are prevented. Unit tests and manual reloads are not evidence of real auto-refresh.
- If a tool or dependency error occurs, check other installed tools and continue. Only when that is impossible, report the specific failure and what remains incomplete.

## Usage principles

- Do not ask the user to repeat instructions. During the work, briefly report important findings, scope, and the next check.
- The mock is a reference visual design. Do not bake buttons, text, or progress state into the image in place of real functionality.
- If explicit mock approval or a wait for confirmation is requested, wait for the user's decision at that step.
- If receiving running Live events is required, follow the session rules of the tool in use. Do not say it is connected when the background process is not responding.
- Do not report inaccessible files, verifications that were not run, public URLs that do not yet reflect the change, or automatic install or run that was not possible as success.
