# Phase 1-B — Event Navigator local admin preview

Open `events/navigator/admin-preview.html` in a current browser after downloading the development branch. No local server is necessary. The file bundles the Phase 1-A core and sample data so it works offline. The source of truth remains `core.mjs` and `sample.json`; regenerate the bundle when they change.

- Desktop three-column editing, mobile responsive layout, 10 editor sections.
- Add and remove records, edit fields, configure multiple reward units, live mobile preview, structural validation and JSON review.
- Data is held only in memory. Reload loses changes. Sample/new reset asks before discarding edits.
- IDs referenced by other records are not automatically rewritten. Validation reports broken references. Input confirmation is structural only. No AI extraction, image upload, publishing, storage, sign-in or network access.
- No sensitive data should be committed to this public repository. For a future deployed admin console, implement authentication and role enforcement, save/revision management and server-side validation before enabling publication.
- Point-rule cap null does not distinguish unknown versus no cap; the note is retained, no combined calculation is performed. Date ranges accept JST ISO seconds; timezone fixed.
- Current preview displays input values, including unknown or conflicting conditions. Only confirmed single-mission/gift combinations yield a cost. Unique-person costs are minimum estimates.
- Smoke tested generated inline script with a minimal DOM stub (initial render, edit, safe text display, add/remove, validation, review, reset, nested rewards). Real Chromium/mobile rendering and existing repository Node tests have not been run.
