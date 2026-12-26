# Writes data/sb1/editor.json. The editor of the first game has the tools of
# the second (those it has at all) in other menus; so each tool is taken from
# data/sb2/editor.json by its button, and put where the table of screens in the
# first game's event.cpp has it. Lifts choose their looks otherwise, and fewer
# tiles join their neighbours.
import json, os, re, subprocess
HERE = os.path.dirname(os.path.abspath(__file__))
MODERN = os.path.dirname(HERE) + '/'
RECON = os.path.dirname(os.path.dirname(HERE)) + '/'

s = open(RECON + 'src/event.cpp', encoding='cp1252').read()
def table():
    a = s.index('{', s.index('table[] =')); d = 0
    for p in range(a, len(s)):
        if s[p] == '{': d += 1
        if s[p] == '}':
            d -= 1
            if d == 0: break
    b = re.sub(r'//[^\n]*', '', s[a:p + 1])
    toks = re.findall(r'"[^"]*"|\{|\}|-?0x[0-9a-fA-F]+|-?\d+|\w+', b); pos = 0
    def parse():
        nonlocal pos
        if toks[pos] == '{':
            pos += 1; out = []
            while toks[pos] != '}': out.append(parse())
            pos += 1; return out
        t = toks[pos]; pos += 1
        if t[0] == '"': return t[1:-1]
        return {'TRUE': 1, 'FALSE': 0}[t] if t in ('TRUE', 'FALSE') else int(t, 0)
    return [x for x in parse() if len(x) > 1]
BUILD, FIRST_MENU, LAST_MENU = 1526, 1044, 1054
menus = {}
for phase in table():
    if phase[0] != BUILD: continue
    for b in phase[4]:
        if len(b) > 1 and FIRST_MENU <= b[0] <= LAST_MENU:
            menus[b[0] - FIRST_MENU] = list(zip(b[2][1:1 + b[2][0]], b[5][1:1 + b[5][0]]))

second = json.load(open(MODERN + 'data/sb2/editor.json'))
by_button = {}
for g in second['groups']:
    for t in g['tools']: by_button.setdefault((t['button'], t['tip']), t)

tables = json.loads(subprocess.run(['node', '-e', "import('" + RECON + "js_port/src/games/sb1/generated/tables.js').then(t=>console.log(JSON.stringify(Object.fromEntries(Object.entries(t).filter(([k])=>k.startsWith('table_')).map(([k,v])=>[k,Array.from(v)])))))"],
    capture_output=True, text=True, check=True).stdout)
looks = lambda name: tables[name][1:1 + tables[name][0]]
tile_count = len(json.loads(subprocess.run(['node', '-e', "import('" + RECON + "js_port/src/games/sb1/generated/tables.js').then(t=>console.log(JSON.stringify(Array.from(t.table_decor_quart))))"],
    capture_output=True, text=True, check=True).stdout)) // 16

# CDecor::PlaceDecor4 of the first game: which looks a lift can have, by the tool chosen last in the third and fourth menu.
lift_looks = {'3 6': looks('table_36848'), '4': looks('table_36888'), '5': looks('table_368a8'), '7 9': looks('table_368c0'), '8': looks('table_368e0'),
    '21': looks('table_36908'), '22': looks('table_36980'), '23': looks('table_36928'), '24': looks('table_36950'), '27': looks('table_36968'), 'other': looks('table_368f8')}

# What the second game has not, or has otherwise.
by_button[(31, 1017)] = {'name': 'dream', 'button': 31, 'tip': 1017, 'type': 'tiles', 'variants': [], 'random': True}
crate = lambda sprite: {'kind': 'crate', 'atlas': 'object', 'sprite': sprite}
changed = {'secret_wooden_case': {'variants': [crate(sprite) for sprite in looks('table_369c8')]}}

# Tools that only put tiles: the first game's own code says which (CDecor::PlaceDecor1 to 7).
code = open(RECON + 'src/decdesign.cpp', encoding='cp1252').read().replace('\r', '')
tiles_of = {}
for menu in range(1, 8):
    a = code.index('void CDecor::PlaceDecor%d(' % menu); body = code[a:code.index('\n}\n', a)]
    parts = re.split(r'if \(index == (\d+)\)', body)
    for i in range(1, len(parts), 2):
        m = re.search(r'::PlaceDecor\(&icon, (\w+), &m_lastDecorIndexes\[\d+\], fwKeys, bMix, (TRUE|FALSE)\)', parts[i + 1])
        if m: tiles_of[(menu, int(parts[i]))] = tables[m.group(1)][1:1 + tables[m.group(1)][0]]

names = ['eraser', 'background', 'blocks', 'rocks', 'machines', 'useful_things', 'dangers', 'doors']
groups = []
for k in sorted(menus):
    tools = []
    for index, (icon, tip) in enumerate(menus[k]):
        tool = by_button.get((icon + 6, tip))
        if tool is None: raise SystemExit('the second game has no tool with button %d and tip %d' % (icon + 6, tip))
        tool = {**tool, **changed.get(tool['name'], {})}
        if (k, index) in tiles_of and tool['type'] == 'tiles': tool['variants'] = tiles_of[(k, index)]
        # The tiles around are fitted after every tool of a menu, or after none of it (the end of PlaceDecor1 to 7).
        if tool['type'] in ('tiles', 'object'):
            tool.pop('borders', None)
            if k in (1, 4): tool['borders'] = False
        if tool['type'] == 'object' and k == 4: tool['dragged'] = False      # PlaceDecor4 does nothing while the mouse is dragged.
        tools.append(tool)
    groups.append({'name': names[k], **({'lift_looks': {2: 0, 3: 20}[k]} if k in (2, 3) else {}), 'tools': tools})

def known(ranges):          # "1-3 7" without what the first game does not have
    out = []
    for part in ranges.split():
        a, _, b = part.partition('-') if not part.startswith('-') else (part, '', '')
        a = int(a); b = int(b) if b else a
        if a >= tile_count: continue
        b = min(b, tile_count - 1)
        out.append(str(a) if a == b else '%d-%d' % (a, b))
    return ' '.join(out)
borders = second['borders']
first_borders = {
    'families': borders['families'][:5],
    'looks': [l for l in borders['looks'] if l['tile'] < tile_count and all(x < tile_count for x in l['looks'])],
    'coverings': [],
    'joined_only_to_each_other': [],
    'closed_sides': {sides: known(tiles) for sides, tiles in borders['closed_sides'].items()},
    'looks_stand_for_themselves': True,
}
# The doors of missions join nothing in the first game (CDecor::IsRightBorder).
sides = first_borders['closed_sides']
sides['top bottom'] = ' '.join(t for t in sides['top bottom'].split() if t not in ('182', '183'))
sides[''] += ' 182 183'

def dump(o): return json.dumps(o, ensure_ascii=False)
with open(MODERN + 'data/sb1/editor.json', 'w') as f:
    f.write('{\n"comment": "The build screen of the first game. Made by tools/derive_sb1_editor.py; see data/sb2/editor.json.",\n"groups": [\n')
    for i, g in enumerate(groups):
        head = {k: v for k, v in g.items() if k != 'tools'}
        f.write('\t' + dump(head)[:-1] + ', "tools": [\n' + ',\n'.join('\t\t' + dump(t) for t in g['tools']) + '\n\t]}' + (',' if i + 1 < len(groups) else '') + '\n')
    f.write('],\n"lift_looks": {\n' + ',\n'.join('\t%s: %s' % (dump(k), dump(v)) for k, v in lift_looks.items()) + '\n},\n')
    f.write('"borders": {\n' + ',\n'.join('\t%s: %s' % (dump(k), dump(v)) for k, v in first_borders.items()) + '\n}\n}\n')
print(len(groups), 'menus,', sum(len(g['tools']) for g in groups), 'tools,', tile_count, 'tiles')
