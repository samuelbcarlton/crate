# Milestone 1 implementation

Crate runs as a Next.js App Router application with a static shop shell, a fictional TypeScript catalog, and browser-local state for draft collections and explicit choices. The catalog is independent of user state, and exact duplicates are detected by recording ID. A work ID links related takes while distinct recording IDs preserve each version and its separate provenance.

The frontend imports the pure domain functions through its public barrel. The domain accepts state, comparison actions and draft records and returns data suitable for rendering or downloading. Walt's simulated responses depend on the same catalog and evidence. The dispatch contract can accommodate a future asynchronous adapter. Checkout exports a separate ordered draft using the browser's download mechanism.

The shop plate is a single original raster composition. Motion is limited to separate interface layers and can be paused. A true layered production scene needs registered plates and foreground masks for Walt, the counter, turntable and furnishings to preserve perspective across crops. Future scenes can add isolated motion without animating the base photo or requiring real playback.

## Original visual asset

The built-in image generation tool created the fictional shop and Walt. The original PNG is in the private Crate asset library. The app uses compressed versions at `public/shop-interior.webp` and `public/shop-interior-mobile.webp`, approximately 215 KB and 68 KB. The plate uses original abstract record sleeves.

Generation prompt:

> Original hero background for Crate, an immersive independent record-shop web prototype. Photorealistic cinematic landscape, roughly 3:2, camera at customer eye height inside a small American neighborhood record shop in 1984, wide natural 30mm lens. Richly detailed walnut LP flip bins and unbranded, original abstract record sleeves on the left foreground; a wood-paneled listening alcove with vintage headphones toward center rear; a walnut shop counter at right, with Walt, an original understated middle-aged proprietor in a dark olive shirt and wire-frame glasses, short greying hair, relaxed and naturally posed; analog receiver, turntable and a brass cash register in right foreground. Warm practical pendant lamps, subtle cool blue evening from the windows, aged paper, walnut, brass, charcoal, rust, muted olive. Authentic editorial film photography, subtly grainy, modest and lived-in, with dimensional side lighting. All important areas visibly separated, balanced details and readable highlights from edge to edge, no designed interface, no borders, no captions, no legible text, no logos, no known album art, no neon.

## Parallel development

Milestone 0A was merged in PR #1 and local main advanced to `8231c57`. The lead created `milestone-1-record-shop` and committed the shared TypeScript contract before opening two isolated Git worktrees from that commit. Each worktree had exclusive source ownership and its own local branch.

| Workstream | Worktree branch | Contribution |
| --- | --- | --- |
| Shop agent | `milestone-1-shop-ui` | App Router entry, visual scene and motion, keyboard and mobile navigation, browser state adapter, Crates, Booth, Counter and Checkout UI (`889ce16`, `a80ab56`, `f2974f7`) |
| Engine agent | `milestone-1-music-engine` | Immutable fictional catalog, versioned identities and provenance, draft updates, validated persistence, deterministic recommendations, ordered export and simulated Walt (`a835ad3`) |
| Lead | `milestone-1-record-shop` | Shared contracts, project setup, original art and optimized derivatives, integration, production verification and Vercel preview |
| Review agent | Read-only review of both branches and integration | Independently ran domain tests and reviewed accessibility, motion, export and privacy. Flagged pause restoration, edition-specific control names and the clock selector |

The lead inspected and merged both implementation branches locally into the feature branch. The shop refinement retains pause while navigating between rooms and distinguishes the studio and live takes in control names and history. The responsive clock selector addresses the minute hand at intermediate widths. Only the integrated branch goes to GitHub for review.

## Prototype trade-offs

- The fixture contains 22 unique explicitly fictional recordings and an intentional repeated source entry, for 23 source entries. Browsing groups the exact duplicate while preserving the original list and order.
- Comparisons keep the latest outcome per pair. Ties and skips remain neutral in scoring. The initial recommendation ranks from authored tags and available instruments, then uses stable IDs for ties. Cold starts use clearly labeled catalog picks.
- The browser owns persistence. Data stays on the current origin and browser profile, with an in-memory fallback when storage is unavailable. Account sync, database persistence, concurrent tab conflict resolution and provider ingestion can be evaluated separately.
- Walt uses read-only, typed scripted topics and catalog evidence. Analytics, music playback, paid AI and Spotify integration are deferred.
- Chrome desktop and touch-enabled mobile emulation are the test targets. A physical-device pass and independent screen-reader session would extend coverage.

## Verification and preview

The integrated feature passed ESLint, strict TypeScript, 10 domain tests and the Next.js production build. Six browser tests passed across desktop Chrome and mobile viewport emulation. They exercise the shop-to-download journey, same-recording membership in two collections, comparison and draft persistence after reload, JSON and CSV ordering, reset, keyboard focus, motion control, asset transfer size and axe checks across all five areas. The independent reviewer reproduced lint, strict TypeScript and domain tests. The production dependency audit reported zero known vulnerabilities at verification.

Use the dedicated Crate Vercel project for review. Its Vercel Authentication setting covers all deployments. Use the explicit Preview environment and confirm the deployment is ready with its protected URL. Check anonymous and authenticated requests separately. The upload manifest excludes credentials, probe results and private assets.
