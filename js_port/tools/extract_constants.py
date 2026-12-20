#!/usr/bin/env python3
"""Extracts the games' constants and static data tables into JavaScript modules.

Only data is extracted, never logic: the object-like macros of the game's headers (def.h,
resource.h, decor.h, ...) and of the SDL3 port's Win32 declaration headers, with the values the
compiler gives them in the port's compile context, and the file-scope data tables of the
historical TUs (decblock.cpp, pixtables.h, texttables.h, event.cpp, ...). Values come from Clang's
AST of the unchanged sources (`clang++ -Xclang -ast-dump=json`), so they are what the C++ compiler
sees after every #define/#undef. The game modules that use them are written by hand.

    python3 js_port/tools/extract_constants.py --game sb1
    python3 js_port/tools/extract_constants.py --game sb2

Writes js_port/src/games/<game>/generated/{constants,tables}.js. Scratch files go to
scratch/js_port_extract/ (ignored).
"""
import argparse
import json
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SCRATCH = os.path.join(ROOT, 'scratch', 'js_port_extract')
COMPAT = os.path.join(ROOT, 'port', 'common', 'compat', 'include')

GAMES = {
    'sb1': {
        'src': 'src',
        'switches': 'port/games/sb1/game/port_switches.h',
        'case': 'build/port-linux/compat_case',
        'headers': ['def.h', 'resource.h', 'misc.h', 'pixmap.h', 'sound.h', 'jauge.h', 'network.h',
                    'decor.h', 'movie.h', 'button.h', 'menu.h', 'event.h', 'text.h', 'dectables.h',
                    'obstacle.h', 'wave.h'],
        'tables': ['decblock.cpp', 'dectables.cpp', 'event.cpp', 'menu.cpp', 'text.cpp', 'decor.cpp',
                   'decblupi.cpp', 'decmove.cpp', 'decdesign.cpp', 'decnet.cpp', 'button.cpp', 'jauge.cpp'],
        'defines': [],
    },
    'sb1june': {
        'src': 'games/sb1-blupi-demo/src',
        'switches': 'port/games/sb1/game/port_switches.h',
        'case': 'build/port-linux/compat_case',
        'headers': ['def.h', 'resource.h', 'misc.h', 'pixmap.h', 'sound.h', 'jauge.h', 'network.h',
                    'decor.h', 'movie.h', 'button.h', 'menu.h', 'event.h', 'text.h', 'dectables.h',
                    'obstacle.h', 'wave.h'],
        'tables': ['decblock.cpp', 'dectables.cpp', 'event.cpp', 'menu.cpp', 'text.cpp', 'decor.cpp',
                   'decblupi.cpp', 'decmove.cpp', 'decdesign.cpp', 'decnet.cpp', 'button.cpp', 'jauge.cpp'],
        'defines': [],
        'out': 'js_port/src/games/sb1/editions/june_generated',
    },
    'sb2': {
        'src': 'games/sb2/src',
        'switches': 'port/games/sb2/game/port_switches.h',
        'case': 'build/port-linux/games/sb2/compat_case',
        'headers': ['def.h', 'resource.h', 'misc.h', 'pixmap.h', 'sound.h', 'jauge.h', 'network.h',
                    'decor.h', 'movie.h', 'button.h', 'menu.h', 'event.h', 'text.h', 'dectables.h',
                    'obstacle.h', 'wave.h'],
        # '@' marks a path from the repository root (the port's derivative of event.cpp holds both
        # editions' phase tables).
        'tables': ['decblock.cpp', 'dectables.cpp', '@port/games/sb2/game/event.cpp', 'menu.cpp', 'text.cpp',
                   'decor.cpp', 'decblupi.cpp', 'decmove.cpp', 'decdesign.cpp', 'decnet.cpp', 'button.cpp',
                   'jauge.cpp'],
        'includes': ['port/games/sb2', 'port/common'],
        'defines': [],
    },
}


def clang_args(game, src_dir):
    g = GAMES[game]
    return ['clang++', '-fsyntax-only', '-std=c++17', '-fsigned-char', '-w', '-fms-extensions',
            '-ferror-limit=0',
            '-include', os.path.join(COMPAT, 'port_hist_stdio.h'),
            '-include', os.path.join(COMPAT, 'port_forced.h'),
            '-include', os.path.join(ROOT, g['switches']),
            '-I' + COMPAT, '-I' + os.path.join(ROOT, g['case']), '-I' + src_dir] + \
        ['-I' + os.path.join(ROOT, i) for i in g.get('includes', [])] + \
        ['-D' + d for d in g['defines']]


def ast_objects(text):
    dec = json.JSONDecoder()
    i, n = 0, len(text)
    while i < n:
        while i < n and text[i].isspace():
            i += 1
        if i >= n:
            break
        obj, i = dec.raw_decode(text, i)
        yield obj


# --- expression evaluation over the AST ------------------------------------------------------

INT_TYPES = {
    'char': (8, True), 'signed char': (8, True), 'unsigned char': (8, False), 'BYTE': (8, False),
    'short': (16, True), 'unsigned short': (16, False), 'WORD': (16, False),
    'int': (32, True), 'unsigned int': (32, False), 'long': (32, True), 'unsigned long': (32, False),
    'BOOL': (32, True), 'UINT': (32, False), 'DWORD': (32, False), 'LONG': (32, True),
    'long long': (64, True), 'unsigned long long': (64, False), 'bool': (1, False),
    'COLORREF': (32, False), 'WPARAM': (64, False), 'LPARAM': (64, True), 'HRESULT': (32, True),
}


def type_of(node):
    t = node.get('type', {})
    return t.get('desugaredQualType') or t.get('qualType', '')


def wrap(value, qual):
    q = qual.replace('const ', '').strip()
    info = INT_TYPES.get(q)
    if info is None:
        return value
    bits, signed = info
    if bits == 1:
        return 1 if value else 0
    value &= (1 << bits) - 1
    if signed and value >= 1 << (bits - 1):
        value -= 1 << bits
    return value


def c_div(a, b):
    q = abs(a) // abs(b)
    return q if (a >= 0) == (b >= 0) else -q


def c_mod(a, b):
    return a - b * c_div(a, b)


def decode_c_string(lit):
    assert lit.startswith('"') and lit.endswith('"'), lit
    s = lit[1:-1]
    out = bytearray()
    i = 0
    while i < len(s):
        ch = s[i]
        if ch != '\\':
            b = ord(ch)
            if b > 0x7f:
                raise ValueError('non-ASCII string literal: ' + lit)
            out.append(b)
            i += 1
            continue
        i += 1
        e = s[i]
        simple = {'n': 10, 't': 9, 'r': 13, '0': 0, '\\': 92, '"': 34, "'": 39, 'a': 7, 'b': 8, 'f': 12, 'v': 11}
        if e == 'x':
            j = i + 1
            while j < len(s) and s[j] in '0123456789abcdefABCDEF':
                j += 1
            out.append(int(s[i + 1:j], 16) & 0xff)
            i = j
        elif e in '01234567':
            j = i
            while j < len(s) and j < i + 3 and s[j] in '01234567':
                j += 1
            out.append(int(s[i:j], 8) & 0xff)
            i = j
        else:
            out.append(simple[e])
            i += 1
    return bytes(out)


class Evaluator:
    def __init__(self, records):
        self.records = records   # record type name -> [(field, qualType)]

    def zero(self, qual):
        q = qual.replace('const ', '').strip()
        m = re.match(r'^(.*?)\s*\[(\d+)\]((?:\[\d+\])*)$', q)
        if m:
            inner = m.group(1) + m.group(3)
            n = int(m.group(2))
            if m.group(1).strip() in ('char', 'signed char', 'unsigned char') and not m.group(3):
                return b'\0' * n
            return [self.zero(inner) for _ in range(n)]
        if q in self.records:
            return [self.zero(t) for _, t in self.records[q]]
        if q.startswith('struct ') and q[7:] in self.records:
            return [self.zero(t) for _, t in self.records[q[7:]]]
        if q in INT_TYPES or q.endswith('*'):
            return 0
        raise ValueError('cannot zero-initialise ' + qual)

    def value(self, node):
        k = node['kind']
        inner = node.get('inner', [])
        if k == 'IntegerLiteral':
            return wrap(int(node['value']), type_of(node))
        if k == 'CharacterLiteral':
            return wrap(int(node['value']), type_of(node))
        if k == 'ConstantExpr' and 'value' in node:
            return int(node['value'])
        if k in ('ParenExpr', 'ConstantExpr', 'ExprWithCleanups', 'MaterializeTemporaryExpr'):
            return self.value(inner[0])
        if k in ('ImplicitCastExpr', 'CStyleCastExpr', 'CXXFunctionalCastExpr', 'CXXStaticCastExpr'):
            v = self.value(inner[0])
            if node.get('castKind') in ('ArrayToPointerDecay', 'NoOp', 'LValueToRValue'):
                return v
            return wrap(v, type_of(node)) if isinstance(v, int) else v
        if k == 'UnaryOperator':
            v = self.value(inner[0])
            op = node['opcode']
            r = {'-': -v, '+': v, '~': ~v, '!': int(not v)}[op]
            return wrap(r, type_of(node))
        if k == 'BinaryOperator':
            a, b = self.value(inner[0]), self.value(inner[1])
            op = node['opcode']
            ops = {
                '+': lambda: a + b, '-': lambda: a - b, '*': lambda: a * b, '/': lambda: c_div(a, b),
                '%': lambda: c_mod(a, b), '<<': lambda: a << b, '>>': lambda: a >> b, '&': lambda: a & b,
                '|': lambda: a | b, '^': lambda: a ^ b, '&&': lambda: int(bool(a) and bool(b)),
                '||': lambda: int(bool(a) or bool(b)), '==': lambda: int(a == b), '!=': lambda: int(a != b),
                '<': lambda: int(a < b), '>': lambda: int(a > b), '<=': lambda: int(a <= b), '>=': lambda: int(a >= b),
            }
            return wrap(ops[op](), type_of(node))
        if k == 'ConditionalOperator':
            return self.value(inner[1]) if self.value(inner[0]) else self.value(inner[2])
        if k == 'StringLiteral':
            return decode_c_string(node['value'])
        if k == 'ImplicitValueInitExpr':
            return self.zero(type_of(node))
        if k == 'InitListExpr':
            qual = type_of(node).replace('const ', '').strip()
            m = re.match(r'^(.*?)\s*\[(\d+)\]((?:\[\d+\])*)$', qual)
            # Clang's JSON writes an array filler as "array_filler": [filler, element0, element1, ...]
            # (the elements follow the filler in the same list, without an "inner" key).
            filler = None
            if 'array_filler' in node:
                filler = node['array_filler'][0] if node['array_filler'] else None
                inner = list(node['array_filler'][1:]) + list(inner)
            items = [self.value(x) for x in inner]
            if m:
                n = int(m.group(2))
                elem = m.group(1) + m.group(3)
                if 'array_filler' in node:
                    fill = self.value(filler) if filler is not None else self.zero(elem)
                    while len(items) < n:
                        items.append(fill)
                while len(items) < n:
                    items.append(self.zero(elem))
                if m.group(1).strip() in ('char', 'signed char', 'unsigned char') and not m.group(3) and \
                        all(isinstance(x, int) for x in items):
                    return items
            return items
        if k == 'DeclRefExpr':
            ref = node.get('referencedDecl', {})
            raise ValueError('reference to ' + ref.get('name', '?'))
        if k == 'UnaryExprOrTypeTraitExpr':
            raise ValueError('sizeof')
        raise ValueError('unsupported node ' + k)


def collect_records(objs):
    records = {}
    for o in objs:
        walk_records(o, records, None)
    return records


def walk_records(node, records, typedef_name):
    if not isinstance(node, dict):
        return
    k = node.get('kind')
    if k == 'TypedefDecl':
        for c in node.get('inner', []):
            walk_records(c, records, node.get('name'))
        return
    if k in ('RecordType', 'ElaboratedType'):
        for c in node.get('inner', []):
            walk_records(c, records, typedef_name)
        return
    if k == 'RecordDecl' and node.get('completeDefinition'):
        fields = [(f['name'], type_of(f)) for f in node.get('inner', []) if f.get('kind') == 'FieldDecl']
        if node.get('name'):
            records[node['name']] = fields
        if typedef_name:
            records[typedef_name] = fields
    for c in node.get('inner', []):
        if isinstance(c, dict) and c.get('kind') in ('RecordDecl', 'TypedefDecl'):
            walk_records(c, records, None)


# --- output -----------------------------------------------------------------------------------

def js_value(v, qual):
    q = qual.replace('const ', '').strip()
    m = re.match(r'^(.*?)\s*\[(\d+)\]((?:\[\d+\])*)$', q)
    if isinstance(v, bytes):
        return js_string(v)
    if m and isinstance(v, list):
        base = m.group(1).strip()
        elem = m.group(1) + m.group(3)
        if not m.group(3) and base in INT_TYPES and all(isinstance(x, int) for x in v):
            bits, signed = INT_TYPES[base]
            arr = {(8, True): 'Int8Array', (8, False): 'Uint8Array', (16, True): 'Int16Array',
                   (16, False): 'Uint16Array', (32, True): 'Int32Array', (32, False): 'Uint32Array'}[(bits, signed)]
            return 'new %s([%s])' % (arr, ', '.join(str(x) for x in v))
        return '[' + ', '.join(js_value(x, elem) for x in v) + ']'
    if isinstance(v, list):
        return '[' + ', '.join(js_value(x, 'struct') for x in v) + ']'
    return str(v)


def js_string(b):
    # The C string up to its NUL, as a byte string.
    b = b.split(b'\0', 1)[0]
    out = "'"
    for ch in b:
        if ch == 0x27:
            out += "\\'"
        elif ch == 0x5c:
            out += '\\\\'
        elif 0x20 <= ch < 0x7f:
            out += chr(ch)
        else:
            out += '\\x%02x' % ch
    return out + "'"


def run(cmd, cwd=ROOT):
    return subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, errors='replace')


def extract_constants(game):
    g = GAMES[game]
    src_dir = os.path.join(ROOT, g['src'])
    names = []
    seen = set()
    sources = [os.path.join(src_dir, h) for h in g['headers']] + \
        [os.path.join(COMPAT, f) for f in sorted(os.listdir(COMPAT)) if f.endswith('.h')]
    origin = {}
    for path in sources:
        if not os.path.exists(path):
            continue
        with open(path, 'rb') as f:
            text = f.read().decode('latin-1')
        for m in re.finditer(r'^[ \t]*#[ \t]*define[ \t]+([A-Za-z_]\w*)(?!\()', text, re.M):
            n = m.group(1)
            if n not in seen and not n.startswith('_') and not n.endswith('_H') and n not in ('DEF_H',):
                seen.add(n)
                names.append(n)
                origin[n] = os.path.relpath(path, ROOT)
    os.makedirs(SCRATCH, exist_ok=True)
    probe = os.path.join(SCRATCH, game + '_constants.cpp')
    good = list(names)
    for attempt in range(6):
        with open(probe, 'w') as f:
            for h in g['headers']:
                if os.path.exists(os.path.join(src_dir, h)):
                    f.write('#include "%s"\n' % h)
            f.write('\n')
            first_line = 2 + len(g['headers'])
            lines = {}
            for i, n in enumerate(good):
                f.write('#ifdef %s\nlong long v__%s = (long long)(%s);\n#endif\n' % (n, n, n))
                lines[first_line + 3 * i + 1] = n
        r = run(clang_args(game, src_dir) + [probe])
        bad = set()
        for line in r.stderr.splitlines():
            m = re.match(re.escape(probe) + r':(\d+):\d+: error', line)
            if m:
                ln = int(m.group(1))
                for d in (0, 1, -1):
                    if ln + d in lines:
                        bad.add(lines[ln + d])
                        break
        if not bad and r.returncode == 0:
            break
        if not bad:
            sys.exit('constants probe failed:\n' + r.stderr[:4000])
        good = [n for n in good if n not in bad]
    r = run(clang_args(game, src_dir) + ['-Xclang', '-ast-dump=json', '-Xclang', '-ast-dump-filter=v__', probe])
    values = {}
    ev = Evaluator({})
    for o in ast_objects(r.stdout):
        if o.get('kind') != 'VarDecl' or not o.get('name', '').startswith('v__'):
            continue
        try:
            values[o['name'][3:]] = ev.value(o['inner'][0])
        except ValueError:
            pass
    return [(n, values[n], origin[n]) for n in good if n in values]


def extract_tables(game):
    g = GAMES[game]
    src_dir = os.path.join(ROOT, g['src'])
    tables = {}
    order = []
    for tu in g['tables']:
        path = os.path.join(ROOT, tu[1:]) if tu.startswith('@') else os.path.join(src_dir, tu)
        if not os.path.exists(path):
            continue
        r = run(clang_args(game, src_dir) + ['-Xclang', '-ast-dump=json', path])
        if r.returncode != 0:
            sys.exit('AST of %s failed:\n%s' % (tu, r.stderr[:2000]))
        objs = list(ast_objects(r.stdout))
        records = {}
        top = objs[0]
        walk_records(top, records, None)
        ev = Evaluator(records)
        current_file = None
        for d in top.get('inner', []):
            loc = d.get('loc', {})
            if 'file' in loc:
                current_file = loc['file']
            elif 'spellingLoc' in loc and 'file' in loc['spellingLoc']:
                current_file = loc['spellingLoc']['file']
            if d.get('kind') != 'VarDecl' or 'inner' not in d:
                continue
            if current_file is None:
                continue
            cf = os.path.abspath(current_file)
            if not cf.startswith(src_dir + os.sep) and cf != os.path.abspath(path):
                continue
            name = d['name']
            qual = type_of(d)
            if '[' not in qual:
                continue
            if name in tables:
                continue
            try:
                init = [x for x in d['inner'] if not x['kind'].endswith('Comment') and not x['kind'].endswith('Attr')]
                v = ev.value(init[-1])
            except ValueError as e:
                print('skip %s (%s): %s' % (name, tu, e), file=sys.stderr)
                continue
            tables[name] = (v, qual, os.path.relpath(current_file, ROOT))
            order.append(name)
    return [(n,) + tables[n] for n in order]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--game', choices=sorted(GAMES), required=True)
    args = ap.parse_args()
    out_dir = os.path.join(ROOT, GAMES[args.game].get('out', os.path.join('js_port', 'src', 'games', args.game, 'generated')))
    os.makedirs(out_dir, exist_ok=True)
    header = ('// GENERATED by js_port/tools/extract_constants.py --game %s from the unchanged historical\n'
              '// sources (%s) in the SDL3 port\'s compile context. Data only; do not edit.\n\n') % (
        args.game, GAMES[args.game]['src'])
    consts = extract_constants(args.game)
    with open(os.path.join(out_dir, 'constants.js'), 'w', newline='\n') as f:
        f.write(header)
        last = None
        for n, v, o in consts:
            if o != last:
                f.write('\n// %s\n' % o)
                last = o
            if isinstance(v, int):
                f.write('export const %s = %d;\n' % (n, v))
    tables = extract_tables(args.game)
    with open(os.path.join(out_dir, 'tables.js'), 'w', newline='\n') as f:
        f.write(header)
        for n, v, qual, o in tables:
            f.write('// %s: %s\n' % (o, qual))
            f.write('export const %s = %s;\n\n' % (n, js_value(v, qual)))
    print('%s: %d constants, %d tables -> %s' % (args.game, len(consts), len(tables), os.path.relpath(out_dir, ROOT)))


if __name__ == '__main__':
    main()
