// A room of Rip Room 3D: passes messages on between the host and the friends who cannot reach each other directly. It reads and keeps nothing.
// Host: gets "+id" (somebody came), "-id" (somebody left), "*id,id" (who is still here) and "id\nmessage"; sends "id\nmessage" and "-id" (out).
// Friend: gets "!" when the host is there, then the messages. Both may send "." and get "." back, to know that the line is alive.
import { DurableObject } from 'cloudflare:workers';
const MAX = 8, BIG = 1.5e6, BACK = 30000;
export class Room extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.host = null; this.key = ''; this.guests = new Map(); this.n = 0; this.timer = null; }
  fetch(request) {
    const key = new URL(request.url).searchParams.get('key') || '', [client, ws] = Object.values(new WebSocketPair()); ws.accept(); const answer = () => new Response(null, { status: 101, webSocket: client }), no = (code, why) => { ws.close(code, why); return answer(); };
    // Nobody can flood the line: about 400 messages a second for the host, 80 for a friend
    let t = 0, n = 0; const calm = (max) => { const now = Date.now(); if (now - t > 5000) { t = now; n = 0; } return ++n <= max * 5; };
    if (key) {
      if (this.key && this.key !== key && (this.host || this.guests.size)) return no(4009, 'taken'); const old = this.host; this.host = ws; this.key = key; clearTimeout(this.timer); if (old) try { old.close(4010, 'again'); } catch { /* gone */ }
      ws.addEventListener('message', ({ data: m }) => { if (m === '.') return this.say(ws, '.'); if (typeof m !== 'string' || m.length > BIG || !calm(400)) return ws.close(4029, 'too-much'); if (m[0] === '-') return this.out(m.slice(1), true); const i = m.indexOf('\n'), g = this.guests.get(m.slice(0, i)); if (g) this.say(g, m.slice(i + 1)); });
      const gone = () => { if (this.host !== ws) return; this.host = null; clearTimeout(this.timer); this.timer = setTimeout(() => { if (!this.host) for (const id of [...this.guests.keys()]) this.out(id, true); }, BACK); }; ws.addEventListener('close', gone); ws.addEventListener('error', gone); this.say(ws, '*' + [...this.guests.keys()].join()); return answer();
    }
    if (!this.host) return no(4004, 'nobody'); if (this.guests.size >= MAX) return no(4008, 'full'); const id = 'r' + (++this.n) + Math.random().toString(36).slice(2, 6); this.guests.set(id, ws); this.say(this.host, '+' + id); this.say(ws, '!');
    ws.addEventListener('message', ({ data: m }) => { if (m === '.') return this.say(ws, '.'); if (typeof m !== 'string' || m.length > BIG || !calm(80)) return ws.close(4029, 'too-much'); if (this.host) this.say(this.host, `${id}\n${m}`); }); const left = () => this.out(id); ws.addEventListener('close', left); ws.addEventListener('error', left); return answer();
  }
  say(ws, m) { try { ws.send(m); } catch { /* just left */ } }
  out(id, close) { const g = this.guests.get(id); if (!g) return; this.guests.delete(id); if (close) try { g.close(4004, 'nobody'); } catch { /* gone */ } else if (this.host) this.say(this.host, '-' + id); }
}
