// Reads the two open card databases (folders ptcg and tcgdex) into two plain files for make.py. node prep.mjs <folder>
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { load } from './load.mjs';
const dir = process.argv[2], JA = createRequire(import.meta.url)('../site/ja.js'), en = load(`${dir}/tcgdex/data`), ja = load(`${dir}/tcgdex/data-asia`);
const names = [...new Set(ja.cards.map((c) => c.name.ja).filter(Boolean))];
writeFileSync(`${dir}/en.json`, JSON.stringify(en)); writeFileSync(`${dir}/ja.json`, JSON.stringify(ja)); writeFileSync(`${dir}/named.json`, JSON.stringify(Object.fromEntries(names.map((x) => [x, JA.name(x)])))); writeFileSync(`${dir}/species.json`, JSON.stringify(JA.EN));
