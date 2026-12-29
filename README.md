# Chaselist

A wishlist for Pokémon cards that you share with one link. Every card shows its photo and prices from PriceCharting, Cardmarket and TCGplayer.

By Mister Pickle Studios. Plain HTML, CSS and JavaScript in `site/`, no build step. Every push to `main` runs the tests and puts it online.

- `site/lib.js`: choosing the right price per version, reading search text, share links
- `site/text.js`: all text (English by default, Dutch by choice), the app name and the cards shown on the front page
- `site/app.js`: screens
- `node --test test/lib.test.js`: tests of the logic
- `python3 test/browser.py`: plays the whole app in a browser with made-up card data

Cards, photos, Cardmarket and TCGplayer prices come from https://tcgdex.dev (free, no key). Euro rates come from https://frankfurter.dev.

PriceCharting only allows showing its prices in an app with a commercial licence, so the app links to the card there and the owner of the list can fill in the price. Do not scrape it.

## Lists online

`server/` is a Cloudflare Worker with a D1 database; it also serves `site/`. Every push to `main` tests and deploys both (secret `CLOUDFLARE_API_TOKEN`: Workers Scripts Edit, D1 Edit, Account Settings Read).

- Every change is stored on the device first and then sent. Without a server or connection the site keeps working and catches up later.
- A list belongs to whoever has its code (20 characters). The server only keeps a hash of it. The share link holds an id made from the code, which does not lead back to it.
- Two devices that changed the same list are merged (`merge` in `site/lib.js`).
- Buyers' ticks are shared. The owner is not shown them unasked.
- Card data is kept half a day in the database, so visitors hardly touch TCGdex. Searches go to TCGdex directly.
- Free plan too small? Switch the account to Workers Paid; nothing in the code changes.
- Links that start with `#w=` contain a whole list and need no server. They are used while a list is not online yet.
- `old/` is what the first address (GitHub Pages) shows: it sends people and their list on.

Tests: `cd server && npm test`, `python3 test/online.py` (two devices and a buyer).

## Photos for cards without one

`photos.js` and `photos.json` (the same in `site/` and `binder/site/`) say which other print shows the same drawing when TCGdex has no photo. Made by `binder/photos/make.py` from two open databases; the weekly `cards.yml` refreshes the list for Binderful. Only addresses are kept, no pictures.

Rip Room keeps saved games and crews in `rip/server`; the game itself is in PicklePortfolio.

## Pickle Premium

Selling with Cardstand needs Pickle Premium. The check is on the server (`stand/server/src/premium.js`).
- Payment: a Gumroad membership with a licence key. Fill in `GUMROAD_PRODUCT` (product id) and `GUMROAD_URL` (product page) in `stand/server/wrangler.json`. While `GUMROAD_URL` is empty the window says that buying opens soon.
- A licence is asked again at Gumroad every 12 hours. No answer from Gumroad: Premium stays on for a week.
- `OWNER` is the hash of the owner's code, never the code itself. The owner can make free codes under More.
