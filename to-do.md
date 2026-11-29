# To-do: Storybook (MCON 368, "Charge for the book")

Last updated: 2026-11-28. Live site: https://storybook-qzf9.onrender.com

## Done
- [x] Money: fund with Stripe Checkout (test mode), balance, refunds, $0.99 charged per book, full transaction history with a cause for every line
- [x] Payment is mandatory: the book is charged when the parent approves the character, and the price goes back if the book cannot be made
- [x] API cost logged per call and per book; average cost per book shown next to the price
- [x] Story book: 20 pages plus an About Me page for Jack and the Beanstalk and Little Red Riding Hood, one shared template
- [x] Character bible in the database (13 characters, 2 props) used as reference images; 40 backgrounds pre-generated and approved
- [x] Safe text bands found per background by analysing each band; text sits in a panel in a clear band, never over faces
- [x] Child sheet shown for approval before any pages are made
- [x] Head swap per page, so the approved scene stays identical
- [x] AI review of each result (likeness plus defects), up to 3 attempts, best kept, attempt count shown on each thumbnail
- [x] Progress bar naming the stage; thumbnails appear as each page finishes
- [x] Images and PDFs stored in the database; PDF downloadable again after logging back in
- [x] PDF: story text on a panel, pictures enlarged with a normal (non-AI) filter, About Me page with portrait and optional name, age, favorite color and thing
- [x] Google sign-in; deployed on Render (Starter plan, persistent disk, SQLite); `.env` is git-ignored
- [x] Storybook "writer's desk" interface

## To do
- [ ] Run the `storybook-review` skill against the live site with a photo not used in development; append the result to `review-log.md`; fix the top "Fix-first" item; rerun
- [ ] Make one PDF per story on the live site for hand-in
- [ ] Move the custom domain from the old Render service to the new one (use a subdomain so other projects on the domain are not disturbed); update `BASE_URL` and the Google redirect URI to match
- [ ] Measure the full time on the live site (target: images and PDF under 60 seconds after approval)
- [ ] Post the four links in Slack and open each in a private window

## Known issues and decisions
- **Cost.** The average cost to make one book is a little above the $0.99 price, so each book loses a few cents. Levers: lower image quality (already set on Render), smaller head crop (done), a cheaper review model (done). Prices in `src/pricing.js` are estimates; the OpenAI dashboard is the source of truth.
- **Review strictness.** In one local run every page failed review on its first attempt, which looked too strict. A per-page budget cap (default 4 cents) then stopped the retries. Needs tuning with real results.
- **Sessions** are kept in memory, so a restart or deploy signs people out. They sign back in with Google.
- **Free character sheet.** Drawing the sheet is free; payment is taken at approval. Someone could draw sheets repeatedly without paying.
- **Intended users.** The product assumes a photo of a boy for Jack and a girl for Red (agreed in class). Other photos are treated as user error and are not checked.
- **Golden hen.** The hen appears on one page and again at the end; the art in between was left as approved.
- **Database.** Fixed data (sheets, backgrounds) loads from `seed/seed.sqlite` on first start. Everything else lives in SQLite on the Render disk. Neon is no longer used, which avoids its free-tier limit.
