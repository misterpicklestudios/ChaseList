# Cardstand

Sells what is in Binderful: ads for eBay, a list for Cardmarket and a shop page. Sister app of Chaselist and Binderful, by Mister Pickle Studios.

- `site/`: the app and the shop page. `logic.js` holds every rule (what is for sale, prices, lots, the eBay file).
- `server/`: Cloudflare Worker. It reaches Binderful through the `Sister` entrypoint of that Worker; prices, sales and photos live in one Durable Object per stand.
- `build.mjs` puts `site/` and the files shared with Binderful together in `dist/`.
- Tests: `node --test test/*.test.js`, `npm test` in `server`, `python3 test/browser.py`.
