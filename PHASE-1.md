# V&R Studio · Phase 1

Use a dedicated copy of the project. The commands below assume Windows PowerShell, Node 22.14 and npm 10.9.2. Quotes protect the spaces and ampersand in the folder name.

```powershell
Set-Location -LiteralPath 'D:\Project 1\V&R Studio'
npm ci
Test-Path -LiteralPath '.\node_modules\.bin\next.cmd'
npx tsc --noEmit
npm test
npm run build
npm start
```

Open http://127.0.0.1:3000 in your browser. Use `npm run dev` for development. Stop the development server before building. The scripts start Next on loopback. Keep this single-user app private because the local APIs have no account or authentication layer.

## Create an edit plan

1. Start with the Beyond Orbit sample artwork, or drop an image into Seed frame. A direct HTTP(S) video link must be playable by the browser. Web pages and Windows path strings are unsupported. Files stay in the current browser session. A remote link is requested directly by your browser.
2. Choose a canvas, duration, resolution and target engine. The engine and resolution travel with your plan. Enhance prompt uses built-in text rules and can add directions based on enabled skill categories. It replaces the current prompt and storyboard.
3. Edit overlay text and click a shot to seek. Master Preview plays a timed mockup using the sample artwork or your seed. Compare displays your reference alongside it. The stage buttons show the current inputs and capabilities.
4. Save to Queue creates a snapshot. Review, bookmark or reopen it in Projects & Render Queue. Each save creates a new snapshot. Export downloads a JSON edit spec with settings, beats and media names. Reattach media after reloading the app. Media bytes and video URLs are excluded from storage and export.

## Local data and safety

- Only server routes inspect the fixed home-directory roots. The bridge looks for one level of subfolders containing SKILL.md under `.agents/skills`, `.codex/skills/.system` and `.gemini/config/plugins`. It skips symlinked entries and reads at most the first 8 KiB per skill to extract public name, description and version fields. Keep credentials out of these public metadata fields. No local skill, plugin configuration or user script is executed.
- Only project snapshots and toggle choices persist in `data/projects.json` and `data/local-skills-state.json`. Back up this directory when moving the project. It is excluded from Git. Session pack bookmarks reset on reload.
- System Health reports the computer running Next. Python checks read package metadata. ComfyUI checks a running server on 127.0.0.1 port 8188, so a stopped installation also appears offline. Windows commands are copied for manual review. Missing optional tools do not block the studio. Reopen the terminal after changing PATH and rescan.

## Phase boundary

The sample report illustrates future analysis. Uploaded videos expose browser dimensions, duration and the closest supported canvas. The full reference analyzer and persistent knowledge store are reserved for Phase 2. There is no model execution, external learning, Remotion render or MP4 export in Phase 1.
