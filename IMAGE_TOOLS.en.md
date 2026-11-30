# How to use each image generation tool

These are the per-tool steps for the mock stage (SKILL.md step 4). Whatever the tool, check the common requirements below first.

## Common requirements

- **Full-size file**: You must be able to save the mock as a local file. The short side must be 900px or more to be usable for implementation and comparison. Do not proceed with only a preview thumbnail.
- **Aspect ratio**: Of the ratios the tool supports, pick the one closest to the most important target screen. Mock comparison (compare.mjs) is done at a size with the same aspect ratio as the mock, and the fit check is done at the real target sizes.

  | Target screen | Mock aspect ratio | Capture for mock comparison |
  |---|---|---|
  | 1920×1080, 1366×768, 1280×720 | 16:9 | 1920×1080 |
  | 1440×900, 1280×800 (16:10) | 16:9 or 3:2, whichever is supported | Size matching the mock ratio (e.g. 1440×810) |
  | Tablet landscape 1024×768, 1180×820 | 4:3 | 1024×768 |
  | Phone 390×844, 430×932 | 9:16 | 390×693 |

- **Reference images**: If you can pass the current screen capture and the brand/character originals as reference images, do so. If you cannot, write a more detailed screen description and copy list.
- **Prompt**: Send the full BASE_PROMPT.md together with a "This task" section (request, target users, target screen size, states, exact copy list). If the tool has an intent field (user_intent, etc.), write "sian mock generation".
- **Record**: Record the prompt actually sent, the reference images, the tool name, and the result file path in the work log.
- **Cost**: Each generation uses the tool's quota. For tools whose outputs stay in the user's account (Canva, etc.), tell the user.

## Codex built-in image generation

- Use Codex's image generation tool as is. Get the result as a local file.
- For a transparent-background lettering image (text-to-image conversion), turn on a transparent background option such as `transparent_background=true`.
- Match the ratios in the table above with the size and aspect ratio options the tool provides.

## Canva connector (claude.ai connector, verified procedure)

Canva image generation returns results only as thumbnails of about 200px. Changing the size in the thumbnail URL is rejected. Get the full size by placing the image in a design and exporting it.

1. **Upload reference images**: Get a URL with `create-upload-url`, then send the file bytes to that URL.
   ```sh
   curl -s -X POST -H "Content-Type: application/octet-stream" --data-binary @before.png "<upload URL>"
   ```
   Record the `mediaId` in the response. The URL can be used only once.
2. **Generate the mock**: Call `generate-image` with prompt, `aspectRatio`, and `imageReferences: [{type: "MEDIA", id: <mediaId>}]`. Ratio values include `LANDSCAPE_16_9`, `LANDSCAPE_4_3`, `LANDSCAPE_3_2`, `PORTRAIT_9_16`, `PORTRAIT_3_4`, `SQUARE_1_1`, etc. There is no 16:10.
3. **Check completion**: Check `get-generate-image-job` until it reaches SUCCESS, and record the result's MEDIA id.
4. **Create a design to hold the full-size image**: Call `create-design` as follows.
   - brief: "Place the single attached image on a single page, filling it edge to edge with no margins. Do not add any other text, shapes, decorations, or pages. Do not crop or alter the image."
   - format: for landscape, `"Presentation (16:9)"`. For portrait, use `"Instagram Story"` and write 1080×1920 in the brief. `"Your Story"` has been redrawn at A4 proportions before.
   - references: `[result MEDIA id]`
   - Check `get-create-design-async-job` while respecting the `wait_seconds` in the response.
5. **Export**: Run `export-design` with type png and width (1680 for landscape, 1080 for portrait), putting one page at a time in pages. Often page 1 was a blank white page and page 2 held the mock. Open the received file yourself and confirm that it is the page with the mock and that the image was placed as is, not redrawn. If it is correct, you get 1680×945 (16:9) or 1080×1920 (9:16).
6. **What to tell the user**: The uploaded capture, the generated image, and the export design stay in the user's Canva account. If it fails because of a plan limit or an expired login, report the cause as is.
7. **Transparent background**: Canva image generation has no transparent background option. Do text-to-image conversion with a tool that supports transparent backgrounds, or try `export-design`'s `transparent_background` and report an error if the background remains.

## Other image generation MCPs

Image generation MCPs such as OpenAI, Gemini, Replicate, and fal have not been checked directly with sian. On first use, check the following and record the results in the work log.

- Does it return a full-size file or a download URL? (If it is a URL, get it with `curl -L -o mock.png <URL>`.)
- Can you specify the ratios or sizes in the table above?
- Can you pass reference images?
- Does it draw non-English text such as Korean legibly? (If the text breaks, there will be more text to correct during implementation.)
- Does it support transparent backgrounds? (Needed for text-to-image conversion.)

## When there is no tool

Stop at the start step and explain how to connect a tool. If the user provides a mock image made elsewhere (ChatGPT, Gemini, Canva web, etc.), work can continue with "build this mock". Do not substitute a screen drawn in code, HTML, or SVG for the mock.
