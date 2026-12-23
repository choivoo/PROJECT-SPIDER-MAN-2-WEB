"""Single source of truth for every cube model (Blockbench space: Y up, faces -Z, +X = the model's right)."""
# cube: (material, from, size, opts)   opts: rot=(x,y,z) degrees about origin=(x,y,z), inflate
def c(mat, frm, size, **o): return dict(mat=mat, frm=list(frm), size=list(size), **o)
def bone(name, pivot, cubes, parent=None, rot=(0,0,0)): return dict(name=name, pivot=list(pivot), cubes=cubes, parent=parent, rot=list(rot))

def arm(side):
    s = 1 if side == 'right' else -1
    x0 = 4 if s == 1 else -8
    cubes = [
        c('robe', (x0,17,-2), (4,7,4), inflate=.12),
        c('porcelain', (x0,12,-2), (4,5,4), inflate=.02),
        c('brass', (x0-1,16,-3), (6,1,6), inflate=-.35),
        c('brass', (x0-1,14,-3), (6,1,6), inflate=-.55),
        c('brass_trim', (x0-1,21,-3), (6,1,6), inflate=-.45),
        c('glow', (x0+1,12,-3), (2,3,1), inflate=-.3),
    ]
    if s == 1:   # coil of bell rope on the right shoulder
        cubes += [c('rope', (x0-1,22,-3), (6,1,6), inflate=.15), c('rope', (x0,23,-2), (4,1,4), inflate=.35)]
    else:        # half-bell pauldron on the left
        cubes += [c('brass', (x0-2,21,-3), (7,2,6), inflate=.1), c('brass_trim', (x0-2,20,-4), (7,1,8), inflate=.1),
                  c('brass', (x0-1,23,-2), (5,2,4), inflate=.1), c('iron', (x0+1,25,-1), (2,1,2))]
    return bone(f'{side}_arm', (5*s,22,0), cubes)

def leg(side):
    s = 1 if side == 'right' else -1
    x0 = 0 if s == 1 else -4
    return bone(f'{side}_leg', (1.9*s,12,0), [
        c('robe', (x0,5,-2), (4,7,4), inflate=.05),
        c('porcelain', (x0,0,-2), (4,5,4), inflate=.1),
        c('brass_trim', (x0,5,-3), (4,1,6), inflate=.05),
        c('brass', (x0,0,-3), (4,2,1), inflate=.1),
        c('robe_trim', (x0,3,2) , (4,9,1), inflate=-.1),
    ])

WARDEN = dict(name='bellwarden', tex=128, height=36, bones=[
    bone('head', (0,24,0), [
        c('void', (-3,24,-3), (6,5,6)),                       # hollow inside: there is no face
        c('brass_trim', (-5,24,-5), (10,1,10), inflate=.1),   # flared lip
        c('brass', (-4,25,-4), (3,4,8), inflate=.15),         # split bell wall leaves a tall front opening
        c('brass', (1,25,-4), (3,4,8), inflate=.15),
        c('brass', (-1,25,1), (2,4,3), inflate=.15),
        c('brass', (-4,29,-4), (8,2,8), inflate=.15),
        c('brass_trim', (-3,31,-3), (6,1,6), inflate=.15),
        c('iron', (-1,32,-2), (2,2,1)), c('iron', (-1,32,1), (2,2,1)), c('iron', (-1,34,-2), (2,1,4)),
        c('glow', (-1,25,-4), (2,3,1), inflate=-.35),         # the clapper-light
        c('porcelain', (4,28,-1), (1,1,2)),                   # tuning fork crest, right side only
        c('porcelain', (5,28,-1), (1,2,2)), c('porcelain', (5,30,-2), (1,6,1)), c('porcelain', (5,30,1), (1,6,1)),
    ]),
    bone('body', (0,24,0), [
        c('robe', (-4,12,-2), (8,12,4), inflate=.15),
        c('brass_trim', (-4,22,-3), (8,2,6), inflate=.05),
        c('brass', (-3,19,-3), (6,1,1)), c('brass', (-3,17,-3), (6,1,1)),
        c('glow', (-1,18,-3), (2,3,1), inflate=.1),
        c('rope', (-4,13,-3), (8,1,6), inflate=.2),
        c('chime', (-4,9,-3), (1,4,1)), c('chime', (-2,8,-3), (1,5,1)), c('chime', (1,8,-3), (1,5,1)), c('chime', (3,9,-3), (1,4,1)),
        c('robe_trim', (-1,5,-3), (2,8,1), inflate=-.1),
    ]),
    bone('sash', (0,22,3), [c('rope', (-3,14,3), (1,8,1)), c('rope', (2,12,3), (1,10,1)),
        c('robe_trim', (-2,11,3), (4,11,1), inflate=-.2)], parent='body', rot=(-6,0,0)),
    bone('sash_tip', (0,12,3), [c('chime', (-3,11,3), (1,3,1), inflate=.25), c('chime', (2,9,3), (1,3,1), inflate=.25),
        c('robe_trim', (-2,4,3), (4,7,1), inflate=-.25)], parent='sash'),
    arm('right'), arm('left'), leg('right'), leg('left')])

def tower_leg(n, sx, sz):
    x, z = (13*sx, 9*sz)
    return bone(n, (x,34,z), [
        c('wood', (x-2,17,z-2), (4,18,4)), c('brass_trim', (x-3,16,z-3), (6,2,6), inflate=-.2),
        c('iron', (x-2,3,z-2), (4,14,4), inflate=-.4), c('wood', (x-3,0,z-3), (6,4,6)),
        c('brass', (x-3,3,z-3), (6,1,6), inflate=.2)], parent='frame', rot=(0,0,0))
def hammer(n, s):
    x = 19*s
    return bone(n, (x,43,0), [
        c('iron', (x-1,26,-1), (2,18,2)), c('brass', (x-2,41,-2), (4,4,4), inflate=.1),
        c('wood', (x-3,20,-6), (6,7,12)), c('brass_trim', (x-3,20,-8), (6,7,2), inflate=.35),
        c('brass_trim', (x-3,20,6), (6,7,2), inflate=.35), c('glow', (x-1,22,-9), (2,3,1), inflate=.2)], parent='frame')

CARILLON = dict(name='carillon', tex=256, height=56, bones=[
    bone('frame', (0,34,0), [
        c('wood', (-20,41,-3), (40,5,6)), c('wood', (-15,34,-11), (4,4,22)), c('wood', (11,34,-11), (4,4,22)),
        c('wood', (-14,38,-2), (3,3,4)), c('wood', (11,38,-2), (3,3,4)),
        c('brass_trim', (-9,40,-4), (3,7,8), inflate=.1), c('brass_trim', (6,40,-4), (3,7,8), inflate=.1),
        c('wood', (-10,46,-4), (20,2,8)), c('wood', (-7,48,-3), (14,2,6)), c('wood', (-4,50,-2), (8,2,4)),
        c('iron', (-1,52,-1), (2,4,2)), c('rope', (-15,33,-11), (30,1,1)), c('rope', (-15,33,10), (30,1,1))]),
    bone('bell', (0,41,0), [
        c('iron', (-2,37,-2), (4,4,4)), c('brass', (-5,34,-5), (10,3,10)), c('brass', (-7,29,-7), (14,5,14)),
        c('brass_trim', (-8,27,-8), (16,2,16), inflate=-.3), c('brass', (-8,21,-8), (16,6,16)),
        c('brass', (-9,18,-9), (18,3,18)), c('brass_trim', (-10,16,-10), (20,2,20)),
        c('glow', (-5,23,-9), (3,3,1), inflate=-.1), c('glow', (2,23,-9), (3,3,1), inflate=-.1),
        c('glow', (-1,28,-8), (2,5,1), inflate=.05)], parent='frame'),
    bone('clapper', (0,34,0), [c('iron', (-1,17,-1), (2,17,2)), c('glow', (-3,11,-3), (6,6,6)), c('iron', (-1,9,-1), (2,2,2))], parent='bell'),
    hammer('right_hammer', 1), hammer('left_hammer', -1),
    tower_leg('leg_fr', 1, -1), tower_leg('leg_fl', -1, -1), tower_leg('leg_br', 1, 1), tower_leg('leg_bl', -1, 1)])

MODELS = [WARDEN, CARILLON]

def pack(model):
    """Assign box-UV offsets with a shelf packer. Mirrors nothing, so every face is painted uniquely."""
    T = model['tex']; items = [cu for b in model['bones'] for cu in b['cubes']]
    x = y = shelf = 0
    for cu in sorted(items, key=lambda k: -(k['size'][1]+k['size'][2])):
        w,h,d = cu['size']; W,H = 2*(w+d), h+d
        if x+W > T: x, y, shelf = 0, y+shelf, 0
        assert y+H <= T, (model['name'], 'atlas full')
        cu['uv'] = [x,y]; x += W; shelf = max(shelf,H)
    return model
for m in MODELS: pack(m)
