import fs from 'node:fs';import path from 'node:path';
export function load(root){const out=[],sets=new Map();
 for(const serie of fs.readdirSync(root)){const d=path.join(root,serie);if(!fs.statSync(d).isDirectory())continue;
  for(const f of fs.readdirSync(d)){const p=path.join(d,f);if(f.endsWith('.ts')){try{const t=fs.readFileSync(p,'utf8').replace(/^import .*$/gm,'').replace(/const \w+\s*:\s*\w+\s*=/,'return ').replace(/export default .*/,'');const s=new Function('serie','Serie',t)(serie,serie);sets.set(f.slice(0,-3),{...s,serie});}catch(e){console.error('set',p,e.message)}}}
  for(const f of fs.readdirSync(d)){const p=path.join(d,f);if(!fs.statSync(p).isDirectory())continue;const s=sets.get(f);if(!s){console.error('noset',p);continue}
   for(const c of fs.readdirSync(p)){if(!c.endsWith('.ts'))continue;try{const t=fs.readFileSync(path.join(p,c),'utf8').replace(/^import .*$/gm,'').replace(/const \w+\s*:\s*\w+\s*=/,'return ').replace(/export default .*/,'');const o=new Function('Set','set','serie',t)(s,s,s.serie);out.push({...o,set:s.id,l:c.slice(0,-3)});}catch(e){console.error('card',p,c,e.message)}}}}
 return{cards:out,sets:[...sets.values()]};}
