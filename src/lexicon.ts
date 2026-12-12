/**
 * How the words the game says are said, with where the weight falls: a vowel ending in 1 is stressed. A word with none is
 * one of the little ones that's run over (the, of, to). Inflections that only add an ending (-s, -ed, -ing, -er, -ly) are
 * left to `speech.ts`. May not import Babylon: it's used in the sound worker.
 */
const ENTRIES = `
a:ax able:ey1.b.ax.l about:ax.b.aw1.t above:ax.b.ah1.v acceleration:ae.k.s.eh.l.er.ey1.sh.ax.n accident:ae1.k.s.ih.d.ax.n.t according:ax.k.ao1.r.d.ih.ng
account:ax.k.aw1.n.t aces:ey1.s.ih.z across:ax.k.r.ao1.s acting:ae1.k.t.ih.ng activity:ae.k.t.ih1.v.ih.t.iy actually:ae1.k.ch.uw.ax.l.iy add:ae1.d
address:ax.d.r.eh1.s affirmative:ax.f.er1.m.ax.t.ih.v afar:ax.f.aa1.r afraid:ax.f.r.ey1.d after:ae1.f.t.er again:ax.g.eh1.n against:ax.g.eh1.n.s.t
agency:ey1.j.ax.n.s.iy aggression:ax.g.r.eh1.sh.ax.n agitation:ae.j.ih.t.ey1.sh.ax.n ago:ax.g.ow1 ah:aa1 ahead:ax.hh.eh1.d alarm:ax.l.aa1.r.m
alive:ax.l.ay1.v all:ao1.l almost:ao1.l.m.ow.s.t alone:ax.l.ow1.n along:ax.l.ao1.ng aloud:ax.l.aw1.d already:ao.l.r.eh1.d.iy always:ao1.l.w.ey.z am:ae.m
ambulance:ae1.m.b.y.ax.l.ax.n.s among:ax.m.ah1.ng an:ax.n and:ax.n.d angle:ae1.ng.g.ax.l angry:ae1.ng.g.r.iy another:ax.n.ah1.dh.er answer:ae1.n.s.er
any:eh1.n.iy anybody:eh1.n.iy.b.aa.d.iy anyone:eh1.n.iy.w.ah.n anything:eh1.n.iy.th.ih.ng anyway:eh1.n.iy.w.ey anywhere:eh1.n.iy.w.eh.r apart:ax.p.aa1.r.t
appreciate:ax.p.r.iy1.sh.iy.ey.t approach:ax.p.r.ow1.ch are:er area:eh1.r.iy.ax aren't:aa1.r.ax.n.t argue:aa1.r.g.y.uw arguing:aa1.r.g.y.uw.ih.ng
armchair:aa1.r.m.ch.eh.r arms:aa1.r.m.z around:er.aw1.n.d arrived:er.ay1.v.d as:ae.z ask:ae1.s.k asleep:ax.s.l.iy1.p at:ae.t atropa:ae1.t.r.ax.p.ax
atropos:ae1.t.r.ax.p.ow.s attacks:ax.t.ae1.k.s attention:ax.t.eh1.n.sh.ax.n attic:ae1.t.ih.k awake:ax.w.ey1.k away:ax.w.ey1
babysitter:b.ey1.b.iy.s.ih.t.er back:b.ae1.k bad:b.ae1.d badly:b.ae1.d.l.iy bait:b.ey1.t ball:b.ao1.l band:b.ae1.n.d bare:b.eh1.r bathroom:b.ae1.th.r.uw.m
batteries:b.ae1.t.er.iy.z be:b.iy beat:b.iy1.t because:b.ih.k.ah1.z bed:b.eh1.d bedroom:b.eh1.d.r.uw.m been:b.ih.n before:b.ih.f.ao1.r began:b.ih.g.ae1.n
begin:b.ih.g.ih1.n behind:b.ih.hh.ay1.n.d being:b.iy1.ih.ng believe:b.ih.l.iy1.v bell:b.eh1.l belladonna:b.eh.l.ax.d.aa1.n.ax belong:b.ih.l.ao1.ng
beside:b.ih.s.ay1.d besides:b.ih.s.ay1.d.z bet:b.eh1.t better:b.eh1.t.er between:b.ih.t.w.iy1.n big:b.ih1.g bill:b.ih1.l bird:b.er1.d bit:b.ih1.t
blank:b.l.ae1.ng.k blanket:b.l.ae1.ng.k.ih.t block:b.l.aa1.k blow:b.l.ow1 blur:b.l.er1 board:b.ao1.r.d boil:b.oy1.l bolt:b.ow1.l.t book:b.uh1.k
boot:b.uw1.t both:b.ow1.th box:b.aa1.k.s bradley:b.r.ae1.d.l.iy breakfast:b.r.eh1.k.f.ax.s.t break:b.r.ey1.k breath:b.r.eh1.th breathe:b.r.iy1.dh
breathed:b.r.iy1.dh.d breathing:b.r.iy1.dh.ih.ng bridge:b.r.ih1.j bright:b.r.ay1.t bring:b.r.ih1.ng broadcasting:b.r.ao1.d.k.ae.s.t.ih.ng broke:b.r.ow1.k
broken:b.r.ow1.k.ax.n brother:b.r.ah1.dh.er brought:b.r.ao1.t brush:b.r.ah1.sh build:b.ih1.l.d building:b.ih1.l.d.ih.ng built:b.ih1.l.t bulb:b.ah1.l.b bump:b.ah1.m.p
burned:b.er1.n.d busy:b.ih1.z.iy but:b.ax.t button:b.ah1.t.ax.n by:b.ay
calendar:k.ae1.l.ax.n.d.er call:k.ao1.l caller:k.ao1.l.er calm:k.aa1.m came:k.ey1.m camera:k.ae1.m.r.ax camps:k.ae1.m.p.s can:k.ax.n can't:k.ae1.n.t
cannot:k.ae1.n.aa.t cant:k.ae1.n.t capped:k.ae1.p.t car:k.aa1.r card:k.aa1.r.d care:k.eh1.r careful:k.eh1.r.f.ax.l carried:k.ae1.r.iy.d
carrying:k.ae1.r.iy.ih.ng case:k.ey1.s cast:k.ae1.s.t cat:k.ae1.t catch:k.ae1.ch cattle:k.ae1.t.ax.l caught:k.ao1.t cause:k.ao1.z ceiling:s.iy1.l.ih.ng
chair:ch.eh1.r challenge:ch.ae1.l.ax.n.j chance:ch.ae1.n.s change:ch.ey1.n.j channel:ch.ae1.n.ax.l charge:ch.aa1.r.j chart:ch.aa1.r.t chased:ch.ey1.s.t
chatty:ch.ae1.t.iy check:ch.eh1.k chest:ch.eh1.s.t child:ch.ay1.l.d children:ch.ih1.l.d.r.ax.n choose:ch.uw1.z church:ch.er1.ch claim:k.l.ey1.m
claw:k.l.ao1 clean:k.l.iy1.n clear:k.l.iy1.r click:k.l.ih1.k close:k.l.ow1.z closed:k.l.ow1.z.d closer:k.l.ow1.s.er cloth:k.l.ao1.th clothes:k.l.ow1.z
clue:k.l.uw1 coat:k.ow1.t coffee:k.ao1.f.iy cold:k.ow1.l.d come:k.ah1.m comes:k.ah1.m.z comfortable:k.ah1.m.f.t.er.b.ax.l coming:k.ah1.m.ih.ng
company:k.ah1.m.p.ax.n.iy complained:k.ax.m.p.l.ey1.n.d complaint:k.ax.m.p.l.ey1.n.t computer:k.ax.m.p.y.uw1.t.er content:k.aa1.n.t.eh.n.t
contrary:k.aa1.n.t.r.eh.r.iy control:k.ax.n.t.r.ow1.l cooling:k.uw1.l.ih.ng copy:k.aa1.p.iy copying:k.aa1.p.iy.ih.ng corner:k.ao1.r.n.er
coroner:k.ao1.r.ax.n.er correspondent:k.ao.r.ax.s.p.aa1.n.d.ax.n.t corridor:k.ao1.r.ih.d.er cost:k.ao1.s.t could:k.uh.d couldn't:k.uh1.d.ax.n.t count:k.aw1.n.t
county:k.aw1.n.t.iy couple:k.ah1.p.ax.l courier:k.er1.iy.er cover:k.ah1.v.er crack:k.r.ae1.k crash:k.r.ae1.sh creak:k.r.iy1.k creep:k.r.iy1.p
cross:k.r.ao1.s crouch:k.r.aw1.ch crying:k.r.ay1.ih.ng cup:k.ah1.p cupboard:k.ah1.b.er.d curtain:k.er1.t.ax.n curve:k.er1.v cut:k.ah1.t
dare:d.eh1.r dark:d.aa1.r.k dash:d.ae1.sh dated:d.ey1.t.ih.d date:d.ey1.t day:d.ey1 dead:d.eh1.d death:d.eh1.th deer:d.iy1.r demo:d.eh1.m.ow
denied:d.ih.n.ay1.d dent:d.eh1.n.t depend:d.ih.p.eh1.n.d describe:d.ih.s.k.r.ay1.b description:d.ih.s.k.r.ih1.p.sh.ax.n detail:d.iy1.t.ey.l did:d.ih.d
didn't:d.ih1.d.ax.n.t died:d.ay1.d different:d.ih1.f.r.ax.n.t differently:d.ih1.f.r.ax.n.t.l.iy dig:d.ih1.g dim:d.ih1.m diner:d.ay1.n.er
dining:d.ay1.n.ih.ng dipped:d.ih1.p.t direct:d.er.eh1.k.t disconnected:d.ih.s.k.ax.n.eh1.k.t.ih.d dishes:d.ih1.sh.ih.z dispatch:d.ih.s.p.ae1.ch
distance:d.ih1.s.t.ax.n.s disturbed:d.ih.s.t.er1.b.d do:d.uw doctor:d.aa1.k.t.er does:d.ah.z doesn't:d.ah1.z.ax.n.t dog:d.ao1.g doing:d.uw1.ih.ng
doll:d.aa1.l don't:d.ow1.n.t done:d.ah1.n door:d.ao1.r doorway:d.ao1.r.w.ey down:d.aw1.n draft:d.r.ae1.f.t drag:d.r.ae1.g draw:d.r.ao1
drawer:d.r.ao1.r drawing:d.r.ao1.ih.ng drawn:d.r.ao1.n dress:d.r.eh1.s dressmaker:d.r.eh1.s.m.ey.k.er drew:d.r.uw1 drip:d.r.ih1.p driver:d.r.ay1.v.er
drop:d.r.aa1.p drove:d.r.ow1.v drowned:d.r.aw1.n.d drowning:d.r.aw1.n.ih.ng dry:d.r.ay1
each:iy1.ch ear:iy1.r early:er1.l.iy ease:iy1.z easy:iy1.z.iy east:iy1.s.t eat:iy1.t echo:eh1.k.ow edge:eh1.j edition:ih.d.ih1.sh.ax.n eight:ey1.t
eighteen:ey.t.iy1.n eighty:ey1.t.iy either:iy1.dh.er electrician:ih.l.eh.k.t.r.ih1.sh.ax.n eleven:ih.l.eh1.v.ax.n else:eh1.l.s elsewhere:eh1.l.s.w.eh.r
empty:eh1.m.p.t.iy enclose:eh.n.k.l.ow1.z end:eh1.n.d english:ih1.ng.g.l.ih.sh enjoy:eh.n.j.oy1 enough:ih.n.ah1.f established:ih.s.t.ae1.b.l.ih.sh.t
even:iy1.v.ax.n evening:iy1.v.n.ih.ng evenly:iy1.v.ax.n.l.iy ever:eh1.v.er every:eh1.v.r.iy everybody:eh1.v.r.iy.b.aa.d.iy everyone:eh1.v.r.iy.w.ah.n
everything:eh1.v.r.iy.th.ih.ng everywhere:eh1.v.r.iy.w.eh.r evidence:eh1.v.ih.d.ax.n.s exactly:ih.g.z.ae1.k.t.l.iy except:ih.k.s.eh1.p.t exit:eh1.g.z.ih.t
expected:ih.k.s.p.eh1.k.t.ih.d explain:ih.k.s.p.l.ey1.n extra:eh1.k.s.t.r.ax eye:ay1
face:f.ey1.s faint:f.ey1.n.t fall:f.ao1.l family:f.ae1.m.ax.l.iy far:f.aa1.r farm:f.aa1.r.m fast:f.ae1.s.t father:f.aa1.dh.er fault:f.ao1.l.t
favor:f.ey1.v.er favorite:f.ey1.v.r.ih.t fear:f.iy1.r fed:f.eh1.d feed:f.iy1.d feel:f.iy1.l feet:f.iy1.t fell:f.eh1.l felt:f.eh1.l.t fence:f.eh1.n.s
few:f.y.uw1 fifteen:f.ih.f.t.iy1.n fifty:f.ih1.f.t.iy fight:f.ay1.t figure:f.ih1.g.y.er file:f.ay1.l fill:f.ih1.l film:f.ih1.l.m find:f.ay1.n.d
fine:f.ay1.n finger:f.ih1.ng.g.er fingernails:f.ih1.ng.g.er.n.ey.l.z finished:f.ih1.n.ih.sh.t fire:f.ay1.er firm:f.er1.m first:f.er1.s.t fit:f.ih1.t
five:f.ay1.v fix:f.ih1.k.s flagged:f.l.ae1.g.d flared:f.l.eh1.r.d flash:f.l.ae1.sh flashlight:f.l.ae1.sh.l.ay.t flicker:f.l.ih1.k.er flinch:f.l.ih1.n.ch
flip:f.l.ih1.p floor:f.l.ao1.r flowers:f.l.aw1.er.z fly:f.l.ay1 follow:f.aa1.l.ow food:f.uw1.d foot:f.uh1.t footprints:f.uh1.t.p.r.ih.n.t.s
footsteps:f.uh1.t.s.t.eh.p.s for:f.er forgotten:f.er.g.aa1.t.ax.n form:f.ao1.r.m forty:f.ao1.r.t.iy forward:f.ao1.r.w.er.d found:f.aw1.n.d four:f.ao1.r
fourteen:f.ao.r.t.iy1.n frame:f.r.ey1.m friend:f.r.eh1.n.d fright:f.r.ay1.t frightened:f.r.ay1.t.ax.n.d fro:f.r.ow1 from:f.r.ax.m front:f.r.ah1.n.t
full:f.uh1.l furniture:f.er1.n.ih.ch.er further:f.er1.dh.er
game:g.ey1.m gap:g.ae1.p gape:g.ey1.p gas:g.ae1.s gasping:g.ae1.s.p.ih.ng gave:g.ey1.v georgia:j.ao1.r.j.ax get:g.eh1.t getting:g.eh1.t.ih.ng
ghost:g.ow1.s.t give:g.ih1.v given:g.ih1.v.ax.n glad:g.l.ae1.d glared:g.l.eh1.r.d glass:g.l.ae1.s go:g.ow1 goal:g.ow1.l god:g.aa1.d goes:g.ow1.z
going:g.ow1.ih.ng gone:g.ao1.n good:g.uh1.d goofy:g.uw1.f.iy got:g.aa1.t grip:g.r.ih1.p guest:g.eh1.s.t guise:g.ay1.z
habit:hh.ae1.b.ih.t had:hh.ae.d hadn't:hh.ae1.d.ax.n.t half:hh.ae1.f hall:hh.ao1.l hallway:hh.ao1.l.w.ey hand:hh.ae1.n.d
handwriting:hh.ae1.n.d.r.ay.t.ih.ng hang:hh.ae1.ng happen:hh.ae1.p.ax.n happened:hh.ae1.p.ax.n.d happening:hh.ae1.p.ax.n.ih.ng happy:hh.ae1.p.iy
hard:hh.aa1.r.d hardly:hh.aa1.r.d.l.iy hardware:hh.aa1.r.d.w.eh.r has:hh.ae.z hasn't:hh.ae1.z.ax.n.t hatch:hh.ae1.ch haunting:hh.ao1.n.t.ih.ng have:hh.ae.v
haven't:hh.ae1.v.ax.n.t having:hh.ae1.v.ih.ng he:hh.iy he'd:hh.iy.d he's:hh.iy.z head:hh.eh1.d hear:hh.iy1.r heard:hh.er1.d heart:hh.aa1.r.t
heartbeat:hh.aa1.r.t.b.iy.t heat:hh.iy1.t heavy:hh.eh1.v.iy height:hh.ay1.t held:hh.eh1.l.d hello:hh.ax.l.ow1 help:hh.eh1.l.p her:hh.er here:hh.iy1.r
here's:hh.iy1.r.z hid:hh.ih1.d hidden:hh.ih1.d.ax.n hide:hh.ay1.d hiding:hh.ay1.d.ih.ng high:hh.ay1 highway:hh.ay1.w.ey him:hh.ih.m
himself:hh.ih.m.s.eh1.l.f hinges:hh.ih1.n.j.ih.z his:hh.ih.z history:hh.ih1.s.t.er.iy hit:hh.ih1.t hold:hh.ow1.l.d hollow:hh.aa1.l.ow home:hh.ow1.m
hook:hh.uh1.k hope:hh.ow1.p hospital:hh.aa1.s.p.ih.t.ax.l hot:hh.aa1.t hour:aw1.er house:hh.aw1.s household:hh.aw1.s.hh.ow.l.d housekeeping:hh.aw1.s.k.iy.p.ih.ng how:hh.aw1
how's:hh.aw1.z hung:hh.ah1.ng hurry:hh.er1.iy hurt:hh.er1.t husband:hh.ah1.z.b.ax.n.d
i:ay i'd:ay.d i'll:ay.l i'm:ay.m i've:ay.v if:ih.f imagining:ih.m.ae1.j.ih.n.ih.ng imitation:ih.m.ih.t.ey1.sh.ax.n impact:ih1.m.p.ae.k.t in:ih.n
inch:ih1.n.ch inches:ih1.n.ch.ih.z indoors:ih.n.d.ao1.r.z input:ih1.n.p.uh.t inside:ih.n.s.ay1.d instead:ih.n.s.t.eh1.d
instructed:ih.n.s.t.r.ah1.k.t.ih.d instructions:ih.n.s.t.r.ah1.k.sh.ax.n.z insurer:ih.n.sh.uh1.r.er into:ih.n.t.uw inventory:ih1.n.v.ax.n.t.ao.r.iy
is:ih.z isn't:ih1.z.ax.n.t it:ih.t it'd:ih1.t.ax.d it'll:ih1.t.ax.l it's:ih.t.s its:ih.t.s itself:ih.t.s.eh1.l.f
jesus:j.iy1.z.ax.s job:j.aa1.b joint:j.oy1.n.t jingle:j.ih1.ng.g.ax.l jump:j.ah1.m.p just:j.ax.s.t
keep:k.iy1.p kept:k.eh1.p.t kettle:k.eh1.t.ax.l key:k.iy1 kid:k.ih1.d kill:k.ih1.l kind:k.ay1.n.d kitchen:k.ih1.ch.ax.n knew:n.uw1 knock:n.aa1.k
know:n.ow1 known:n.ow1.n knuckle:n.ah1.k.ax.l
laid:l.ey1.d lamp:l.ae1.m.p land:l.ae1.n.d landing:l.ae1.n.d.ih.ng landlord:l.ae1.n.d.l.ao.r.d lane:l.ey1.n last:l.ae1.s.t latch:l.ae1.ch
latchkey:l.ae1.ch.k.iy late:l.ey1.t later:l.ey1.t.er laugh:l.ae1.f laundry:l.ao1.n.d.r.iy lead:l.iy1.d leading:l.iy1.d.ih.ng leak:l.iy1.k lean:l.iy1.n learn:l.er1.n
learned:l.er1.n.d least:l.iy1.s.t leave:l.iy1.v leaves:l.iy1.v.z leaving:l.iy1.v.ih.ng led:l.eh1.d left:l.eh1.f.t less:l.eh1.s let:l.eh1.t let's:l.eh1.t.s
letter:l.eh1.t.er license:l.ay1.s.ax.n.s lifted:l.ih1.f.t.ih.d light:l.ay1.t like:l.ay1.k limp:l.ih1.m.p line:l.ay1.n lintel:l.ih1.n.t.ax.l list:l.ih1.s.t
listen:l.ih1.s.ax.n listened:l.ih1.s.ax.n.d listening:l.ih1.s.ax.n.ih.ng lit:l.ih1.t little:l.ih1.t.ax.l live:l.ih1.v lived:l.ih1.v.d lives:l.ih1.v.z
living:l.ih1.v.ih.ng lock:l.aa1.k locksmith:l.aa1.k.s.m.ih.th lodger:l.aa1.j.er lodging:l.aa1.j.ih.ng log:l.ao1.g long:l.ao1.ng longer:l.ao1.ng.g.er
longing:l.ao1.ng.ih.ng look:l.uh1.k loom:l.uw1.m loose:l.uw1.s lost:l.ao1.s.t lot:l.aa1.t loud:l.aw1.d lounge:l.aw1.n.j low:l.ow1 lower:l.ow1.er luck:l.ah1.k
lunch:l.ah1.n.ch lungs:l.ah1.ng.z lure:l.uh1.r lying:l.ay1.ih.ng
made:m.ey1.d make:m.ey1.k making:m.ey1.k.ih.ng man:m.ae1.n many:m.eh1.n.iy margin:m.aa1.r.j.ih.n mark:m.aa1.r.k match:m.ae1.ch matches:m.ae1.ch.ih.z
matter:m.ae1.t.er may:m.ey maybe:m.ey1.b.iy me:m.iy meal:m.iy1.l mean:m.iy1.n meant:m.eh1.n.t measuring:m.eh1.zh.er.ih.ng meet:m.iy1.t melt:m.eh1.l.t
men:m.eh1.n mention:m.eh1.n.sh.ax.n mentioned:m.eh1.n.sh.ax.n.d mere:m.iy1.r message:m.eh1.s.ih.j meter:m.iy1.t.er mic:m.ay1.k middle:m.ih1.d.ax.l
might:m.ay.t mile:m.ay1.l mill:m.ih1.l mimic:m.ih1.m.ih.k mind:m.ay1.n.d mine:m.ay1.n minute:m.ih1.n.ih.t mirror:m.ih1.r.er misheard:m.ih.s.hh.er1.d
missing:m.ih1.s.ih.ng mistake:m.ih.s.t.ey1.k mistaken:m.ih.s.t.ey1.k.ax.n moment:m.ow1.m.ax.n.t month:m.ah1.n.th months:m.ah1.n.th.s
moonlight:m.uw1.n.l.ay.t more:m.ao1.r morning:m.ao1.r.n.ih.ng most:m.ow1.s.t mostly:m.ow1.s.t.l.iy motel:m.ow.t.eh1.l mother:m.ah1.dh.er motion:m.ow1.sh.ax.n
mouse:m.aw1.s mouth:m.aw1.th move:m.uw1.v much:m.ah1.ch music:m.y.uw1.z.ih.k must:m.ax.s.t my:m.ay myself:m.ay.s.eh1.l.f
nail:n.ey1.l name:n.ey1.m near:n.iy1.r nearly:n.iy1.r.l.iy neck:n.eh1.k need:n.iy1.d negative:n.eh1.g.ax.t.ih.v neighbor:n.ey1.b.er neither:n.iy1.dh.er
nerve:n.er1.v never:n.eh1.v.er new:n.uw1 news:n.uw1.z newspaper:n.uw1.z.p.ey.p.er next:n.eh1.k.s.t nice:n.ay1.s night:n.ay1.t nightgown:n.ay1.t.g.aw.n
nine:n.ay1.n nineteen:n.ay.n.t.iy1.n ninety:n.ay1.n.t.iy no:n.ow1 nobody:n.ow1.b.aa.d.iy noise:n.oy1.z none:n.ah1.n north:n.ao1.r.th nose:n.ow1.z
not:n.aa1.t note:n.ow1.t notebook:n.ow1.t.b.uh.k nothing:n.ah1.th.ih.ng notice:n.ow1.t.ih.s now:n.aw1 nowhere:n.ow1.w.eh.r number:n.ah1.m.b.er
nurse:n.er1.s
o'clock:ax.k.l.aa1.k object:aa1.b.j.eh.k.t occupied:aa1.k.y.ax.p.ay.d odd:aa1.d of:ax.v off:ao1.f office:ao1.f.ih.s officer:ao1.f.ih.s.er often:ao1.f.ax.n oh:ow1
okay:ow.k.ey1 old:ow1.l.d on:aa.n once:w.ah1.n.s one:w.ah1.n only:ow1.n.l.iy open:ow1.p.ax.n opened:ow1.p.ax.n.d opening:ow1.p.ax.n.ih.ng
opposite:aa1.p.ax.z.ih.t or:er order:ao1.r.d.er other:ah1.dh.er ought:ao1.t our:aw.er ours:aw1.er.z out:aw1.t outcome:aw1.t.k.ah.m outside:aw.t.s.ay1.d
over:ow1.v.er overhead:ow.v.er.hh.eh1.d overheard:ow.v.er.hh.er1.d overnight:ow.v.er.n.ay1.t own:ow1.n owner:ow1.n.er
pace:p.ey1.s paces:p.ey1.s.ih.z pacing:p.ey1.s.ih.ng pack:p.ae1.k page:p.ey1.j paid:p.ey1.d paint:p.ey1.n.t pane:p.ey1.n panel:p.ae1.n.ax.l
paper:p.ey1.p.er park:p.aa1.r.k part:p.aa1.r.t particular:p.er.t.ih1.k.y.ax.l.er pass:p.ae1.s passage:p.ae1.s.ih.j past:p.ae1.s.t path:p.ae1.th patient:p.ey1.sh.ax.n.t
pause:p.ao1.z paying:p.ey1.ih.ng peek:p.iy1.k pen:p.eh1.n pence:p.eh1.n.s pension:p.eh1.n.sh.ax.n people:p.iy1.p.ax.l person:p.er1.s.ax.n pest:p.eh1.s.t
phone:f.ow1.n photo:f.ow1.t.ow photograph:f.ow1.t.ax.g.r.ae.f piano:p.iy.ae1.n.ow pick:p.ih1.k picture:p.ih1.k.ch.er pin:p.ih1.n pipe:p.ay1.p
place:p.l.ey1.s plan:p.l.ae1.n plank:p.l.ae1.ng.k plaster:p.l.ae1.s.t.er plate:p.l.ey1.t play:p.l.ey1 please:p.l.iy1.z pleased:p.l.iy1.z.d
plug:p.l.ah1.g plumber:p.l.ah1.m.er pocket:p.aa1.k.ih.t point:p.oy1.n.t poison:p.oy1.z.ax.n police:p.ax.l.iy1.s polite:p.ax.l.ay1.t porch:p.ao1.r.ch
power:p.aw1.er practicing:p.r.ae1.k.t.ih.s.ih.ng prefers:p.r.ih.f.er1.z press:p.r.eh1.s pressure:p.r.eh1.sh.er priest:p.r.iy1.s.t print:p.r.ih1.n.t
probably:p.r.aa1.b.ax.b.l.iy prowler:p.r.aw1.l.er pull:p.uh1.l pulse:p.ah1.l.s push:p.uh1.sh put:p.uh1.t putting:p.uh1.t.ih.ng
question:k.w.eh1.s.ch.ax.n quick:k.w.ih1.k quiet:k.w.ay1.ax.t quieter:k.w.ay1.ax.t.er quietly:k.w.ay1.ax.t.l.iy quit:k.w.ih1.t quite:k.w.ay1.t
quote:k.w.ow1.t
race:r.ey1.s racing:r.ey1.s.ih.ng radio:r.ey1.d.iy.ow rail:r.ey1.l rain:r.ey1.n raise:r.ey1.z ran:r.ae1.n rang:r.ae1.ng rather:r.ae1.dh.er rat:r.ae1.t
rattled:r.ae1.t.ax.l.d rattling:r.ae1.t.l.ih.ng react:r.iy.ae1.k.t read:r.iy1.d readback:r.iy1.d.b.ae.k real:r.iy1.l really:r.iy1.l.iy reason:r.iy1.z.ax.n
recall:r.ih.k.ao1.l record:r.eh1.k.er.d recorder:r.ih.k.ao1.r.d.er recording:r.ih.k.ao1.r.d.ih.ng red:r.eh1.d reduce:r.ih.d.uw1.s reduced:r.ih.d.uw1.s.t
refused:r.ih.f.y.uw1.z.d relit:r.iy.l.ih1.t reload:r.iy.l.ow1.d remain:r.ih.m.ey1.n remember:r.ih.m.eh1.m.b.er removal:r.ih.m.uw1.v.ax.l rent:r.eh1.n.t
reopened:r.iy.ow1.p.ax.n.d repeat:r.ih.p.iy1.t replaced:r.ih.p.l.ey1.s.t reply:r.ih.p.l.ay1 report:r.ih.p.ao1.r.t reshut:r.iy.sh.ah1.t
residual:r.ih.z.ih1.j.uw.ax.l rest:r.eh1.s.t restarted:r.iy.s.t.aa1.r.t.ih.d return:r.ih.t.er1.n rhythm:r.ih1.dh.ax.m right:r.ay1.t ring:r.ih1.ng
road:r.ow1.d rocking:r.aa1.k.ih.ng roger:r.aa1.j.er roll:r.ow1.l roman:r.ow1.m.ax.n room:r.uw1.m round:r.aw1.n.d route:r.uw1.t routine:r.uw.t.iy1.n
rug:r.ah1.g rummage:r.ah1.m.ih.j run:r.ah1.n running:r.ah1.n.ih.ng rustling:r.ah1.s.l.ih.ng
sad:s.ae1.d safe:s.ey1.f said:s.eh1.d sale:s.ey1.l same:s.ey1.m sat:s.ae1.t satisfied:s.ae1.t.ih.s.f.ay.d saw:s.ao1 say:s.ey1 says:s.eh1.z
scare:s.k.eh1.r scarecrow:s.k.eh1.r.k.r.ow scared:s.k.eh1.r.d school:s.k.uw1.l scraping:s.k.r.ey1.p.ih.ng scratch:s.k.r.ae1.ch scrawl:s.k.r.ao1.l
screaming:s.k.r.iy1.m.ih.ng scrape:s.k.r.ey1.p script:s.k.r.ih1.p.t scrubbed:s.k.r.ah1.b.d scurry:s.k.er1.iy sealed:s.iy1.l.d seance:s.ey1.aa.n.s search:s.er1.ch
second:s.eh1.k.ax.n.d see:s.iy1 seeing:s.iy1.ih.ng seen:s.iy1.n select:s.ax.l.eh1.k.t sell:s.eh1.l send:s.eh1.n.d sent:s.eh1.n.t servant:s.er1.v.ax.n.t
service:s.er1.v.ih.s set:s.eh1.t setting:s.eh1.t.ih.ng settle:s.eh1.t.ax.l settled:s.eh1.t.ax.l.d settling:s.eh1.t.l.ih.ng seven:s.eh1.v.ax.n
seventeen:s.eh.v.ax.n.t.iy1.n seventy:s.eh1.v.ax.n.t.iy sewing:s.ow1.ih.ng shadow:sh.ae1.d.ow shaking:sh.ey1.k.ih.ng shape:sh.ey1.p sharp:sh.aa1.r.p
she:sh.iy she'd:sh.iy.d she's:sh.iy.z sheet:sh.iy1.t shelves:sh.eh1.l.v.z shh:sh shift:sh.ih1.f.t shining:sh.ay1.n.ih.ng shoe:sh.uw1 shook:sh.uh1.k
short:sh.ao1.r.t should:sh.uh.d shoulder:sh.ow1.l.d.er shouldn't:sh.uh1.d.ax.n.t shout:sh.aw1.t show:sh.ow1 shower:sh.aw1.er shown:sh.ow1.n shut:sh.ah1.t
shutting:sh.ah1.t.ih.ng sick:s.ih1.k side:s.ay1.d sighed:s.ay1.d sight:s.ay1.t sign:s.ay1.n signal:s.ih1.g.n.ax.l since:s.ih.n.s sit:s.ih1.t
sitting:s.ih1.t.ih.ng six:s.ih1.k.s sixteen:s.ih.k.s.t.iy1.n sixty:s.ih1.k.s.t.iy size:s.ay1.z sketch:s.k.eh1.ch sky:s.k.ay1 slam:s.l.ae1.m
slammed:s.l.ae1.m.d slamming:s.l.ae1.m.ih.ng sleep:s.l.iy1.p sleeve:s.l.iy1.v slept:s.l.eh1.p.t slid:s.l.ih1.d slide:s.l.ay1.d slip:s.l.ih1.p
slit:s.l.ih1.t slow:s.l.ow1 small:s.m.ao1.l smell:s.m.eh1.l smoke:s.m.ow1.k sniff:s.n.ih1.f so:s.ow some:s.ax.m somebody:s.ah1.m.b.aa.d.iy
somebody'd:s.ah1.m.b.aa.d.iy.d someone:s.ah1.m.w.ah.n something:s.ah1.m.th.ih.ng somewhere:s.ah1.m.w.eh.r soon:s.uw1.n sorry:s.aa1.r.iy sound:s.aw1.n.d
south:s.aw1.th spare:s.p.eh1.r speak:s.p.iy1.k speed:s.p.iy1.d spill:s.p.ih1.l spin:s.p.ih1.n spite:s.p.ay1.t split:s.p.l.ih1.t spoke:s.p.ow1.k
spot:s.p.aa1.t spout:s.p.aw1.t spring:s.p.r.ih1.ng stack:s.t.ae1.k stair:s.t.eh1.r stand:s.t.ae1.n.d start:s.t.aa1.r.t statement:s.t.ey1.t.m.ax.n.t
static:s.t.ae1.t.ih.k station:s.t.ey1.sh.ax.n status:s.t.ae1.t.ax.s stay:s.t.ey1 steadied:s.t.eh1.d.iy.d step:s.t.eh1.p still:s.t.ih1.l
stitches:s.t.ih1.ch.ih.z stood:s.t.uh1.d stop:s.t.aa1.p straight:s.t.r.ey1.t stranger:s.t.r.ey1.n.j.er street:s.t.r.iy1.t stretch:s.t.r.eh1.ch striking:s.t.r.ay1.k.ih.ng
strong:s.t.r.ao1.ng struck:s.t.r.ah1.k struggle:s.t.r.ah1.g.ax.l stuck:s.t.ah1.k study:s.t.ah1.d.iy stutter:s.t.ah1.t.er sun:s.ah1.n supper:s.ah1.p.er
supply:s.ax.p.l.ay1 supposed:s.ax.p.ow1.z.d sure:sh.uh1.r surveyed:s.er.v.ey1.d swaying:s.w.ey1.ih.ng swear:s.w.eh1.r swing:s.w.ih1.ng switch:s.w.ih1.ch
swore:s.w.ao1.r sworn:s.w.ao1.r.n swung:s.w.ah1.ng system:s.ih1.s.t.ax.m
table:t.ey1.b.ax.l tag:t.ae1.g take:t.ey1.k taken:t.ey1.k.ax.n taking:t.ey1.k.ih.ng talk:t.ao1.k talkative:t.ao1.k.ax.t.ih.v talkie:t.ao1.k.iy tall:t.ao1.l
tally:t.ae1.l.iy tap:t.ae1.p tape:t.ey1.p tear:t.eh1.r tearing:t.eh1.r.ih.ng telegram:t.eh1.l.ax.g.r.ae.m telephone:t.eh1.l.ax.f.ow.n tell:t.eh1.l ten:t.eh1.n
tenant:t.eh1.n.ax.n.t tend:t.eh1.n.d terrible:t.eh1.r.ax.b.ax.l testing:t.eh1.s.t.ih.ng text:t.eh1.k.s.t than:dh.ax.n thank:th.ae1.ng.k
thanks:th.ae1.ng.k.s that:dh.ae.t that'll:dh.ae1.t.ax.l that's:dh.ae.t.s the:dh.ax their:dh.eh.r theirs:dh.eh1.r.z them:dh.eh.m
themselves:dh.eh.m.s.eh1.l.v.z then:dh.eh.n there:dh.eh.r there's:dh.eh.r.z these:dh.iy.z they:dh.ey they'd:dh.ey.d they'll:dh.ey.l they're:dh.eh.r
they've:dh.ey.v thimble:th.ih1.m.b.ax.l thing:th.ih1.ng think:th.ih1.ng.k third:th.er1.d thirsty:th.er1.s.t.iy thirteen:th.er.t.iy1.n thirty:th.er1.t.iy
this:dh.ih.s those:dh.ow.z though:dh.ow1 thought:th.ao1.t thread:th.r.eh1.d three:th.r.iy1 threw:th.r.uw1 throat:th.r.ow1.t through:th.r.uw1
throw:th.r.ow1 thrown:th.r.ow1.n thud:th.ah1.d thump:th.ah1.m.p tick:t.ih1.k tight:t.ay1.t till:t.ih.l time:t.ay1.m tin:t.ih1.n tired:t.ay1.er.d to:t.ax
toes:t.ow1.z together:t.ax.g.eh1.dh.er told:t.ow1.l.d tonight:t.ax.n.ay1.t too:t.uw1 took:t.uh1.k top:t.aa1.p torn:t.ao1.r.n touch:t.ah1.ch
tow:t.ow1 toward:t.ao1.r.d traffic:t.r.ae1.f.ih.k trail:t.r.ey1.l tried:t.r.ay1.d truck:t.r.ah1.k trust:t.r.ah1.s.t truth:t.r.uw1.th try:t.r.ay1
tune:t.uw1.n turn:t.er1.n twelve:t.w.eh1.l.v twenty:t.w.eh1.n.t.iy twice:t.w.ay1.s two:t.uw1
uh:ah unaware:ah.n.ax.w.eh1.r under:ah1.n.d.er underlined:ah1.n.d.er.l.ay.n.d undid:ah.n.d.ih1.d undo:ah.n.d.uw1 undoes:ah.n.d.ah1.z
undone:ah.n.d.ah1.n uneasy:ah.n.iy1.z.iy unfound:ah.n.f.aw1.n.d unit:y.uw1.n.ih.t unlit:ah.n.l.ih1.t unpacking:ah.n.p.ae1.k.ih.ng unseen:ah.n.s.iy1.n
unsettle:ah.n.s.eh1.t.ax.l unsure:ah.n.sh.uh1.r until:ax.n.t.ih1.l up:ah1.p upside:ah1.p.s.ay.d us:ax.s use:y.uw1.z used:y.uw1.z.d using:y.uw1.z.ih.ng
usual:y.uw1.zh.uw.ax.l usually:y.uw1.zh.uw.ax.l.iy usurp:y.uw.s.er1.p utility:y.uw.t.ih1.l.ih.t.iy
vehicle:v.iy1.ax.k.ax.l verdict:v.er1.d.ih.k.t very:v.eh1.r.iy via:v.ay1.ax view:v.y.uw1 vigil:v.ih1.j.ih.l visibility:v.ih.z.ih.b.ih1.l.ih.t.iy
visible:v.ih1.z.ih.b.ax.l visit:v.ih1.z.ih.t voice:v.oy1.s
wait:w.ey1.t wake:w.ey1.k walk:w.ao1.k walkie:w.ao1.k.iy walkway:w.ao1.k.w.ey wall:w.ao1.l want:w.aa1.n.t wardrobe:w.ao1.r.d.r.ow.b warm:w.ao1.r.m warning:w.ao1.r.n.ih.ng
was:w.ax.z wash:w.aa1.sh washroom:w.aa1.sh.r.uw.m wasn't:w.ah1.z.ax.n.t watch:w.aa1.ch water:w.ao1.t.er waver:w.ey1.v.er way:w.ey1 we:w.iy we'd:w.iy.d we'll:w.iy.l we're:w.iy.r
we've:w.iy.v weak:w.iy1.k weather:w.eh1.dh.er welfare:w.eh1.l.f.eh.r holster:hh.ow1.l.s.t.er wedding:w.eh1.d.ih.ng week:w.iy1.k weighing:w.ey1.ih.ng well:w.eh1.l went:w.eh1.n.t were:w.er
weren't:w.er1.n.t west:w.eh1.s.t wet:w.eh1.t what:w.ah1.t what's:w.ah1.t.s whatever:w.ah.t.eh1.v.er when:w.eh1.n whenever:w.eh.n.eh1.v.er where:w.eh1.r
where's:w.eh1.r.z wherever:w.eh.r.eh1.v.er whether:w.eh1.dh.er which:w.ih.ch while:w.ay1.l whimper:w.ih1.m.p.er whisper:w.ih1.s.p.er who:hh.uw1
who's:hh.uw1.z whoa:w.ow1 whoever:hh.uw.eh1.v.er whole:hh.ow1.l whose:hh.uw1.z why:w.ay1 wide:w.ay1.d widths:w.ih1.d.th.s wife:w.ay1.f will:w.ih.l
wind:w.ih1.n.d window:w.ih1.n.d.ow winter:w.ih1.n.t.er wire:w.ay1.er with:w.ih.dh without:w.ih.dh.aw1.t witnesses:w.ih1.t.n.ax.s.ih.z woke:w.ow1.k
woman:w.uh1.m.ax.n won't:w.ow1.n.t wonder:w.ah1.n.d.er wood:w.uh1.d word:w.er1.d work:w.er1.k worry:w.er1.iy worse:w.er1.s would:w.uh.d
wouldn't:w.uh1.d.ax.n.t wound:w.uw1.n.d wreck:r.eh1.k write:r.ay1.t writing:r.ay1.t.ih.ng written:r.ih1.t.ax.n wrong:r.ao1.ng wrote:r.ow1.t
year:y.iy1.r yes:y.eh1.s yet:y.eh1.t you:y.uw you'd:y.uw.d you'll:y.uw.l you're:y.er you've:y.uw.v your:y.er yours:y.uh1.r.z
engage:ih.n.g.ey1.j entry:eh1.n.t.r.iy prior:p.r.ay1.er received:r.ih.s.iy1.v.d reception:r.ih.s.eh1.p.sh.ax.n sarge:s.aa1.r.j subject:s.ah1.b.j.eh.k.t supervisor:s.uw1.p.er.v.ay.z.er treat:t.r.iy1.t unknown:ah.n.n.ow1.n update:ah1.p.d.ey.t
blue:b.l.uw1 carry:k.ae1.r.iy deliver:d.ih.l.ih1.v.er dennis:d.eh1.n.ih.s desk:d.eh1.s.k evil:iy1.v.ax.l hi:hh.ay1 rosa's:r.ow1.z.ax.z
spirit:s.p.ih1.r.ih.t stapler:s.t.ey1.p.l.er yeah:y.ae1
disturbance:d.ih.s.t.er1.b.ax.n.s elm:eh1.l.m female:f.iy1.m.ey.l garden:g.aa1.r.d.ax.n gnome:n.ow1.m goat:g.ow1.t male:m.ey1.l roof:r.uw1.f
roughly:r.ah1.f.l.iy store:s.t.ao1.r
chain:ch.ey1.n files:f.ay1.l.z premises:p.r.eh1.m.ih.s.ih.z records:r.eh1.k.er.d.z registration:r.eh.j.ih.s.t.r.ey1.sh.ax.n
ruth:r.uw1.th ellen:eh1.l.ax.n walter:w.ao1.l.t.er arthur:aa1.r.th.er tom:t.aa1.m leonard:l.eh1.n.er.d edith:iy1.d.ih.th irene:ay.r.iy1.n boy:b.oy1 funny:f.ah1.n.iy worried:w.er1.iy.d forget:f.er.g.eh1.t forgot:f.er.g.aa1.t mrs:m.ih1.s.ih.z rung:r.ah1.ng payphone:p.ey1.f.ow.n vacant:v.ey1.k.ax.n.t cash:k.ae1.sh issued:ih1.sh.uw.d summer:s.ah1.m.er
ashby:ae1.sh.b.iy dobbs:d.aa1.b.z harlan:hh.aa1.r.l.ax.n keough:k.iy1.ow lindqvist:l.ih1.n.d.k.w.ih.s.t mercer:m.er1.s.er ostrander:aa1.s.t.r.ae.n.d.er
business:b.ih1.z.n.ax.s dear:d.ih1.r property:p.r.aa1.p.er.t.iy hush:hh.ah1.sh lie:l.ay1 promise:p.r.aa1.m.ih.s sickroom:s.ih1.k.r.uw.m marsh:m.aa1.r.sh marsh's:m.aa1.r.sh.ih.z air:eh1.r neighbour:n.ey1.b.er wireless:w.ay1.er.l.ih.s wheels:w.iy1.l.z squeaking:s.k.w.iy1.k.ih.ng owing:ow1.ih.ng fuse:f.y.uw1.z worth:w.er1.th electrician:ih.l.eh.k.t.r.ih1.sh.ax.n
pruitt:p.r.uw1.ih.t quarles:k.w.ao1.r.l.z renner:r.eh1.n.er szabo:s.aa1.b.ow tolliver:t.aa1.l.ih.v.er vance:v.ae1.n.s whitlock:w.ih1.t.l.aa.k
garage:g.ax.r.aa1.zh garage's:g.ax.r.aa1.zh.ih.z workshop:w.er1.k.sh.aa.p forecourt:f.ao1.r.k.ao.r.t bench:b.eh1.n.ch pumps:p.ah1.m.p.s pump:p.ah1.m.p pit:p.ih1.t ramp:r.ae1.m.p waved:w.ey1.v.d shop:sh.aa1.p overalls:ow1.v.er.ao.l.z battery:b.ae1.t.er.iy battery's:b.ae1.t.er.iy.z gallons:g.ae1.l.ax.n.z horn:hh.ao1.r.n mechanic's:m.ax.k.ae1.n.ih.k.s prop:p.r.aa1.p release:r.ih.l.iy1.s rim:r.ih1.m sticks:s.t.ih1.k.s brakes:b.r.ey1.k.s collected:k.ax.l.eh1.k.t.ih.d dial:d.ay1.ax.l drain:d.r.ey1.n estate:ih.s.t.ey1.t leaf:l.iy1.f lift:l.ih1.f.t motorcycle:m.ow1.t.er.s.ay.k.ax.l saloon:s.ax.l.uw1.n stock:s.t.aa1.k tyres:t.ay1.er.z
vacancy:v.ey1.k.ax.n.s.iy confirm:k.ax.n.f.er1.m stockroom:s.t.aa1.k.r.uw.m wasted:w.ey1.s.t.ih.d stars:s.t.aa1.r.z register:r.eh1.j.ih.s.t.er register's:r.eh1.j.ih.s.t.er.z
what've:w.ah1.t.ax.v restroom:r.eh1.s.t.r.uw.m restricted:r.ih.s.t.r.ih1.k.t.ih.d position:p.ax.z.ih1.sh.ax.n guessed:g.eh1.s.t folder:f.ow1.l.d.er
folder's:f.ow1.l.d.er.z flat:f.l.ae1.t finish:f.ih1.n.ih.sh decides:d.ih.s.ay1.d.z coughing:k.ao1.f.ih.ng antiseptic:ae.n.t.ih.s.eh1.p.t.ih.k
agree:ax.g.r.iy1 bottom:b.aa1.t.ax.m cab:k.ae1.b cushions:k.uh1.sh.ax.n.z drink:d.r.ih1.ng.k fetched:f.eh1.ch.t fog:f.ao1.g fog's:f.ao1.g.z
fresh:f.r.eh1.sh gun:g.ah1.n herself:hh.er.s.eh1.l.f join:j.oy1.n lesson:l.eh1.s.ax.n lucky:l.ah1.k.iy maid:m.ey1.d miss:m.ih1.s money:m.ah1.n.iy
mud:m.ah1.d partner:p.aa1.r.t.n.er partner's:p.aa1.r.t.n.er.z peepholes:p.iy1.p.hh.ow.l.z piece:p.iy1.s pretend:p.r.ih.t.eh1.n.d
reminder:r.ih.m.ay1.n.d.er riveting:r.ih1.v.ih.t.ih.ng sake:s.ey1.k salesman:s.ey1.l.z.m.ax.n screwed:s.k.r.uw1.d screws:s.k.r.uw1.z sofa:s.ow1.f.ax
sold:s.ow1.l.d solid:s.aa1.l.ih.d squeak:s.k.w.iy1.k suppose:s.ax.p.ow1.z television:t.eh1.l.ax.v.ih.zh.ax.n televisions:t.eh1.l.ax.v.ih.zh.ax.n.z
television's:t.eh1.l.ax.v.ih.zh.ax.n.z thick:th.ih1.k argument:aa1.r.g.y.ax.m.ax.n.t carbolic:k.aa.r.b.aa1.l.ih.k cigarette:s.ih.g.er.eh1.t
cough:k.ao1.f coughed:k.ao1.f.t disinfectant:d.ih.s.ih.n.f.eh1.k.t.ax.n.t disturb:d.ih.s.t.er1.b flushed:f.l.ah1.sh.t handle:hh.ae1.n.d.ax.l
humming:hh.ah1.m.ih.ng lavender:l.ae1.v.ax.n.d.er overhear:ow.v.er.hh.iy1.r practising:p.r.ae1.k.t.ih.s.ih.ng rustle:r.ah1.s.ax.l scent:s.eh1.n.t
soft:s.ao1.f.t softly:s.ao1.f.t.l.iy sour:s.aw1.er stale:s.t.ey1.l sugar:sh.uh1.g.er swayed:s.w.ey1.d sweet:s.w.iy1.t sweets:s.w.iy1.t.s
switchboard:s.w.ih1.ch.b.ao.r.d tobacco:t.ax.b.ae1.k.ow toll:t.ow1.l adults:ax.d.ah1.l.t.s bedding:b.eh1.d.ih.ng bedding's:b.eh1.d.ih.ng.z
bent:b.eh1.n.t cellar:s.eh1.l.er cuttings:k.ah1.t.ih.ng.z dust:d.ah1.s.t elderly:eh1.l.d.er.l.iy false:f.ao1.l.s folded:f.ow1.l.d.ih.d
forced:f.ao1.r.s.t freezing:f.r.iy1.z.ih.ng headline:hh.eh1.d.l.ay.n items:ay1.t.ax.m.z label:l.ey1.b.ax.l partial:p.aa1.r.sh.ax.l pillow:p.ih1.l.ow
rate:r.ey1.t unpaid:ah.n.p.ey1.d wrappers:r.ae1.p.er.z brandt:b.r.ae1.n.t dunmore:d.ah1.n.m.ao.r farrow:f.ae1.r.ow haig:hh.ey1.g
kowalski:k.ax.w.aa1.l.s.k.iy lund:l.ah1.n.d moss:m.aa1.s okafor:ow.k.aa1.f.ao.r ostrow:aa1.s.t.r.ow pike:p.ay1.k reyes:r.ey1.ax.s vail:v.ey1.l
mr:m.ih1.s.t.er gist:j.ih1.s.t kin:k.ih1.n ankle:ae1.ng.k.ax.l sigh:s.ay1 wrist:r.ih1.s.t den:d.eh1.n deny:d.ih.n.ay1 unanswered:ah.n.ae1.n.s.er.d
yourself:y.er.s.eh1.l.f unlock:ah.n.l.aa1.k unlocked:ah.n.l.aa1.k.t swept:s.w.eh1.p.t unguarded:ah.n.g.aa1.r.d.ih.d grown:g.r.ow1.n traced:t.r.ey1.s.t
intro:ih1.n.t.r.ow reach:r.iy1.ch beam:b.iy1.m beyond:b.ih.y.aa1.n.d sill:s.ih1.l uniform:y.uw1.n.ih.f.ao.r.m vanished:v.ae1.n.ih.sh.t
clinic:k.l.ih1.n.ih.k course:k.ao1.r.s crest:k.r.eh1.s.t fixation:f.ih.k.s.ey1.sh.ax.n driving:d.r.ay1.v.ih.ng headlights:hh.eh1.d.l.ay.t.s
tubes:t.uw1.b.z bedside:b.eh1.d.s.ay.d caddy:k.ae1.d.iy cotton:k.aa1.t.ax.n reel:r.iy1.l tea:t.iy1 cabinet:k.ae1.b.ax.n.ax.t ice:ay1.s
machine:m.ax.sh.iy1.n post:p.ow1.s.t shiny:sh.ay1.n.iy stall:s.t.ao1.l hum:hh.ah1.m sip:s.ih1.p row:r.ow1 stamped:s.t.ae1.m.p.t unsaid:ah.n.s.eh1.d
sentence:s.eh1.n.t.ax.n.s wrap:r.ae1.p idle:ay1.d.ax.l receive:r.ih.s.iy1.v location:l.ow.k.ey1.sh.ax.n pattern:p.ae1.t.er.n prompt:p.r.aa1.m.p.t
range:r.ey1.n.j shine:sh.ay1.n collapse:k.ax.l.ae1.p.s peeping:p.iy1.p.ih.ng world:w.er1.l.d direction:d.er.eh1.k.sh.ax.n length:l.eh1.ng.k.th
aside:ax.s.ay1.d vary:v.eh1.r.iy plain:p.l.ey1.n replace:r.ih.p.l.ey1.s pad:p.ae1.d seat:s.iy1.t shade:sh.ey1.d drive:d.r.ay1.v china:ch.ay1.n.ax clock:k.l.aa1.k
quarter:k.w.ao1.r.t.er frances:f.r.ae1.n.s.ih.s weekend:w.iy1.k.eh.n.d tracked:t.r.ae1.k.t wipe:w.ay1.p wipers:w.ay1.p.er.z toilet:t.oy1.l.ax.t upstairs:ah.p.s.t.eh1.r.z
halves:hh.ae1.v.z practised:p.r.ae1.k.t.ih.s.t proof:p.r.uw1.f screen:s.k.r.iy1.n snow:s.n.ow1 staff:s.t.ae1.f steady:s.t.eh1.d.iy track:t.r.ae1.k
`;

const LEXICON = new Map(
  ENTRIES.trim()
    .split(/\s+/)
    .map((entry) => {
      const [word, said] = entry.split(":");
      return [word, said.split(".")] as const;
    }),
);

/** How a word is said, if it's known as it is. */
export const lookUp = (word: string): readonly string[] | undefined => LEXICON.get(word);
