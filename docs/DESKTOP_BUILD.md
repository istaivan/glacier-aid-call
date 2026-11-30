# Glacier Aid Call Windows build

The Electron cabinet serves the unchanged `live/` game through `gac://game/`.
The same scripts, data, music, WebAssembly and JS kernel twin run in the web ZIP.
Node is disabled in the renderer; a sandboxed preload exposes only score storage,
fullscreen and quit. Scores keep their browser localStorage copy and gain an
atomic `saves/scores.json` copy under Electron's game-specific userData directory.
The historical fifty-row table, including the DES entries, is retained.

`npm run dist` builds the portable download. `npm run dist:steam` builds the
unpacked Steam payload. The portable installer is not the Steam depot: upload
the complete versioned unpacked directory and launch `Glacier Aid Call.exe`.
The AppID and Steamworks configuration belong to the owner's Steam partner
setup; this project does not invent an AppID or ship a placeholder one.

F11 toggles fullscreen. F12 opens tools only in a development launch. Music
service links use the existing catalog URLs and a native confirmation before
opening the system browser. Closing the game flushes Chromium storage; score
file writes happen synchronously when the table changes.

Run the real application with `--gac-probe --gac-probe-output <report.json>` to
use a separate temporary save/profile directory and exercise boot, menus,
driving, WebAssembly fetches, renderer isolation and file-backed scores. The
probe runs the actual application and exits nonzero on observed errors. It
does not change the player's real score table. It is not a full mission-network
or hardware performance certification; those checks are tracked separately.

The itch ZIP has the game at its root. FULL and ARCHIVE_FULL have a root launcher
for the identical game under `live/`, preserving authored paths so build tools
still work. FULL carries the current source tree. ARCHIVE_FULL additionally
carries source caches and reference images, including the utility-pole JPEGs.
Earlier ZIPs, executables, extracted historical builds, dependency installations,
and compiler intermediates remain on disk rather than recursively nesting them
inside new archives. New ZIPs are checked as `.partial` files and published only
after verification; existing versioned ZIPs are never overwritten.

API reference: https://www.electronjs.org/docs/latest/api/protocol
