// Multiplayer bytes: the relay client's address and room handling, the session envelope and the
// game-protocol validation, against the SDL3 port's formats.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serverUrl, roomId, roomIdText, invite, RELAY_PORT } from '../src/net/relay.js';
import { Session } from '../src/net/session.js';
import { SB1, SB2 } from '../src/net/game_protocol.js';

test('server addresses as the port reads them', () => {
    assert.equal(RELAY_PORT, 51325);
    assert.equal(serverUrl('fds.openeggbert.com', false), 'ws://fds.openeggbert.com:51325/');
    assert.equal(serverUrl('fds.openeggbert.com', true), 'wss://fds.openeggbert.com/');
    assert.equal(serverUrl('ws://127.0.0.1:4000', false), 'ws://127.0.0.1:4000/');
    assert.equal(serverUrl('wss://example.org/relay', false), 'wss://example.org/relay');
    assert.equal(serverUrl('http://example.org', false), null);
    assert.equal(serverUrl('host:99999', false), null);
});

test('room IDs: the server\'s alphabet, case and look-alikes folded', () => {
    assert.equal(roomId('j48d7-32qkn-y1f2c-mdjx5'), 'J48D732QKNY1F2CMDJX5');
    assert.equal(roomId('O0000 IIIII LLLLL 11111'), '00000111111111111111');
    assert.equal(roomId('ABCDE'), null);
    assert.equal(roomId('UUUUU-UUUUU-UUUUU-UUUUU'), null);   // U is not in the alphabet
    assert.equal(roomIdText('J48D732QKNY1F2CMDJX5'), 'J48D7-32QKN-Y1F2C-MDJX5');
    const i = invite('https://example.org/blupi/?server=ws%3A%2F%2F127.0.0.1%3A4000&room=J48D7-32QKN-Y1F2C-MDJX5');
    assert.equal(i.room, 'J48D7-32QKN-Y1F2C-MDJX5');   // written as the server writes it
    assert.equal(i.server, 'ws://127.0.0.1:4000');
    assert.equal(invite('join me: j48d7-32qkn-y1f2c-mdjx5 !').room, 'J48D7-32QKN-Y1F2C-MDJX5');
    assert.equal(invite('nothing here'), null);
});

test('session envelope: 44-byte little-endian header, unsigned epoch', () => {
    const s = new Session(SB1.protocol, 2, null);
    s.setContent(0x3568eac869acb68dn);
    s.epoch = 0xfedcba98;
    s.tick = 7;
    const b = s.packet(5, 2, 3, new Uint8Array([0xaa, 0xbb]));
    const dv = new DataView(b.buffer);
    assert.equal(b.length, 46);
    assert.equal(dv.getUint32(0, true), 0x4e455431);
    assert.equal(dv.getUint32(4, true), 0x53423155);
    assert.equal(dv.getUint32(8, true), 2);
    assert.equal(dv.getUint32(12, true), 5);
    assert.equal(dv.getUint32(16, true), 0xfedcba98);
    assert.equal(dv.getUint32(20, true), 2);
    assert.equal(dv.getUint32(24, true), 3);
    assert.equal(dv.getUint32(28, true), 7);
    assert.equal(dv.getUint32(32, true), 2);
    assert.equal(dv.getBigUint64(36, true), 0x3568eac869acb68dn);
    assert.deepEqual([...b.subarray(44)], [0xaa, 0xbb]);
    assert.equal(SB2.protocol, 0x53423255);
});
