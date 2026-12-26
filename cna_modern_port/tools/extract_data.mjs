// Reads the raw number tables of the historical game (as exported by the
// JavaScript port, js_port/) and writes them as named, structured data.
//
//   node tools/extract_data.mjs ../js_port/src/games/sb2/generated/tables.js data/sb2
//   node tools/extract_data.mjs <...>/sb1/generated/tables.js data/sb1 <...>/sb2/generated/tables.js
//
// The JSON files are the source of truth from now on. The script stays here to
// document where every number came from; running it again must change nothing.
import { pathToFileURL } from 'node:url';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

// For the first game, whose tables are fewer, a third argument names the
// tables of the second: what the first does not have is taken from there. It
// belongs to things that do not exist in the first game, but every file keeps
// the same shape.
const [tablesPath, outDir, sparePath] = process.argv.slice(2);
const t = await import(pathToFileURL(resolve(tablesPath)));
const spare = sparePath ? await import(pathToFileURL(resolve(sparePath))) : {};
const borrowed = [];
const list = name => {
	if (t[name]) return Array.from(t[name]);
	if (!spare[name]) throw new Error('missing ' + name);
	borrowed.push(name);
	return Array.from(spare[name]);
};
process.on('exit', () => { if (borrowed.length) console.log('taken from the spare tables: ' + [...new Set(borrowed)].join(' ')); });
const range = (from, count) => Array.from({ length: count }, (_, i) => from + i);
const take = (name, count) => list(name).slice(0, count);

// --- JSON with one record per line -----------------------------------------
const inline = v => JSON.stringify(v).replace(/([,:])/g, '$1 ');
function save(file, value) {
	let text;
	if (Array.isArray(value)) text = '[\n' + value.map(v => '\t' + inline(v)).join(',\n') + '\n]\n';
	else text = '{\n' + Object.entries(value).map(([k, v]) => {
		if (Array.isArray(v) && v.length && typeof v[0] === 'object')
			return `\t${JSON.stringify(k)}: [\n` + v.map(e => '\t\t' + inline(e)).join(',\n') + '\n\t]';
		if (v && typeof v === 'object' && !Array.isArray(v))
			return `\t${JSON.stringify(k)}: {\n` + Object.entries(v).map(([a, b]) => `\t\t${JSON.stringify(a)}: ${inline(b)}`).join(',\n') + '\n\t}';
		return `\t${JSON.stringify(k)}: ${inline(v)}`;
	}).join(',\n') + '\n}\n';
	writeFileSync(`${outDir}/${file}`, text);
}

// --- Entities ---------------------------------------------------------------
const clip = (frames, ticks = 1, extra = {}) => ({ frames, ticks, ...extra });
const treasure = [...range(0, 11), ...range(0, 11).map(i => 11 - i)];
const patrol = (stem, turn, walk, o = {}) => ({
	left: list(`table_${stem}_left`).slice(0, walk),
	right: list(`table_${stem}_right`).slice(0, walk),
	turn_left: take(o.turn ?? `table_${stem}_turn2l`, turn),
	turn_right: take(o.turn ?? `table_${stem}_turn2r`, turn),
});
const E = (id, name, atlas, body = {}) => ({ id, name, ...(atlas ? { atlas } : {}), ...body });
const effect = (name, count, lifetime, ticks = 1) => ({ clip: clip(take(name, count), ticks), lifetime });
const entities = [
	E(1, 'lift'),
	E(2, 'floor_bomb', 'element', { clip: clip(range(12, 9), 2) }),
	E(3, 'ceiling_bomb', 'element', { clip: clip(range(48, 9), 2) }),
	E(4, 'bulldozer', 'element', { patrol: patrol('bulldozer', 22, 8) }),
	E(5, 'treasure', 'element', { clip: clip(treasure, 3) }),
	E(6, 'egg', 'element', { clip: clip(range(21, 8), 4) }),
	E(7, 'goal', 'element', { clip: clip(range(29, 8), 3) }),
	E(8, 'explosion', 'explosion', effect('table_explo1', 12, 36, 3)),
	E(9, 'explosion_vehicle', 'explosion', effect('table_explo2', 20, 20)),
	E(10, 'explosion_animal', 'explosion', effect('table_explo3', 20, 20)),
	E(11, 'explosion_fan', 'explosion', effect('table_explo4', 9, 9)),
	E(12, 'crate'),
	E(13, 'helicopter', 'element', { clip: clip([68]) }),
	E(14, 'splash', 'object', effect('table_plouf', 7, 14, 2)),
	E(15, 'bubbles', 'object', { clip: clip(list('table_blup'), 2) }),
	E(16, 'moving_bomb', 'element', { clip: clip(range(69, 9)) }),
	E(17, 'fish', 'element', { patrol: patrol('poisson', 48, 8) }),
	E(18, 'tomatoes'),
	E(19, 'jeep', 'element', { clip: clip([89]) }),
	E(20, 'bird', 'element', { patrol: patrol('oiseau', 10, 8) }),
	E(21, 'golden_key', 'element', { clip: clip(list('table_cle'), 3) }),
	E(22, 'opening_door'),
	E(23, 'glue_ball', 'element', { clip: clip([176]) }),
	E(24, 'skateboard', 'element', { clip: clip(list('table_skate')) }),
	E(25, 'shield', 'element', { clip: clip(list('table_shield'), 2) }),
	E(26, 'lollipop', 'element', { clip: clip(list('table_power'), 2) }),
	E(27, 'magic_trail', 'element', effect('table_magictrack', 24, 24)),
	E(28, 'tank', 'element', { clip: clip([167]) }),
	E(29, 'glue_ammo', 'element', { clip: clip([177]) }),
	E(30, 'invisibility_drink', 'element', { clip: clip([178]) }),
	E(31, 'charger', 'object', { clip: clip(list('table_charge'), 2) }),
	E(32, 'helicopter_enemy', null, { patrol: patrol('blupih', 26, 8) }),
	E(33, 'tank_enemy', null, { patrol: patrol('blupit', 24, 8) }),
	E(34, 'glued_enemy', 'element', { clip: clip(list('table_glu')) }),
	E(35, 'small_splash', 'object', effect('table_tiplouf', 3, 6, 2)),
	E(36, 'exhaust', 'element', effect('table_pollution', 8, 16, 2)),
	E(37, 'vanishing_enemy', 'element', effect('table_clear', 70, 70)),
	E(38, 'electrocuted_enemy', 'element', { ...effect('table_electro', 90, 90), intro: { atlas: 'blupi_3', until: 30 } }),
	E(39, 'treasure_trail', 'element', effect('table_tresortrack', 11, 11)),
	E(40, 'inverter', 'element', { clip: clip(list('table_invert'), 2) }),
	E(41, 'inverter_start', 'element', effect('table_invertstart', 8, 16, 2)),
	E(42, 'inverter_stop', 'element', effect('table_invertstop', 8, 16, 2)),
	E(43, 'inverter_spin', 'element', effect('table_invertpanel', 8, 50)),
	E(44, 'wasp', 'element', { patrol: patrol('guepe', 5, 6) }),
	E(46, 'hovercraft', 'element', { clip: clip([208]) }),
	E(47, 'conveyor_right', null, { clip: clip(list('table_chenille')) }),
	E(48, 'conveyor_left', null, { clip: clip(list('table_chenillei')) }),
	E(49, 'red_key', 'element', { clip: clip(list('table_cle1'), 3) }),
	E(50, 'green_key', 'element', { clip: clip(list('table_cle2'), 3) }),
	E(51, 'blue_key', 'element', { clip: clip(list('table_cle3'), 3) }),
	E(52, 'collapsing_bridge', 'object', effect('table_bridge', 157, 157)),
	E(53, 'tentacle', 'explosion', effect('table_tentacule', 45, 90, 2)),
	E(54, 'slime_creature', 'element', { patrol: patrol('creature', 200, 8, { turn: 'table_creature_turn2' }) }),
	E(55, 'dynamite', 'element', { clip: clip([252]) }),
	E(56, 'lit_dynamite', 'element', { clip: clip(list('table_dynamitef')) }),
	E(57, 'shield_trail', 'element', effect('table_shieldtrack', 20, 20)),
	E(58, 'invisibility_trail'),
	E(90, 'explosion_transform', 'explosion', effect('table_explo5', 12, 12)),
	E(91, 'explosion_balloon', 'explosion', effect('table_explo6', 6, 6)),
	E(92, 'explosion_teleport', 'explosion', effect('table_explo7', 128, 128)),
	E(93, 'explosion_spark', 'explosion', effect('table_explo8', 5, 5)),
	E(94, 'explosion_unused_9'),
	E(95, 'explosion_unused_10'),
	E(96, 'homing_bomb_asleep', 'element', { clip: clip(list('table_follow1')) }),
	E(97, 'homing_bomb_awake', 'element', { clip: clip(list('table_follow2')) }),
	E(98, 'glue_splash_1', 'explosion', effect('table_sploutch1', 10, 10)),
	E(99, 'glue_splash_2', 'explosion', effect('table_sploutch2', 13, 13)),
	E(100, 'glue_splash_3', 'explosion', effect('table_sploutch3', 18, 18)),
	E(200, 'player_bomb_1', 'blupi', { clip: clip(range(257, 6)) }),
	E(201, 'player_bomb_2', 'blupi_2', { clip: clip(range(257, 6)) }),
	E(202, 'player_bomb_3', 'blupi_3', { clip: clip(range(257, 6)) }),
	E(203, 'player_bomb_4', 'blupi_4', { clip: clip(range(257, 6)) }),
];
save('entities.json', entities);

// --- Blupi ------------------------------------------------------------------
const actionNames = {
	1: 'stand', 2: 'walk', 3: 'turn', 4: 'jump', 5: 'air', 6: 'crouch', 7: 'look_up', 8: 'vertigo', 9: 'recede', 10: 'advance',
	11: 'blown_up', 12: 'set', 13: 'win', 14: 'push', 15: 'helicopter_idle', 16: 'helicopter_fly', 17: 'helicopter_turn',
	18: 'swim_idle', 19: 'swim', 20: 'swim_turn', 21: 'surface_idle', 22: 'surface_swim', 23: 'surface_turn', 24: 'drown',
	25: 'jeep_idle', 26: 'jeep_drive', 27: 'jeep_turn', 28: 'pull_ready', 29: 'pull', 30: 'bye', 31: 'hang_idle', 32: 'hang_move',
	33: 'hang_turn', 34: 'hang_climb', 35: 'hidden', 36: 'bump', 37: 'skate_idle', 38: 'skate_ride', 39: 'skate_turn', 40: 'skate_jump',
	41: 'skate_air', 42: 'skate_take', 43: 'skate_drop', 44: 'phew_water', 45: 'phew_push', 46: 'place_bomb', 47: 'shrug', 48: 'scared',
	49: 'eat_lollipop', 50: 'tank_idle', 51: 'tank_drive', 52: 'tank_turn', 53: 'tank_fire', 54: 'glued', 55: 'drink', 56: 'charge',
	57: 'electrocuted', 58: 'helicopter_fire', 59: 'air_turn', 60: 'walk_stop', 61: 'land', 62: 'land_bounce', 63: 'mock', 64: 'mock_back',
	65: 'phew_hang', 66: 'balloon', 67: 'hover_idle', 68: 'hover_drive', 69: 'hover_turn', 70: 'recede_quick', 71: 'advance_quick',
	72: 'crushed_idle', 73: 'crushed_walk', 74: 'teleport', 75: 'dead_angel', 76: 'dead_lava', 77: 'dead_saw', 78: 'dead_5', 79: 'dead_6',
	80: 'dead_7', 81: 'dead_8', 82: 'switch', 83: 'mock_creature', 84: 'refuse', 85: 'skate_slow', 86: 'take_dynamite', 87: 'place_dynamite',
};
const animations = {};
for (let i = 0, b = list('table_blupi'); b[i] !== 0; i += b[i + 1] + 3) {
	if (b[i] === -1) continue; // Padding between two records.
	const name = actionNames[b[i]];
	if (!name) throw new Error('unnamed action ' + b[i]);
	if (animations[name]) continue; // The game takes the first record of an action.
	animations[name] = { id: b[i], ...(b[i + 2] ? { hold_after: b[i + 2] } : {}), frames: b.slice(i + 3, i + 3 + b[i + 1]) };
}
save('player.json', {
	animations,
	mirror: list('table_mirror'),
	walk_speed: list('table_vitesse_march'),
	swim_speed: list('table_vitesse_nage'),
	surface_speed: list('table_vitesse_surf'),
	auras: {
		shield: list('table_shield_blupi'), shield_loop: list('table_shieldloop'), magic_loop: list('table_magicloop'),
	},
});

// --- Tiles --------------------------------------------------------------------
const quart = list('table_decor_quart');
const tiles = range(0, quart.length / 16).map(id => {
	const cells = quart.slice(id * 16, id * 16 + 16).map(v => (v ? '#' : '.'));
	const rows = range(0, 4).map(r => cells.slice(r * 4, r * 4 + 4).join(''));
	return rows.join('/');
});
const lines = {};
for (let i = 0; i < tiles.length; i++) (lines[tiles[i]] ??= []).push(i);
const ranges = ids => { // [1,2,3,7] -> "1-3 7"
	const out = [];
	for (let i = 0; i < ids.length;) { let j = i; while (ids[j + 1] === ids[j] + 1) j++; out.push(i === j ? `${ids[i]}` : `${ids[i]}-${ids[j]}`); i = j + 1; }
	return out.join(' ');
};
const loop = (name, ticks, o = {}) => ({ frames: list(name), ticks, ...o });
save('tiles.json', {
	count: tiles.length,
	solid_shapes: Object.fromEntries(Object.entries(lines).filter(([k]) => k !== '..../..../..../....').map(([k, v]) => [k, ranges(v)])),
	animations: {
		lava: loop('table_decor_lave', 3, { spread: true }),
		slime_trap: loop('table_decor_piege1', 4, { spread: true }),
		slime_trap_excited: loop('table_decor_piege2', 2, { spread: true }),
		slime_drip: loop('table_decor_goutte', 2, { spread: true }),
		crusher: loop('table_decor_ecraseur', 3),
		saw: loop('table_decor_scie', 1, { spread: true }),
		vanishing_block: loop('table_decor_temp', 4),
		water_surface: loop('table_decor_eau1', 3, { spread: true }),
		water: loop('table_decor_eau2', 3, { spread: true }),
		lightning: loop('table_decor_blitz', 1, { spread: true }),
		wind_left: loop('table_decor_ventg', 1), wind_right: loop('table_decor_ventd', 1),
		wind_up: loop('table_decor_venth', 1), wind_down: loop('table_decor_ventb', 1),
		fan_left: loop('table_decor_ventillog', 2), fan_right: loop('table_decor_ventillod', 2),
		fan_up: loop('table_decor_ventilloh', 2), fan_down: loop('table_decor_ventillob', 2),
		spring: loop('table_ressort', 2),
		sea_background: loop('table_marine', 3),
	},
	lightning_strikes: list('table_blitz').filter(v => v !== -1),
	// Which variant of a tile has which open sides: bit 0 below, 1 above, 2 right, 3 left.
});

// --- Camera shakes, tutorial ---------------------------------------------------
const shakes = {}, shakeNames = { 1: 'blast', 2: 'heavy_blast', 3: 'unused_3', 4: 'unused_4', 5: 'balloon' };
for (let i = 0, a = list('table_decor_action'); a[i]; i += 2 + a[i + 1] * 2)
	shakes[shakeNames[a[i]]] = { id: a[i], offsets: range(0, a[i + 1]).map(k => [a[i + 2 + k * 2], a[i + 3 + k * 2]]) };
save('camera.json', { shakes });
const tut = list('table_tutorial'), hints = [];
for (let i = 0; tut[i] !== -1; i += 6)
	hints.push({ columns: [tut[i], tut[i + 1]], rows: [tut[i + 2], tut[i + 3]], ...(tut[i + 4] !== -1 ? { treasures: tut[i + 4] } : {}), text: tut[i + 5] });
save('tutorial.json', hints);

// --- Atlases --------------------------------------------------------------------
const atlas = name => {
	const a = list(name), out = [];
	for (let i = 1; i + 6 <= a.length; i += 6) out.push(a.slice(i, i + 6));
	return { header: a[0], sprites: out };
};
for (const [file, table] of Object.entries({ blupi: 'table_icon_blupi', object: 'table_icon_object', element: 'table_icon_element', explosion: 'table_icon_explo' })) {
	const a = atlas(table);
	save(`atlas_${file}.json`, { count: a.header, sprites: a.sprites });
}
