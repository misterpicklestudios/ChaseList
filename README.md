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

A share link contains the whole list; there is no server. A changed list therefore gets a new link.
