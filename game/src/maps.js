// What lies where in each land: burners to rest at, shards, chests, wild echoes, gathering spots, challenge stones, great enemies.
export const MAPS = {
  A: { name: '붉은 역전도시', box: [-125, -205, 125, 45], burners: [[4.8, -121.6, '거리'], [-6.5, -106, '광장'], [-49, -95.4, '거주 구역'], [49, -88.4, '폐허'], [4.6, 262.4, '아래 통로'], [4.4, -65.6, '등롱길']],
    frags: [[13, 1.08, -191], [-5.7, 0, -127.6], [18, 0, -76.5], [-101, 0, -72], [-54, 0, -113.4], [98, 1.2, -98], [106, 0, -116], [36, 0, 293.6], [-12.4, 0, 303]],
    chests: [[-8.5, -179.5, .8, 1], [-20.5, -87, 1.6, 1], [-96, -112.5, .6, 2], [105.5, -68, 3.6, 2], [57.5, 293.4, -.4, 2], [-20, 6, 1.6, 2]], packs: [['a1', 0, -152, ['soldier', 'soldier']], ['a2', -38, -92, ['soldier', 'soldier', 'ringer']], ['a3', -80, -91, ['soldier', 'ringer', 'soldier']], ['a4', 39, -91, ['soldier', 'ringer']], ['a5', 92, -82, ['soldier', 'soldier', 'ringer']], ['a6', 0, -52, ['ringer', 'soldier', 'ringer']], ['a7', 0, 280, ['soldier', 'soldier']]],
    herbs: [[6, -160], [-15, -108], [22, -96], [-68, -112], [-100, -96], [74, -114], [98, -72], [-6, 294]], stone: [[21, -103, 'A1'], [-94, -73, 'A2']], big: [['general', -78, -92], ['weeper', 0, 0]] },
};
export const fragSum = () => Object.values(MAPS).reduce((n, m) => n + m.frags.length, 0);
export let FRAG_N = 9; export const count = () => { FRAG_N = fragSum(); };
