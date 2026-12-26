# Crate development

- Follow the parent workspace workflow. Run Crate commands from this repository and leave sibling projects alone.
- Use the private GitHub repository as the remote source of truth. Keep main stable, create feature branches for substantial work, inspect staged files, and open PRs with verification. Review gates apply before merging or releasing.
- Keep original visual references and other private assets in `~/Developer/portfolio-assets/crate`. Keep credentials, local probe output, personal listening information and restricted provider content out of Git. Never use confidential employer or client materials.
- Prefer TypeScript, Next.js and small, independently testable domain modules. Introduce infrastructure only for a milestone need.
- Record provider provenance, license, evidence quality and retrieval date. Keep unknown fields missing. Run controlled provider probes against independent public catalog samples, with descriptive identification and rate limits.
- Keep Spotify authorization and data behind a separate, disabled-by-default adapter. Never pass Spotify content, Spotify-derived records or personal listening data to AI. Keep Walt's tools read-only and limited to vetted sources and explicitly approved preferences. Simulate Walt until paid use is approved.
- Verify each milestone against its acceptance criteria. Use a protected Vercel preview when a working prototype is ready. Obtain approval for public releases, purchases and personal account integrations.

## Multi-agent milestone delivery

- Follow the parent parallel development workflow for substantial Crate milestones. The lead owns architecture and shared contracts, delegation and integration, and final verification and delivery.
- Assign isolated worktrees and specify file ownership, deliverables, and acceptance criteria before work starts. Keep catalog, execution, and independent evaluation work separate where practical. Coordinate dependencies to avoid overlapping edits, duplicate probes, and excessive context use.
- Assign evaluation and security review to agents who did not write the code under review. The lead verifies findings, integrates the work, resolves conflicts, and runs the complete regression suite.
- Report agents, responsibilities, concurrency, completed deliverables, findings, and usage limitations in the milestone handoff.
