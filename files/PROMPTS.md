# Kal Pakka: prompts in order (paste one at a time)
Switch model with /model. Opus = architecture and integration, Sonnet = feature work, Haiku = small jobs.

## Prompt 1 (Opus): scaffold
Read CLAUDE.md and SPEC.md fully. Build ONLY step 1 of section 11.
- Create index.html (all code inline) and an /assets folder.
- Full-screen stage showing assets/room_calm.jpg. If missing, show a dark placeholder so the game still runs.
- HOTSPOTS config object from section 10, with ?debug=1 drawing outlines and labels.
- Diegetic clock: an alarm-clock element showing 11:30 PM to 8:00 AM over 90 real seconds.
- Productivity bar driven by hold-to-code on the laptop hotspot; drains slowly otherwise.
- Win at 8:00 AM, fail at 0, instant restart.
- Do NOT build the Mom intro, interruptions, shop, endings or clips yet.
Run it, tell me how to test, and stop.

## Prompt 2 (Sonnet): Mom intro
Read CLAUDE.md and SPEC.md. Build ONLY step 2 (section 4 and Bond/currency logic).
- Mom intro plays on assets/room_mom_door.jpg (placeholder if missing) with speech bubbles over the image and tappable choice chips near her. No separate menu screen.
- Beat 1 chai/coffee/"Kuch nahi, mummy", Beat 2 khaana options, exact Hinglish lines and effects from section 4. Always-visible Skip button.
- Store results in a game state object: currency type (Chai or Coffee Points), Bond, starting Hunger, bonus seconds, food-skipped flag.
- Coffee: focus spike now, crash at 40 sec (just set a flag and show a flash for now).
- Then start the night with that state. Show Bond as a small Mom icon.
Run it, tell me how to test, and stop.

## Prompt 3 (Sonnet): interruptions
Read CLAUDE.md and SPEC.md. Build ONLY step 3, section 6, in two batches.
Batch A: Mom at door, Doomscrolling, Kalorant call, Wi-Fi blink.
Batch B (after I confirm A works): Battery 7%, Hunger, Usage-limit boss in the final 15 sec.
- Use hotspots and in-room cues (door light strip, router LED, phone buzzing), not text popups.
- Spawn timing per section 5. Exact costs from the section 6 table.
Run it, tell me how to test, and stop after each batch.

## Prompt 4 (Opus): clips, match-cuts, impact frames
Read CLAUDE.md and SPEC.md, especially sections 8, 10, 10b, 10c. Build ONLY step 4.
- Video overlay system with match-cuts: poster = matching still, 150 ms cross-fade, no black screens, preload on title screen.
- Game keeps running during clips, HUD dimmed to 40%, input frozen max 4 sec.
- Wire clip_mom_burst.mp4 to Mom's entry and clip_parry_impact.mp4 to perfect parries. Missing or slow clips fall back to the code impact frame (hitstop, ink inversion, Devanagari callout, screen punch, chromatic split, audio drop and boom).
- Make the HUD diegetic as in 10c (alarm clock, laptop glow, phone battery).
Run it, tell me how to test, and stop.

## Prompt 5 (Sonnet): shop, endings, share
Read CLAUDE.md and SPEC.md. Build ONLY step 5.
- Bomato/Chiwgy path from section 7 (food skipped only): find cash under bed, order, delivery timer, rider call with Hinglish choices, eat.
- 4 endings from section 9 with ending stills (placeholders if missing), result card, share text, instant replay.
Run it, tell me how to test, and stop.

## Prompt 6 (Haiku): polish and README
Read CLAUDE.md and SPEC.md. Do a Web Audio sound pass (taps, footsteps, bell, boom, ring), tidy Hinglish lines, and mobile touch sizing. No new features. Then finalize README.md.

## Prompt 7 (Opus): final bug hunt (at 3:30 PM)
Play-test the whole game by reading the code against SPEC.md section 13. List every bug or crash risk, fix only those, add nothing new, and confirm all 4 endings are reachable and missing assets do not crash.

## Emergency prompt (any model)
Something is broken. Do not add features. Find the smallest fix that restores a playable game, apply it, and tell me what changed.
