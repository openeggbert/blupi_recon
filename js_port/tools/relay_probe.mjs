#!/usr/bin/env node
// The JS port's relay client and session layer against a running server (no browser, so no Origin):
// two clients, a room, a hosted session, a join, a reliable message each way. Usage: node --experimental-websocket js_port/tools/relay_probe.mjs wss://host/
import { RelayClient } from '../src/net/relay.js';
import { Session } from '../src/net/session.js';
const url = process.argv[2];
const compat = 'blupi-sdl3/sb1/blupi/53423155.2/3568eac869acb68d';
const a = new RelayClient(() => {}), b = new RelayClient(() => {});
const pump = async (ms, ...ss) => { for (let t = 0; t < ms; t += 10) { for (const s of ss) s.service(); await new Promise((r) => setTimeout(r, 10)); } };
await a.connect(url, '', compat);
const room = await a.createRoom();
await b.connect(url, '', compat);
await b.joinRoom(room);
const sa = new Session(0x53423155, 2, a), sb = new Session(0x53423155, 2, b);
sa.setContent(0x3568eac869acb68dn); sb.setContent(0x3568eac869acb68dn);
const created = await sa.create('JSTEST', 'Host');
await pump(500, sa);
const list = await sb.list();
const joining = sb.join(list[0], 'Client');
await pump(1500, sa, sb);
const joined = await joining;
const msg = new Uint8Array(28); msg[0] = 28; msg[1] = 2; msg[4] = sb.id;
sb.send(msg, true);
const back = new Uint8Array(12); back[0] = 12; back[1] = 3;
sa.send(back, true);
await pump(1500, sa, sb);
console.log(JSON.stringify({ url, room: String(room).slice(0, 5) + '…', created, listed: list.length, joined, hostMembers: sa.members.filter(Boolean).length,
    hostGot: sa.incoming.length, clientGot: sb.incoming.length }));
sa.close(); sb.close(); a.disconnect(); b.disconnect();
process.exit(0);
