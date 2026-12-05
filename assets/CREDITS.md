# Credits

## City and stronghold icons (`assets/cities/`, `assets/forts/`)

- Drawn on the first terrain maps; until December 2026 also on the fifth (고전 게임, which now has its own icons in `assets/map5/icons/`), and before that on the second (2안, taken out in December 2026).
- Made by the game's author with Gemini, for this game. The sheet (`assets_ver2.png`, 2400 x 1792) is kept out of the repository in `resources/`.
- Cut out with `tools/cut_assets.py`: the sheet's green ground is keyed out, and each icon is trimmed and halved in size.
- `cities/c1.png` to `cities/c5.png` (1-5단계 성) and `cities/c1_ruin.png` to `cities/c5_ruin.png` (파괴된 성), `cities/palace.png` (황궁), `cities/palace_ruin.png` (파괴된 황궁), `cities/port.png` (항구, not used yet), `forts/fort.png` (요새), `forts/fort_ruin.png` (파괴된 요새), `forts/pass.png` (관문), `forts/site.png` (성터).
- An earlier sheet by the author (`assets.png`) gave the icons used until this one. Its cavalry and fleet pictures were never used; armies on the map are drawn by the game itself.
- Until November 2026 the game used icons by CroN of the Naver cafe 「조조전 모드를 사랑하는 사람들의 모임」 (https://naver.me/Gahr0M8A, 전면 허용). They are no longer in the repository.

## Terrain maps (`assets/map/terrain_spring/summer/autumn/winter.jpg`, `assets/map/mini.jpg`)

- Made by the game's author with ChatGPT and Gemini, for this game: one map for each season, and a plainer one for the small maps. Saved as JPEG from the original 2048 x 2048 PNGs (`resources/map_*.png`, kept out of the repository; the generator's corner mark taken out in `resources/clean/`); the small map is scaled to 1024 x 1024.

## Second terrain maps (formerly `assets/map2/`, taken out in December 2026)

- Made by the game's author for this game, a second painting of the map in a frame, to compare with the first. Replaced by the fifth maps; the files are in the repository's history. Saved as JPEG from the original 2048 x 2048 PNGs (`resources/map2_*.png`, kept out of the repository; the generator's corner mark taken out in `resources/clean2/` with `resources/clean/unmark3.js`); the small map is scaled to 1024 x 1024.

## Fourth terrain maps and icons (`assets/map4/`)

- Made by the game's author with Gemini over the plain latitude-longitude sketch of `tools/mapgen.js --geo`, in ink and colour: one map for each season, a small map, and a sheet of city and stronghold icons in the same style. Saved as JPEG from the original 2048 x 2048 PNGs (`resources/map4/`, kept out of the repository; the generator's corner mark taken out in `resources/clean4/`); icons now cut from the author's second sheet `resources/map4/map4_assets2.png` (December 2026, adding the village and the camp) by `tools/cut_assets45.py` into `assets/map4/icons/`; the first sheet (`map4_assets.png`) gave the icons until then. The flag cloth and pole (`icons/ui/flag_cloth.png`, `flag_pole.png`, used by 4안 and 5안) were split from the first sheet's white flag. The author later drew each season again at 4096 x 4096 (`terrain_<season>_4096.jpg`, from `resources/map4/map4_<season>_4096.png`), shown when the map is zoomed in close.

## Fifth terrain maps (`assets/map5/`)

- Made by the game's author with Gemini over the sketch of `tools/mapgen.js --geo --ink --real` (heights from NOAA ETOPO 2022, public domain), in the look of a classic strategy game: one map for each season at 2048 x 2048 and at 4096 x 4096 (`terrain_<season>_4096.jpg`, shown when the map is zoomed in close). Saved as JPEG from the original PNGs (`resources/map5/`, kept out of the repository; the generator's corner marks taken out by the author, and the second mark in spring and autumn by reversing its blend over the sea, the marked originals kept in `resources/map5/_with_star/`); the small map is the summer map scaled to 1024 x 1024.
- Icons (`assets/map5/icons/`, December 2026): castles of tiers 1-5, palace, fort, pass, port, ruined site, each ruin, the white flag, a village (on every 거점) and a camp (진), in the same classic look, made by the author with Gemini on three sheets (`resources/map5/map5_assets_<what each holds>.png`, kept out of the repository; of the two villages and two camps drawn, the first of each is used). Cut out by `tools/cut_assets45.py`, the generator's corner mark painted over.

## Fallen city (`assets/ui/collapse.jpg`)

- Made by the game's author for this game; shown when a force falls. Saved as JPEG (1280 px wide) from the original PNG (`resources/img_collapse.png`, kept out of the repository), cropped at the right and bottom to leave out the generator's corner mark (`resources/clean/`).
