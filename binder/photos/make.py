"""Finds a photo for cards that TCGdex has none of. Writes photos.json for both apps.
A Japanese card gets the English print with the same drawing (same Pokemon, artist, HP and attacks); an English promo or kit card another print of itself.
Only links and numbers are kept, no pictures. Sources: github.com/PokemonTCG/pokemon-tcg-data and github.com/tcgdex/cards-database (both open).
python3 make.py <folder with ptcg and tcgdex, after prep.mjs> <photos.json> [packs.json from packs.mjs]"""
import json,glob,collections,re,unicodedata,sys,os
OUT=os.path.abspath(sys.argv[2]); PACKS=os.path.abspath(sys.argv[3]) if len(sys.argv)>3 else ''; HERE=os.path.dirname(os.path.abspath(__file__)); os.chdir(sys.argv[1])
norm=lambda s:re.sub(r'[^a-z0-9]','',unicodedata.normalize('NFKD',s or '').lower())
ill=lambda s:norm(re.sub(r'\(.*?\)','',s or ''))
ED=json.load(open('en.json'));EI={}
for c in ED['cards']:
    if c.get('illustrator'): EI[(norm(c['name'].get('en','')),re.sub(r'^0+','',c['l']).upper(),c['illustrator'])]=1; EI.setdefault((re.sub(r'^0+','',c['l']).upper(),norm(c['name'].get('en',''))),[]).append((c['set'],c['illustrator']))
SETS={s['id']:s for s in json.load(open('ptcg/sets/en.json'))}
P=[]
for f in glob.glob('ptcg/cards/en/*.json'):
    sid=f.split('/')[-1][:-5]
    for c in json.load(open(f)):
        s=SETS[sid]; n=c['number']; m=re.match(r'\d+$',n)
        P.append(dict(id=c['id'],set=sid,n=n,name=c['name'],nn=norm(c['name']),dex=tuple(c.get('nationalPokedexNumbers',[])[:3]),hp=int(re.sub(r'\D','',c.get('hp') or '0') or 0),ill=ill(c.get('artist')),dmg=tuple(sorted(re.sub(r'\D','',a.get('damage') or '') for a in c.get('attacks',[]))),cost=tuple(sorted(len([x for x in a.get('cost',[]) if x!='Free']) for a in c.get('attacks',[]))),cat=c['supertype'],sub=c.get('subtypes',[]),date=s.get('releaseDate','2000-01-01').replace('/','-'),sec=bool(m) and int(n)>s.get('printedTotal',s.get('total',9999)),rar=c.get('rarity') or '',ret=len(c.get('retreatCost',[])),types=tuple(sorted(c.get('types',[])))))
d=json.load(open('ja.json')); J=[c for c in d['cards'] if c['name'].get('ja') and not c['set'].startswith('CS') and not c['set'].endswith('+')]
_=0
S={s["id"]:s for s in d['sets']}
EN=json.load(open('named.json')); jp=re.compile('[\u3040-\u30ff\u4e00-\u9fff]')
def date(c):
    r=S[c['set']].get('releaseDate'); r=r if isinstance(r,str) else (r or {}).get('ja') or list((r or {}).values() or ['2000-01-01'])[0]; return r
from datetime import date as D
days=lambda a,b:(D.fromisoformat(b)-D.fromisoformat(a)).days
EM={'me1':'me01','me2':'me02','me2pt5':'me02.5','me3':'me03','me4':'me04','me5':'me05','me55':'30th','me55c':'30th-c','me6':'me06','sv7':'sv07','sv8':'sv08','sv9':'sv09','svp':'svp'}
for p in P:
    if not p['ill']:
        r=EI.get((p['n'].lstrip('0').upper(),p['nn']),[]); a=[x for x in r if x[0]==EM.get(p['set'],p['set'])] or (r if len({x[1] for x in r})==1 else [])
        if a: p['ill']=ill(a[0][1])
byname=collections.defaultdict(list); bydex=collections.defaultdict(list); trainers=[]
for p in P:
    byname[p['nn']].append(p)
    if p['cat']=='Pokémon':
        for x in p['dex']: bydex[x].append(p)
    else: trainers.append(p)
RANK={'Common':0,'Uncommon':0,'Rare':0,'None':0,'Holo Rare':0,'Rare Holo':0,'Promo':0,'Double rare':1,'Double Rare':1,'Triple Rare':1,'Rare Holo EX':1,'Rare Holo V':1,'Rare Holo GX':1,'Rare Holo VMAX':1,'Rare Holo VSTAR':1,'Illustration rare':2,'Illustration Rare':2,'Character Rare':2,'Trainer Gallery Rare Holo':2,'Ultra Rare':3,'Rare Ultra':3,'Character Super Rare':3,'Special illustration rare':4,'Special Illustration Rare':4,'Secret Rare':4,'Rare Secret':5,'Rare Rainbow':5,'Hyper rare':5,'Hyper Rare':5,'Mega Hyper Rare':6,'Shiny rare':2,'Shiny Rare':2,'Rare Shiny':2,'Shiny Ultra Rare':3,'Rare Shiny GX':3}
TT={'Supporter':'Supporter','Item':'Item','Tool':'Pokémon Tool','Stadium':'Stadium'}
def score(c,p,nm):
    s=0; ji=ill(c.get('illustrator')); dl=days(date(c),p['date'])
    if ji and p['ill']: 
        if ji==p['ill']: s+=6
        else: return -99
    elif not ji: s+=1
    if c['category']=='Pokemon':
        if c.get('hp') and c['hp']!=p['hp']: return -99
        jd=tuple(sorted(re.sub(r'\D','',str(a.get('damage') or '')) for a in c.get('attacks') or [])); 
        if len(jd)!=len(p['dmg']): return -99
        left=list(p['dmg']); known=[x for x in jd if x]; ok=True
        for x in known:
            if x in left: left.remove(x)
            else: ok=False
        s+=3 if jd==p['dmg'] else 2 if ok else -3
        jc=tuple(sorted(len(a.get('cost') or []) for a in c.get('attacks') or [])); s+=1 if jc==p['cost'] else -2
        if nm and nm!=p['nn']: s-=3
        if c.get('retreat') is not None and c['retreat']!=p['ret']: s-=1
    jr,pr=RANK.get(c.get('rarity'),None),RANK.get(p['rar'],None)
    if jr is not None and pr is not None: s-=abs(jr-pr)*.7
    off=(S[c['set']].get('cardCount') or {}).get('official'); m=re.match(r'\d+$',c['l'])
    if off and m: s+= .8 if (int(c['l'])>off)==p['sec'] else -.8
    if -200<=dl<=420: s+=1.5-abs(dl-90)/600
    elif dl< -200: s-=1.2
    else: s-=.5+min(dl,4000)/4000
    return s
out={}; info=collections.defaultdict(lambda:[0,0]); how=collections.Counter()
# trainers: learn which English name goes with a Japanese one
JT=[c for c in J if c['category']!='Pokemon']
tname={}
for j in {c['name']['ja'] for c in JT}:
    if not jp.search(EN[j]):
        n=norm(EN[j])
        if n in byname: tname[j]=n
        elif n.replace('basic','') in byname: tname[j]=n.replace('basic','')
for c in J:
    k=c['set']; info[k][0]+=1
    if c['category']=='Pokemon':
        nm=norm(EN[c['name']['ja']]) if not jp.search(EN[c['name']['ja']]) else ''
        C=[]
        for x in c.get('dexId') or []: C+=bydex[x]
        if not C and nm: C=byname[nm]
        need=5
    else:
        n=tname.get(c['name']['ja']); C=byname.get(n,[]) if n else []; nm=n; need=4 if c.get('illustrator') else 1.5
    r=sorted(((score(c,p,nm),p['id']) for p in {p['id']:p for p in C}.values()),reverse=True)
    if r and r[0][0]>=need: out[f"{c['set']}-{c['l']}"]=r[0][1]; info[k][1]+=1
    how[(c['category'],bool(r and r[0][0]>=need))]+=1

# ---- English cards ----
pset=collections.defaultdict(dict)
nz=lambda n:re.sub(r'^([A-Za-z]*)0+(?=\d)',r'\1',str(n)).upper()
for p in P: pset[p['set']][nz(p['n'])]=p
real_=lambda s: not re.match(r'^([A-Z]\d+[a-z]?|P-[A-Z])$',s)
E_=[c for c in ED['cards'] if real_(c['set']) and c['name'].get('en')]
bys=collections.defaultdict(list)
for c in E_: bys[c['set']].append(c)
same=lambda a,b: a==b or a in b or b in a
setmap={};x={};left=collections.defaultdict(list);num=0
for sid,cs in bys.items():
    v=collections.Counter()
    for ps,m in pset.items():
        v[ps]=sum(1 for c in cs if nz(c['l']) in m and same(norm(c['name']['en']),m[nz(c['l'])]['nn']))
    ps,k=v.most_common(1)[0]
    if k>=max(3,.6*len([1 for c in cs if nz(c['l']) in pset[ps]])): setmap[sid]=ps
    m=pset[setmap[sid]] if sid in setmap else {}
    for c in cs:
        p=m.get(nz(c['l']))
        if p and same(norm(c['name']['en']),p['nn']): num+=1; continue
        left[sid].append(c)
S2={s['id']:s for s in ED['sets']}
def ed(c):
    r=S2[c['set']].get('releaseDate'); r=r if isinstance(r,str) else (r or {}).get('en','2000-01-01'); return r if re.match(r'\d{4}-\d\d-\d\d',r or '') else '2000-01-01'
date=ed; S.update(S2)
for sid,cs in left.items():
    for c0 in cs:
        nm=norm(c0['name']['en']); C=byname.get(nm,[]) or byname.get(nm.replace('basic',''),[])
        c=dict(c0); c['l']=re.sub(r'\D','',c0['l']) or '1'
        def sc(p):
            ji=ill(c.get('illustrator'))
            if c.get('category')=='Pokemon': return score(c,p,nm)
            return (4 if ji and ji==p['ill'] else -99 if ji and p['ill'] else 2)-abs(days(ed(c),p['date']))/4000
        r=sorted(((sc(p),p['id']) for p in C),reverse=True)
        if r and r[0][0]>=(5 if c.get('category')=='Pokemon' else 1): x[sid+'-'+c0['l']]=r[0][1]


# ---- what the apps read ----
# Promos that the open list leaves out, but the pictures are there under the same numbers
MORE=['mep','svp']
same_={}
NEW=sorted(s for s in SETS if 'scrydex' in SETS[s]['images']['logo'])
# The apps build the address of a picture from its number; whatever does not follow that rule is written out
rule=lambda l: l.lstrip('0') or '0' if l.isdigit() else l
for sid,cs in bys.items():
    m=pset[setmap[sid]] if sid in setmap else {}
    for c in cs:
        q=m.get(nz(c['l']))
        if q and c not in left[sid] and rule(c['l'])!=q['n']: same_[f'{sid}-{c["l"]}']=q['id']
IMG={c['id']:c['images'] for f in glob.glob('ptcg/cards/en/*.json') for c in json.load(open(f))}
def address(i,big=False):
    s,n=i.rsplit('-',1); return f'https://images.scrydex.com/pokemon/{i}/{"large" if big else "small"}' if s in NEW else f'https://images.pokemontcg.io/{s}/{n}{"_hires" if big else ""}.png'
odd=[i for i in IMG if IMG[i]['small']!=address(i) or IMG[i].get('large')!=address(i,True)]
for m in (x,out):
    for k in [k for k,v in m.items() if v in odd]: del m[k]
sp=json.load(open('species.json')); PN={p['id']:p for p in P}
ja_={}
for k,v in out.items():
    s,l=k.rsplit('-',1); ps,n=v.rsplit('-',1); ja_.setdefault(s,{}).setdefault(ps,[]).append(l if l.lstrip('0')==n else f'{l}.{n}')
no={f'{sid}-{c["l"]}':0 for sid,cs in left.items() if sid in setmap for c in cs if f'{sid}-{c["l"]}' not in x}
# The older Japanese lists hold machine translations; there the English print knows the name better
names_={}; ROUGH=re.compile(r'^(PCG|ADV|E\d|neo|VS|web|PMCG)')
for c in J:
    k=f"{c['set']}-{c['l']}"; now=EN[c['name']['ja']]; poor=bool(jp.search(now)) or bool(re.search(r'\d+/\d+$',now)); want=PN[out[k]]['name'] if k in out else ''
    if c['category']=='Pokemon' and not want and poor and c.get('dexId'): want=sp[int(c['dexId'][0])-1]
    if want and want!=now and (poor or ROUGH.match(c['set']) and norm(want)!=norm(now)): names_[k]=want
OWNER={'フォークナー':'Falkner','Bugsy':'Bugsy','ホイットニー':'Whitney','モーティ':'Morty','Morty':'Morty','チャック':'Chuck','ジャスミン':'Jasmine','Jasmine':'Jasmine','プライス':'Pryce','クレア':'Clair','ウィル':'Will','ジャニーン':'Janine','ブルーノ':'Bruno','カレン':'Karen','ランス':'Lance','ロケット':"Team Rocket",'Rocket':"Team Rocket",'ブロック':'Brock','ミスティ':'Misty','エリカ':'Erika','サブリナ':'Sabrina','ブレイン':'Blaine','ジョバンニ':'Giovanni','コガ':'Koga'}
for c in J:
    n=c['name']['ja']; k=f"{c['set']}-{c['l']}"; i=n.find('の')
    if ROUGH.match(c['set']) and c['category']=='Pokemon' and k not in out and n[:i] in OWNER:
        r=sp[int(c['dexId'][0])-1] if c.get('dexId') else n[i+1:].title()
        if not jp.search(r): names_[k]=f"{OWNER[n[:i]]}'s {r}"
# The card on the cover of a Japanese set: its rarest one with a photo
best={}
for c in J:
    k=f"{c['set']}-{c['l']}"
    if k in out and c['category']=='Pokemon':
        r=({'Special illustration rare':9,'Mega Hyper Rare':8,'Character Super Rare':7,'Illustration rare':6,'Secret Rare':5,'Rare Shining':5,'Holo Rare':3,'Rare Holo':3,'Ultra Rare':4,'Hyper rare':4}.get(c.get('rarity'),0),c.get('hp') or 0,-int(re.sub(r'\D','',c['l']) or 0))
        if r>best.get(c['set'],((-1,),))[0]: best[c['set']]=(r,c['l'])
# Booster pack and box: TCGplayer's catalogue by set code, then packs.json next to this file, which holds what was checked by eye and wins
here=json.load(open(HERE+'/packs.json')); auto=json.load(open(PACKS))['packs'] if PACKS and os.path.exists(PACKS) else {}
flat=lambda k: re.sub(r'(?<=\d)\+$','p',k).lower().replace('-',''); auto={flat(k):[v.get('p') or 0,v.get('b') or 0] for k,v in auto.items() if '#' not in k and not re.search('Promo|Special Box',v['name'])}
packs_={s:auto[flat(s)] for s in {re.search(r"\bid: *['\"](.+?)['\"]",open(f).read())[1] for f in glob.glob('tcgdex/data-asia/*/*.ts')}|set(here) if flat(s) in auto}
for s,v in here.items():
    old=packs_.get(s,[0,0]); packs_[s]=[old[i] if v[i] is None else v[i] for i in (0,1)]
data=dict(v=2,packs={k.lower():v for k,v in packs_.items()},en={k:v for k,v in setmap.items() if k!=v},own=sorted(k for k,v in setmap.items() if k==v),x={k:v for k,v in {**x,**no}.items() if k.rsplit('-',1)[0] not in MORE},more=MORE,same=same_,ja={s:{p:' '.join(v) for p,v in m.items()} for s,m in ja_.items()},names=names_,cover={k:v[1] for k,v in best.items()},scry=NEW)
json.dump(data,open(OUT,'w'),ensure_ascii=False,separators=(',',':'),sort_keys=True)
tot=sum(v[0] for v in info.values()); got=sum(v[1] for v in info.values())
print(f'English {num+len(x)} of {len(E_)}, Japanese {got} of {tot}, names {len(names_)}'); assert got>tot*.85 and num>len(E_)*.9,'too few'
