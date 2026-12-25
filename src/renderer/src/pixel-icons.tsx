import type { AgentClientId, BuiltinAgentClientId } from '../../shared/contracts';

const builtinClientColors: Record<BuiltinAgentClientId, string> = {
  opencode: '#55d6ae',
  pi: '#f2b86b',
  'claude-code': '#c78cff',
  codex: '#8ba5ff',
  'deepseek-harness': '#4dabf7',
  antigravity: '#f47d99',
};

export const clientColors: Record<AgentClientId, string> = builtinClientColors;

// Compile the pixel maps once, with one SVG path per shade.
function sprite(base: string, shadow: string, light: string, map: string) {
  const colors: Record<string, string> = {
    x: '#07050d',
    o: base,
    s: shadow,
    l: light,
    w: '#fffaff',
    g: '#ffcf4a',
    b: '#4dc4ff',
  };
  const paths: Record<string, string> = {};
  map
    .trim()
    .split('\n')
    .forEach((row, y) => {
      [...row.trim()].forEach((cell, x) => {
        if (cell !== '.') paths[cell] = (paths[cell] ?? '') + `M${x} ${y}h1v1h-1z`;
      });
    });
  return Object.entries(paths).map(([cell, d]) => <path key={cell} d={d} fill={colors[cell]} />);
}

const icons = {
  mana: sprite(
    '#4dc4ff',
    '#4558ca',
    '#9cffff',
    `
.......xx.......
......xwlx......
.....xwllox..w..
....xwlllooxwww.
...xwlolooosxw..
..xwloolooossx..
.xwlooolooosssx.
.xllooooloosssx.
..xollooooossx..
...xslolooosx...
....xsolossx....
..w..xslssx.....
.www..xlsx......
..w....xx.......`,
  ),
  coin: sprite(
    '#ffcf4a',
    '#bc5827',
    '#ffec8c',
    `
......xxxxx.....
....xxlllooxx...
...xwwlooossgx..
..xwlossssoosgx.
..xlssollossosx.
.xwosollgggososx
.xwosogggggososx
.xlosogggggosssx
.xlosogggggosogx
.xgosogggososssx
..xgosooossosgx.
..xgooossooosgx.
...xsogggggssx..
....xxssssxxx...
......xxxx......`,
  ),
  scroll: sprite(
    '#ffd08b',
    '#b66a48',
    '#fff0bd',
    `
....xxxxxxxxxxx.
...xllllllllllox
..xlowooooooxsox
..xlooooooooxxxx
..xlosssssssox..
..xloooooooox...
..xlossssoooox..
..xloooooooox...
..xlosssssoox...
..xloooooooox...
.xxxxxxxxxoox...
xllloooooolox...
xosxssssssosx...
.xxxxxxxxxxx....`,
  ),
  shield: sprite(
    '#4be88a',
    '#17896b',
    '#adffd5',
    `
.......xx.......
.....xxwwxx.....
..xxxwllllwxxx..
.xwllooooossolx.
.xwloooooossslx.
.xwlooowwossslx.
.xwlooowwossslx.
.xwlowwwwwwsslx.
.xwlooowwossslx.
..xlooowwosslx..
..xwlooooosslx..
...xwloossolx...
....xwlssolx....
.....xwlllx.....
......xllx......
.......xx.......`,
  ),
  refresh: sprite(
    '#4dc4ff',
    '#3571b0',
    '#bbfaff',
    `
................
.....llllll...l.
...llooooooolll.
..loo......lloo.
.loo......llllo.
.oo......oooooo.
.oo......ssssss.
.ss.............
.............ll.
.llllll......oo.
.ooooo.......oo.
.ooo.......loo..
.oolloooooloo...
.o...oooooo.....
.....ssssss.....`,
  ),
  chest: sprite(
    '#e78439',
    '#8a3c35',
    '#fff09a',
    `
................
...xxxxxxxxxx...
..xglgooooglgx..
.xglgoooooolglx.
.xgogssssssgogx.
.xgogssssssgogx.
.xggggllllggggx.
.xxxxgllggxxxxx.
.xgogxggxssgogx.
.xgogxxxxssgogx.
.xgogoooooogogx.
.xgogssssssgogx.
.xggggggggggggx.
.xxxxxxxxxxxxxx.`,
  ),
  skull: sprite(
    '#ff5d73',
    '#a93261',
    '#ffc4ca',
    `
................
.....xxxxxx.....
...xxllllllxx...
..xllooooooosx..
.xllooooooooosx.
.xloooooooooosx.
.xloxxxooxxxosx.
.xooxxxooxxxosx.
.xooxxxooxxxosx.
..xsoooxxooosx..
...xxooooooxx...
....xoxoxoxx....
....xoxoxoxx....
.....xxxxxx.....`,
  ),
  crown: sprite(
    '#ffcf4a',
    '#c36927',
    '#fff294',
    `
.......xx.......
......xllx......
.......gx.......
.xx...xlgx...xx.
xllx..xlgx..xllx
.xggxxllggxxggx.
.xlggllggggggsx.
.xlggggbbggggsx.
..xlgxbbbbxgsx..
..xlgggbbgggsx..
..xssssssssssx..
..xwllllllllox..
..xgggggggggsx..
..xxxxxxxxxxxx..`,
  ),
  codex: sprite(
    builtinClientColors.codex,
    '#4653a2',
    '#d4e4ff',
    `
.....xxxxxx.....
....xbbbbbsx....
...xbxxxxbbx....
..xxlllloxxx....
.xllloooooosx...
.xwlooooooosx...
xwloooooooooox..
xllloooooooosx..
.xxxxxxxxxxxxx..
.xbbbbxxbbbbx...
.xsxxxssxxxox...
.xlooxllxooox...
.xlosxloxosox...
.xssxsoosxssx...
..xx.xssx.xx....
......xx........`,
  ),
  'claude-code': sprite(
    builtinClientColors['claude-code'],
    '#68429d',
    '#edd3ff',
    `
..........xxxx..
.......xxxllox..
......xllooox...
.....xloosxx....
.....xloosx.....
....xlooogsx....
....xlooggssx...
...xloooogssx...
...xloosssssx...
..xggggggggggx..
..xssggxxggssx..
.xxoooggggoooxx.
xllloooooooossxx
xooooosssssssssx
.xxxxxxxxxxxxxx.`,
  ),
  antigravity: sprite(
    builtinClientColors.antigravity,
    '#ad376b',
    '#ffcbdf',
    `
.......xx.......
......xwlx......
..l...xwlx...l..
.....xwllox.....
....xwllloox....
...xwllwwloox...
.xxwllwwwwloosx.
xllloowwwwoosssx
.xxooolwwloossx.
...xssoooossx...
....xssoossx....
.....xsossx.....
..l...xssx...l..
......xssx......
.......xx.......`,
  ),
  opencode: sprite(
    builtinClientColors.opencode,
    '#25877c',
    '#b2ffe6',
    `
.......gg.......
.......ss.......
..xxxxxxxxxxxx..
.xllloooooooosx.
.xloxxxxxxxxosx.
xxoxxxxxxxxxxoxx
loxxllxxxllxxsol
loxxllxxxllxxsol
soxxxxxxxxxxxxos
xxoxxxllllxxxoxx
.xloxxxxxxxxosx.
.xlooooooooogsx.
..xssssssssssx..
...xxxxxxxxxx...`,
  ),
  pi: sprite(
    builtinClientColors.pi,
    '#aa5b34',
    '#ffedac',
    `
.......xx.......
......xllx......
.....xloolx.....
....xloxxolx....
...xloxxxxolx...
..xllllllllllx..
.xoooolooooolox.
xloxxolxxolxxolx
xloxxooxxolxxosx
.xoxolxxxolxosx.
..xoosxxxooosx..
...xssxxxxssx...
....xsoxxosx....
.....xsoosx.....
......xssx......
.......xx.......`,
  ),
  'deepseek-harness': sprite(
    builtinClientColors['deepseek-harness'],
    '#295a98',
    '#b1edff',
    `
......xxxx......
....xxggggxx....
...xlwlllloox...
..xwlooooooosx..
..xlooggggoosx..
.xxlogxxxxgosxx.
xgsogxllxxxgosgx
xgsogxloxxxgosgx
xgsogxxxxxxgosgx
.xxlogxxxxgosxx.
..xsooggggoosx..
...xsoooooosx...
..xxssssssssxx..
.xggggooooggggx.
.xxxxxxxxxxxxxx.`,
  ),
  custom: sprite(
    '#5eead4',
    '#0f766e',
    '#ccfbf1',
    `
....xx....xx....
....xlx..xlx....
....xlx..xlx....
..xxxxxxxxxxxx..
.xllloooooooosx.
.xlooggggggoosx.
.xlogwllllggosx.
.xloglooooglosx.
.xloglooooglosx.
.xloggggggggosx.
.xlooooooooossx.
..xssssssssssx..
....xxxoooxxx...
......xooox.....
......xsssx.....
.......xxx......`,
  ),
};

export type PixelIconName = keyof typeof icons;

export function isBuiltinIcon(name: string): name is PixelIconName {
  return name in icons;
}

export function PixelIcon({
  name,
  size = 16,
  className,
  accentColor,
}: {
  name: string;
  size?: number;
  className?: string;
  accentColor?: string;
}) {
  const spriteNodes = isBuiltinIcon(name)
    ? icons[name]
    : accentColor
      ? sprite(
          accentColor,
          '#2f2850',
          '#f5f2ff',
          `
....xx....xx....
....xlx..xlx....
....xlx..xlx....
..xxxxxxxxxxxx..
.xllloooooooosx.
.xlooggggggoosx.
.xlogwllllggosx.
.xloglooooglosx.
.xloglooooglosx.
.xloggggggggosx.
.xlooooooooossx.
..xssssssssssx..
....xxxoooxxx...
......xooox.....
......xsssx.....
.......xxx......`,
        )
      : icons.custom;
  return (
    <svg
      aria-hidden="true"
      className={className}
      viewBox="0 0 16 16"
      width={size}
      height={size}
      shapeRendering="crispEdges"
      style={{ imageRendering: 'pixelated' }}
    >
      {spriteNodes}
    </svg>
  );
}
