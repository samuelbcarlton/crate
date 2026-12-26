# Design direction

Build an eye-level view of a realistic independent record shop circa 1984. Use the same architecture and furnishings from area to area so the counter, crates and booth read as parts of one shop. Set the palette with walnut bins, aged paper, brass, charcoal, rust and muted olive. Use restrained period signage and legible type for controls. Walt should be an original character. Keep his silhouette, palette and position consistent across illustrations.

## Rendering

Compose an original wide shop plate with separate layers for the window and practical lights, foreground bins, counter, turntable, receiver and Walt. Use compressed responsive image assets with consistent perspective, dimensions and anchor points. Use CSS transforms and opacity for the platter, sleeve selection and gentle changes in light. Use SVG for small precision elements such as clock hands and meter needles. Use JavaScript for clock synchronization, visibility-aware animation and interaction state. Stop offscreen animation and avoid layout reads in per-frame loops. Establish image and motion budgets from a real mobile prototype before adding layers.

Provide a still state for reduced-motion users and a visible pause control for persistent movement. Avoid flicker. Keyboard and screen reader controls must use real links and buttons in logical order, with visible focus and named destinations. On narrow screens, crop a deliberate static composition and expose a readable list of shop areas below it. Content and actions remain reachable at zoom and without pointer precision.

## Atmosphere in later milestones

Consider a spinning record, illuminated analog meters, a shop clock, a handwritten recommendation board and a record sleeve that slides forward on selection. Consider time-of-day light and subtle movements by Walt, including a lit cigarette and slow smoke, once performance and motion controls are proven. Treat the featured sleeve as original art tied to an explicit choice or licensed display data. An optional entry bell should be user-controlled and use properly cleared audio. Checkout can render vintage-inspired receipts. Album art and playback depend on separate rights and provider checks.
