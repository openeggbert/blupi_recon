#!/usr/bin/env python3
"""Lists the functions of two C++ files that differ (whitespace and comments ignored): a work list
for porting a derived game (SB2) from an already ported one (SB1). Prints: same / changed / new /
removed, with line counts.   python3 js_port/tools/func_diff.py src/decor.cpp games/sb2/src/decor.cpp [--show NAME]"""
import re, sys

def strip(code):
    code = re.sub(r'//[^\n]*', '', code)
    code = re.sub(r'/\*.*?\*/', '', code, flags=re.S)
    return re.sub(r'\s+', '', code)

def functions(path):
    lines = open(path, encoding='latin-1').read().split('\n')
    out = {}
    i = 0
    sig = re.compile(r'^[A-Za-z_][\w\s\*&:<>,]*?\b((?:\w+::)?~?\w+)\s*\(')
    while i < len(lines):
        m = sig.match(lines[i])
        if m and not lines[i].rstrip().endswith(';') and not lines[i].startswith(('#', 'return', 'else', 'if')):
            # find opening brace at column 0
            j = i
            while j < len(lines) and not lines[j].startswith('{'):
                if lines[j].rstrip().endswith(';') and j > i: break
                j += 1
            if j < len(lines) and lines[j].startswith('{'):
                k = j + 1
                while k < len(lines) and not lines[k].startswith('}'):
                    k += 1
                name = m.group(1)
                body = '\n'.join(lines[i:k + 1])
                key = name
                n = 2
                while key in out:
                    key = '%s#%d' % (name, n); n += 1
                out[key] = (i + 1, body)
                i = k + 1
                continue
        i += 1
    return out

a, b = functions(sys.argv[1]), functions(sys.argv[2])
if '--show' in sys.argv:
    name = sys.argv[sys.argv.index('--show') + 1]
    print(b[name][1] if name in b else 'no such function')
    sys.exit(0)
for k, (line, body) in b.items():
    if k not in a: print('new     %-40s %5d lines (line %d)' % (k, body.count('\n') + 1, line))
    elif strip(a[k][1]) != strip(body): print('changed %-40s %5d lines (line %d)' % (k, body.count('\n') + 1, line))
for k in a:
    if k not in b: print('removed %s' % k)
same = sum(1 for k in b if k in a and strip(a[k][1]) == strip(b[k][1]))
print('same: %d functions' % same)
