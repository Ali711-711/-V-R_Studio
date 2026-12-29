# V&R Studio · The bilingual editor

## Windows setup

Keep your existing ignored `data` directory and `.env.local`. Use Node 22.14 or later, Chrome or Edge, and FFmpeg with ffprobe. If needed, install FFmpeg with `winget install Gyan.FFmpeg` and reopen PowerShell.

```powershell
Set-Location -LiteralPath 'D:\Project 1\V&R Studio'
git fetch origin
git switch codex/phase-5
git pull --ff-only origin codex/phase-5
npm ci
if (!(Test-Path -LiteralPath '.env.local')) {
    Copy-Item -LiteralPath '.env.example' -Destination '.env.local'
}
notepad .env.local
npm run build
npm start
```

Open http://127.0.0.1:3000. Restart the server after you change service settings. Your existing video provider settings continue to work. See [the Director guide](PHASE-4.md) for video setup.

## Connect Google Gemini and Veo

Set `GEMINI_API_KEY` in `.env.local` in the project root. Never put a key in a prompt, model field or screenshot. Restart the studio after changing the file.

1. Open **Skills & Setup → Google models → Refresh Google models**. This uses the Gemini Developer API model list for your key. It sends no media and requests no generation.
2. Choose **Gemini · Frame analysis** and **Veo · Video generation** independently. Your selections persist in this browser. **Server default** clears that override. Model access can vary by project, region, product and billing tier.
3. For server-wide defaults, use the exact IDs from the list in `GEMINI_MODEL` and `VEO_MODEL`. Either a bare ID or an ID starting with `models/` works. The older `GEMINI_PLANNER_MODEL` setting still applies when `GEMINI_MODEL` is empty. To use automatic selection remove the old setting and clear the two model values. The server prefers stable Flash and standard Veo variants among compatible models. Automatic choice does not guarantee the lowest price.
4. Set **Project settings → Video provider → Google Veo / Gemini**. **AI Director → Plan shots** with the Gemini checkbox enabled sends one image per shot for analysis. Run **Plan shots** again after changing the planning model to update an existing plan. Generate one shot first to test Veo access before paying for a sequence.

The server checks for `generateContent` and `predictLongRunning` before each planning run and video request. An unavailable explicit ID stops the request. Refresh and select a current ID or clear the outdated setting. No failed job is automatically resubmitted. The catalog does not guarantee image input, structured responses, available credits or access to every video parameter.

| Message | What to check |
| --- | --- |
| Model unavailable or HTTP 404 | Refresh the list and check the exact model ID, operation and API version. A 404 during polling or download can concern an existing job or file. Check that job before paying for another. |
| HTTP 400 or 403 | Read the Google message. Verify key restrictions, project access, region, billing and requested parameters. |
| HTTP 429 or RESOURCE_EXHAUSTED | Review the project's quota and billing tier in Google AI Studio. Follow the retry delay if Google supplies one. |
| Safety stop, missing frame or invalid JSON | Review the indicated shot. Reanalyze missing frames, choose a multimodal Gemini model with structured output or disable optional visual planning. |

## Make a video

1. Choose **AI Director**, add your reference video and product image, and describe your idea. Check the video service in **Project settings**. Choose **Create from Reference** to replace the current timeline. Save first if you want to keep it. **Plan shots** lets you review the plan first.
2. Choose **Editor**. Use **Uploads** to add media to the main video track. Select a thumbnail or a clip to edit it. Click a rail icon again to collapse the panel. On smaller screens, swipe across the tools or timeline toolbar and tap **Edit** for clip properties.
3. **Add Text** creates a title on V3. Edit the words, font, size, color and position in the inspector. Cairo and Tajawal ship with the studio. The first letter determines the text direction. Arabic and English work in either interface language. Use the language switch in the top bar to change the interface. The timeline always runs from left to right.
4. Use **Audio** for narration and music. **Effects** applies camera moves to the main shot at the playhead. **Templates** includes animated titles and transitions. **Skills & Setup** includes system checks, local skills and imports.
5. **Undo** and **Redo** work on local timeline edits, project titles and canvas settings. Use Ctrl+Z and Ctrl+Shift+Z outside text fields. Opening another project or changing the seed resets history. Undo cannot cancel a paid provider request.
6. The top bar saves snapshots to **Projects**. The **…** menu contains project settings, Storyboard, Reference Analyzer and JSON export. **Export MP4** renders a snapshot using the local Remotion worker. Click **Download MP4** when it finishes.

## Voiceover

In **Audio**, choose Arabic or English and a delivery style. Paste your script or use **Draft a script** for an editable, local ad template based on the brand or project name. Choose a service and click **Generate voiceover**. Listen to the preview, then click **Insert on A1**. Voice quality and pronunciation depend on the service and voice. Disclose synthetic narration to your audience as required by the provider.

| Service | Setup | Where your script goes |
| --- | --- | --- |
| OpenAI | Set `OPENAI_API_KEY` in `.env.local`. Uses `gpt-4o-mini-tts`. | OpenAI, potentially billable |
| ElevenLabs | Set `ELEVENLABS_API_KEY` and `ELEVENLABS_VOICE_ID`. Choose a multilingual voice suitable for the language. | ElevenLabs, potentially billable |
| Edge TTS | Run `py -m pip install edge-tts` and verify `edge-tts --version` in PowerShell. Add Python’s Scripts folder to PATH if needed. | Microsoft’s online speech service |
| eSpeak NG | Install [eSpeak NG](https://github.com/espeak-ng/espeak-ng/releases) with its voice data and put `espeak-ng.exe` on PATH. Verify `espeak-ng --version`. | Offline, basic synthesized speech |

Keep credentials server-side. Never prefix them with `NEXT_PUBLIC_`. Without a configured service the generator stays disabled and you can still import recorded audio. No automatic retry or fallback sends your text to another service.

Narration is placed at the playhead if it fits, or in the first sufficiently long gap. Existing reference audio moves to a separate track. Mute that track if you only need the narration. If no gap fits, shorten the script or extend the project. The editor keeps generated previews under `data/media/`. Preserve this folder with saved projects. Waveforms are derived from decoded audio for files up to 16 MB. Longer files can still play without a waveform.

## Verification

Run `npx tsc --noEmit`, `npm test`, `npm run build`, then `node --test tests/reference.mjs tests/render.mjs`. Cloud voice adapter tests mock network calls.

For the optional browser check, run the production studio, install Python Playwright and eSpeak NG, then use a second PowerShell window.

```powershell
py -m pip install playwright
py tests/editor.py --browser 'C:\Program Files\Google\Chrome\Application\chrome.exe' --render
$env:VR_TEST_MP4 = 'data/verification/arabic.mp4'
node --test tests/render.mjs
```

The browser test selects the offline helper explicitly. It writes screenshots and a four-second Arabic MP4 in the ignored verification directory. Use `--url` for a different loopback port and `--browser` for your browser executable.
