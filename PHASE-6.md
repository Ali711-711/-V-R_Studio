# V&R Studio · Phase 6

## Windows update

Stop the studio server first. Keep your local `data` folder and `.env.local`. Use Node 22.14 or newer, FFmpeg, ffprobe and Chrome or Edge. If you previously installed Edge TTS in your Python user directory, the first command below for Python verifies that installation. No change to the Windows Scripts PATH is required.

```powershell
Set-Location -LiteralPath 'D:\Project 1\V&R Studio'
git fetch origin
git switch codex/phase-6
git pull --ff-only origin codex/phase-6
python -m edge_tts --version
python -m edge_tts --list-voices | Select-String '^(ar|en)-'
npm ci
npm run build
npm start
```

Open http://127.0.0.1:3000. If Python says the module is missing, install it with `python -m pip install --user --upgrade edge-tts`. Run the server under the same user and Python environment. Reopen the page after installing. The server tries `python -m edge_tts`, the Windows `py` launcher, `python3`, then the standalone `edge-tts` executable. API keys stay in `.env.local`. The [Google setup guide](PHASE-5.md#connect-google-gemini-and-veo) still applies.

## First edit

* Click the logo or press Escape to skip the intro. Reduced motion skips it automatically. Choose a blank project, the landscape example, the vertical reel, or a saved snapshot. Reopen the launcher from **More → Project launcher**. Save before switching projects.
* **Uploads** adds media. **Templates** and **Effects** change the video look across the timeline. **Original** removes the grade. **Text** and **Templates** add animated titles on V3 or restyle the selected text clip there. Text direction follows the first letter. Use Cairo or Tajawal for Arabic.
* **Audio → Speech service → Edge TTS** offers a starter selection. **Load all Edge voices** requests the current Microsoft catalog. Switch languages to filter the list. Use **Match voice style** for automatic selection. Preview the result before **Insert on A1**. Edge sends the script to Microsoft over the network. The optional eSpeak NG adapter operates offline.
* The stereo peak meter beside transport controls measures the playing timeline in dBFS. The colored bars run from −60 to 0. Reaching 0 risks clipping. Lower the master or select an audio or video clip and adjust **Clip gain** from −24 to +12 dB. The meter excludes the standalone speech audition and muted reference. The mix settings apply to the exported file.
* **Save project** keeps a dated snapshot with its mix and theme. **Export MP4** renders locally. **More → Export JSON** keeps an editable specification. Snapshots reference local media files. Back up the entire `data` folder.

## Diagnostics

If voices list successfully but speech fails, check whether the network allows secure WebSocket connections to Microsoft speech services. On a managed proxy network the Python client may need the approved `WSS_PROXY` environment setting in addition to HTTPS proxy settings. A successful module check confirms the helper is installed. Voice availability depends on Microsoft.

## Regression checks

Run `npx tsc --noEmit`, `npm test` and `npm run build`. Start the production server and run `python tests/editor.py --browser "C:\Program Files\Google\Chrome\Application\chrome.exe" --render --edge` with Playwright installed. This sends a short Arabic test line to Microsoft. Omit `--edge` to test with local eSpeak NG instead. The browser test writes screenshots and the optional MP4 under ignored `data/verification/`. The meter taps the shared gain node in the pinned Remotion player. Repeat the mute and playback checks before upgrading Remotion.
