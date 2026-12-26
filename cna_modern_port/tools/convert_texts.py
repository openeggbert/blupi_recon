#!/usr/bin/env python3
"""Converts language packs of the SDL3 port (port/games/sb2/languages/*.txt and
port/languages/*.txt) and the resources of a historical program (*.rc) to
data/sb2/texts/*.json and data/sb1/texts/*.json. With --check it only says
whether the texts there are those of the sources.

The numbers are the numbers of the original string resources; the hints of the
training missions, the tips of the buttons and the messages all use them."""
import json
import re
import sys

# Some languages of the first game could write letters that the others could
# not ("Á = A + acute @ 2,-2"): a glyph, or two with the place of the second.
ACCENTS = {"acute": 2, "grave": 3, "tilde": 126}
GLYPHS = {"ç": 29}


def character(description):
    m = re.match(r"(.) \+ (\w+) @ (-?\d+),(-?\d+)$", description)
    if m:
        return [ord(m[1]), 0, 0, ACCENTS[m[2]], int(m[3]), int(m[4])]
    return [GLYPHS[description], 0, 0]


def texts_of_resources(source):
    s = open(source, "rb").read()
    try:
        s = s.decode("utf-8")
    except UnicodeDecodeError:
        s = s.decode("cp1252")
    texts = {}
    for table in re.finditer(r"STRINGTABLE.*?(?:\{|BEGIN)(.*?)\n(?:\}|END)", s, re.S):
        for number, text in re.findall(r'^\s*(\w+),?\s+L?"(.*)"\s*$', table[1], re.M):
            text = text.replace('""', '"')
            texts[int(number, 0)] = re.sub(r"\\(.)", lambda e: {"n": "\n", "r": "", "t": "\t"}.get(e[1], e[1]), text)
    return texts


arguments = [a for a in sys.argv[1:] if a != "--check"]
different = 0
for source, target in zip(arguments[::2], arguments[1::2]):
    texts, head, characters, in_strings, in_characters = {}, {}, {}, False, False
    if source.endswith(".rc"):
        texts, head = texts_of_resources(source), {"name": "English", "code": "en"}
        if "--check" in sys.argv:
            have = {int(k): v for k, v in json.load(open(target, encoding="utf-8"))["texts"].items()}
            for k in sorted(set(texts) | set(have)):
                if texts.get(k, "") != have.get(k, ""):
                    different += 1
                    print(f"{target}: {k}: {texts.get(k)!r} | {have.get(k)!r}")
            continue
        source = "/dev/null"
    for line in open(source, encoding="utf-8"):
        line = line.rstrip("\n")
        if line.startswith("["):
            in_strings = line == "[strings]"
            in_characters = line == "[chars]"
        elif in_characters and (m := re.match(r"(.) = (.*)$", line)):
            characters[ord(m[1])] = character(m[2])
        elif m := re.match(r"(\w+)\s*= ?(.*)$", line):
            if in_strings:
                value = m[2][1:-1] if re.fullmatch(r'".*"', m[2]) else m[2]      # Quotes keep spaces at the ends.
                value = re.sub(r"\\(.)", lambda e: {"n": "\n", "r": "", "t": "\t"}.get(e[1], e[1]), value)
                texts[int(m[1])] = value
            else:
                head[m[1]] = m[2]
    with open(target, "w", encoding="utf-8") as out:
        out.write('{\n\t"language": %s,\n\t"code": %s,\n\t%s"texts": {\n' % (json.dumps(head["name"], ensure_ascii=False), json.dumps(head["code"]),
            '"characters": %s,\n\t' % json.dumps({str(k): v for k, v in sorted(characters.items())}) if characters else ""))
        out.write(",\n".join('\t\t"%d": %s' % (k, json.dumps(v, ensure_ascii=False)) for k, v in sorted(texts.items())))
        out.write("\n\t}\n}\n")
sys.exit(1 if different else 0)
