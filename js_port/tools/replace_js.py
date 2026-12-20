#!/usr/bin/env python3
"""Replaces (or appends) functions in a JS module of the port, for deriving SB2 from SB1.
   python3 replace_js.py FILE.js PARTS.js
PARTS.js holds the new definitions; each starts at a line '//@@ NAME' and NAME is either a class
method (`    NAME(` at 4 spaces, ending at the next '    }' line at 4 spaces) or a prototype
function (`P.NAME = function`, ending at the next '};' line). '//@@ +NAME' appends (before the
class's closing brace for methods with '//@@ +NAME method', else at the end of the file)."""
import re, sys

path, parts_path = sys.argv[1], sys.argv[2]
src = open(path).read()
parts = open(parts_path).read()
chunks = re.split(r'^//@@ ', parts, flags=re.M)[1:]
for ch in chunks:
    head, _, body = ch.partition('\n')
    head = head.strip()
    body = body.rstrip('\n') + '\n'
    append = head.startswith('+')
    name = head.lstrip('+').split()[0]
    method_mode = head.endswith(' method')
    lines = src.split('\n')
    if not append:
        start = None
        kind = None
        for i, l in enumerate(lines):
            if re.match(r'^    (static )?(async )?%s\(.*\) \{\s*$' % re.escape(name), l) or re.match(r'^    %s\(.*\) \{ .*\}\s*$' % re.escape(name), l):
                start, kind = i, 'method'
                break
            if re.match(r'^P\.%s = function' % re.escape(name), l):
                start, kind = i, 'proto'
                break
        if start is None:
            sys.exit('not found: %s in %s' % (name, path))
        # include preceding comment lines
        s = start
        while s > 0 and re.match(r'^\s*(/\*\*|\*|//)', lines[s - 1]) and not lines[s - 1].strip() == '':
            s -= 1
        if kind == 'method':
            if lines[start].rstrip().endswith('}') and not lines[start].rstrip().endswith('{'):
                end = start
            else:
                end = start + 1
                while not re.match(r'^    \}\s*$', lines[end]):
                    end += 1
        elif lines[start].rstrip().endswith('};'):
            end = start
        else:
            end = start
            while not re.match(r'^\};\s*$', lines[end]):
                end += 1
        lines[s:end + 1] = body.rstrip('\n').split('\n')
        src = '\n'.join(lines)
    else:
        if method_mode:
            # before the last '}' that closes the class: find 'export class' and its closing '^}'
            m = list(re.finditer(r'^\}\s*$', src, flags=re.M))
            cls = re.search(r'^export class', src, flags=re.M)
            close = next(x for x in m if x.start() > cls.start())
            src = src[:close.start()] + '\n' + body + src[close.start():]
        else:
            src = src.rstrip('\n') + '\n\n' + body
open(path, 'w').write(src)
print('%s: %d replacements' % (path, len(chunks)))
