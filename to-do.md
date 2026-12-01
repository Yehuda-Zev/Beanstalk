# To-do: Storybook (MCON 368, "Charge for the book")

Last updated: 2026-12-01. Live site: https://storybook-qzf9.onrender.com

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
- [x] Print it and ship it (Lulu **sandbox only**): PDF review, address form, wallet charge of $26.99, Lulu cost quote, print job; the price goes back to the wallet if the printer refuses the job
- [x] The downloaded PDF is the whole book: front cover first, copyright page, 20 story pages, back cover (About Me with the child's details) last; the printer still gets the cover spread and the interior as two files
- [x] Cover (title, "starring" the child's name), copyright page with the publisher, and checks on the name and About Me answers (word list, moderation, a real-sounding-name check)
- [x] Wallet top-ups of $5, $10, $30 and $50, so one payment covers a book and a printed copy
- [x] Fonts are embedded in every PDF (Liberation Serif in `fonts/`); before this the printer got unembedded Times
- [x] The character bible (15 sheets) can be viewed on the live site at `/bible.html` (read-only)

## To do
- [ ] Redeploy, then place one new sandbox print order on the live site and confirm it is not REJECTED (earlier jobs 373467 local and 373475 live were rejected; the unembedded fonts are the main suspect, now fixed; the app now logs Lulu's reason in the order row and the server log if it still fails)
- [ ] Write up the price: $26.99 per printed book against about $20.61 from Lulu (print $12.50, shipping $5.69, fulfilment $0.75, tax) plus about $0.93 to generate; show the margin
- [ ] Rerun `storybook-review` after the fixes and append to `review-log.md`
- [ ] Make one PDF per story on the live site for hand-in, then post the links in Slack and open each in a private window
- [ ] The old Beanstalk service is suspended; `beanstalk.decor8.online` is not moved, so hand in the `onrender.com` address

## Known issues and decisions
- **Speed.** Photo to PDF takes about 66 s at best (character sheet 15 s, pages 49 s), a few seconds over the 60 s target. Accepted as the practical limit: it is OpenAI call time, and the pages already run 16 at a time.
- **Cost.** The average cost to make one book is a little above the $0.99 price, so each book loses a few cents. Levers: lower image quality (already set on Render), smaller head crop (done), a cheaper review model (done). Prices in `src/pricing.js` are estimates; the OpenAI dashboard is the source of truth.
- **Review strictness.** In one local run every page failed review on its first attempt, which looked too strict. The review now only flags obvious AI hallucinations and fatal errors (visible seam, distorted face, extra limbs, stray text), a clearly missing beard or glasses, or a face that is clearly someone else. Still needs checking against real results. A per-page budget cap (default 4 cents) limits retries.
- **Sessions** are stored in the SQLite database (30 days), so a restart or deploy no longer signs people out.
- **Free character sheet.** Fixed: the wallet must hold at least the price before a sheet is drawn. Payment is still taken at approval.
- **Intended users.** The product assumes a photo of a boy for Jack and a girl for Red (agreed in class). Other photos are treated as user error and are not checked.
- **Golden hen.** The art was left as approved. The text now says Jack scooped up the hen and raced down with "his treasures", so the story reads continuously.
- **Database.** Fixed data (sheets, backgrounds) loads from `seed/seed.sqlite` on first start. Everything else lives in SQLite on the Render disk. Neon is no longer used, which avoids its free-tier limit.
