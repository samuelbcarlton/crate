# Crate After Hours

The room combines an independent record shop with a late-night Southern record lounge. Dark walnut bins, leather seating, brass hardware and amber pendant light make up the main composition. A small glass and humidor sit off to the side. Walt wears a worn hat and denim and is drawn in the same pixel style as the room.

## Building the scene

The built-in image generation tool produced an original pixel-art room plate, including the illuminated CRATE sign, abstract record sleeves and posters, and Walt behind the counter. The editable source image is kept in the private asset library as `after-hours-room-master.png`. The art was prompted as native-style pixel art. The preparation script resamples onto a 512 × 341 grid and encodes the web derivative. The app renders it and the overlay sprites with nearest-neighbor-style scaling. Typography, navigation and focus indicators are ordinary DOM elements and scale independently.

`scripts/build-after-hours.mjs` draws the effect layers on the same grid and builds lossless WebP frame strips. The reels, vinyl label, receiver needles and indicators, haze, pendant glow and Walt's blink each run on their own CSS schedule. The plate supplies Walt's base pose. His blink changes separately, while a full body or record-handling animation would need additional poses. The clock is maintained separately from the atmosphere. There are no per-frame JavaScript loops or realtime lighting filters.

```sh
node scripts/build-after-hours.mjs "/path/to/after-hours-room-master.png"
```

The scene uses one room image and six small effect images, about 100 KB combined. The mobile layout shows the full composition with a regular station directory. Desktop places keyboard-friendly links on the illustrated fixtures. Atmosphere can be paused, and the operating system's reduced-motion preference removes all loops. The still, muted turntable panel indicates that audio is unavailable. No playback loads automatically.

## Station mapping

| Physical station | App destination |
| --- | --- |
| Record bins | Browse recordings and add them to overlapping collections |
| Reel-to-reel and listening rig | Compare recording versions and capture choices |
| Walt's counter | Read simulated, source-backed catalog suggestions |
| Staff-picks board | Read hand-picked fictional catalog entries and start a booth comparison |
| Cassette and mixtape station | Review, order and export independent drafts |

The existing catalog, provenance, persistence, scoring and export contracts are shared with the accepted prototype. Consult [Spotify playback feasibility](spotify-playback.md) before connecting any authorized audio. The separate data pilot and licensing decision gates still govern future catalog expansion.

## Built-in generation prompt

> Create one ORIGINAL GAME ENVIRONMENT BACKGROUND for Crate After Hours, 3:2 landscape, a late 1990s hand-drawn 32-bit adventure game's richly detailed pixel art at a consistent native grid about 512 x 341, around 3 output pixels per logical pixel. Rigid square pixels, pixel clusters, selective sharp outlines, hard-edged dither where useful, finite color ramps. This is intentionally hand-pixelled video game art from the start, no photography, no blurry textures or lighting, no vector cartoon, no polish like 3D. Strong visual hierarchy. Wide eye-level from the entry of a lived-in Southern record and hi-fi lounge after closing, strong room perspective. Dark walnut record flip bins with original graphic sleeves on the left foreground, record shelves behind, vintage oxblood leather loveseat near left rear and music memorabilia on walls. SCENE STATIONS: Left foreground large crates at x=23% y=65%; back centrally at x=51% y=36% a listening alcove and large identifiable silver-face vintage REEL-TO-REEL tape deck with two clear circular spools side by side; right end at x=76% y=35% Walt stands behind the counter, original rugged older record collector as a recognizable pixel-art sprite wearing a worn low-profile cowboy hat, gray beard and hair, and faded denim work shirt, warm thoughtful expression, hands sorting a record, no caricature; art has his eyes clearly visible, facing three-quarter left. Front right counter has a visible turntable/platter at x=83% y=62%, analog receiver with tiny meters and a small brass ring stain. Lower-right mixtape station, cassette decks and blank tapes. Left/middle back a pinned staff-picks board with sleeves, notes, and period ephemera. Center above booth, only readable text is an illuminated warm amber CRATE sign with sturdy hand-painted lettering and pixel-shaped bulbs; exact sole text “CRATE”. Dark walnut and charcoal floor, brass hardware, oxblood and faded olive accents, luminous whiskey-amber pendant lanterns, faint transparent haze implied visually. A single squat whiskey glass and closed humidor off to the side, minor incidental detail. No branded signs, existing album artwork, legible additional text, cyberpunk or neon. Clean full-bleed game backdrop with no UI or border. Environments and props are the main subject; the whole lounge must be visually discoverable.
