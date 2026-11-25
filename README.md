# Polňačka

**▶ Play it: https://YOUR-GITHUB-NAME.github.io/polnacka/**

A first-person offroad driving sandbox in the browser, set in Czech farmland and hills: gravel roads, fields, forests,
a mountain massif, rivers with fords and bridges, villages with traffic and people, races against bots, and a living
weather system (rain, hail, storm cells, supercells and tornadoes).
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

## Play

Open the page. Settings and your progress stay in your browser (localStorage); nothing is sent anywhere.

**Computer:** `W A S D` drive · `Space` handbrake · `Shift` nitro · `C` camera · `R` repair · `F` get out/in ·
`L` lights · `H` horn · `V` wipers · `B` binoculars (on foot) · `U` drone station · `P` weather · `T` time of day ·
`M` mute · `0` jump to the mountains · `Esc` menu.

**Phone / tablet (landscape):** ◀ ▶ steer, PLYN gas, BRZDA brake, RUČNÍ handbrake, NITRO. Drag anywhere to look round.
On foot and with the drone, a floating stick on the left walks/flies. The door button gets in or out (stop the car first),
the drone button flies the drone, ⋯ opens more. Buttons can be dragged and resized.
Phones start on **low** quality; change it in the menu. Try the touch controls on a computer with `?touch=1`.

## Phones

Phones and tablets are detected automatically and get lighter graphics (lower resolution, smaller shadows, less grass/traffic).
Add `?fps=1` to the address to see the frame rate, `?pc=1` to force the full computer settings, `?mobile=1` to try the phone settings on a computer.

## License

MIT, see [LICENSE](LICENSE). Uses [three.js](https://threejs.org) (MIT, loaded from a CDN) and the Barlow fonts from Google Fonts (SIL Open Font License).
