# Binderful

Your Pokémon cards in a binder, on phone and PC. Sister app of Chaselist, by Mister Pickle Studios.

- `site/`: the app (plain HTML, CSS and JS). `core.js` decides what counts for set, master and grandmaster set; `see.js` recognises cards.
- `server/`: Cloudflare Worker. D1 holds sign-ins and card data for a day, one Durable Object per account holds a collection and passes on changes at once.
- `scan/`: makes the list the scanner compares with. `.github/workflows/cards.yml` runs it every Monday.
- Tests: `node --test test/*.test.js`, `npm test` in `server`, `python3 test/browser.py` (PC and phone side by side).
- Google sign-in runs through the server of Clever Hour. The button shows up by itself once that server knows Binderful.
