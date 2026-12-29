"""Plays Rip Room on three devices against the real server: saving, taking over, and a crew. Usage: python3 test/browser.py <folder of the site> [folder for pictures]"""
import functools, http.server, json, pathlib, re, signal, subprocess, sys, threading
from playwright.sync_api import sync_playwright, expect
SITE = sys.argv[1]; out = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else '/tmp/riproom'); out.mkdir(exist_ok=True)
server = subprocess.Popen(['node', 'test/run.mjs', 'stay', '8805'], cwd=pathlib.Path(__file__).parent.parent / 'server', stdout=subprocess.PIPE, text=True); assert 'ready' in server.stdout.readline()
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
web = http.server.ThreadingHTTPServer(('127.0.0.1', 8779), functools.partial(Q, directory=SITE)); threading.Thread(target=web.serve_forever, daemon=True).start(); URL = 'http://localhost:8779/rip/'; errs = []
def photo(r):
    m = re.search(r'product/(\d+)_', r.request.url); p = pathlib.Path(f'/tmp/photos/img/{m[1]}.jpg') if m else None; hue = int(m[1]) % 360 if m else 90
    if p and p.exists(): return r.fulfill(path=p, headers={'access-control-allow-origin': '*'})
    r.fulfill(content_type='image/svg+xml', headers={'access-control-allow-origin': '*'}, body=f'<svg xmlns="http://www.w3.org/2000/svg" width="400" height="559"><rect width="400" height="559" rx="18" fill="hsl({hue} 60% 62%)"/><rect x="30" y="60" width="340" height="220" fill="#fff8"/></svg>')
def device(b, name, lang='en', **k):
    c = b.new_context(service_workers='block', permissions=['clipboard-read', 'clipboard-write'], **k); c.route(re.compile('tcgplayer-cdn|scrydex|tcgdex'), photo)
    c.route('https://clever-hour.misterpicklestudios.workers.dev/**', lambda r: r.fulfill(status=200, content_type='text/html', body=f'<script>location.href="{URL}#login=a"</script>'))
    c.add_init_script(f"globalThis.RIP_API = 'http://localhost:8805'; localStorage['pickle.lang'] ??= '{lang}'; if (location.hash.startsWith('#login')) {{ const c = JSON.parse(localStorage['pickle.rip.cloud'] || '{{}}'); if (c.verifier) localStorage['pickle.rip.cloud'] = JSON.stringify({{ ...c, verifier: 'v' }}); }}"); return page(c, name)
def page(c, name):
    p = c.new_page(); p.on('pageerror', lambda e: errs.append(f'{name}: {e}')); p.on('console', lambda m: errs.append(f'{name}: {m.text}') if m.type == 'error' and not re.search('4(04|09|22)|ERR_', m.text) else None); return p
def ready(p, at=''): p.goto(URL + at); p.wait_for_function('window.__rip && window.Crew', timeout=60000); p.wait_for_timeout(500)
RIP = """async (n) => { const { g, file } = __rip, s = g.sets.find((x) => x.name === 'Destined Rivals' && x.lang === 'en'); await file(s.id); g.s.open[s.key] = 1; g.addPacks(s, n); const r = []; for (let i = 0; i < n; i++) { const x = g.rip(); r.push(x); } g.s.cash = 500; __rip.upd(true); return g.s.st.packs; }"""
shot = lambda p, n: (p.wait_for_timeout(900), p.screenshot(path=str(out / f'{n}.png'))); packs = lambda p: p.evaluate('__rip.g.s.st.packs'); fits = lambda p, n: (_ for _ in ()).throw(AssertionError(n + ' too wide')) if p.evaluate('document.documentElement.scrollWidth > innerWidth || document.getElementById("panel").scrollWidth > document.getElementById("panel").clientWidth + 1') else None
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); ann, bob = device(b, 'ann', viewport=dict(width=1440, height=880)), device(b, 'bob', 'nl', viewport=dict(width=390, height=844), has_touch=True, is_mobile=True, device_scale_factor=2)
        # a game from before accounts goes online untouched
        ready(ann); ann.evaluate(RIP, 60); ann.evaluate('__rip.tray()'); shot(ann, 'ann-table'); ann.reload(); ann.wait_for_function('window.__rip'); assert packs(ann) == 60; ann.locator('#acc').click(); shot(ann, 'ann-out'); ann.get_by_role('button', name='Go on without Google').click(); expect(ann.locator('.cst')).to_have_text('Saved online', timeout=20000); shot(ann, 'ann-in'); assert packs(ann) == 60
        ann.get_by_label('Your name in a crew').fill('Ann'); ann.get_by_role('button', name='Save', exact=True).click(); expect(ann.locator('.acc .say')).to_have_text('Hello, Ann!'); ann.get_by_role('button', name='Open on another device').click(); code = ann.locator('.bigcode').inner_text(); ann.keyboard.press('Escape')
        # the same game on a laptop; the first device notices and stops
        lap = device(b, 'laptop', viewport=dict(width=1100, height=760)); ready(lap); assert packs(lap) == 0; lap.locator('#acc').click(); lap.get_by_text('I have a code').click(); lap.get_by_label('The code from your other device').fill(code); lap.get_by_role('button', name='Go', exact=True).click(); lap.wait_for_function('window.__rip?.g.s.st.packs === 60', timeout=20000); lap.evaluate(RIP, 5); lap.evaluate('Cloud.push(true)'); lap.wait_for_timeout(500)
        ann.evaluate(RIP, 1); ann.evaluate('Cloud.push()'); expect(ann.get_by_text('You are playing on another device')).to_be_visible(); shot(ann, 'ann-else'); assert packs(lap) == 65; ann.get_by_role('button', name='Play here').click(); ann.wait_for_function('window.__rip?.g.s.st.packs === 65', timeout=20000)
        ann.locator('#acc').click(); ann.get_by_text('Older saves').click(); expect(ann.locator('.olds li')).to_have_count(2); shot(ann, 'ann-older'); ann.keyboard.press('Escape'); lap.context.close()
        # Google: two games meet, you choose, and the other one stays
        cat = device(b, 'cat', viewport=dict(width=1100, height=760)); ready(cat); cat.evaluate(RIP, 7); cat.locator('#acc').click(); cat.get_by_role('button', name='Sign in with Google').click(); cat.wait_for_function('window.__rip?.g.s.st.packs === 7 && Cloud.token', timeout=30000); cat.evaluate('Cloud.push(true)'); cat.wait_for_timeout(800)
        dan = device(b, 'dan', viewport=dict(width=1100, height=760)); ready(dan); dan.evaluate(RIP, 3); dan.locator('#acc').click(); dan.get_by_role('button', name='Sign in with Google').click(); expect(dan.get_by_text('Which game do you want to go on with?')).to_be_visible(timeout=30000); shot(dan, 'dan-which'); dan.locator('.side').nth(1).get_by_role('button').click(); dan.wait_for_function('window.__rip?.g.s.st.packs === 7', timeout=20000); dan.locator('#acc').click(); expect(dan.get_by_text('Signed in with Google')).to_be_visible(); dan.get_by_text('Older saves').click(); expect(dan.locator('.olds li').first).to_contain_text('3 packs'); dan.context.close(); cat.context.close()
        # a crew, and one shop for all of you: Ann opens it, Bob comes in with the link
        ann.locator('.n-crew').click(); ann.get_by_label('Name of your crew').fill('Pickle Gang'); ann.get_by_role('button', name='Start', exact=True).click(); expect(ann.locator('.crew h2').first).to_have_text('Pickle Gang'); expect(ann.get_by_role('button', name='Start a new shop')).to_be_visible(timeout=15000); shot(ann, 'ann-open'); fits(ann, 'open'); ann.get_by_role('button', name='Invite friends').click(); link = ann.evaluate('navigator.clipboard.readText()'); assert '#crew=' in link, link
        inside = lambda p: p.wait_for_function('window.__rip && Crew.shop && Crew.state.on && Crew.state.facts', timeout=40000); same = "() => { const o = {}; for (const [p, v] of Crew.state.facts) if (!/^(hypeU|sid)$/.test(p) && v !== 0) o[p] = typeof v === 'number' ? Math.round(v * 100) / 100 : Array.isArray(v) ? v.slice(0, 3).join() : JSON.stringify(v); return JSON.stringify(Object.entries(o).sort((a, b) => a[0] < b[0] ? -1 : 1)); }"
        def even(*l):
            for i in range(60):
                for p in l: p.evaluate('Crew.flush()')
                l[0].wait_for_timeout(250); x = [json.loads(p.evaluate(same)) for p in l]
                if all(p.evaluate('Crew.state.waiting') == 0 for p in l) and all(y == x[0] for y in x): return dict(map(tuple, x[0]))
            d = [dict(map(tuple, y)) for y in x]; raise AssertionError('not the same: ' + str([(k, [y.get(k) for y in d]) for k in d[0] if any(y.get(k) != d[0][k] for y in d)][:8]))
        ann.get_by_role('button', name='Start a new shop').click(); inside(ann); assert packs(ann) == 0 and ann.evaluate('__rip.g.s.cash') == 20
        ready(bob, '#crew=' + link.split('=')[1]); shot(bob, 'bob-invite'); bob.get_by_role('button', name='Verder zonder Google').tap(); expect(bob.locator('.acc .cst')).to_be_visible(timeout=20000); bob.get_by_label('Je naam in een groep').fill('Bob'); bob.get_by_role('button', name='Bewaar', exact=True).tap(); expect(bob.locator('.acc .say')).to_have_text('Hallo, Bob!'); bob.locator('.acc .x').tap(); shot(bob, 'bob-door'); bob.get_by_role('button', name='Doe mee').tap(); inside(bob); ann.wait_for_function('__rip.g.mates === 1', timeout=10000); assert ann.evaluate('Crew.lead') != bob.evaluate('Crew.lead')
        # money, upgrades and cards of one are there for the other
        ann.evaluate('__rip.g.s.cash += 5000; Crew.flush()'); bob.wait_for_function('__rip.g.s.cash > 5000', timeout=5000); bob.evaluate("__rip.g.upgrade('cam')"); ann.wait_for_function("__rip.g.lv('cam') === 1", timeout=5000); expect(ann.locator('.toast', has_text='Bob bought Overhead camera')).to_be_visible(timeout=5000)
        SET = "const { g, file } = __rip, s = g.sets.find((x) => x.name === 'Destined Rivals' && x.lang === 'en'); await file(s.id); g.s.open[s.key] = 1;"; ann.evaluate("async () => { " + SET + " const p = g.shelf[s.i].find((x) => x.kind === 'pack'); g.buy(p.key, 40); }"); bob.wait_for_function('__rip.g.left() === 40', timeout=5000)
        for p in (ann, bob): p.evaluate("async () => { " + SET + " for (let i = 0; i < 15; i++) { g.rip(); await new Promise((r) => setTimeout(r, 30)); } }")
        o = even(ann, bob); assert packs(ann) == packs(bob) == 30 and ann.evaluate('__rip.g.left()') == bob.evaluate('__rip.g.left()'), (packs(ann), packs(bob)); shot(ann, 'ann-table2')
        # both want the last thing at the same moment: it counts once
        with_t = "(t) => { setTimeout(() => { __rip.g.upgrade('light'); }, t - Date.now()); }"; t = ann.evaluate('Date.now()') + 1500; ann.evaluate(with_t, t); bob.evaluate(with_t, t); ann.wait_for_timeout(2500); even(ann, bob)
        ups = [x for x in ann.evaluate('Crew.state.feed') if x['kind'] == 'up' and x['u'] == 'light']; assert len(ups) == 1, ups; assert all(p.evaluate("__rip.g.lv('light')") == 1 for p in (ann, bob))
        # everybody on autorip out of one pile, with machines, for a while
        ann.evaluate("async () => { " + SET + " Object.assign(g.s.up, { swipe: 1, fast: 5, multi: 3, arip: 1, tins: 1 }); g.s.cash += 60000; g.buyMach(); g.buyMach(); const p = g.shelf[s.i].find((x) => x.kind === 'pack'); g.buy(p.key, 150); Crew.flush(); }"); bob.wait_for_function('__rip.g.s.mach.length === 2 && __rip.g.lv("multi") === 3', timeout=5000); bob.evaluate("async () => { " + SET + " __rip.g.s.auto = {}; }")
        for p in (ann, bob): p.evaluate("() => { __rip.go(innerWidth < 1000 ? 'table' : 'shop'); __rip.setAuto(true); }")
        ann.wait_for_timeout(9000); shot(ann, 'ann-together'); shot(bob, 'bob-together'); assert ann.locator('#pals li').count() == 1
        for p in (ann, bob): p.evaluate('__rip.setAuto(false)'); 
        ann.wait_for_timeout(4000); m = ann.evaluate('__rip.g.s.mach.map((m) => m.n)'); assert sum(m) > 0, m; [p.evaluate('for (const m of __rip.g.s.mach) m.on = 0') for p in (ann, bob)]; even(ann, bob)
        for k in ('shop', 'binder', 'stats', 'tree', 'cards', 'hall', 'crew'): ann.locator('.n-' + k).click(); ann.wait_for_timeout(300); assert not re.search(r'undefined|NaN|\[object', ann.inner_text('#panel')), k; shot(ann, 'ann2-' + k); fits(ann, k)
        bob.locator('.n-crew').tap(); shot(bob, 'bob-crew'); fits(bob, 'crew'); bob.locator('.n-tree').tap(); shot(bob, 'bob-tree')
        n = ann.locator('.cfeed .chr button:not(:disabled)').count(); assert n; ann.locator('.cfeed .chr button:not(:disabled)').first.click(); expect(ann.locator('.chr button[aria-pressed=true]')).to_have_count(1, timeout=8000)
        # the line drops: nobody plays on alone, and what you did just before is not lost
        cash = bob.evaluate('__rip.g.s.cash'); bob.context.set_offline(True); bob.evaluate("() => { __rip.g.s.cash += 77; Crew.drop(); }"); expect(bob.get_by_text('Je winkel wordt gezocht')).to_be_visible(timeout=8000); bob.context.set_offline(False); inside(bob); expect(bob.get_by_text('Je winkel wordt gezocht')).to_have_count(0, timeout=20000); o = even(ann, bob); assert o['cash'] >= cash + 76, (o['cash'], cash)
        # away and back, alone: still there. The one who stays runs the machines
        bob.wait_for_timeout(500); ann.context.pages[0].reload(); inside(ann); bob.wait_for_function('Crew.lead', timeout=8000); even(ann, bob)
        # your own game was never touched
        ann.locator('.n-crew').click(); ann.get_by_role('button', name='Back to my own game').click(); ann.wait_for_function('window.__rip && !Crew.shop', timeout=20000); assert packs(ann) >= 65, packs(ann); ann.locator('.n-crew').click(); expect(ann.get_by_role('button', name='Go to the shared shop')).to_be_visible(timeout=10000); shot(ann, 'ann-own'); ann.get_by_role('button', name='Go to the shared shop').click(); inside(ann); even(ann, bob)
        # leaving: back to your own game, the shop stays with the others
        bob.locator('.n-crew').tap(); bob.get_by_text('Meer', exact=True).tap(); bob.get_by_role('button', name='Verlaat de groep').tap(); bob.locator('dialog').get_by_role('button', name='Verlaat de groep').tap(); bob.wait_for_function('window.__rip && !Crew.shop', timeout=20000); expect(ann.locator('#pals li')).to_have_count(0, timeout=8000); assert ann.evaluate('Crew.lead') and packs(ann) > 30; assert bob.evaluate('__rip.g.s.st.packs') == 0
        # starting over is a fresh game online too, and the old one can come back
        bob.evaluate(RIP, 80); bob.evaluate('Cloud.push(true)'); bob.wait_for_timeout(1000); bob.once('dialog', lambda d: d.accept()); bob.locator('.n-stats').tap(); bob.locator('.wipe').first.tap(); bob.wait_for_function('window.__rip?.g.s.st.packs === 0', timeout=20000); bob.wait_for_timeout(1000); bob.locator('#acc').tap(); bob.get_by_text('Oudere versies').tap(); bob.locator('.olds li', has_text='80 pakjes').first.get_by_role('button').tap(); bob.locator('dialog.small').get_by_role('button', name='Terug naar deze').tap(); bob.wait_for_function('window.__rip?.g.s.st.packs === 80', timeout=20000)
        bob.locator('#acc').tap(); bob.get_by_role('button', name='Uitloggen').tap(); expect(bob.get_by_role('button', name='Verder zonder Google')).to_be_visible(); assert packs(bob) == 80; b.close()
    print('\n'.join(errs) or 'all good'); sys.exit(1 if errs else 0)
except Exception:
    print("\n".join(errs)); raise
finally: server.send_signal(signal.SIGTERM); server.wait()
