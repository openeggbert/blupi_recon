# Writes data/<game>/screens.json from the table of screens in the historical
# event.cpp, and for the second game the icons, tips and names of the tools in
# data/sb2/editor.json:  python3 tools/extract_screens.py [sb1|sb2]
# Can be run again; what is added to the data by hand must be added here too.
import re,json,sys
import os
HERE=os.path.dirname(os.path.abspath(__file__))
MODERN=os.path.dirname(HERE)+'/'
RECON=os.path.dirname(os.path.dirname(HERE))+'/'
GAME=sys.argv[1] if len(sys.argv)>1 else 'sb2'
FIRST=GAME=='sb1'
M=MODERN+'data/'+GAME+'/'
s=open(RECON+('src/' if FIRST else 'games/sb2/src/')+'event.cpp',encoding='cp1252').read()
def table(k):
    a=s.index('{',s.index('table[] =',k)); d=0
    for p in range(a,len(s)):
        if s[p]=='{': d+=1
        if s[p]=='}':
            d-=1
            if d==0: break
    b=re.sub(r'//[^\n]*','',s[a:p+1])
    toks=re.findall(r'"[^"]*"|\{|\}|-?0x[0-9a-fA-F]+|-?\d+|\w+',b)
    pos=0
    def parse():
        nonlocal pos
        if toks[pos]=='{':
            pos+=1; out=[]
            while toks[pos]!='}': out.append(parse())
            pos+=1; return out
        t=toks[pos]; pos+=1
        if t[0]=='"': return t[1:-1]
        return {'TRUE':1,'FALSE':0}[t] if t in('TRUE','FALSE') else int(t,0)
    return [x for x in parse() if len(x)>1]
P=table(0 if FIRST else s.index('#if _EGAMES\nstatic Phase'))
screens={1524:'title',1525:'play',1526:'build',1527:'player_name',1528:'clear_player',1529:'mission_info',1530:'play_test',1532:'won',1533:'lost',
1534:'settings',1535:'music',1536:'play_movie',1537:'win_movie',1541:'settings_in_play',1542:'background',1543:'insert_disc',1545:'players',
1546:'won_custom',1547:'lost_custom',1548:'win_movie_custom',1549:'lost_network',1550:'won_network',1551:'win_movie_network',1552:'disc_test',
1556:'goodbye',1558:'mission_name',1559:'export_mission',1560:'import_mission',1561:'clear_mission',1568:'connections',1571:'sessions',1576:'lobby',
1579:'new_session',1582:'stop',1583:'help',1584:'save_game',1585:'load_game_in_play',1586:'load_game',1589:'intro_1',1590:'intro_2'}
acts={1539:'play_story',1544:'end_test',1554:'custom_missions',1557:'demo',1587:'leave_mission',1624:'previous',1625:'next',
1562:'confirm',1563:'confirm',1564:'confirm',1565:'confirm',1566:'confirm',1567:'confirm',1569:'confirm',1570:'cancel',1572:'confirm',
1573:'new_session',1574:'refresh',1575:'cancel',1577:'start',1578:'cancel',1580:'confirm',1581:'cancel',1588:'quit'}
def button(screen,m):
    if m in screens: return {'open':screens[m]}
    if m in acts: return {'do':acts[m]}
    n=m-1224
    assert 1<=n<=49,(screen,m)
    if screen.startswith('settings'):
        return {1:{'do':'sound_quieter'},2:{'do':'sound_louder'},3:{'do':'music_quieter'},4:{'do':'music_louder'},5:{'do':'backgrounds_256'},6:{'do':'backgrounds_true'},
            13:{'do':'scenery_256'},14:{'do':'scenery_true'}}.get(n) or {'do':'choose','index':n-7}
    size=31 if FIRST else 41
    if screen=='background' and n>=size: return {'do':'size','index':n-size}
    if screen in('connections','sessions','import_mission','export_mission') and n in(10,11): return {'do':'page_up' if n==10 else 'page_down'}
    if screen=='lobby' and 11<=n<=14: return {'do':'ready','index':n-11}
    if screen=='lobby' and n==20: return {'do':'send'}
    if n==20 and screen!='background': return {'do':'confirm'}
    return {'do':'choose','index':n-1}
o=lambda n:{'open':n}
d_=lambda n:{'do':n}
esc={'play':d_('cancel'),'load_game_in_play':o('stop'),'save_game':o('stop'),'settings':o('players'),'player_name':o('players'),'clear_player':o('players'),'load_game':o('players'),
'settings_in_play':o('play'),'help':o('play'),'stop':o('play'),'play_test':o('build'),
**{n:o('mission_info') for n in('lost','lost_custom','build','background','mission_name','music','import_mission','export_mission')},
'mission_info':o('players'),'lost_network':o('players'),'players':o('title'),**{n:d_('cancel') for n in('connections','sessions','new_session','lobby')}}
ent={'play_test':o('build'),'settings':o('players'),'player_name':d_('confirm'),'mission_name':d_('confirm'),'settings_in_play':o('play'),'title':o('players'),'lost_network':o('players'),
'build':o('mission_info'),'lost_custom':o('mission_info'),'lost':o('mission_info'),'mission_info':o('play'),'stop':o('play'),'help':o('play'),
'connections':d_('confirm'),'new_session':d_('confirm'),'lobby':d_('send'),'load_game':d_('confirm'),'load_game_in_play':d_('confirm'),'save_game':d_('confirm')}
def T(n,y,x=320,gold=True): return {'text':n,'centre':[x,y],**({'style':'gold'} if gold else {})}
def L(n,x,y): return {'text':n,'at':[x,y]}
setup=[T(160,34),L(162,70,80),L(163,70,190),L(164,70,300),L(165,370,80),L(156,420,122)]
labels={'players':[T(148,26)],'new_session':[T(250,103),T(251,190,gold=False)],'player_name':[T(148,102),T(172,190,gold=False)],'mission_name':[T(147,103),T(186,190,gold=False)],
'clear_player':[T(148,102),T(145,210,gold=False)],'clear_mission':[T(147,104)],'stop':[T(197,103,319)],'help':[T(268,65)],'music':[T(149,84)],'background':[T(178,26)],
'mission_info':[T(147,37,gold=False)],'settings':setup,'settings_in_play':setup,'connections':[T(239,31),L(240,140,79)],'sessions':[T(243,31),L(244,120,79)],
'lobby':[T(253,32),L(254,130,82),L(286,288,82),L(256,80,301)],'import_mission':[T(166,31),L(194,190,79)],'export_mission':[T(161,32),L(194,190,79)],
'load_game':[T(269,31,415),L(271,280,78)],'load_game_in_play':[T(269,31,415),L(271,280,78)],'save_game':[T(270,31,415),L(271,280,78)],
'goodbye':[T(203,20),T(204,40),T(205,430),T(206,450)]}
if FIRST:
    # CEvent::DrawButtons of the first game puts some of them a little elsewhere.
    def moved(name,index,y): labels[name][index]={**labels[name][index],**({'centre':[labels[name][index]['centre'][0],y]} if 'centre' in labels[name][index] else {'at':[labels[name][index]['at'][0],y]})}
    moved('new_session',0,104); moved('player_name',0,104); moved('mission_name',0,104); moved('clear_player',0,104); moved('stop',0,104)
    moved('lobby',0,31); moved('export_mission',0,31)
    for name in('save_game','load_game','load_game_in_play'): moved(name,1,79)
    # Escape in 'load_game' led to the pause of a game that was not there; not repeated (docs/deviations.md).
    first_setup=[T(160,36)]+[l for l in setup[1:] if l['text']!=164]
    labels['settings']=labels['settings_in_play']=first_setup
    labels['goodbye']=[T(203,20,gold=False),T(204,40,gold=False),T(205,430,gold=False),T(206,450,gold=False)]
# What the screens write themselves.
places={'mission_info':{'title':[250,267 if FIRST else 269]},'lobby':{'map':[377,77 if FIRST else 75],'words':[221,414 if FIRST else 418]}}
for n in('save_game','load_game','load_game_in_play'): places[n]={'map':[33 if FIRST else 19,149]}
out=[]; menus={} # keys_of
for p in P:
    num,back,cd,lock,buttons=p
    if num==0: continue
    name=screens[num]; j={'name':name}
    if name in('disc_test','insert_disc'): continue
    if back: j['picture']=back.replace('.blp','').replace('image%.2d\\\\','').replace('image%.2d\\','')
    if name in esc: j['escape']=esc[name]
    if name in ent: j['enter']=ent[name]
    if name in places: j['places']=places[name]
    if name in labels: j['labels']=labels[name]
    bs=[]
    for b in buttons:
        if len(b)<2: continue
        msg,typ,ic,x,y,tips=b
        icons=ic[1:1+ic[0]]; tp=tips[1:1+tips[0]]
        assert typ==0
        if name=='build' and (1044<=msg<=1054):
            assert len(icons)==len(tp); menus[msg-1044]=(icons,tp,x,y); continue
        k=button(name,msg); k['at']=[x,y]
        assert len(icons)<=1 and len(tp)<=1
        if icons: k['sprite']=icons[0]+6
        if tp: k['tip']=tp[0]
        bs.append(k)
    j['buttons']=bs; out.append(j)
def dump(o): return json.dumps(o,ensure_ascii=False)
with open(M+'screens.json','w') as f:
    f.write('{\n\t"comment": "The menus. Sprites are those of the button picture, tips are texts.",\n'+('\t"disabled_buttons_show_their_face": true,\n' if FIRST else '')+'\t"screens": [\n')
    for i,j in enumerate(out):
        head={k:v for k,v in j.items() if k not in('buttons','labels')}
        lab=', "labels": ['+','.join('\n\t\t\t'+dump(x) for x in j['labels'])+'\n\t\t]' if 'labels' in j else ''
        f.write('\t\t'+dump(head)[:-1]+lab+', "buttons": ['+('\n'+',\n'.join('\t\t\t'+dump(b) for b in j['buttons'])+'\n\t\t' if j['buttons'] else '')+']}'+(',' if i+1<len(out) else '')+'\n')
    f.write('\t]\n}\n')
print(sorted(menus))

if FIRST: sys.exit(0)        # Its editor comes from tools/derive_sb1_editor.py.
S=json.load(open(M+'texts/eggbert-en.json'))['texts']
def slug(t): return re.sub(r'[^a-z0-9]+','_',t.lower().replace("'",'').replace('bloc.','block')).strip('_')
keep={'eraser','slime_drip','golden_key','mission_doors','world_doors','treasure_doors','helicopter_enemy','tank_enemy','start_1','start_2','start_3','start_4','lollipop','vanishing_block'}
e=open(M+'editor.json').read(); d=json.loads(e)
lines=e.split('\n'); at=0; g=-1; t=0; names=[]
for n,l in enumerate(lines):
    if re.match(r'\t\{"name": "\w+", .*"tools": \[',l): g+=1; t=0; continue
    m=re.match(r'(\t\t\{)"name": "(\w+)", (.*)$',l)
    if not m or g<0 or '"type"' not in l: continue
    ic,tp,x,y=menus[g]; assert (x,y)==(11,11+42*g)
    new=m.group(2) if m.group(2) in keep else slug(S[str(tp[t])]); names.append((g,m.group(2),new))
    rest=re.sub(r'"button": \d+, "tip": \d+, ','',m.group(3))
    lines[n]=f'{m.group(1)}"name": "{new}", "button": {ic[t]+6}, "tip": {tp[t]}, {rest}'
    t+=1
print(names)
e='\n'.join(lines)
for a,b in (('ground','tech_blocks'),('platforms','rocks'),('blocks','buildings')): e=e.replace('\t{"name": "%s", "lift_looks"'%a,'\t{"name": "%s", "lift_looks"'%b)
d=json.loads(e)
for i,g in enumerate(d['groups']):
    assert [t['button']-6 for t in g['tools']]==menus[i][0],i
    assert len({t['name'] for t in g['tools']})==len(g['tools']),(i,[t['name'] for t in g['tools']])
open(M+'editor.json','w').write(e)
