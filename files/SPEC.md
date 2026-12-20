# Kal Pakka: V1 Build Spec (3-hour build, 1 PM to 4 PM)

## Instructions for Claude Code
- Build ONLY what is in this file. Do not invent features, names or assets.
- Project = `index.html` + `/assets` folder (images and short mp4 clips). Vanilla JS + inline CSS, no frameworks. Deploy the whole folder.
- Phone-first portrait layout (9:16), scales up and centers on desktop. Touch and mouse both work.
- Build in the order in section 11. After each step, the game must still run.
- If behind schedule, use the cut list in section 12. Do not add polish before the core loop works.

## 1. Hard rules (event)
- Original game only. NO existing game IP, names, characters, logos or assets.
- The Valorant-style friend call is parodied with a made-up game: **Kalorant**. Never write "Valorant", agent names, or copy its UI.
- Bomato / Chiwgy are parody food apps with our own logos and colors (no Zomato/Swiggy logos or colors).
- Character art is original (not the paper-bag character from the reference image).

## 2. One-liner
You come home late. Mom asks about you. Whatever you say shapes your night, your currency and the ending. Then it's 11:30 PM, the deadline is 8 AM, and everything at home is trying to stop you from shipping.

## 3. Flow
Title screen -> Mom intro (2 beats) -> Night (90 sec) -> Result card (ending + share text) -> Replay (instant).

## 4. Mom intro (Hinglish)
Mom is shown in the doorway, anime-style dialogue box, tap an answer.

**Beat 1:** "Beta, aaj late ho gaye! Chai peoge ya coffee?"
- Chai: currency = Chai Points. Steady focus regen.
- Coffee: currency = Coffee Points. Big focus spike now, then a crash after 40 sec that spawns an extra interruption.
- "Kuch nahi, mummy": Bond -5, no currency bonus.

**Beat 2:** "Khaana lagaun?"
- "Haan mummy": Bond +10, Hunger starts full. Safe path.
- "Nahi khana kuch, pareshan mat karo": Bond -15, +10 sec bonus time, Hunger drains fast. Unlocks the Bomato/Chiwgy path (section 7). Button text should make skipping sound appealing ("more time to code!").
- "Mummy baad mein": Bond -5, Hunger half.

A "Skip" button is always visible at the bottom (acts like option 3 of Beat 1 and 2 with Bond -10).

## 5. The Night (90 seconds)
- Clock runs 11:30 PM to 8:00 AM compressed into 90 real seconds.
- **Illusion of Productivity** bar (main bar). It rises while you "code" (hold-to-code button) and drains from interruptions. If it hits 0, you fail.
- Other meters: **Hunger**, **Bond** (carries from intro, shown as a small Mom icon).
- Difficulty ramps: first 20 sec no interruptions, then one new every 8 to 10 sec.
- Win = reach 8:00 AM with Productivity > 0.

## 6. Interruptions (all must be implemented, each is a tiny mini-interaction)
| Name | Tell | Player response | Cost if ignored |
|---|---|---|---|
| Mom at door | Footsteps, door glow | Tap ALT-TAB (hide laptop, fake sleep) in the window | Productivity -25, Bond -10, "Chappal count" +1 |
| Doomscrolling | A reels panel pops up and each swipe up gives +1 dopamine score | Close it within 6 sec | Each extra second drains Productivity |
| Friends call (Kalorant) | Phone rings: "Bhai bas ek game!" | Accept (+score, Productivity -10, Bond -8) or Decline (-3 mood, no Bond cost) | Keeps ringing, annoys, Productivity drains |
| Wi-Fi blink | Router light flickers, upload bar freezes | Tap router 5 times | Productivity stalls 5 sec |
| Battery 7% | Red battery icon | Tap charger | Productivity -20 and 3 sec blackout |
| Usage limit boss (final 15 sec) | "Token-Kshaya: 5 hour cooldown" | Tap falling bugs, 10 hits | Productivity -30 |
| Hunger | Stomach meter low | Eat (see section 7) | Productivity drains |

## 7. Bomato / Chiwgy path (only if Mom's food was skipped)
1. Hunger gets low. Open the app overlay (two parody apps, pick one).
2. Need cash: mini-search under the bed (tap 3 spots, find Rs 200).
3. Place order. Delivery takes 15 sec while the night continues.
4. Rider calls: choose lines ("Kaha ho aap?" -> "2nd floor, bhaiya" / "Neeche aa jao").
5. Collect and eat: Hunger resets, Bond -5 (ordered outside food). Wasted time costs Productivity.

## 8. Impact frames (the payoff)
Triggered only on a perfect Mom parry (hide within 0.3 sec of her tell) and when the boss dies.
- 80 ms hitstop (freeze all)
- Black-and-white ink inversion for 1 frame with a Devanagari callout (e.g. `प्रहार!`), then 1 frame of inverted vermilion/gold
- Directional screen punch (10px) and RGB chromatic split
- Mute music 80 ms, then bass boom and bell (Web Audio synth)

## 9. Endings (text card + share line)
1. **Home Cooked:** survived, Bond >= 60. Mom wakes you with chai.
2. **Silent Success:** survived, Bond < 60. You shipped. The house is quiet.
3. **Chappal Ending:** Mom caught you 3+ times. Impact frame, credits.
4. **Kal Pakka:** Productivity hit 0. "Kal pakka karunga."
Share line: `I survived till {time} AM. Ending: {name}`

## 10. Look and audio (CINEMATIC POINT-AND-CLICK)
- Style: high-quality anime illustration (painted stills + short video clips), 2 AM bedroom with warm desk lamp, blue night window, red digital alarm clock, chai cup, posters. Reference clip: dev at laptop, Mom bursting in with glowing red eyes and purple aura, chappal parry with golden mudra circles and Devanagari text.
- The room is ONE full-screen background image. Game objects are invisible clickable **hotspots** layered on top, positioned in percentages so they scale on any screen.
- Video clips play in a `<video muted playsinline>` overlay for key moments, then the game resumes on the still. If a clip fails to load, fall back to a code-made flash (ink inversion + screen shake + Devanagari text) so the game never breaks.
- Layout: phone portrait 9:16 first. If the art is 16:9, letterbox it on phones and keep hotspots in percentages of the image, not the screen.
- Audio: Web Audio synth only (UI taps, footsteps, bell, bass hit, phone ring).

### Hotspot config (edit after final art, all values in % of the image)
Put them in one `HOTSPOTS` object in `index.html`. Add `?debug=1` support that draws each hotspot outline and label so positions can be tuned in minutes. Starting guesses (adjust to the real art):
| id | what | x | y | w | h | action |
|---|---|---|---|---|---|---|
| laptop | desk laptop | 22 | 55 | 30 | 25 | hold = code (raises Productivity) |
| door | bedroom door | 40 | 10 | 22 | 70 | tap = ALT-TAB hide when Mom's tell shows |
| phone | phone on desk | 8 | 70 | 10 | 8 | accept/decline Kalorant call, open Bomato/Chiwgy |
| router | router/Wi-Fi | 78 | 30 | 12 | 10 | tap x5 to reconnect |
| charger | wall charger | 70 | 68 | 10 | 10 | tap when battery is 7% |
| bed | under the bed | 70 | 75 | 25 | 18 | tap 3 spots to find cash |
| chai | chai/coffee cup | 6 | 62 | 10 | 10 | tap = power-up |

## 10b. Asset list (generate before/while building)
Folder `/assets`. Name files exactly like this so code can load them.
Images: `room_calm.jpg`, `room_mom_door.jpg`, `end_home_cooked.jpg`, `end_silent_success.jpg`, `end_chappal.jpg`, `end_kal_pakka.jpg`
Clips (mp4, H.264, 480 to 720p, 2 to 4 sec, under 1.5 MB each, no audio needed): `clip_mom_burst.mp4`, `clip_parry_impact.mp4`, `clip_rider_call.mp4` (optional), `clip_boss_dead.mp4` (optional)
Total assets under about 15 MB. Missing optional assets must not crash the game: use the fallback flash.

## 10c. Asset pipeline and seamless integration (IMMERSION RULES)
Goal: the player never feels a "cutscene". Clips must feel like the room coming alive.

### Making the assets (in this order, for consistency)
1. Lock ONE master still first: `room_calm.jpg`. Every other image is generated from this one (same camera, same framing, same lighting).
2. Make the other stills as edits of the master: `room_mom_door.jpg` (Mom in doorway), ending stills.
3. Make each clip with the stills as its FIRST and LAST frame (image-to-video). Example: `clip_mom_burst.mp4` starts exactly on `room_calm.jpg` and ends exactly on `room_mom_door.jpg`. `clip_parry_impact.mp4` starts on `room_mom_door.jpg` and ends on `room_calm.jpg`.
4. Export all at the SAME aspect ratio and resolution as the master. If a clip's first or last frame does not match its still, trim it or the cut will pop.

### In the game (rules for Claude Code)
- **Match-cut:** Before a clip plays, show the matching still as the video `poster`. Cross-fade over 150 ms, play, then cross-fade back to the next still. Never show a black screen or loading spinner.
- **Preload everything** during the title screen (`preload="auto"`, wait for `canplaythrough`). If a clip is not ready when needed, skip it and use the code flash fallback.
- **Game keeps running:** During a clip the clock keeps ticking, audio keeps playing, and the HUD stays visible (dimmed to 40%). Only input is frozen for the clip's length (max 4 sec).
- **Code effects ride on top of clips:** hitstop, screen punch, chromatic split, and the Devanagari callout are drawn by code over the video so timing matches gameplay.
- **Diegetic HUD (the HUD lives in the room):**
  - The red alarm clock IS the game clock (shows 11:30 PM to 8:00 AM).
  - The laptop screen glow IS the Productivity bar (brighter = higher, flickers when low).
  - Phone battery icon is the battery. Hunger shows as a small stomach icon only when low.
  - Bond is a tiny Mom icon in a corner, nothing else.
  No separate menu screens during the night.
- **Dialogue in the scene:** Mom intro uses `room_mom_door.jpg` with speech bubbles over the image, not a separate menu screen. Choices appear as tappable chips near her.
- **Idle life:** Add cheap CSS motion on the still: steam on the chai, subtle lamp flicker, laptop glow pulse, slow zoom (1 to 1.03 scale).
- **Interruptions are shown, not announced:** door light strip and footsteps for Mom, router LED blinking, phone buzzing and lighting up, instead of text popups.

## 11. Build order and time plan
1. **1:00 to 1:30:** Scaffold, anime room art, clock, bars, hold-to-code, fail/win states.
2. **1:30 to 2:00:** Mom intro, choices, Bond and currency logic.
3. **2:00 to 2:45:** Interruptions: Mom, doomscrolling, friends call, Wi-Fi first.
4. **2:45 to 3:15:** Bomato/Chiwgy path, battery, boss, impact frames.
5. **3:15 to 3:40:** Endings, result card, audio.
6. **3:40 to 4:00:** Deploy, test on a phone, submit the Google form. NO new features after 3:40.

## 12. Cut list (if behind, cut in this order)
Optional clips (rider, boss) -> Boss -> Battery -> Chiwgy (keep Bomato only) -> Coffee crash -> Share line.

## 13. Definition of done
- A first-time player can finish a night in under 2 minutes with no explanation.
- All 4 endings reachable. No console errors. Works on phone and desktop.
