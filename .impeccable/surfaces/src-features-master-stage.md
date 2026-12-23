---
version: 1
slug: 'src-features-master-stage'
primary_target: 'src/features/master/stage'
related_targets: []
---

# Regia (Master home, `#/master/stage`)

Mode: Operate. Audience: the GM at the table, on a laptop (1366–1536 px), mid-session, talking while operating. 6–15 areas, 10–25 scenes per area; encounters may sit in an area among its scenes, or in none. Wrong if: too many steps to go live, unclear what the players see, overloaded UI. Selection never changes the player screen; going live is one press (button, Enter, double click).

## Direction contract

THESIS: Left to right is the GM's thought: where I am (area), what I pick (scene), what I show (preview → on air). Refuses the media-library default where preview and on-air live in a modal or a hidden drawer: both monitors are always in sight (the floating preview is for the other sections).

OWN-WORLD: La Cartuccia Ritrovata on the Master: slate-950 ground, slate-900 rules, indigo-600 as the single accent for selection and the one primary command; rose-500/600 only for on-air (tally border, IN ONDA tag, dot). The on-air monitor sits in the JRPG window (cartridge-blue gradient, white 3px frame, double inner rule). Cinzel small caps for the area heading and scene titles on monitors; Inter for everything operated.

STORY: The GM sees at once what is on air (rose frame, area dot, card tag), browses areas and scenes without touching the screen, checks the preview, and sends it with one press; encounters prepare and start from the same place, and any of them can be recalled from wherever the GM is (I); the blackout is in the on-air monitor's header, and the quick commands (texts, effects, audio) are under it. Sound and effects adjust what the scene has and what was added (their command is off when there is neither); "Aggiungi al volo" (A) puts any music, sound or effect of the library, or a new file, over whatever is on air. Live changes last until the next scene; only "Tieni nella scena" writes one of them into a narrative scene, never into an encounter.

FIRST VIEWPORT: Command strip on top. Column 1 (13.5rem, 15rem when wide): areas list, cover 52×32 + name + scene count, rose dot on the area on air, "+ Nuova"; "Senza area" last, only when some scenes have none. Column 2 (flex): area title in Cinzel, "Scena", "Incontro" and "Richiama incontro", grid of 16:9 scene cards (3 columns at 1366, more when wider), selected = indigo ring + tint, on air = rose ring + IN ONDA tag. Column 3 (21rem, 25rem when wide): Anteprima monitor of the selected scene, name + fade + sound (line-up for an encounter), full-width indigo "Manda in onda" (Enter); under it the JRPG window "In onda": what is on air and what is heard, the blackout icon, the program monitor, scene/battle switch when both exist, then the quick commands: Testi (title, texts, quick text), Effetti, Audio (mute, music with the blackout, mixer), and full width under them Aggiungi al volo, each in a popover. All of them above the fold at 1366×768.

FORM: Tre colonne (option 3 of the dealt hand; my list position 2 of 6). seed:586d5f93fbf0bfb4. Signature move: the on-air monitor as the JRPG window with the rose tally frame, echoed on the card and the area dot. Signature interaction: keyboard flow (←/→/↑/↓ select, Enter goes live, I recalls an encounter, B blackout, T all texts, 0 title, 1–9 texts, A add on the fly), drag cards to reorder within their area (the card's menu moves them to another).

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
