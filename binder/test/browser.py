"""Plays Binderful on a PC and a phone at the same time, against the real server. Usage: python3 test/browser.py [folder for pictures]"""
import pathlib, re, signal, subprocess, sys
from playwright.sync_api import sync_playwright, expect
out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/binder'); out.mkdir(exist_ok=True)
server = subprocess.Popen(['node', 'test/run.mjs', 'stay', '8793'], cwd=pathlib.Path(__file__).parent.parent / 'server', stdout=subprocess.PIPE, text=True)
assert 'ready' in server.stdout.readline(); URL = 'http://localhost:8793/'
LOGO = {'sv03.5': '151', 'sv08': 'SURGING SPARKS'}
def img(route):
    u = route.request.url; n = int(re.search(r'/(\d+)/', u[-14:] if 'logo' not in u else '/1/').group(1)) if 'logo' not in u else 0; hue = n * 47 % 360
    if 'logo' in u: s = f'<svg xmlns="http://www.w3.org/2000/svg" width="240" height="90" viewBox="0 0 240 90"><text x="120" y="62" font-size="{54 if "03.5" in u else 30}" font-family="Arial" font-weight="900" text-anchor="middle" fill="#fff">{LOGO[u.split("/")[-2]]}</text></svg>'
    else: s = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 245 337"><rect width="245" height="337" rx="11" fill="#e8d15a"/><rect x="9" y="9" width="227" height="319" rx="5" fill="hsl({hue} 55% 60%)"/><rect x="20" y="42" width="205" height="128" fill="hsl({(hue+40)%360} 70% 82%)"/><circle cx="{80 + n * 13 % 90}" cy="{100 + n % 3 * 8}" r="{30 + n % 5 * 5}" fill="hsl({(hue+180)%360} 55% 50%)"/><rect x="20" y="190" width="190" height="9" fill="#0005"/><rect x="20" y="210" width="150" height="9" fill="#0005"/><rect x="20" y="230" width="170" height="9" fill="#0005"/></svg>'
    route.fulfill(content_type='image/svg+xml', headers={'access-control-allow-origin': '*'}, body=s)
def other(route):
    # Scrydex answers with the back of a card when it has no picture: here for every Japanese card except those of Wild Blaze
    u = route.request.url; w, t = 244 if '_ja-' in u and 'xy2_ja' not in u else 245, 342
    if '/565242_' in u: w = 169
    if '/565243_' in u: w, t = 245, 245
    route.fulfill(content_type='image/svg+xml', headers={'access-control-allow-origin': '*'}, body=f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{t}" viewBox="0 0 {w} {t}"><rect width="{w}" height="{t}" rx="11" fill="#8fb7d8"/><rect x="18" y="{t * .15}" width="{w - 36}" height="{t * .4}" fill="#fff8"/></svg>')
def watch(ctx, name, errs):
    ctx.route('https://assets.tcgdex.net/**', img); ctx.route(re.compile('https://(images.pokemontcg.io|images.scrydex.com|tcgplayer-cdn.tcgplayer.com)/'), other); ctx.route('https://api.frankfurter.dev/**', lambda r: r.fulfill(json={'rates': {'USD': 1.1}}, headers={'access-control-allow-origin': '*'}))
    def api(r):
        q = r.request.url
        if '/cards/' in q: i = q.split('/')[-1]; r.fulfill(json=dict(id=i, name='Venusaur', localId=i[-3:], image=f'https://assets.tcgdex.net/en/sv/sv08/{i[-3:]}', variants=dict(normal=True, reverse=True), pricing=dict(cardmarket=dict(idProduct=5, trend=2.5, **{'trend-holo': 4}))), headers={'access-control-allow-origin': '*'})
        else: r.fulfill(json=[dict(id=f'sv08-{n:03}', name='Venusaur', localId=f'{n:03}', image=f'https://assets.tcgdex.net/en/sv/sv08/{n:03}') for n in (2, 12, 22)] + [dict(id='A1-004', name='Venusaur', localId='004')], headers={'access-control-allow-origin': '*'})
    ctx.route('https://api.tcgdex.net/**', api); ctx.route(re.compile(r'/cards(-ja)?\.bin$'), lambda r: r.fulfill(body=(out / 'cards.bin').read_bytes(), content_type='application/octet-stream'))
    p = ctx.new_page(); p.on('pageerror', lambda e: errs.append(f'{name}: {e}')); p.on('console', lambda m: errs.append(f'{name}: {m.text}') if m.type == 'error' and '404' not in m.text else None); return p
errs = []
def camera(b):
    """Draws the made-up cards, learns them like scan/build.mjs does, and films number 007 on a table"""
    import io, json
    from PIL import Image, ImageFilter
    p = b.new_page(viewport=dict(width=245, height=337)); raw = []
    for n in range(1, 95):
        class R: request = type('Q', (), dict(url=f'https://assets.tcgdex.net/en/sv/sv03.5/{n:03}/low.webp')); fulfill = lambda self=None, **k: raw.append(k['body'])
        R.fulfill = staticmethod(lambda **k: raw.append(k['body'])); img(R); p.set_content('<body style="margin:0">' + raw.pop().replace('<svg ', '<svg width="245" height="337" ')); raw_png = p.screenshot(); im = Image.open(io.BytesIO(raw_png)).convert('RGBA'); (out / f'c{n:03}.rgba').write_bytes(im.tobytes())
        if n == 7: seven = im
    p.close(); js = pathlib.Path(__file__).parent
    subprocess.run(['node', '-e', f"""const fs=require('fs'),S=require('{js}/../site/see.js'),L=require('{js}/../scan/learn.js');const c=[...Array(94)].map((_,i)=>({{width:245,height:337,data:new Uint8ClampedArray(fs.readFileSync('{out}/c'+String(i+1).padStart(3,'0')+'.rgba'))}}));const p=L.learn(c),q=new Float32Array(94*64);c.forEach((x,i)=>q.set(L.printOf(x,p),i*64));fs.writeFileSync('{out}/cards.bin',S.pack(c.map((_,i)=>'sv03.5-'+String(i+1).padStart(3,'0')),p,q,{{limit:8}}))"""], check=True)
    table = Image.new('RGB', (1280, 720), (92, 70, 52)); s = seven.convert('RGB').resize((390, 536)).rotate(-2, expand=True, fillcolor=(92, 70, 52)); table.paste(s, (640 - s.width // 2 + 8, 338 - s.height // 2)); table = table.filter(ImageFilter.GaussianBlur(1.2)); table.save(out / 'table.jpg', quality=80)
    (out / 'cam.mjpeg').write_bytes((out / 'table.jpg').read_bytes() * 30)
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(); camera(b); b.close(); b = pw.chromium.launch(args=['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', f'--use-file-for-fake-video-capture={out}/cam.mjpeg'])
        cp = b.new_context(viewport=dict(width=1440, height=900), locale='en-GB', service_workers='block'); cm = b.new_context(viewport=dict(width=390, height=844), device_scale_factor=2, has_touch=True, is_mobile=True, locale='nl-BE', service_workers='block')
        pc, ph = watch(cp, 'pc', errs), watch(cm, 'phone', errs); shot = lambda p, n: (p.wait_for_timeout(700), p.screenshot(path=str(out / f'{n}.png')))
        def fits(p, n): assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'), n + ' is too wide'
        def until(p, js, ms):
            for _ in range(ms // 100):
                if p.evaluate(js): return
                p.wait_for_timeout(100)
            raise AssertionError('never: ' + js)
        pc.goto(URL); ph.add_init_script("localStorage['binderful.lang'] ??= '\"nl\"'"); expect(pc.get_by_text('Your cards deserve a binder')).to_be_visible(); shot(pc, 'pc-empty'); ph.goto(URL); shot(ph, 'phone-empty'); fits(ph, 'empty')
        pc.get_by_role('link', name='Pick a set').click(); expect(pc.locator('.settile')).to_have_count(2); shot(pc, 'pc-sets'); pc.get_by_placeholder('Find a set').fill('151'); pc.locator('.settile').click()
        expect(pc.locator('.pocket.out')).to_have_count(9); fits(pc, 'binder')
        # ticking, undo and quantity
        pc.locator('.pocket').first.click(); expect(pc.locator('.pocket.in')).to_have_count(1); pc.get_by_role('button', name='Undo').click(); expect(pc.locator('.pocket.in')).to_have_count(0)
        pc.get_by_role('button', name='Fill by number').click(); pc.get_by_placeholder('1-9, 12').fill('1-7, 9, 9r, 12, 14-30r, 3m, 10h, 85, 91, 777'); pc.get_by_role('button', name='Put them in').click()
        expect(pc.locator('#toast')).to_contain_text('Not found: 777'); expect(pc.get_by_role('tab').nth(0)).to_contain_text('29/95'); shot(pc, 'pc-set')
        pc.get_by_role('tab', name=re.compile('^Master')).click(); expect(pc.get_by_role('tab').nth(1)).to_have_attribute('aria-selected', 'true'); shot(pc, 'pc-master')
        for _ in range(2): pc.keyboard.press('ArrowRight'); pc.wait_for_timeout(250); pc.screenshot(path=str(out / 'pc-turn.png')); pc.wait_for_timeout(700)
        expect(pc.locator('.pager .where')).to_contain_text('Page 5'); shot(pc, 'pc-master2'); pc.get_by_role('tab', name=re.compile('Grand')).click(); total = pc.get_by_role('tab').nth(2).inner_text(); assert '/209' in total, total
        pc.get_by_role('button', name='List', exact=True).click(); pc.get_by_role('button', name='Missing', exact=True).click(); shot(pc, 'pc-missing'); n = pc.locator('.cell').count(); pc.locator('.cell .pocket').first.click(); expect(pc.locator('.cell')).to_have_count(n - 1)
        pc.get_by_role('button', name='Have', exact=True).click(); pc.locator('.cell .pocket').nth(2).click(); expect(pc.locator('dialog .ver')).to_have_count(3); pc.locator('.ver').nth(0).get_by_role('button', name='One more').click(); expect(pc.locator('.ver output').first).to_have_text('2'); shot(pc, 'pc-card'); pc.keyboard.press('Escape')
        pc.get_by_role('button', name='Binder', exact=True).click()
        # a page that is still turning may not freeze the binder; dragging is not a tap
        nxt = pc.locator('.pager button').last; pc.get_by_role('tab').nth(1).click(); at = lambda: pc.locator('.pager .where').inner_text()
        nxt.click(); pc.wait_for_timeout(150); pc.get_by_role('button', name='List', exact=True).click(); pc.wait_for_timeout(1000); pc.get_by_role('button', name='Binder', exact=True).click(); was = at(); nxt.click(); pc.wait_for_timeout(1100); assert at() != was, 'frozen after the list'
        nxt.click(); pc.wait_for_timeout(150); pc.set_viewport_size(dict(width=700, height=900)); pc.wait_for_timeout(1000); was = at(); pc.locator('.pager button').last.click(); pc.wait_for_timeout(1100); assert at() != was, 'frozen after resizing'; pc.set_viewport_size(dict(width=1440, height=900)); pc.wait_for_timeout(300)
        have = pc.evaluate("Store.all('c:').length"); q = pc.locator('.pocket.out').first.bounding_box(); y = q['y'] + 60; pc.mouse.move(q['x'] + 8, y); pc.mouse.down(); pc.mouse.move(q['x'] + q['width'] - 8, y, steps=5); pc.mouse.up(); pc.wait_for_timeout(1000); assert pc.evaluate("Store.all('c:').length") == have, 'dragging ticked a card'
        pc.locator('.pocket.out').first.click(button='right'); expect(pc.locator('dialog[open]')).to_have_count(1); pc.wait_for_timeout(700); expect(pc.locator('dialog[open]')).to_have_count(1); pc.keyboard.press('Escape'); expect(pc.locator('dialog')).to_have_count(0)
        # photos that were seen before are there at once after turning a page
        pc.get_by_role('tab').first.click(); pc.wait_for_timeout(600); pc.get_by_role('tab').nth(1).click(); assert pc.evaluate("[...document.querySelectorAll('.page .face img')].length > 5"); pc.get_by_role('tab').first.click(); assert pc.evaluate("new Promise((r) => requestAnimationFrame(() => r([...document.querySelectorAll('.page .face img')].every((i) => i.classList.contains('ok')))))"), 'photos blink'
        # quick add: - and + on every card, in the binder, in search and among your own cards
        tick = lambda q, n='Quick add': q.get_by_role('checkbox', name=n); before = pc.evaluate("Store.all('c:').map(([k, v]) => [k, v])"); tick(pc).check(); expect(pc.locator('.page .pk').first).to_be_visible(); assert pc.locator('.page .pocket:not(.none)').count() == pc.locator('.page .pk').count()
        gone = pc.locator('.pk:has(.pocket.out)').first.get_attribute('data-id'); pk = pc.locator(f'.pk[data-id="{gone}"]'); num = pk.locator('output')
        for i in range(3): pk.locator('[data-f=more]').click(); expect(num).to_have_text(str(i + 1))
        expect(pk.locator('.pocket.in')).to_have_count(1); assert pc.evaluate("document.activeElement.dataset.f") == 'more', 'focus is lost'; shot(pc, 'pc-fast')
        pc.evaluate("window.keptImg = document.querySelector('.pk .pocket.in img')"); pk.locator('[data-f=less]').click(); expect(num).to_have_text('2'); assert pc.evaluate("window.keptImg.isConnected"), 'the picture was drawn again'
        pc.get_by_role('button', name='List', exact=True).click(); pc.get_by_role('button', name='Missing', exact=True).click(); cells = pc.locator('.cell').count(); pc.locator('.cell [data-f=more]').first.click(); expect(pc.locator('.cell').first.locator('output')).to_have_text('1'); assert pc.locator('.cell').count() == cells; shot(pc, 'pc-fast-list'); pc.locator('.cell [data-f=less]').first.click()
        for _ in range(2): pc.evaluate("(id) => document.querySelector('.seg button').click()", gone); pc.wait_for_timeout(200)
        for _ in range(2): pk.locator('[data-f=less]').click()
        expect(num).to_have_text('0'); expect(pk.locator('[data-f=less]')).to_be_disabled(); assert sorted(pc.evaluate("Store.all('c:').map(([k, v]) => [k, v])")) == sorted(before), 'quick add did not come back to where it was'
        here = pc.url; pc.goto(URL + '#/find'); pc.get_by_placeholder('Name, for').fill('charizard'); c = pc.locator('div.cell').first; expect(c.locator('output')).to_have_text('0'); c.locator('[data-f=more]').click(); expect(c.locator('output')).to_have_text('1'); c.locator('[data-f=more]').click(); expect(c.locator('output')).to_have_text('2'); shot(pc, 'pc-fast-find')
        pc.goto(URL + '#/vault'); v = pc.locator('div.vcard').first; expect(v.locator('output')).to_have_text('2'); name = v.get_attribute('data-k'); v = pc.locator(f'[data-k="{name}"]'); [v.locator('[data-f=less]').click() for _ in range(2)]; expect(v.locator('output')).to_have_text('0'); expect(pc.locator('.vcard').first).to_have_attribute('data-k', name); shot(pc, 'pc-fast-vault')
        assert sorted(pc.evaluate("Store.all('c:').map(([k, v]) => [k, v])")) == sorted(before); tick(pc).uncheck(); expect(pc.locator('.fastbar')).to_have_count(0); pc.goto(here); expect(pc.locator('.pocket').first).to_be_visible(); expect(pc.locator('.fastbar')).to_have_count(0)
        # what goes to Chaselist can be read there
        pc.locator('.more summary').click(); cp.route('https://chaselist.**', lambda r: r.fulfill(body='ok'))
        with cp.expect_page() as pop: pc.get_by_role('button', name='Send missing to Chaselist').click()
        pop.value.wait_for_url('**#m=*'); link = pop.value.url.split('#m=')[1]; pop.value.close(); got = subprocess.run(['node', '-e', f"require('{pathlib.Path(__file__).parent}/../../site/lib.js').decodeList('{link}').then((l)=>console.log(l.items.length, l.items[0].id, l.items.some((i)=>i.version==='reverse')))"], capture_output=True, text=True).stdout; assert re.match(r'\d+ sv03.5-\d+ true', got) and int(got.split()[0]) > 50, got
        # names with a number in them, and numbers with zeros
        asked = []; pc.on('request', lambda r: '/v2/en/cards?' in r.url and asked.append(r.url.split('?')[1])); pc.goto(URL + '#/find')
        for w, want in (('Porygon2', 'name=Porygon2'), ('mew 151', 'name=mew&localId=151'), ('pikachu 025/165', 'name=pikachu&localId=25'), ('#007', 'localId=7'), ('TG12', 'localId=TG12'), ('mr. mime', 'name=mr.%20mime')): pc.get_by_placeholder('Name, for').fill(w); pc.wait_for_timeout(600); assert asked[-1] == want, (w, asked[-1])
        brief = lambda i, n: dict(id=i, name=n, localId=i.split('-')[1]); cp.route('https://api.tcgdex.net/v2/en/cards?**', lambda r: r.fulfill(json=[brief('sv08-151', 'Mewtwo ex'), brief('sv03.5-151', 'Mew ex'), brief('sv08-1510', 'Mew')], headers={'access-control-allow-origin': '*'}))
        pc.get_by_placeholder('Name, for').fill('mew  151'); expect(pc.locator('.cell > b')).to_have_text(['Mew ex', 'Mewtwo ex']); cp.unroute('https://api.tcgdex.net/v2/en/cards?**')
        # Japanese: own sets, own versions, and on to the wishlist
        cp.route('https://api.tcgdex.net/v2/ja/cards?**', lambda r: r.fulfill(json=[dict(id='SV2a-005', name='リザードンex', localId='005'), dict(id='S8b-005', name='リザードンV', localId='005'), dict(id='CS1a-005', name='リザードンex', localId='005')], headers={'access-control-allow-origin': '*'}))
        pc.goto(URL + '#/sets'); pc.get_by_role('button', name='Japanese', exact=True).click(); expect(pc.locator('.settile')).to_have_count(17); expect(pc.locator('.settile .sealed .pack')).to_have_count(2); expect(pc.locator('.settile .sealed .box')).to_have_count(2); pc.wait_for_timeout(300)
        look = pc.locator('.settile .sealed').first.evaluate("(e) => { const [p, b] = [...e.children].map((i) => ({ r: i.getBoundingClientRect(), fit: getComputedStyle(i).objectFit })); return [p.r.right <= b.r.left, p.fit, b.fit]; }"); assert look == [True, 'contain', 'contain'], look
        shot(pc, 'ja-sets'); pc.get_by_placeholder('Find a set').fill('climax'); expect(pc.locator('.settile')).to_have_count(1); pc.get_by_placeholder('Find a set').fill('151'); pc.locator('.settile').click()
        pc.get_by_role('tab').nth(1).click(); expect(pc.get_by_role('tab').nth(1)).to_contain_text('/195'); expect(pc.locator('.pocket').first).to_have_attribute('aria-label', re.compile('001 Ivysaur')); pc.locator('.pocket.out').nth(2).click(); expect(pc.locator('.pocket.in')).to_have_count(1); shot(pc, 'ja-binder')
        pc.locator('.pocket.in').first.click(); expect(pc.locator('dialog .jname')).to_have_text('フシギソウ'); expect(pc.locator('dialog .where')).to_contain_text('Pokémon Card 151 (Japanese)'); pc.keyboard.press('Escape')
        pc.locator('.more summary').click()
        with cp.expect_page() as pop: pc.get_by_role('button', name='Send missing to Chaselist').click()
        pop.value.wait_for_url('**#m=*'); link = pop.value.url.split('#m=')[1]; pop.value.close(); got = subprocess.run(['node', '-e', f"require('{pathlib.Path(__file__).parent}/../../site/lib.js').decodeList('{link}').then((l)=>console.log(l.items[0].id, l.items.some((i)=>i.version==='reverse.foil-masterball')))"], capture_output=True, text=True).stdout; assert got.strip() == 'ja.SV2a-001 true', got
        pc.goto(URL + '#/set/ja.S8b'); expect(pc.locator('.pocket img').first).to_have_attribute('src', re.compile('^https://images.pokemontcg.io/')); shot(pc, 'ja-print'); pc.locator('.pocket.out').first.click(); pc.locator('.pocket.in').first.click(); expect(pc.locator('.print')).to_contain_text('English print'); shot(pc, 'ja-print-card'); pc.keyboard.press('Escape'); pc.get_by_role('button', name='Undo').click()
        pc.goto(URL + '#/set/ja.XY1a'); expect(pc.locator('.page .pocket.bare')).to_have_count(9); expect(pc.locator('.hint')).to_contain_text('not known yet'); shot(pc, 'ja-nophoto')
        pc.goto(URL + '#/find'); pc.get_by_placeholder('Name, for').fill('charizard'); expect(pc.locator('.cell > b')).to_have_text(['Charizard ex', 'Charizard V']); pc.get_by_placeholder('Name, for').fill('charizard ex'); expect(pc.locator('.cell > b')).to_have_text(['Charizard ex']); shot(pc, 'ja-find')
        pc.goto(URL + '#/'); expect(pc.locator('.cover .jp')).to_have_count(1); shot(pc, 'ja-shelf'); pc.goto(URL + '#/sets'); pc.get_by_role('button', name='English', exact=True).click(); expect(pc.locator('.settile')).to_have_count(2)
        # the vault: everything, stacked or one by one
        own = pc.evaluate("Store.all('c:').reduce((n, x) => n + x[1], 0)"); kinds = pc.evaluate("Store.all('c:').length"); pc.get_by_role('link', name='Vault').click(); expect(pc.locator('.vcard')).to_have_count(kinds); expect(pc.locator('.facts')).to_contain_text(f'{own} cards'); shot(pc, 'vault'); expect(pc.locator('.vcard.stack')).to_have_count(1)
        pc.get_by_role('button', name='Every copy').click(); expect(pc.locator('.vcard')).to_have_count(own); pc.get_by_role('button', name='Stacked').click(); pc.get_by_role('button', name='Doubles').click(); expect(pc.locator('.vcard')).to_have_count(1); expect(pc.locator('.vcard .times')).to_have_text('×2'); pc.get_by_role('button', name='Doubles').click()
        pc.get_by_label('Sort by').select_option('worth'); expect(pc.locator('.vcard .val').first).to_contain_text('136.50'); pc.get_by_placeholder('Find in your cards').fill('charizard'); pc.wait_for_timeout(400); assert 0 < pc.locator('.vcard').count() < kinds; pc.get_by_placeholder('Find in your cards').fill(''); pc.wait_for_timeout(300)
        pc.locator('.vcard').first.click(); pc.locator('.ver.got').get_by_role('button', name='One more').click(); pc.keyboard.press('Escape'); expect(pc.locator('.vcard.stack')).to_have_count(2); pc.locator('.vcard').first.click(); pc.locator('.ver.got').get_by_role('button', name='One less').click(); pc.keyboard.press('Escape'); expect(pc.locator('.vcard.stack')).to_have_count(1)
        # link the phone, both live
        pc.goto(URL + '#/you'); pc.get_by_role('button', name='Show a code').click(); code = pc.locator('.code').inner_text(); shot(pc, 'pc-code')
        ph.goto(URL + '#join=' + code.replace(' ', '')); ph.get_by_role('button', name='Koppel', exact=True).click(); expect(ph.locator('#toast')).to_contain_text('Gekoppeld'); expect(pc.locator('dialog')).to_have_count(0); shot(ph, 'phone-you'); fits(ph, 'you'); shot(pc, 'pc-you')
        ph.get_by_role('link', name='Kast').click(); expect(ph.locator('.sum')).to_contain_text('€'); shot(ph, 'phone-shelf'); fits(ph, 'shelf'); ph.locator('.binder[href="#/set/sv03.5"]').click(); expect(ph.locator('.pocket.in').first).to_be_visible(); shot(ph, 'phone-binder'); fits(ph, 'binder')
        pc.goto(URL + '#/set/sv03.5'); pc.get_by_role('tab').first.click(); expect(pc.locator('.page .pocket')).to_have_count(9)
        ph.goto(URL + '#/vault'); expect(ph.locator('.vcard').first).to_be_visible(); shot(ph, 'phone-vault'); fits(ph, 'vault')
        ph.goto(URL + '#/set/sv03.5'); ph.get_by_role('checkbox', name='Snel toevoegen').check(); ph.locator('.pk [data-f=more]').first.tap(); shot(ph, 'phone-fast'); fits(ph, 'fast'); ph.locator('.pk [data-f=less]').first.tap(); ph.get_by_role('checkbox', name='Snel toevoegen').uncheck(); ph.goto(URL + '#/find'); ph.get_by_placeholder('Naam').fill('venusaur'); expect(ph.locator('.cell')).to_have_count(3); shot(ph, 'phone-find'); fits(ph, 'find')
        ph.evaluate("Store.set({'c:sv03.5-092|holo': 1})"); expect(pc.locator('[data-id="sv03.5-092"].in')).to_be_visible(timeout=4000); expect(pc.locator('#toast')).to_contain_text('other device'); shot(pc, 'pc-live')
        cm.set_offline(True); ph.evaluate("Store.set({'c:sv03.5-093|holo': 1})"); ph.wait_for_timeout(500); cm.set_offline(False); expect(pc.locator('[data-id="sv03.5-093"].in')).to_be_visible(timeout=15000)
        ph.goto(URL + '#/set/sv03.5'); ph.wait_for_timeout(800); ph.locator('.pager button').last.click(); ph.wait_for_timeout(800); expect(ph.locator('.pager')).to_contain_text('van 11'); ph.locator('.pocket').nth(1).click(); shot(ph, 'phone-page')
        ph.locator('.pocket.in').first.click(); expect(ph.locator('dialog.card')).to_be_visible(); shot(ph, 'phone-card'); ph.keyboard.press('Escape')
        ph.goto(URL + '#/scan'); shot(ph, 'phone-scan'); fits(ph, 'scan'); before = ph.evaluate("Store.get('c:sv03.5-007|reverse') || 0")
        if ph.get_by_role('button', name='Zet de camera aan').is_visible(): ph.get_by_role('button', name='Zet de camera aan').click()
        expect(ph.locator('.hitcard h2')).to_have_text('Wartortle', timeout=20000); shot(ph, 'phone-hit'); fits(ph, 'hit'); ph.locator('.chips button', has_text='Reverse holo').first.click(); ph.get_by_role('button', name='Steek erin').click(); pc.wait_for_timeout(700); assert pc.evaluate("Store.get('c:sv03.5-007|reverse')") == before + 1, 'the PC did not get the scanned card'
        ph.locator('input[type=file]').set_input_files(str(out / 'table.jpg')); expect(ph.locator('.hitcard h2')).to_have_text('Wartortle', timeout=20000); shot(ph, 'phone-scanned')
        # a network that stops live lines: the same cards, by plain requests
        cs = b.new_context(viewport=dict(width=1024, height=768), locale='en-GB', service_workers='block'); cs.add_init_script("window.WebSocket = class { constructor() { this.readyState = 0; setTimeout(() => { this.readyState = 3; this.onclose?.({ code: 1006 }); }, 20); } send() {} close() {} }"); sc = watch(cs, 'school', errs)
        code = pc.evaluate("Store.link().then((r) => r.code)"); sc.goto(URL + '#join=' + code); sc.get_by_role('button', name='Link', exact=True).click(); mine = pc.evaluate("Store.all('c:').length"); until(sc, f"Store.all('c:').length === {mine}", 15000)
        pc.evaluate("Store.set({'c:sv08-020|normal': 1})"); pc.wait_for_timeout(500); sc.evaluate("Store.set({'c:sv08-021|normal': 1})"); until(pc, "Store.get('c:sv08-021|normal') === 1", 5000)
        sc.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); until(sc, "Store.get('c:sv08-020|normal') === 1", 5000); assert sc.evaluate("Store.waiting") == 0; sc.goto(URL + '#/you'); shot(sc, 'school'); pc.evaluate("Store.set({'c:sv08-020|normal': null, 'c:sv08-021|normal': null})"); cs.close()
        # complete a set
        pc.get_by_role('button', name='Fill by number').click(); pc.get_by_placeholder('1-9, 12').fill('1-95'); pc.get_by_role('button', name='Put them in').click(); expect(pc.locator('.won')).to_contain_text('Complete'); pc.wait_for_timeout(500); pc.screenshot(path=str(out / 'pc-complete.png'))
        pc.goto(URL + '#/'); shot(pc, 'pc-shelf'); fits(pc, 'shelf')
        # vaults: apart, but never one copy in two places
        total = lambda p: p.evaluate("Store.all('c:').reduce((n, x) => n + x[1], 0)"); had = total(pc); vault = lambda p, n: p.locator('.vtabs button', has_text=re.compile(f'^{n}$'))
        pc.goto(URL + '#/vault'); pc.locator('.plusv').click(); pc.get_by_placeholder('For example Work').fill('Work'); pc.get_by_label('Cardstand may sell these cards').check(); shot(pc, 'vault-new'); pc.get_by_role('button', name='Make the vault').click(); expect(pc.locator('.vtabs button')).to_have_text(['All cards', 'My cards', 'Work'])
        vault(pc, 'Work').click(); expect(pc.get_by_text('Work is empty')).to_be_visible(); shot(pc, 'vault-empty'); pc.get_by_role('button', name='Move cards here').click(); expect(pc.locator('.pickable').first).to_be_visible(); expect(pc.get_by_label('Move to')).to_have_value(pc.evaluate("Store.all('v:')[0][0]"))
        for i in (0, 1, 2): pc.locator('.pickable .facebtn').nth(i).click()
        expect(pc.locator('.tray p')).to_have_text('3 selected'); shot(pc, 'vault-pick'); pc.locator('.tray').get_by_role('button', name='Move', exact=True).click(); expect(pc.locator('#toast')).to_contain_text('3 cards moved to Work'); assert total(pc) == had
        vault(pc, 'Work').click(); expect(pc.locator('.vcard')).to_have_count(3); shot(pc, 'vault-work'); expect(vault(ph, 'Work')).to_have_count(1, timeout=8000)
        # the same set in both, each with its own cards
        pc.goto(URL + '#/'); expect(pc.locator('.spot')).to_have_count(1); shot(pc, 'shelf-work'); pc.locator('.spot a').first.click(); expect(pc.get_by_role('tab').first).to_contain_text('3/95'); vault(pc, 'My cards').click(); expect(pc.get_by_role('tab').first).not_to_contain_text('95/95')
        # a second copy can go either way
        k = pc.evaluate("Store.all('p:')[0][0].slice(7)"); pc.evaluate(f"Store.set({{'c:{k}': 2}})"); pc.goto(URL + '#/vault'); vault(pc, 'All cards').click(); pc.locator(f'[data-k="{k}"]').click(); expect(pc.locator('.lies').first).to_contain_text('My cards 1Work 1'); shot(pc, 'vault-card'); pc.get_by_role('button', name='Spread').first.click(); shot(pc, 'vault-spread')
        sp = pc.locator('.spreadask'); expect(sp.locator('output')).to_have_text(['1', '1']); sp.get_by_role('button', name='One more: Work').click(); expect(sp.locator('output')).to_have_text(['0', '2']); expect(sp.get_by_role('button', name='One more: Work')).to_be_disabled(); sp.get_by_role('button', name='One less: Work').click(); expect(sp.locator('output')).to_have_text(['1', '1']); pc.keyboard.press('Escape'); pc.keyboard.press('Escape')
        pc.get_by_role('button', name='Sell cards').click(); expect(pc.locator('.sellfrom input')).to_have_count(2); expect(pc.locator('.sellfrom input').nth(0)).not_to_be_checked(); expect(pc.locator('.sellfrom input').nth(1)).to_be_checked(); shot(pc, 'vault-sell'); pc.keyboard.press('Escape')
        # a set off the shelf: asks first, only in this vault, and can come back
        had = total(pc); pc.goto(URL + '#/'); vault(pc, 'Work').click(); pc.get_by_role('button', name='Edit shelf').click(); shot(pc, 'shelf-edit'); pc.get_by_role('button', name=re.compile('^Delete set')).click(); expect(pc.locator('dialog')).to_contain_text('Your other vaults stay'); shot(pc, 'shelf-ask'); pc.get_by_role('button', name='Cancel').click(); assert total(pc) == had
        pc.get_by_role('button', name=re.compile('^Delete set')).click(); pc.get_by_role('button', name=re.compile('^Yes, delete')).click(); expect(pc.get_by_text('Work is empty')).to_be_visible(); assert total(pc) == had - 3; pc.get_by_role('button', name='Undo').click(); expect(pc.locator('.spot')).to_have_count(1); assert total(pc) == had
        ph.goto(URL + '#/vault'); shot(ph, 'phone-vaults'); fits(ph, 'vaults'); ph.get_by_role('button', name='Kaarten kiezen').tap(); ph.locator('.pickable .facebtn').first.tap(); shot(ph, 'phone-pick'); fits(ph, 'pick'); ph.goto(URL + '#/'); ph.get_by_role('button', name='Kast aanpassen').tap(); shot(ph, 'phone-edit'); fits(ph, 'edit')
        # a vault that goes away gives its cards back
        vault(pc, 'Work').click(); pc.get_by_role('button', name='Change this vault').click(); pc.get_by_role('button', name='Delete this vault').click(); pc.locator('dialog.ask').last.get_by_role('button', name='Delete this vault').click(); expect(pc.locator('.vtabs button')).to_have_count(0); assert total(pc) == had; pc.goto(URL + '#/')
        # signing out empties this device only, a reload keeps the rest
        ph.goto(URL + '#/you'); ph.get_by_role('button', name='Log hier uit').click(); ph.locator('dialog').get_by_role('button', name='Log hier uit').click(); ph.goto(URL + '#/'); expect(ph.get_by_text('Je kaarten verdienen een map')).to_be_visible(); pc.reload(); expect(pc.locator('.binder')).to_have_count(3)
        b.close()
    print('\n'.join(errs) or 'all good'); sys.exit(1 if errs else 0)
finally: server.send_signal(signal.SIGTERM); server.wait()
