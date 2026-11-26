# Polňačka

**Play it: https://astrome0.github.io/polnacka/**

A first-person offroad driving sandbox in the browser, set in Czech farmland and hills: gravel roads, fields, forests,
a mountain massif, bogs, rivers with fords and bridges, villages with traffic and people, races against bots, and a living
weather system (rain, hail, storm cells, supercells and tornadoes). In December it's winter: snow, snowmen, snowball fights and blizzards.
Seven vehicles, you can get out and walk, and fly a camera drone. Built with [three.js](https://threejs.org)
(loaded from a CDN, no install needed). The game's text is Czech.

## Vehicles

| | |
|---|---|
| **Fénix R5** | light rally hatchback |
| **Buvol 4×4** | heavy work pickup |
| **Goliáš** | monster truck |
| **Střela GT** | supercar (great on tarmac, hopeless in a field) |
| **Kamzík** | old 4×4 with a tarp |
| **Cvrček** | open tube-frame buggy, with an adjustable suspension slider |
| **Bohouš** | tractor |

## What's in it

- Fields you can drive through and flatten, forests with mud tracks, fords, bridges, a mountain road with crags and a tree line.
- Traffic that uses real vehicle physics: cars overtake, queue, turn around, get angry after a crash (and sometimes call a tow truck).
- Panel damage: dents, broken glass and parts that fall off.
- Day and night cycle, random weather and moving storm cells with lightning, hail, wind gusts and tornadoes.
- Races against five bots through forest, fields and fords.
- A camera drone with upgrades, binoculars on foot.
- Bogs and peat moors with reeds, dead snags and dark pools.

## Winter edition (December)

For the holidays the land is under snow (the file `js/winter.js`; without it the game is the summer one).

- Real snow depth: every tyre, boot print and snowball leaves a groove you can see into, and they cross cleanly.
  Old tracks keep their worn ruts down to the earth, and the plough has thrown banks along the roads (you can't drive through them).
- Frozen bog pools and ditches you can drive on, bare broadleaf trees and snowy spruces, a low winter sun.
- **Snowmen:** on foot, hold `E` and walk to roll a snowball that grows as it picks the snow up. Push a smaller ball
  against a bigger one to lift it on; the third one gets a carrot, coal eyes, buttons and branch arms. Drive into it and it bursts.
- **Snowball fights:** click to throw. Blobs stick to your car until the wipers clear them. Hit a passing car twice and
  the driver pulls up, gets out and throws back (hit them three times and they give up). Hold `Q` in the snow to carry a stock of 12.
- **Blizzards:** a whiteout that comes and goes in the gusts, slanting snow, powder blown along the ground and
  drifts growing across the roads (they slow the car down, and it slowly flattens them).

## Play

Open the page. Settings and your progress stay in your browser (localStorage); nothing is sent anywhere.

**Computer:** `W A S D` drive · `Space` handbrake · `Shift` nitro · `C` camera · `R` repair · `F` get out/in ·
`L` lights · `H` horn · `V` wipers · `B` binoculars (on foot) · `U` drone station · `P` weather · `T` time of day ·
`M` mute · `0` jump to the mountains · `6` to the nearest bog · `Esc` menu.
In winter, on foot: `E` (hold) roll a snowball · click throw a snowball · `Q` (hold) scoop snowballs into your stock.

**Phone / tablet (landscape):** steer, PLYN gas, BRZDA brake, RUČNÍ handbrake, NITRO. Drag anywhere to look round.
On foot and with the drone, a floating stick on the left walks/flies. The door button gets in or out (stop the car first),
the drone button flies the drone, ⋯ opens more. Buttons can be dragged and resized.
In winter on foot there are three more: HOĎ throws (hold to keep throwing), NABER scoops snowballs, VÁLEJ rolls one.
Phones start on **low** quality; change it in the menu. Try the touch controls on a computer with `?touch=1`.

## Phones

Phones and tablets are detected automatically and get lighter graphics (lower resolution, smaller shadows, less grass/traffic).
Add `?fps=1` to the address to see the frame rate, `?pc=1` to force the full computer settings, `?mobile=1` to try the phone settings on a computer.

## License

MIT, see [LICENSE](LICENSE). Uses [three.js](https://threejs.org) (MIT, loaded from a CDN) and the Barlow fonts from Google Fonts (SIL Open Font License).
