# YoBeat

Learn guitar and piano from your first note. YoBeat is an installable, offline-capable web app (PWA) with practical lessons, real-feel instruments, a tuner, a metronome and an AI tutor.

## Features
- **Learn:** eight levels for piano and eight for guitar. Lessons start with playing; short notes explain only what you need. Stars for timing.
- **Practice stage:** full-screen piano and guitar that light up where to play. "Wait for me" and "Keep time" modes.
- **AI tutor:** writes lessons for any skill, answers questions, plays and shows examples. Lessons can be saved for offline use.
- **Tools:** tuner (microphone), metronome, chord and scale finder.
- **Play:** free play on the same instruments.
- **Me:** progress, saved lessons, Settings, Help, About, Privacy and Terms pages.
- Works offline after the first visit.

## Project layout
```
public/            what gets deployed
  index.html       the page (splash, views, sheets)
  app.js           built from src/js (do not edit)
  sw.js            built from src/sw.js (do not edit)
  css/             tokens, base, stage (instruments), console (shell), learn, look (theme), shell (splash and pages)
  icons/           logo.svg and app icons
  404.html         not-found page
src/js/            the app code, joined in filename order by build.js
  000-core         shared constants, saved play settings
  020-audio        piano, e-piano and guitar sounds (Web Audio)
  080-tabs         navigation and colour theme
  100-stage        full-screen piano and guitar
  110-lessons      practice engine (falling notes, scoring, stars)
  200-theory       chords, shapes, lesson validation
  210-curriculum   the 8-level map and built-in lessons
  215-lessons-extra more built-in lessons
  220-library      lessons saved for offline (IndexedDB)
  230-tutor        student profile and tutor client
  240-learn        Learn screens, lesson sheet, tutor chat, Me
  250-tools        tuner, metronome, finder
  260-pages        Settings, Help, About, Privacy, Terms
  900-init         start-up and splash
  910-pwa          install and service worker registration
src/sw.js          service worker template
netlify/functions/tutor.js   the tutor server function (Groq and Gemini)
scripts/make-icons.js        regenerates app icons (optional, needs Playwright)
build.js           build script
```

## Develop
```
node build.js          # build once
node build.js --watch  # rebuild on change
npx serve public       # open http://localhost:3000
```
After changing any file in `public/` or `src/`, run the build so `app.js` and `sw.js` are refreshed.

## Deploy on Netlify
1. Push this folder to GitHub and import the repo in Netlify. `netlify.toml` already sets the build command (`node build.js`), publish folder (`public`), functions folder and the `/api/*` redirect.
2. Site settings > Environment variables: add `GROQ_API_KEY` and/or `GEMINI_API_KEY` (free keys from console.groq.com and aistudio.google.com).
3. Optional: `GROQ_MODELS`, `GEMINI_MODELS` (comma lists, tried in order), `CHAT_ORDER`, `LESSON_ORDER` (default `groq,gemini`). Free-tier model names change, so check them now and then.
4. Open `/api/tutor` in the browser to see which providers are configured.

Netlify functions time out at about 10 seconds, so each model call is capped at 8 seconds and the tutor falls back to the next model or provider.

## Before you publish
- Read the Privacy and Terms pages in `src/js/260-pages.js` and adjust them to your situation and country. Add a contact address if you want one.
- Change the version in `APP_VERSION` (260-pages.js) when you release.

## Songs

`src/js/270-songs.js` holds the song catalogue (public-domain tunes and originals only; add songs to `SG_SRC`). Each song has sections written in the same note format as lessons plus a chord per bar for the backing band. Perform mode marks every bar (pass mark 70% at levels 1 to 4, 75% at 5 and 6, 80% at 7 and 8; gold 90%) and offers to replay and slow-practise weak bars.

Level exams: each level on the Songs tab has an exam that performs every piece of that level once (no fixes between pieces). Passing every piece at the level pass mark advances the learner's current level and shows a certificate that can be saved as an image. Results are stored in `yobeat-exams`.

Pro levels: songs at level 9 and 10 (Pro I and Pro II) have their own exams with higher pass marks (85% and 88%). Songs may set `bpb` (beats per bar: 3 for 3/4, 6 for 6/8 counted in eighth notes), chords may last a fraction of a beat, and `r:1` is a rest.

Chart songs: a song with a `chart` ({pat, form:[{n, bars}]}) is built from chord names only. Piano plays them in a fixed root-position voicing; no keys light up in Perform mode. A bar like "F|G" splits the bar between two chords.

## Ear training
Songs tab → Ear training: three practice tests per instrument (Ear basics, Pro I, Pro II). Each mixes interval, chord-quality and chord-progression questions (random keys) with play-it-back phrases on the on-screen piano or guitar (3 replays each). Practice mode shows the answer after each question; exam mode shows it at the end. Best scores are stored in `yobeat-ear`. The Level 9 exam requires Pro I (70%) and Level 10 requires Pro II (80%) after the pieces; the result view and certificate flow account for it. Code: `src/js/275-ear.js`, `LS.ear` hooks in `110-lessons.js`.

## Pro plan completion
- **Transposition tasks** (inside the Pro I and Pro II checks, now "ear and skills"): a short tune (piano) or chord progression (guitar) in C must be played in another key without hearing it. Pro II uses harder keys.
- **Write a song** (Songs tab → Ear and skills training; required for the Level 10 exam, 7/10): choose a key, four chords and an eight-note tune, perform it, and get a rubric grade on harmony, melody and performance. Code: `src/js/277-compose.js`.
- **Ten new Pro pieces** (original): folk-rock, gospel, minor and key-lift charts for both instruments, plus Lamplight Strut (piano ragtime) and Arpeggio Study in A minor (guitar). Level 9 and 10 now have more pieces each.
- Level 9 exam: pieces + Pro I check (70%). Level 10 exam: pieces + Pro II check (80%) + Write a song (7/10).
- Microphone scoring is still deferred.

## Academy layer
- **Ranks and XP** (Newcomer to Maestro): XP for lesson stars, song stars, checkpoints, exams, ear/skills passes, written songs, diplomas and the daily session. Existing progress is back-filled once.
- **Today's session** (Learn tab): a warm-up (a learned skill with the fewest stars), something new, and a song. Completing all three gives +25 XP.
- **Unit checkpoints**: after the three skills of a unit, play the last exercise of each in Keep time and earn 2 stars on all three.
- **Ten-level path**: levels 9 and 10 (Pro) have their own pages (pieces, ear and skills check, Write a song, exam). Diploma markers sit on the path after levels 4, 8 and 10.
- **Diplomas** (Me tab): Foundation (levels 1-4 exams), Intermediate (5-8), Professional (9-10). Each has a unique ID and a downloadable image. IDs are generated on the device; a public verification service is not built yet. Level certificates now carry an ID too.
- Code: `src/js/280-academy.js`.

## Keyboard play (laptops)
Every piano and guitar lesson and song can be played completely from a computer keyboard (checked for all 251 lessons and songs).
- **Piano:** two rows. Lower row `Z X C V B N M , . /` are white keys, `S D F G H J K L ;` the black keys between them. Upper row `Q W E R T Y U I O P [ ]` are white keys, number row `2 3 5 6 7 9 0 - =` the black keys. Arrow keys shift the range. Lessons anchor the layout to their own notes.
- **Guitar:** `1`–`0` strum the chord buttons, `Space` re-strums the last chord. Fret rows `Q/A/Z` (strings 5, 4, 3) play eight frets across; hold `Shift` for the other three strings.
- `Enter` start/next, `Shift+Enter` hear it, `Esc` close the stage.
- Key letters appear on the keys (option chip "Key letters", on by default for keyboard devices) and follow the user's keyboard layout where the browser reports it.

## Phone and accessibility options
Play options (the "More" panel on the instrument stage) now include **Big keys** (wider piano keys that are easier to hit on a phone) and **Left-handed** (mirrors the guitar neck). Both settings are remembered on the device.

**Reaching every piano key from a laptop:** the two rows cover about two and a half octaves at a time. Hold `Shift` with any piano letter to play it one octave higher, and use the arrow keys to move the whole range up or down.

**Top and bottom of the keyboard:** on a wide screen the whole keyboard is visible, so the left and right arrows cannot move the range. Press the **up arrow** to move the piano letters up one octave (the **down arrow** moves them back), then hold `Shift` for the very top notes. With the letters moved up, `Shift` plus `I` plays C7.

## Keyboard guide
On computers, the instrument stage has a **Keys** button that opens a picture of the piano rows (or the guitar chord and fret keys) with the letters, plus the Shift, arrow and Enter shortcuts. It opens by itself the first time someone opens an instrument from the Play tab, and can be reopened any time. Esc closes it.

## Real grand piano sound
The "Piano" sound plays recorded notes of a real grand piano (Salamander Grand Piano by Alexander Holm, CC BY 3.0, 30 notes shortened to 9 seconds each, about 1.9 MB in `public/samples/piano/`). Each key is pitched from the nearest recorded note. They are cached for offline use by the service worker. Until they load, or if they cannot, the built-in synthesized piano plays. The attribution is in Me > About. The E-piano and Guitar sounds are still made in the browser.

**Holding keys:** on the sampled piano a note keeps ringing for as long as the key is held (it fades naturally, like a real piano) and stops with a short damper fade when the key is released. Any number of keys can be held together. The **Sustain** option works like the sustain pedal: released notes keep ringing.

## Backing beat
On the instrument stage, the **Beat** button opens an optional backing beat: Rock, Pop, Ballad, Funk, Disco, Reggae, Afrobeat, Hip-hop, Shuffle, Jazz swing, Waltz or a plain click. Choose the style, set the speed (50 to 180 BPM) and volume, and press Start. A count-in and drum fills can be switched off. The beat is off by default, and it stops by itself when a lesson starts or the instrument closes. The patterns are standard grooves written in `src/js/108-beat.js`, played with recordings of a real acoustic kit (Pearl Master Studio by enoe, CC BY 3.0, about 180 KB in `public/samples/drums/`) and credited under Me > About. Rim, clap, shaker and cowbell are generated in the browser. Chord-following bass and accompaniment are not built yet.

## Real guitar sound
The "Guitar" sound plays recorded notes of a classical guitar (University of Iowa Electronic Music Studios Musical Instrument Samples, prepared as single notes by Tonejs-Instruments, CC BY 3.0): every semitone from E2 to C5, shortened to 4.6 seconds each, about 1.2 MB in `public/samples/guitar/`. Notes above C5 are pitched up from C5, and the built-in synthesized guitar plays until the recordings load or if they cannot. They are cached for offline use and credited under Me > About.

**Bass and chords:** in the Beat panel, "Add bass and chords" makes the beat follow a chord progression (I V vi IV, I vi IV V, vi IV I V, I IV I V, ii V I and a 12-bar blues) in any of the 12 keys. A bass line follows the kick drum of the chosen style and piano chords are played in the style's rhythm. The panel shows the chords with the current one highlighted, and which notes fit the key, so a learner can play a melody over it. The bass is generated in the browser, and the chords use the recorded grand piano.

## Studio

A separate app inside the app: Play tab > **Studio**. It opens full screen and does not touch the lessons, Play tab or Tools.

- **Multitrack timeline** with drums, bass, grand piano, guitar, e-piano and audio tracks; zoom, loop, metronome, count-in, BPM, key and scale.
- **Record your voice or an instrument** from the microphone onto an audio track (latency-compensated). Record keyboard, on-screen keys, drum pads or a **MIDI keyboard** onto note tracks.
- **Piano roll / drum grid**: add, move, resize and delete notes, snap, tidy timing, transpose, copy to the next bar.
- **Auto-tune**: finds the pitch of a sung note and moves it to the nearest note of the song key (strength and speed controls, undoable).
- **Clip tools**: normalize, fade, reverse, noise gate, split, copy, delete, import audio files.
- **Mixer and effects** per track: volume, pan, low cut, 3-band EQ, compressor, reverb, echo; presets (clean vocal, radio, telephone, big hall...), master limiter and level meter.
- **Songs** are saved on the device (IndexedDB), with undo/redo. **Export** to WAV (offline render) or MIDI.
- Computer keys: Space play/stop, Home rewind, Ctrl+Z / Ctrl+Y, Delete; Z..M and Q..U rows play the selected track, Up/Down change octave.

**Studio stage 1 (recording and editing)**
- **Trim** a clip by dragging its edges; **fades** by dragging the white dots (or the sliders); **Crossfade with neighbour** for overlapping clips. Clips always have tiny fades so edits never click.
- **Takes and comping:** recording over a clip keeps the old take underneath (muted, shown in a lower lane). *Use this take* / *Make active over this range* choose the best parts; *Remove muted takes* cleans up. Nothing is deleted unless you ask.
- **Punch in/out:** Punch button, Alt + drag on the ruler or the Record tab. Recording starts a bar early (lead-in), records only between In and Out, then stops by itself.
- **Record tab:** choose the microphone, live level meter with clip warning, input gain, "hear myself" monitoring through the track effects, timing fix.
- **Automate tab:** draw volume, pan, reverb-send and echo-send curves per track (also included in WAV export); "Write with fader" records fader moves while the song plays.

**Studio stage 2 (mixing and effects)**
- **Effects chain** on every track and group (drag order with the arrows, switch each on/off): parametric EQ, compressor, de-esser, chorus, flanger, phaser, distortion, tremolo and stereo widener, plus ready-made chains (Vocal polish, Guitar crunch, Dreamy keys, Telephone).
- **Group buses:** send several tracks into one shared channel with its own volume, pan, effects and sends (Mixer tab > + Group bus, then pick *Out* on each track).
- **Master section:** 3-band EQ, glue compressor, limiter with a hard ceiling, echo repeats, four reverb rooms (room, plate, hall, cathedral) and size, mastering presets, and **Measure my song** (peak and average level).

**Studio stage 3 (voice tools)**
- **Voice tab:** every sung note is found automatically and shown as a block on a pitch grid. Drag a block to the note you want (it snaps to the song key, or turn snapping off), *Snap all to key*, *Straighten wobble* (keeps or removes vibrato) and *Glide time*. *Hear original* / *Hear corrected* before you *Apply* (undoable).
- **Auto-tune preview:** the Edit tab's auto-tune now has *Hear original* and *Hear tuned* buttons.
- **Voice extras** (made as new tracks, the original is untouched): *Thicken with doubles* (two slightly detuned, drifting copies panned left and right), *Add harmony track* (3rd, 5th or octave above or below, following the song key note by note) and *Voice character* (deeper or brighter voice at the same pitch).
- The pitch engine now keeps grains phase-aligned, so shifted voices stay smooth.

Limits: recording needs microphone permission; Bluetooth headphones add delay (use wired); auto-tune suits one clear voice and is a basic pitch corrector, not a commercial plugin.

## Studio, stage 4: composing and sharing

- **Chords tab**: a chord lane for the whole song, ready progressions, "what usually comes next" suggestions, and 8 chord and 7 bass pattern styles that write notes on the selected track. Arpeggiator (rate, direction, octaves), swing and humanize.
- **Loops tab**: drum grooves built from the backing-beat styles, 6 original melody riffs that fit the song key, and generated sound effects (riser, downlifter, impact, snare roll, vinyl crackle). No copyrighted material.
- **New sounds**: strings pad, synth lead, organ, marimba pluck, 808 sub bass (all synthesised, no downloads).
- **Export**: WAV, MP3 (lamejs, LGPL, in `public/vendor/`, loaded only when needed and cached offline), stems zip, MIDI, and a `.yobeatstudio` backup file (a zip with project.json and PCM audio) that can be opened again.
- **First-time tour** (the ? button replays it) and phone improvements (hide panel, bigger touch targets).
- Tests: `python3 tests/studio_test.py` (Playwright). Composing engine code is in `src/js/305-studio-compose.js`.

## Guide: the offline teaching assistant

A built-in assistant (the **Guide** button, bottom-left) that knows the whole app and shows you how things work by doing them on screen: it moves a pointer, spotlights the control, taps it, plays notes on the real piano and guitar, and builds music in the Studio while it explains. Everything runs offline.

- `src/js/285-guide.js`: the engine. A step runner (point, tap, set, "you try", play keys/chords/frets, wait), the overlay (spotlight, pointer, caption bar with Pause / Next / Stop), spoken answers (browser speech synthesis, with a voice toggle), an offline question matcher (stemming plus keyword weighting, with special handling for chord names, notes and metronome tempos), the chat panel, and optional voice input (needs a connection on most phones).
- `src/js/286-guide-topics.js`: what it knows. Each topic has keywords, a spoken answer and a script of steps. **When you add a feature to the app or the Studio, add a topic here (or in `287-guide-brain.js`)** so the Guide can teach it.
- `src/js/287-guide-brain.js`: round 2. Music theory with playable demos, sound concepts (reverb, EQ, compression), lessons by name, screen awareness ("where am I", context chips), follow-ups ("again", "slower", "what next"), a quiz, typo tolerance, and "your turn" steps that listen to what you play and give feedback (`expect`).
- `src/js/288-guide-recipes.js`: seven song recipes (Afrobeat, Hip-hop, Lo-fi, Ballad, Gospel, Pop/dance, Blues) built live in the Studio, and nine hear-the-difference demos (reverb, echo, EQ, compression, chord patterns, swing, humanize, bass styles, chord mood). To add a recipe, add an entry to `GD_RECIPES`; to add a demo, add one to `GD_DIFFS`. Use only original or public-domain material.
- 121 topics in all. Test: every topic's targets must exist at desktop and phone width.
- It works on phones too: if a Studio control is behind the More button, the Guide opens More first. When the instrument goes full screen, the overlay moves in with it.
- Questions it can't match offer the online tutor when a connection is available.
- Tests: every topic is run in a fast mode that checks all targets exist (`missing` must be empty), plus a matcher test.
