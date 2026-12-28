# V&R Studio · Timeline and local rendering

## Windows setup

In PowerShell, from an existing checkout with a clean working tree, run

```powershell
Set-Location -LiteralPath 'D:\Project 1\V&R Studio'
git fetch origin
git switch codex/phase-3
npm ci
npm run build
npm start
```

Open http://127.0.0.1:3000. Use Node 22.14 or newer and keep npm's optional platform packages. Use `npm run dev` for development. The server is designed for a single local user on loopback. Run from the source checkout so the worker can bundle the composition and access local files.

* **Without FFmpeg** you can use the storyboard, tracks, templates, Remotion preview, local saves and JSON export. Browser media support depends on the codec. MP4 export reports the missing tool and stops.
* **For local MP4** install FFmpeg with `winget install Gyan.FFmpeg`. Open a new PowerShell window, check `ffmpeg -version` and restart the app. Install Chrome or Edge if neither is available. To override discovery set `$env:VR_CHROME_PATH` to the full browser executable path before starting the server. Remotion's renderer also needs its matching native compositor from npm. See [Remotion licensing](https://www.remotion.dev/license) for commercial use.
* **For analysis** see [Phase 2](PHASE-2.md). Python and ffprobe are optional for editing and export. The verification tests use ffprobe to inspect the output streams.

## Cut and preview

1. Switch between **Storyboard** and **Timeline** in Create Studio. V1 is the storyboard. Older snapshots open with their beats on V1 and empty supporting tracks. New sessions open a sample with a synthesized music bed, impact, lower third and light leak. Mute or delete these as needed.
2. Use **+** on a track to add its default clip. A1 opens an audio chooser. Use the upload icon on any track to import your own media. Video tracks accept PNG, JPEG, WebP, MP4 and WebM. Audio tracks accept WAV, MP3, M4A and Ogg. Each file can be up to 256 MiB. Use browser-compatible files such as H.264 MP4 and PCM WAV. Reference Analyzer footage stays separate unless explicitly imported.
3. Click a clip to inspect it. Edit start and end in seconds or drag either edge. Drag the body to move into a gap or over another clip to reorder. Arrow buttons reorder adjacent clips. Split and trim respect the source offset. Volume and source trim are available on timed media. Use M to mute embedded sound or an audio track, L to lock edits, and the eye to exclude the entire track. **Add Track** creates a video or audio lane.
4. Scrub the ruler or Master Preview and use **Split at playhead** on the selected track. Playback is 30 fps. Edits snap to 0.1 seconds. Zoom increases the ruler width. Clips on a track cannot overlap. Adding or duplicating on a full lane shares an existing clip's time. Deleting leaves a gap. Changing project duration rescales all lanes between 4 and 60 seconds. Imported media retains its original playback speed. Avoid extending a clip beyond its source.
5. Choose a graphic in the inspector, or apply a template from Template & Library Hub. Camera and transition presets target the current V1 shot. Other templates insert an editable V3 graphic. Camera moves use image-space transforms. The local renderer composites existing artwork, text, video and audio. It does not generate new footage or voices.
6. **Save to Queue** stores a working snapshot. **Export edit spec** downloads the timeline JSON with local media IDs. **Export MP4** renders a snapshot of the current edit using the same composition as Master Preview, independent of the planning engine selector. Progress is per stage. Cancel stops the job. Once complete, use **Download rendered snapshot**. Start with four seconds at 720p. Higher resolutions require more time and memory.

## Storage and verification

The ignored `data/media/` folder stores imports and new seed frames. Completed exports are under `data/renders/`. Keep `data/` with the project when migrating. JSON alone does not contain the source media. The original reference video may need to be reattached for comparison.

Run `npx tsc --noEmit`, `npm test`, `npm run build` and `node --test tests/reference.mjs`. For the output regression, export the starter at four seconds and 720p with audio enabled, set `$env:VR_TEST_MP4` to the downloaded file path, then run `node --test tests/render.mjs`. It checks missing-FFmpeg handling, H.264 frame count, AAC timing and decoded audio amplitude.
