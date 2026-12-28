// All interface text. Change the app name here, in index.html and in app.webmanifest.
globalThis.APP_NAME = 'Chaselist';
globalThis.TEXT = {
  nl: {
    heroT: "Zet je droomkaarten op één lijst", heroP: "Zoek een Pokémonkaart, zet ze op je wishlist en stuur één link naar wie iets wil kopen. Zij zien de juiste kaart en wat ze waard is.", go: "Zoek", ideasT: "Nog geen idee?", ideasP: "Tik op een kaart om ze te bekijken, of zet ze meteen op je lijst.", tabs: ["Klein cadeau", "Favoriet bij fans", "Droomkaart"], quick: "Zet op lijst", stepsT: "Zo werkt het", steps: [["Kies je kaarten", "Zoek op naam, nummer of set. Van één Pokémon bestaan vaak tientallen kaarten, dus kies precies de juiste."], ["Deel één link", "Stuur ze naar je ouders, vrienden of lief. Ze hebben geen account of app nodig."], ["Krijg de juiste kaart", "De koper ziet de foto, het nummer en wat drie prijssites zeggen."]], range: "Reken op", to: "tot", differ: "De sites verschillen veel. Vergelijk goed in welke staat de kaart is.", findT: "Zoek een kaart", progress: "gekocht", where: "Hier staat het nummer", made: "Gemaakt door", browse: "Of blader door een set",
    mine: 'Mijn wishlist', add: 'Kaarten zoeken', share: 'Deel wishlist', yourName: 'Je naam', namePh: 'Bv. Lotte',
    nameHint: 'Staat boven je lijst als je ze deelt.',
    emptyT: 'Welke kaart wil je het liefst?', empty: 'Zoek een Pokémon en tik op een kaart om ze op je wishlist te zetten. Daarna deel je de lijst met één link.',
    searchPh: 'Naam, nummer of set', searchHint: 'Bijvoorbeeld “pikachu”, “charizard 199/165” of “eevee evolving skies”.', allSets: 'Alle sets',
    searching: 'Zoeken…', none: 'Geen kaart gevonden. Controleer de schrijfwijze (Engelse naam) of zoek alleen op de naam van de Pokémon.',
    offline: 'De kaartendatabase is niet bereikbaar. Controleer je internet en probeer opnieuw.', retry: 'Opnieuw proberen',
    more: 'Meer kaarten tonen', found: (n) => n === 1 ? '1 kaart' : `${n} kaarten`,
    addCard: 'Zet op wishlist', remove: 'Haal van wishlist', added: 'Staat op je wishlist', removed: 'Van je wishlist gehaald', undo: 'Terugzetten', onList: 'Op je lijst',
    total: (n) => `${n === 1 ? '1 kaart' : n + ' kaarten'}, samen ongeveer`, totalSub: 'volgens Cardmarket, en TCGplayer waar die ontbreekt', partly: (n) => `${n} zonder prijs niet meegeteld`,
    sharedT: (n) => n ? `Wishlist van ${n}` : 'Pokémonkaarten-wishlist',
    sharedIntro: 'Onder elke foto staan prijzen van drie sites. Vraagt een verkoper veel meer dan die drie, zoek dan verder.',
    howT: 'Koop je voor het eerst zo’n kaart?', how: [
      'Vergelijk de foto met de kaart die je wil kopen. Van één Pokémon bestaan vaak tientallen verschillende kaarten.',
      'Controleer het nummer onderaan op de kaart. Dat moet hetzelfde zijn als het nummer hier.',
      'Let op de versie, zoals “reverse holo”. Een andere versie heeft een andere prijs.',
      'De prijzen gelden voor losse kaarten in goede staat, zonder verzendkosten.'],
    copyList: 'Zet deze kaarten in mijn eigen lijst', copied: 'Toegevoegd aan je eigen wishlist', own: 'Naar mijn eigen wishlist', bought: 'Gekocht', boughtHint: 'Alleen jij ziet dit vinkje, op dit toestel.',
    badLink: 'Deze link is niet volledig. Vraag om de wishlist opnieuw te delen.',
    noPrice: 'Geen prijs', look: 'Bekijk prijs', from: 'vanaf', avg30: 'gemiddelde 30 dagen', noted: 'genoteerd op', openAt: (s) => `Open op ${s}`,
    pcAsk: 'Prijs die je op PriceCharting ziet', pcHint: 'PriceCharting laat apps hun prijzen niet automatisch tonen. Open de site, neem de prijs bij “Ungraded” over, en ze staat ook in je gedeelde lijst.', mixed: 'Gemengde prijs: Cardmarket zet meerdere versies van deze kaart samen.',
    version: 'Versie', number: 'Nummer', set: 'Set', note: 'Notitie voor de koper', notePh: 'Bv. Engels, zo goed als nieuw', save: 'Bewaar', close: 'Sluiten', saved: 'Bewaard',
    shareT: 'Deel je wishlist',  copyLink: 'Kopieer link', linkCopied: 'Link gekopieerd', shareVia: 'Deel via…', preview: 'Bekijk zoals de koper',
    photoless: 'Nog geen foto', updated: 'prijs van', foot: 'Kaarten en prijzen via TCGdex. Omrekening van dollar naar euro is een benadering. Lijsten worden online bewaard onder een willekeurige code, zonder account. Chaselist is van Mister Pickle Studios en hoort niet bij Pokémon, Nintendo of de prijssites.',
    v: { normal: 'Gewoon', holo: 'Holo', reverse: 'Reverse holo', '1st-edition': '1st edition', shadowless: 'Shadowless', jumbo: 'Jumbo' },
    shareInfo: "Deze link toont altijd je nieuwste lijst. Wie hem heeft, kan kijken en aanvinken wat gekocht is, maar je lijst niet aanpassen.", shareOld: "Je lijst staat nog niet online. Deze link werkt wel, maar past zich niet aan als je iets verandert.", stOk: "Online bewaard", stBusy: "Bewaren…", stLater: "Bewaard op dit toestel. Gaat online zodra het kan.", stOff: "Alleen op dit toestel bewaard", devices: "Andere toestellen", devT: "Gebruik je lijst op al je toestellen", devScan: "Scan dit met je gsm, of typ de code op je andere toestel.", devCode: "Jouw code", copyCode: "Kopieer code", codeCopied: "Code gekopieerd", devWarn: "Bewaar deze code goed. Wie ze heeft, kan je lijst aanpassen. Raak je je toestel kwijt, dan haal je je lijst hiermee terug.", haveT: "Heb je al een code?", have: "Ik heb al een lijst", codePh: "Bv. 7K2QF-…", link: "Open lijst", badCode: "Die code klopt niet. Een code heeft 20 tekens.", noCode: "Er bestaat geen lijst met deze code.", linkedMsg: "Je lijst staat nu ook op dit toestel", askT: "Deze lijst op dit toestel gebruiken?", ask: "Je kan ze dan hier bekijken en aanpassen. Kaarten die al op dit toestel stonden, komen erbij.", yes: "Ja, gebruik deze lijst", cancel: "Niet nu", del_: "Online kopie wissen", delSure: "Zeker wissen? Gedeelde links werken dan niet meer.", deleted: "Online kopie gewist", again: "Weer online bewaren", wait: "Even laden…", boughtAll: "Iedereen met de link ziet dit vinkje.", gone: "Deze wishlist bestaat niet meer. Vraag om een nieuwe link.", failTick: "Aanvinken is niet gelukt. Probeer opnieuw.", surprise: "Dit is je eigen lijst. Wat al gekocht is, blijft een verrassing.", spoil: "Toch tonen", moved: "Je lijst is mee verhuisd naar dit nieuwe adres",
  },
  en: {
    heroT: "Put your dream cards on one list", heroP: "Find a Pokémon card, add it to your wishlist and send one link to whoever is buying. They see the right card and what it is worth.", go: "Search", ideasT: "No idea yet?", ideasP: "Tap a card to look closer, or put it straight on your list.", tabs: ["Small gifts", "Fan favourites", "Dream cards"], quick: "Add to list", stepsT: "How it works", steps: [["Pick your cards", "Search by name, number or set. One Pokémon often has dozens of cards, so choose exactly the right one."], ["Share one link", "Send it to your parents, friends or partner. They need no account and no app."], ["Get the right card", "The buyer sees the photo, the number and what three price sites say."]], range: "Expect to pay", to: "to", differ: "The sites differ a lot. Compare the condition of the card carefully.", findT: "Find a card", progress: "bought", where: "The number is here", made: "Made by", browse: "Or browse a set",
    mine: 'My wishlist', add: 'Find cards', share: 'Share wishlist', yourName: 'Your name', namePh: 'E.g. Lotte',
    nameHint: 'Shown above your list when you share it.',
    emptyT: 'Which card do you want most?', empty: 'Search for a Pokémon and tap a card to put it on your wishlist. Then share the list with one link.',
    searchPh: 'Name, number or set', searchHint: 'For example “pikachu”, “charizard 199/165” or “eevee evolving skies”.', allSets: 'All sets',
    searching: 'Searching…', none: 'No card found. Check the spelling, or search for just the Pokémon’s name.',
    offline: 'The card database can’t be reached. Check your connection and try again.', retry: 'Try again',
    more: 'Show more cards', found: (n) => n === 1 ? '1 card' : `${n} cards`,
    addCard: 'Add to wishlist', remove: 'Remove from wishlist', added: 'Added to your wishlist', removed: 'Removed from your wishlist', undo: 'Put back', onList: 'On your list',
    total: (n) => `${n === 1 ? '1 card' : n + ' cards'}, together about`, totalSub: 'using Cardmarket, or TCGplayer where that is missing', partly: (n) => `${n} without a price not counted`,
    sharedT: (n) => n ? `${n}’s wishlist` : 'Pokémon card wishlist',
    sharedIntro: 'Under each photo are prices from three sites. If a seller asks much more than all three, keep looking.',
    howT: 'First time buying a card like this?', how: [
      'Compare the photo with the card you want to buy. One Pokémon often has dozens of different cards.',
      'Check the number at the bottom of the card. It must match the number here.',
      'Mind the version, such as “reverse holo”. Another version has another price.',
      'Prices are for single cards in good condition, without shipping.'],
    copyList: 'Add these cards to my own list', copied: 'Added to your own wishlist', own: 'Go to my own wishlist', bought: 'Bought', boughtHint: 'Only you see this tick, on this device.',
    badLink: 'This link is incomplete. Ask for the wishlist to be shared again.',
    noPrice: 'No price', look: 'See price', from: 'from', avg30: '30-day average', noted: 'noted on', openAt: (s) => `Open on ${s}`,
    pcAsk: 'Price you see on PriceCharting', pcHint: 'PriceCharting doesn’t let apps show its prices automatically. Open the site, copy the “Ungraded” price, and it appears in your shared list too.', mixed: 'Mixed price: Cardmarket puts several versions of this card together.',
    version: 'Version', number: 'Number', set: 'Set', note: 'Note for the buyer', notePh: 'E.g. English, near mint', save: 'Save', close: 'Close', saved: 'Saved',
    shareT: 'Share your wishlist',  copyLink: 'Copy link', linkCopied: 'Link copied', shareVia: 'Share via…', preview: 'View as the buyer',
    photoless: 'No photo yet', updated: 'price from', foot: 'Cards and prices via TCGdex. Dollar to euro conversion is approximate. Lists are saved online under a random code, without an account. Chaselist is by Mister Pickle Studios and is not affiliated with Pokémon, Nintendo or the price sites.',
    v: { normal: 'Normal', holo: 'Holo', reverse: 'Reverse holo', '1st-edition': '1st edition', shadowless: 'Shadowless', jumbo: 'Jumbo' },
    shareInfo: "This link always shows your newest list. Anyone who has it can look and tick what is bought, but not change your list.", shareOld: "Your list isn’t online yet. This link works, but won’t follow later changes.", stOk: "Saved online", stBusy: "Saving…", stLater: "Saved on this device. Goes online as soon as it can.", stOff: "Saved on this device only", devices: "Other devices", devT: "Use your list on all your devices", devScan: "Scan this with your phone, or type the code on your other device.", devCode: "Your code", copyCode: "Copy code", codeCopied: "Code copied", devWarn: "Keep this code safe. Anyone who has it can change your list. If you lose your device, it brings your list back.", haveT: "Already have a code?", have: "I already have a list", codePh: "E.g. 7K2QF-…", link: "Open list", badCode: "That code isn’t right. A code has 20 characters.", noCode: "There is no list with this code.", linkedMsg: "Your list is now on this device too", askT: "Use this list on this device?", ask: "You can then view and change it here. Cards already on this device are added to it.", yes: "Yes, use this list", cancel: "Not now", del_: "Delete the online copy", delSure: "Delete it for good? Shared links will stop working.", deleted: "Online copy deleted", again: "Save online again", wait: "Loading…", boughtAll: "Everyone with the link sees this tick.", gone: "This wishlist no longer exists. Ask for a new link.", failTick: "That tick didn’t go through. Try again.", surprise: "This is your own list. What has been bought stays a surprise.", spoil: "Show anyway", moved: "Your list moved along to this new address",
  },
};

// Cards shown on the front page: [small gifts, fan favourites, dream cards]. The fan at the top uses FAN.
globalThis.FAN = ['sv08-238', 'base1-4', 'swsh7-215', 'sv03.5-199', 'swsh8-271'];
globalThis.IDEAS = [
  ['sv03.5-151', 'sv08-057', 'sv03.5-205', 'swsh7-203', 'sv03.5-143'],
  ['sv03.5-173', 'sv03.5-166', 'sv03.5-168', 'sv03.5-170', 'swsh12.5-160', 'base1-58'],
  ['swsh7-215', 'sv03.5-199', 'base1-4', 'swsh8-271', 'me02-125', 'swsh11-186'],
];
