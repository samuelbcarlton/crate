# Pixel-art direction

Crate's next visual pass is an original pixel-art record shop. Use a deliberately limited palette, readable silhouettes and intentional outlines. Walnut bins, pendant pools of light, abstract sleeves, a vintage receiver and the listening alcove establish the setting. Walt stays behind the counter and has gray hair, glasses, an olive work shirt and a cigarette. Reference images will guide the final palette, proportions, placement and sprite treatment after they are attached.

## Scene construction

- Author an original room plate at a logical resolution in the 320–640 pixel width range. Trial a 480 × 320 grid with a deliberate mobile crop or companion composition. Keep every asset on the same logical grid.
- Draw flat material ramps and controlled highlights using indexed swatches. Compose separate layers for foreground bins, shelves, booth, counter, hardware and light. Keep original sleeve designs readable as small shapes. The existing photo can guide the broad room inventory. Build the production plate from pixel geometry and authored sprites.
- Give Walt a small sprite atlas with a strong idle pose, a blink, posture and record-handling frames, and optional smoke. Separate smoke and turntable frames from the room so motion can be stopped independently. A quiet still is the starting composition and the reduced-motion state.
- Use nearest-neighbor scaling for the art, integer atlas offsets, and ordinary DOM type and controls. On desktop, place hotspots at physical stations. On small screens use the authored mobile composition and the existing conventional links.
- Preserve the current route and domain contracts. Update hero rendering, CSS and public art only. Reuse skip links, keyboard focus, the motion toggle and system reduced-motion settings. Keep raw images and any private references out of Git and ship only approved web-ready derivatives.

## Review checks

Review the room at desktop and narrow mobile widths. Confirm visible, crisp pixels, consistent sprite materials, no blurred resampling, readable interface controls, and a clear relationship between hotspots and physical stations. With motion paused or reduced, all effects should settle on a purposeful still. Run the existing unit, accessibility, motion, navigation and full draft-export checks with the new asset paths and recapture screenshots. Keep Milestone 1's accepted prototype available as its own protected review deployment.

## Status

The brief's text is available. Its reference images were not part of the attachment or the private asset folder and were requested separately. This document records construction and acceptance criteria. The reference-driven art and new screenshots are pending those images.
