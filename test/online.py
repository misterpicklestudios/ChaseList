"""Two devices and a buyer against the real server on this computer. Usage: python3 test/online.py"""
import os, re, signal, subprocess, sys, tempfile, time, urllib.request, pathlib
from playwright.sync_api import expect
here = pathlib.Path(__file__).parent; out = pathlib.Path('/tmp/shots'); out.mkdir(exist_ok=True)
src = (here / 'browser.py').read_text()
exec(src[:src.index("class H(")].split('"""', 2)[2]); exec(src[src.index("SETS ="):src.index("with sync_playwright()")])
d = tempfile.mkdtemp(); env = {**os.environ, 'CI': '1', 'WRANGLER_SEND_METRICS': 'false'}; cwd = here.parent / 'server'; URL = 'http://127.0.0.1:8789/'
subprocess.run(['npx', 'wrangler', 'd1', 'migrations', 'apply', 'DB', '--local', '--persist-to', d], cwd=cwd, env=env, check=True, capture_output=True)
srv = subprocess.Popen(['npx', 'wrangler', 'dev', '--port', '8789', '--persist-to', d], cwd=cwd, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
try:
    for _ in range(80):
        try: urllib.request.urlopen(URL + 'api/health'); break
        except Exception: time.sleep(.5)
    with sync_playwright() as pw:
        b = pw.chromium.launch(); errs = []
        def dev(w=1280, hh=860):
            c = b.new_context(viewport=dict(width=w, height=hh), permissions=['clipboard-read', 'clipboard-write']); c.route('https://api.tcgdex.net/**', api); c.route('https://assets.tcgdex.net/**', img)
            c.route('https://api.frankfurter.dev/**', lambda r: r.fulfill(headers={'access-control-allow-origin': '*'}, json=dict(rates=dict(EUR=.86))))
            p = c.new_page(); p.on('pageerror', lambda e: errs.append(str(e))); p.on('console', lambda m: errs.append(m.text) if 'Content Security' in m.text else None); return p
        def names(p, *n): expect(p.locator('.tile .name')).to_have_text(list(n))
        pc = dev(); pc.goto(URL); pc.locator('.ideas .quick').nth(0).click(); pc.locator('.ideas .quick').nth(1).click(); pc.locator('nav a').last.click()
        names(pc, 'Pikachu', 'Bulbasaur'); expect(pc.locator('.sync')).to_have_text('Saved online', timeout=8000); pc.screenshot(path=str(out / 'n1.png'))
        pc.get_by_role('button', name='Other devices').click(); code = pc.locator('.code').inner_text(); expect(pc.locator('.qr')).to_be_visible(); pc.wait_for_timeout(300); pc.screenshot(path=str(out / 'n2.png')); pc.keyboard.press('Escape')
        # phone, by QR link
        ph = dev(390, 844); ph.goto(URL + '#k=' + code.replace('-', '')); ph.get_by_role('button', name='Yes, use this list').click(); names(ph, 'Pikachu', 'Bulbasaur'); assert '#' not in ph.url or ph.url.endswith('#')
        # both change at the same time
        pc.evaluate("window.dispatchEvent(new Event('x'))"); ph.locator('.open').nth(0).click(); ph.locator('#note').fill('From the phone'); ph.get_by_role('button', name='Save').click()
        pc.locator('.open').nth(1).click(); pc.get_by_role('button', name='Remove from wishlist').click(); expect(pc.locator('.tile')).to_have_count(1)
        expect(ph.locator('.sync')).to_have_text('Saved online', timeout=9000); expect(pc.locator('.sync')).to_have_text('Saved online', timeout=9000)
        pc.reload(); ph.reload()
        for p in (pc, ph): names(p, 'Pikachu'); expect(p.locator('.note')).to_have_text('From the phone', timeout=8000)
        # share: a short link that follows changes
        pc.get_by_role('button', name='Share wishlist').click(); pc.locator('#who').fill('Lotte'); pc.get_by_role('button', name='Copy link').click(); link = pc.evaluate('navigator.clipboard.readText()'); pc.keyboard.press('Escape'); print(link); assert re.search(r'#l=[0-9A-Z]{12}$', link)
        expect(pc.locator('.sync')).to_have_text('Saved online', timeout=9000)
        g1 = dev(); g1.goto(link); expect(g1.get_by_role('heading', name='Lotte’s wishlist')).to_be_visible(); names(g1, 'Pikachu'); g1.get_by_label('Bought').check(); expect(g1.locator('.txt')).to_have_text('1 / 1 bought'); g1.wait_for_timeout(500)
        g2 = dev(390, 844); g2.goto(link); expect(g2.get_by_label('Bought')).to_be_checked()                      # the second buyer sees it
        g2.evaluate("localStorage.length"); pc.goto(link); expect(pc.get_by_text('stays a surprise')).to_be_visible(); expect(pc.get_by_label('Bought')).to_be_hidden(); pc.screenshot(path=str(out / 'n3.png'))
        pc.get_by_role('button', name='Show anyway').click(); expect(pc.get_by_label('Bought')).to_be_checked()
        # offline keeps working
        ph.context.set_offline(True); ph.locator('nav a').first.click(); ph.context.set_offline(False); ph.locator('#app input[type=search]').fill('furret'); expect(ph.locator('.results .tile')).to_have_count(1)
        ph.context.route('**/api/mine', lambda r: r.abort()); ph.locator('.results .quick').click(); ph.locator('nav a').last.click(); expect(ph.locator('.sync')).to_contain_text('Goes online as soon', timeout=9000)
        ph.context.unroute('**/api/mine'); ph.evaluate("dispatchEvent(new Event('online'))"); expect(ph.locator('.sync')).to_have_text('Saved online', timeout=9000)
        g1.reload(); names(g1, 'Pikachu', 'Furret')
        # code typed by hand, wrong and right; own card joins
        t = dev(); t.goto(URL); t.locator('.ideas .quick').nth(3).click(); t.wait_for_timeout(2500); t.evaluate("localStorage.removeItem('chaselist.list')"); t.reload(); t.get_by_role('button', name='I already have a list').click(); t.locator('#code').fill('nope'); t.get_by_role('button', name='Open list').click(); expect(t.get_by_text('20 characters')).to_be_visible()
        t.locator('#code').fill(code.lower()); t.get_by_role('button', name='Open list').click(); expect(t.locator('.tile .name').first).to_have_text('Pikachu')
        # move from the old address, then delete
        enc = subprocess.run(['node', '-e', "require('./site/lib.js').encodeList({name:'Old',items:[{id:'base1-4',version:'holo'}]}).then(c=>console.log(c))"], cwd=here.parent, capture_output=True, text=True).stdout.strip()
        o = dev(); o.goto(URL + '#m=' + enc); names(o, 'Charizard'); expect(o.locator('.sync')).to_have_text('Saved online', timeout=9000)
        o.get_by_role('button', name='Other devices').click(); o.locator('.sharebox .plain').click(); o.locator('.sharebox .plain').click(); expect(o.locator('.sync')).to_have_text('Saved on this device only'); o.reload(); names(o, 'Charizard'); expect(o.locator('.sync')).to_have_text('Saved on this device only')
        g1.goto(URL + '#l=000000000000'); expect(g1.get_by_text('no longer exists')).to_be_visible()
        assert not errs, errs; print('online ok')
finally: os.killpg(srv.pid, signal.SIGTERM)
