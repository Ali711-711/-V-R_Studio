# V&R Studio · Phase 4 director

## Windows quick start

Use a clean checkout on Windows x64. Install Node.js 22.14 or later, Chrome or Edge, and FFmpeg. In PowerShell run `winget install Gyan.FFmpeg` if needed. Reopen the terminal and run

```powershell
Set-Location -LiteralPath 'D:\Project 1\V&R Studio'
git fetch origin
git switch codex/phase-4
ffmpeg -version
ffprobe -version
npm ci
if (!(Test-Path -LiteralPath '.env.local')) {
    Copy-Item -LiteralPath '.env.example' -Destination '.env.local'
}
notepad .env.local
```

Leave the keys empty for the local demo. Save the file and close Notepad. Then run

```powershell
npm run build
npm start
```

Open http://127.0.0.1:3000. The studio is a single-user loopback service. Keep it private. Run from the source checkout with npm optional dependencies enabled. Use `npm run dev` for development. Restart the server after changing credentials. Use only `.env.local` for your settings. Never put secrets in the browser, skill importer, prompt, shared logs, version control or a variable starting with `NEXT_PUBLIC_`.

## Make a cut

1. Open **Create Studio → Director**. Select the reference MP4, MOV or WebM and a PNG, JPEG or WebP product image. The upload limit is 256 MiB per file. Use a 4–60 second reference with up to 128 detected shots. For a browser-accessible video URL, use the Storyboard link input first.
2. Enter a short goal such as “Replace all Red Bull branding with Code Red”. Check the two brand fields. Explicit values override the inferred names. Set the provider on the left. For an inexpensive first run use **Remotion + FFmpeg** and 720p.
3. **Generate Full Sequence** analyzes the video, plans shots, generates one shot at a time and replaces the active timeline. Save a snapshot first to keep the previous cut. **Plan shots** lets you inspect and change roles before requesting video. It does not submit video jobs. Selecting Gemini frame analysis sends a reference thumbnail for each shot to Google during planning and can incur charges.
4. Use **Edit shot & inspect prompt** to change direction, camera, lighting, title or role. **Generate** and **Regenerate Shot** target one shot. The first generation of an unassembled plan places local stand-ins in the remaining slots. If a provider fails the sequence stops. Completed shots stay available. Check job status before retrying. Stopping the local sequence does not guarantee cancellation or refunds at the provider.
5. Review the Master Preview. Open **Timeline** to edit, or **Save to Queue** to keep the plan and current cut. **Export MP4** renders the current snapshot locally. Download the file after completion. JSON export includes the editable plan, source timing and local asset IDs.

### What the director measures

FFmpeg detects candidate cuts at source rate. Optional PySceneDetect adds boundaries. Lighting, color and frame change come from 8 fps samples. Shot timestamps retain the measured boundaries. Timeline positions and generated clip lengths snap to 30 fps. Detection may miss a dissolve or interpret a flash as a cut. The local planner proposes a product close-up, action or hero role using shot length, position and motion. It cannot identify every object or logo. Check the reference thumbnail and change the role if needed.

Hero and close-up video requests include a resized JPEG of the product. Action requests omit that image. Titles are editable V3 overlays. Remote outputs are downloaded locally, retimed to their individual slots and transcoded to silent H.264 on V1. The generation request uses portrait or landscape framing. The final composition uses the closest supported reference canvas. The original video is never automatically placed on V1.

A1 contains the optional reference audio mix. A2 gets a local music bed if A1 is absent. A3 places impact cues at nearby measured audio transients, with a tempo grid or cut boundaries as fallbacks. Keep reference audio only when you have permission and after checking for spoken branding. Negative constraints target cans, clothing, graphics, patches and reflections. Generated footage still requires visual review for residual branding and lettering.

Without provider settings, local mode uses animated product plates and procedural motion graphics for action. It does not reconstruct photographed action or erase logos from the original video. Without FFmpeg the editor and JSON export still work, but new shot extraction and MP4 export are unavailable. Keep ffprobe installed for precise metadata and remote clip processing. Python is optional. See [analysis setup](PHASE-2.md) and [render setup and licensing](PHASE-3.md).

## Connecting providers

Copy only the values needed into `.env.local`. Each provider needs an account, API access and adequate quota unless it runs locally. Model availability varies by account and may change. A configured badge means settings are present. It does not validate credentials or credits.

| Selection | Required settings | Behavior |
| --- | --- | --- |
| Google Veo / Gemini | `GEMINI_API_KEY` from [Google AI Studio](https://aistudio.google.com/apikey) | Gemini API video generation via `VEO_MODEL`. Optional `GEMINI_PLANNER_MODEL` analyzes one frame per shot only when enabled in Director. This checkbox is independent of the video provider. |
| Runway | `RUNWAY_API_KEY` from [Runway Developer](https://dev.runwayml.com/) | `RUNWAY_MODEL` defaults to gen4.5. Use a model with both text and image video endpoints. Exclusions are appended to the prompt. |
| Kling | `KLING_ACCESS_KEY` and `KLING_SECRET_KEY` from the [Kling developer console](https://klingai.com/global/dev) | Uses the Singapore endpoint with short-lived signed tokens. `KLING_MODEL` selects a compatible text/image model. |
| ComfyUI | `COMFYUI_URL=http://127.0.0.1:8188` plus two local workflows | Loopback only. Start ComfyUI separately and check both workflows first. |

Cloud providers receive the shot prompt including relevant brief and exclusion text. Locked shots also send the product JPEG. Full generation can submit one billable request per shot, even for short clips. Test a single shot first. API errors do not trigger silent paid retries. Keys and signed output URLs are excluded from browser responses.

### ComfyUI workflows

Export your own working API-format node graphs from ComfyUI. Store them under `data/providers/` as `comfy-hero.json` for image-to-video and `comfy-action.json` for text-to-video. Only install workflows and nodes you trust. Skill imports cannot supply executable workflows.

Use these exact strings as complete JSON input values in the graphs. Keep the surrounding JSON quotes. The adapter substitutes numbers for numeric placeholders.

| Placeholder | Input |
| --- | --- |
| `{{prompt}}` and `{{negative}}` | Required in both graphs. Use the positive and negative text encoder inputs. |
| `{{image}}` | Required only in the hero graph. Use the Load Image filename input. |
| `{{seed}}`, `{{seconds}}`, `{{frames}}` | Optional random seed, rounded-up seconds and target frame count at 30 fps |
| `{{width}}`, `{{height}}` | Optional portrait or landscape 720p dimensions |

The output node must save an MP4 or WebM reported in ComfyUI history under videos, gifs or images. A five-second polling interval is used. If the URL or either workflow is missing, the selector falls back to local placeholders.

## External skill packs

Open **Skills & Evolution Lab → Import skill pack**. Enter a name and paste a public HTTPS URL, repository link, GitHub file link or plain text. For example, try `FPV orbit, whip pan, rim light, cubic-bezier(0.22, 1, 0.36, 1), 350ms`.

A repository link reads its root README.md. Document imports read up to 2 MiB of static text. Authentication, private hosts and query parameters are unsupported. For dynamic sites paste the relevant text. No scripts, Markdown instructions or imported workflows are executed. The parser saves recognized metadata and source attribution in `data/knowledge/motion_skills/external.json`. Reusing the same name replaces that pack. **Use in Director** selects the preset. Camera, transition, lighting and easing cues can guide planning. Tool tags, graphics names and durations are descriptive. A tool-only match will not change a cut.

Keep the ignored `data/` folder when moving the studio. It includes measurements, thumbnails, source uploads, local media, the original director plans, project snapshots, knowledge and renders. Retakes need the original plan and media. Repeated runs use additional disk space.

## Verification

Run `npx tsc --noEmit`, `npm test` and `npm run build`. Then run `node --test tests/reference.mjs tests/render.mjs`. The production integration test uses an isolated directory, synthetic video, a loopback ComfyUI fixture and a restart with media tools removed. Provider contract tests use mocks. For the optional MP4 check set `$env:VR_TEST_MP4` to a four-second 720p export with audible audio before running the integration tests.
