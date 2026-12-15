# Counters FC (Build 1)

Ghanaian bottle-top football in the browser. Build 1: two-player matches and penalty shootouts on one phone.

## Run it on your computer
1. Extract the zip.
2. Open a terminal in the folder and run: `python -m http.server 8000`
3. Open http://localhost:8000 in Chrome. (Opening index.html by double-click will not work, because the game uses modules.)

## Hosting
The game is a plain static site. It is hosted on Vercel from the GitHub repo stardhuxt/counters-fc: every push to main goes live by itself.

## Files
- index.html: all screens
- css/style.css: the look
- js/engine.js: pitch size, formations, physics
- js/render.js: the 3D stadium view
- js/penalty.js: the penalty view
- js/main.js: rules, turns, fouls, cards, penalties, half time, full time, settings
- js/audio.js: sounds (made in code, no sound files)
- js/names.js: Ghanaian names for the counters
