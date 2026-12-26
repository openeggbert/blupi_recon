# Writes data/<game>/font.json from the tables of letters in the historical
# text code:  python3 tools/extract_font.py [sb1|sb2]
import sys
GAME=sys.argv[1] if len(sys.argv)>1 else 'sb2'
import os
HERE=os.path.dirname(os.path.abspath(__file__))
MODERN=os.path.dirname(HERE)+'/'
RECON=os.path.dirname(os.path.dirname(HERE))+'/'
SOURCE=RECON+('src/' if GAME=='sb1' else 'games/sb2/src/')
import re,json
s=open(SOURCE+'texttables.h',encoding='latin1').read()
import subprocess
body=subprocess.run(['node','-e',"import('"+RECON+"js_port/src/games/"+GAME+"/generated/tables.js').then(t=>console.log(Array.from(t.table_char).join(' ')))"],capture_output=True,text=True).stdout
v=[int(x) for x in re.findall(r'-?\d+',re.sub(r'//.*','',body))]
print(len(v))
t=open(SOURCE+'text.cpp',encoding='latin1').read()
def arr(name):
    i=t.index(name); b=t[t.index('{',i)+1:]; b=b[:b.index('};')]
    b=re.sub(r'#if.*?#else','',b,flags=re.S).replace('#endif','')
    return [int(x) for x in re.findall(r'\d+',b)]
w=arr('table_width[128]'); l=arr('table_width_little[128]')
assert len(w)==128 and len(l)==128
# The Spanish edition of the first game made the glyph 5 (an exclamation mark
# upside down) narrower; only Spanish texts have it, so it can be so for all.
if GAME=='sb1': w[5]=5
chars={}
for c in range(256):
    r=v[c*6:c*6+6]
    if len(r)<6: break
    if r==[1,0,0,-1,0,0]: continue
    if r==[c,0,0,-1,0,0]: continue
    chars[c]=r if r[3]!=-1 else r[:3]
plain=[c for c in range(2,256) if v[c*6:c*6+6]==[c,0,0,-1,0,0]]
print(plain[0],plain[-1],len(plain))
def inline(x): return json.dumps(x)
out='{\n\t"comment": "Glyphs are numbered as in the picture; a character is a glyph with an offset, some with an accent glyph and its offset. Characters not listed show a box.",\n'
out+='\t"line_height": 16,\n\t"little_line_height": 12,\n\t"unknown_glyph": 1,\n\t"same_glyph": [%d, %d],\n'%(plain[0],plain[-1])
out+='\t"widths": '+inline([x-1 for x in w])+',\n\t"little_widths": '+inline(l)+',\n\t"characters": {\n'
out+=',\n'.join('\t\t"%d": %s'%(c,inline(r)) for c,r in chars.items())+'\n\t}\n}\n'
json.loads(out)
open(MODERN+'data/'+GAME+'/font.json','w').write(out)
print(len(chars), list(chars.items())[:6])
