"""Plays the app in a browser with made-up card data. Usage: python3 test/browser.py [folder for screenshots]"""
import http.server, json, re, sys, threading, functools, pathlib
from playwright.sync_api import sync_playwright, expect
out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/shots'); out.mkdir(exist_ok=True)
site = pathlib.Path(__file__).parent.parent / 'site'
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=str(site)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{srv.server_port}/'

SETS = [('base1','Base Set',102),('swsh3','Darkness Ablaze',189),('sv03.5','151',165),('30th','30th Celebration',128),('A1','Genetic Apex',226)]
CARDS = {'base1-4':('Charizard','4'),'swsh3-136':('Furret','136'),'sv03.5-199':('Charizard ex','199'),'sv03.5-006':('Charizard ex','006'),'30th-001':('Charizard','001'),'A1-035':('Charizard','035'),
  **{f'sv03.5-{i:03}':(f'Pikachu {i}',f'{i:03}') for i in range(20,90)}}
SETS += [(x,x.upper(),200) for x in ('sv08','swsh7','swsh8','me02','swsh11','swsh12.5')]
for i,(k,n) in enumerate({'sv08-238':'Pikachu ex','swsh7-215':'Umbreon VMAX','swsh8-271':'Gengar VMAX','sv08-057':'Pikachu ex','swsh7-203':"Zinnia's Resolve",'sv03.5-151':'Mew ex','sv03.5-205':'Mew ex','sv03.5-143':'Snorlax','sv03.5-173':'Pikachu','sv03.5-166':'Bulbasaur','sv03.5-168':'Charmander','sv03.5-170':'Squirtle','swsh12.5-160':'Pikachu','base1-58':'Pikachu','me02-125':'Mega X ex','swsh11-186':'Giratina V'}.items()): CARDS[k]=(n,k.split('-')[-1])
def cm(i,t,h=0): return dict(updated='2026-12-27T10:14:08Z',unit='EUR',idProduct=i,avg=t,low=round(t*.6,2),trend=t,avg30=t,**{'trend-holo':h,'low-holo':h and h/2,'avg30-holo':h})
def full(id):
    n,l=CARDS[id]; s=next(s for s in SETS if s[0]==id.rsplit('-',1)[0])
    if id=='swsh3-136':
        p=dict(cardmarket=cm(1,.14,.39),tcgplayer=dict(updated='2026-12-27T10:14:08Z',normal=dict(productId=9,marketPrice=.24,lowPrice=.03),**{'reverse-holofoil':dict(productId=9,marketPrice=.41,lowPrice=.17)})); v=[dict(type=t,size='standard',pricing=p) for t in('normal','reverse')]
    elif id=='30th-001': p=dict(cardmarket=None,tcgplayer=None); v=[]
    else:
        p=dict(cardmarket=cm(733794,1327.72 if id=='base1-4' else 327.72),tcgplayer=dict(updated='2026-12-27T10:14:08Z',holofoil=dict(productId=517045,marketPrice=1305.19 if id=='base1-4' else 305.19,lowPrice=240))); v=[dict(type='holo',size='standard',pricing=p)]
    return dict(id=id,name=n,localId=l,set=dict(name=s[1],cardCount=dict(official=s[2])),variants_detailed=v,pricing=p,**({} if id=='30th-001' else dict(image=f'https://assets.tcgdex.net/en/x/{id}')))
brief=lambda i:{k:v for k,v in full(i).items() if k in('id','name','localId','image')}
down={'x':False}
def api(route):
    if down['x']: return route.abort()
    from urllib.parse import urlparse,parse_qs,unquote
    u=urlparse(route.request.url); p=unquote(u.path).split('/v2/en/')[1]; q=parse_qs(u.query)
    if p=='sets': r=[dict(id=a,name=b,cardCount=dict(official=c)) for a,b,c in SETS]
    elif p.startswith('sets/'): r=dict(cards=[brief(i) for i in CARDS if i.rsplit('-',1)[0]==p[5:]])
    elif p=='cards': r=[brief(i) for i,(n,l) in CARDS.items() if q.get('name',[''])[0].lower() in n.lower() and q.get('localId',[''])[0] in l]
    else: r=full(p[6:]) if p[6:] in CARDS else None
    route.fulfill(status=200 if r is not None else 404,headers={'access-control-allow-origin':'*'},content_type='application/json',body=json.dumps(r))
def img(route):
    hue=sum(map(ord,route.request.url))*37%360
    route.fulfill(content_type='image/svg+xml',body=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 245 337"><rect width="245" height="337" rx="11" fill="hsl({hue} 45% 45%)"/><rect x="18" y="40" width="209" height="130" fill="hsl({hue} 50% 75%)"/><rect x="18" y="190" width="209" height="110" fill="hsl({hue} 30% 88%)"/></svg>')
with sync_playwright() as pw:
    b=pw.chromium.launch(); errs=[]
    def ctx(w,hh,k_lang='nl',**k):
        c=b.new_context(viewport=dict(width=w,height=hh),locale=k.pop('locale','nl-BE'),permissions=['clipboard-read','clipboard-write'],**k)
        c.route('https://api.tcgdex.net/**',api); c.route('https://assets.tcgdex.net/**',img)
        c.route('https://api.frankfurter.dev/**',lambda r:r.fulfill(headers={'access-control-allow-origin':'*'},json=dict(rates=dict(EUR=.86))))
        lg=k_lang; c.add_init_script(f"localStorage.getItem('chaselist.lang')||localStorage.setItem('chaselist.lang','\"{lg}\"')") if lg else None; p=c.new_page(); p.on('pageerror',lambda e:errs.append(str(e))); return p
    def fits(p,name):
        o=p.evaluate("document.documentElement.scrollWidth-innerWidth"); assert o<=0,(name,o); p.screenshot(path=str(out/f'{name}.png'))
    p=ctx(390,844); p.goto(URL); expect(p.get_by_text('Zet je droomkaarten')).to_be_visible(); expect(p.locator('.fan .up')).to_have_count(5); p.wait_for_timeout(900); fits(p,'1-empty')
    p.locator('.ideas .quick').first.click(); expect(p.locator('nav .n')).to_have_text('1'); expect(p.locator('.ideas .quick').first).to_have_text('Op je lijst'); p.evaluate("localStorage.removeItem('chaselist.list')"); p.reload()
    p.locator('nav a').first.click(); s=p.get_by_role('searchbox')
    s.fill('charizard'); expect(p.locator('.results .tile')).to_have_count(4)          # Pocket card left out
    fits(p,'2-search')
    s.fill('charizard 199/165'); expect(p.locator('.results .tile')).to_have_count(1)
    s.fill('charizard base set'); expect(p.locator('.results .meta')).to_have_text('Base Set, 4')
    s.fill('charizard 151'); expect(p.locator('.results .tile')).to_have_count(2)
    s.fill('pikachu'); expect(p.locator('.results .tile')).to_have_count(48); p.get_by_role('button',name='Meer kaarten').click(); expect(p.locator('.results .tile')).to_have_count(75)
    s.fill('zzzz'); expect(p.get_by_text('Geen kaart gevonden')).to_be_visible()
    for q,n in (('charizard base set','Charizard'),('charizard 199','Charizard ex'),('furret','Furret'),('charizard 30th','Charizard')):
        s.fill(q); expect(p.locator('.results .tile')).to_have_count(1); p.wait_for_timeout(450); p.locator('.results .open').click(); d=p.locator('dialog')
        if n=='Furret':
            d.get_by_text('Reverse holo').click(); expect(d.locator('.cardmarket .amount')).to_contain_text('0,39'); d.locator('#note').fill('Engels, zo goed als nieuw')
        if '199' in q: d.locator('#pc').fill('1.310,50'); expect(d.locator('.pricecharting .amount')).to_contain_text('1.310,50'); d.locator('#pc').fill('310'); fits(p,'3-detail')
        d.get_by_role('button',name='Zet op wishlist').click(); expect(d).to_have_count(0)
    p.locator('header').get_by_role('link',name='Mijn wishlist').click(); expect(p.locator('.tile .cardmarket .amount')).to_have_count(4); expect(p.locator('.total strong')).to_contain_text('1.655,83')
    assert p.evaluate("[...document.querySelectorAll('.tile')].every(t=>[...t.querySelectorAll('.tag')].every(x=>x.getBoundingClientRect().right<=t.getBoundingClientRect().right+1))"),'price label too wide'
    p.screenshot(path=str(out/'4-mine.png'),full_page=True)
    p.locator('.open').nth(2).click(); p.locator('dialog').get_by_role('button',name='Haal van').click(); expect(p.locator('.tile')).to_have_count(3); p.get_by_role('button',name='Terugzetten').click(); expect(p.locator('.tile')).to_have_count(4)
    p.get_by_role('button',name='Deel wishlist').click(); p.locator('#who').fill('Lotte'); p.get_by_role('button',name='Kopieer link').click(); expect(p.get_by_text('Link gekopieerd')).to_be_visible(); fits(p,'5-share')
    link=p.evaluate('navigator.clipboard.readText()'); print('link',len(link))
    p.reload(); expect(p.locator('.tile .name')).to_have_count(4)
    assert link.endswith('&l=nl'); g=ctx(1280,900,k_lang=None); g.goto(link); expect(g.get_by_role('heading',name='Wishlist van Lotte')).to_be_visible(); expect(g.locator('.tile .cardmarket .amount')).to_have_count(4)
    expect(g.locator('.pricecharting .amount').nth(1)).to_contain_text('310'); expect(g.get_by_text('Engels, zo goed')).to_be_visible()
    order=[x.split()[0] for x in g.locator('.stack').first.locator('.site').all_inner_texts()]; assert order==['PriceCharting','Cardmarket','TCGplayer'],order
    g.get_by_label('Gekocht').first.check(); g.reload(); expect(g.get_by_label('Gekocht').first).to_be_checked(); expect(g.locator('.txt')).to_have_text('1 / 4 gekocht'); g.get_by_label('Gekocht').first.uncheck()
    fits(g,'6-shared'); g.locator('.open').nth(1).click(); g.wait_for_timeout(300); fits(g,'7-shared-detail'); assert g.locator('#pc').count()==0; g.keyboard.press('Escape')
    g.get_by_role('button',name='Zet deze kaarten').click(); g.get_by_role('link',name='Naar mijn eigen').last.click(); expect(g.locator('.tile .name')).to_have_count(4)
    m=ctx(360,740,k_lang='en'); m.goto(link); expect(m.get_by_role('heading',name='Lotte’s wishlist')).to_be_visible(); expect(m.locator('.tile .name')).to_have_count(4); fits(m,'8-dark')
    m.goto(URL+'#w=broken'); expect(m.get_by_text('incomplete')).to_be_visible()
    down['x']=True; f=ctx(390,844); f.goto(link); expect(f.get_by_text('niet bereikbaar').first).to_be_visible(); down['x']=False; f.get_by_role('button',name='Opnieuw').first.click(); expect(f.locator('.tile .name')).to_have_count(1)
    pass
    h=ctx(1280,860,k_lang=None); h.goto(URL); expect(h.get_by_role('heading',name='Put your dream cards')).to_be_visible(); expect(h.locator('.fan .up')).to_have_count(5); h.wait_for_timeout(1000); fits(h,'0-home'); h.screenshot(path=str(out/'0-home-full.png'),full_page=True)
    h.locator('.hero input').fill('charizard'); h.keyboard.press('Enter'); expect(h.locator('.results .tile')).to_have_count(4); h.wait_for_timeout(400); fits(h,'0-search')
    assert not errs,errs; print('all good')
