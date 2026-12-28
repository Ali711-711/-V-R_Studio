# V&R Studio · Phase 2

## Windows quick start

Use the Phase 2 checkout. These PowerShell commands assume the project is in the original folder. The app runs on loopback. Keep the local API private as it has no user accounts.

```powershell
Set-Location -LiteralPath 'D:\Project 1\V&R Studio'
git fetch origin
git switch codex/phase-2
npm ci
npx tsc --noEmit
npm test
npm run build
npm start
```

Open http://127.0.0.1:3000. For development, use `npm run dev` in place of the build and start commands.

**Optional media setup** uses FFmpeg and its companion ffprobe. On Windows, run `winget install Gyan.FFmpeg`, then open a new terminal and verify `ffmpeg -version` and `ffprobe -version`. For extra analysis, create a dedicated Python environment outside the project. Run these commands from the project directory.

```powershell
python -m venv "$HOME\vr-media"
& "$HOME\vr-media\Scripts\python.exe" -m pip install opencv-python scenedetect librosa
$env:Path = "$HOME\vr-media\Scripts;$env:Path"
npm start
```

Start Node from a terminal with the desired interpreter on PATH. Check **Skills & Evolution Lab → System Health**. The first Librosa run can take longer while it builds its cache.

## Try a complete loop

1. Open **Reference Analyzer** and choose an MP4, MOV or WebM file up to 256 MiB. A file that cannot preview in the browser can still be submitted to FFmpeg. Direct video links entered in Create Studio must allow browser downloads via CORS. Use a local file if the host blocks access.
2. Select **Extract Style DNA**. Review the shot timing, palette, lighting, motion and audio. Source badges show which tools contributed. Missing measurements are unavailable. The collapsible sample report is separate from real results.
3. Name the result and select **Save as Skill Pack**. Reopen it in **Skills & Evolution Lab**. Apply it to a project to set the closest supported aspect ratio when known and transfer relative shot lengths. Up to 16 groups fit the editor's 4–60 second range. Applying a pack replaces the current shot timing. Save a snapshot first if needed.
4. Write your own idea. **Enhance prompt** uses the applied palette, lighting and motion, and rebuilds the storyboard. A measured BPM guides the audio cues. The video structure is subject, action, camera, style and mood. An image prompt separates subject, setting, style, lighting, composition and technical requirements. Keep readable text in the overlay fields. The edit spec carries beats and the applied Style DNA without reference footage or music.
5. Edit the prompt and **Save to Queue**. Rate or bookmark the snapshot in **Projects & Render Queue**. The Lab shows the resulting confidence, maturity level and preferred pattern. Auto-Enhance can reuse the best positively rated camera and transition and a recognized mood added in an approved prompt edit. Selecting a camera manually takes priority. Disable Auto-Enhance to bypass automatic preferences and local skill hints. Explicitly applied packs stay attached until detached.

## What each tool measures

| Tool | Output | When unavailable |
| --- | --- | --- |
| Browser | Preview, duration and dimensions for supported codecs | A local file can still be analyzed server-side |
| ffprobe | Stream dimensions, rotation, closest canvas, duration, frame rate and audio presence | FFmpeg can still sample the clip. Unverified stream fields remain empty |
| FFmpeg | Scene change candidates, colors, luma, frame change, shot lengths and mono audio RMS | Metadata only if ffprobe is present. No measured pack can be saved |
| PySceneDetect | Extra cut candidates from sampled frames | FFmpeg scene detection remains available |
| OpenCV | Mean optical flow in pixels per sampled frame | RGB change remains available |
| Librosa | Estimated tempo when four or more beats are detected | No BPM estimate |

The analyzer examines up to the first 90 seconds. FFmpeg scene scoring runs at source frame rate on downsized frames. Color and motion use 144 × 80 RGB frames at 8 fps. Python reads only those samples and 16 kHz mono PCM, so it requires a successful FFmpeg decode. Lighting is a luma-based estimate. Changes in a frame can come from subjects, edits or camera motion. The studio does not claim to infer a particular lens, camera rig, font or song.

## Local files and scoring

The first knowledge read initializes missing collections. Existing JSON is preserved. Run one local server per project folder. Back up the ignored `data/` directory to carry your workspace between machines.

| Directory | Contents |
| --- | --- |
| `data/uploads/` | One unique video and analysis sidecar per accepted extraction. Each retry keeps another copy. Stop the server before removing old uploads. Saved packs retain independent measurements |
| `data/knowledge/style_dna/` | Named measured packs |
| `data/knowledge/motion_skills/` | Kinetic type, captions, camera, HUD and transition templates with easing, timing and transform origin |
| `data/knowledge/camera_dictionary/` | Camera controls and prompt tokens, including static, pan, dolly, orbit, zoom, crane and handheld choices |
| `data/knowledge/editing_recipes/` | Video-only FFmpeg filter graphs. Copy them from the Lab. The speed ramp requires separate audio retiming |
| `data/knowledge/feedback_memory/` | Latest vote, bookmark, prompt before/after when edited, style ID and camera/transition pattern per snapshot |

Confidence uses positive weight of 2 for approval and 1 for a bookmark, and negative weight of 2 for Needs Tweak. Without votes it starts at zero. Otherwise it is the rounded percentage of (positive + 1) divided by (positive + negative + 2). Pattern and pack confidence use their own matching snapshots. The studio advances at 1, 4, 8 and 14 net points and can move down if feedback changes. Repeated clicks on one snapshot do not create extra votes. This is local rule-based ranking. No model is trained or called.

The original skill documents remain read-only. Uploads, project prompts, skill preferences and analysis data stay out of the repository. The studio does not execute imported snippets or the local skill bodies.

## Checks

`npm test` covers timing, simultaneous writes, malformed JSON protection, frame and audio measurements, cut boundaries, feedback and maturity. It also runs every bundled filter graph against a synthetic video when FFmpeg is on PATH. The four filter tests are skipped when FFmpeg is missing. TypeScript and the optimized build can run without Python or FFmpeg.

For the production integration test, install FFmpeg including ffprobe, run the build, then use `node --test tests/reference.mjs`. This creates an isolated temporary studio, uploads a synthetic two-shot clip, verifies timing transfer and feedback, then restarts with media tools removed from PATH. It checks that the saved pack survives and an unmeasured reference cannot be saved.
