/* ---------- Guide, round two: theory teacher with playable examples, everything the first round missed,
   awareness of the current screen, follow-ups, lesson finder, quiz and tolerance for typing mistakes ---------- */

function gdP() { return gdToStage("piano"); }
function gdG() { return gdToStage("guitar"); }
var GD_CMAJ = ["C4", "D4", "E4", "F4", "G4", "A4", "B4", "C5"];

GD_TOPICS.push.apply(GD_TOPICS, [
  /* ================= music theory, taught with sound ================= */
  { id: "th-note", t: "What is a note?", g: "theory", k: "note, what is a note, musical note, pitch, high low sound, tone, notes names, what are notes",
    a: "A note is one musical sound with a pitch, which means how high or low it is. There are only twelve different notes, and they repeat higher and higher. The white keys are named A to G.",
    s: gdP().concat([{ say: "A note is one sound with a pitch, how high or low it is. Each piano key is a different note." }, { keys: ["C4", "G4"], gap: 1100, say: "This is C. And this is G, which is higher." },
      { say: "Only seven letters are used, A to G, and then they start again.", light: { notes: ["A3", "B3", "C4", "D4", "E4", "F4", "G4"] } }, { expect: { notes: ["E4"], any: false }, say: "Find E, two white keys right of C, and play it." }]) },
  { id: "th-octave", t: "What is an octave?", g: "theory", k: "octave, same note higher, c to c, low c high c, register, eight notes",
    a: "An octave is the distance from one note to the next note with the same name, for example from one C to the next C. They sound like the same note, one higher.",
    s: gdP().concat([{ say: "An octave is the gap from a note to the next note with the same name." }, { keys: ["C3", "C4", "C5"], gap: 1300, say: "Three Cs. They sound like the same note at different heights, a low C, a middle C, and a high C." },
      { say: "Twelve keys, white and black, fit inside one octave.", light: { notes: ["C4", "C#4", "D4", "D#4", "E4", "F4", "F#4", "G4", "G#4", "A4", "A#4", "B4", "C5"] } }]) },
  { id: "th-sharpflat", t: "Sharps and flats", g: "theory", k: "sharp, flat, black keys names, c sharp, b flat, accidental, semitone, half step, why black keys, enharmonic",
    a: "A sharp raises a note by one small step, a flat lowers it by one. The black keys are the sharps and flats, so the black key above C is C sharp, and it is also D flat. The smallest step is called a semitone.",
    s: gdP().concat([{ keys: ["C4", "C#4", "D4"], gap: 1100, say: "C, then C sharp, then D. Each step is one semitone, the smallest step in music." },
      { say: "The black key between C and D has two names. Called C sharp when we climb, and D flat when we come down.", light: { notes: ["C#4"] } }, { say: "E to F and B to C have no black key between them, because those pairs are already a semitone apart." }]) },
  { id: "th-scale", t: "What is a scale?", g: "theory", k: "scale, major scale, c scale, do re mi, scale notes, play a scale, what is a scale, scales, notes in order, ladder",
    a: "A scale is a set of notes in order, climbing step by step. The major scale sounds bright and happy. On a piano, the C major scale is just the white keys from C to the next C.",
    s: gdP().concat([{ say: "A scale is a ladder of notes. This one is C major, the white keys from C to C." }, { keys: GD_CMAJ, gap: 620, say: "Listen as I climb it." },
      { keys: ["C5", "B4", "A4", "G4", "F4", "E4", "D4", "C4"], gap: 520, say: "And down again." }, { expect: { notes: ["C4", "D4", "E4", "F4", "G4"], any: false }, say: "Now you play the first five notes, C D E F G.", praise: "Nice. That's the first half of a scale." }]) },
  { id: "th-key", t: "What is a key?", g: "theory", k: "key, key of c, key signature, which key, what key, home note, tonic, key of g, song key",
    a: "The key of a song tells you its home note and which notes belong to it. A song in the key of C uses mostly the white keys and feels finished when it lands on C.",
    s: gdP().concat([{ say: "The key is the home of a song. Its home note feels like the place where everything rests." }, { keys: ["E4", "D4", "C4"], gap: 700, say: "Hear how ending on C feels finished?" }, { keys: ["D4", "E4", "D4"], gap: 700, say: "Now this one ends on D, away from home, and it feels like it wants to go on." },
      { say: "In the Studio, setting the key tells the chord suggestions and riffs which notes to use." }]) },
  { id: "th-interval", t: "Intervals: the distance between notes", g: "theory", k: "interval, intervals, distance between notes, third, fifth, second, fourth, sixth, seventh interval, perfect fifth, major third",
    a: "An interval is the distance between two notes. A second is a neighbour, a third skips one note, a fifth is the sound of a power chord, and an octave is the same note higher.",
    s: gdP().concat([{ say: "An interval is the distance between two notes. I'll play some from C." }, { keys: ["C4", "D4"], gap: 800, say: "A second, a close neighbour." }, { keys: ["C4", "E4"], gap: 800, say: "A third, warm and sweet." }, { keys: ["C4", "G4"], gap: 800, say: "A fifth, open and strong." },
      { keys: ["C4", "C5"], gap: 800, say: "And an octave, the same note higher." }]) },
  { id: "th-chord", t: "What is a chord?", g: "theory", k: "chord, what is a chord, chords meaning, triad, notes together, play together, three notes, harmony chord",
    a: "A chord is three or more notes played together. The simplest is a triad: a note, the note two steps above it and the note two more steps above that. C, E and G make the C major chord.",
    s: gdP().concat([{ say: "A chord is notes sounding together. Here's the C major chord." }, { together: ["C4", "E4", "G4"], say: "C, E and G at the same time. A note, skip one, skip one more." },
      { say: "Chords are the backbone of songs. Strum or play them under a melody." }, { expect: { notes: ["C4", "E4", "G4"], any: true, order: false }, say: "Now you build it. Play C, E and G, in any order.", praise: "That's a C major chord. Well done." }]) },
  { id: "th-majorminor", t: "Major and minor: happy and sad", g: "theory", k: "major, minor, happy sad, major vs minor, minor chord, major chord, sad chord, happy chord, difference major minor, mood",
    a: "Major chords sound bright and happy, minor chords sound darker and sadder. The difference is one note: the middle note of a minor chord is one step lower.",
    s: gdP().concat([{ say: "Listen to C major first." }, { together: ["C4", "E4", "G4"], say: "Bright and open." }, { say: "Now I lower the middle note by one step, and it becomes C minor." }, { together: ["C4", "D#4", "G4"], say: "Darker and sadder. Only one note changed." },
      { say: "This tiny change is behind much of the mood in songs." }]) },
  { id: "th-progression", t: "Chord progressions", g: "theory", k: "progression, chord progression, chord sequence, one five six four, i v vi iv, four chords, pop progression, chords that go together, chord order",
    a: "A chord progression is the order of chords in a song. The most famous in pop is I, V, vi, IV, which in the key of C is C, G, A minor, F.",
    s: gdP().concat([{ say: "A progression is a journey through chords. This one is C, G, A minor, F." }, { together: ["C4", "E4", "G4"], say: "C." }, { together: ["B3", "D4", "G4"], say: "G." }, { together: ["C4", "E4", "A4"], say: "A minor." }, { together: ["C4", "F4", "A4"], say: "F." },
      { say: "Thousands of songs use those four. In the Studio's Chords tab you can build and hear any progression." }]) },
  { id: "th-arpeggio", t: "Arpeggios (broken chords)", g: "theory", k: "arpeggio, broken chord, play chord notes one by one, arpeggiate, rolled chord",
    a: "An arpeggio plays the notes of a chord one after another instead of together. It sounds flowing and is used under many melodies.",
    s: gdP().concat([{ say: "Same notes as a chord, but one at a time." }, { keys: ["C4", "E4", "G4", "C5", "G4", "E4"], gap: 550, say: "That's a C major arpeggio, up and back down." }, { say: "The Studio's arpeggiator can do this for you on any chord." }]) },
  { id: "th-melody", t: "Melody and harmony", g: "theory", k: "melody, harmony, tune, lead line, accompaniment, difference melody harmony, tune and chords, countermelody",
    a: "The melody is the tune you hum. The harmony is the chords underneath that support it. Most songs are a melody on top of harmony.",
    s: gdP().concat([{ say: "The melody is the part you sing or hum. I'll play a simple one." }, { keys: ["E4", "E4", "F4", "G4", "G4", "F4", "E4", "D4"], gap: 450, say: "A tune built from neighbouring notes." }, { say: "Harmony supports it. Now the chords underneath." }, { together: ["C4", "E4", "G4"], say: "A chord warms any melody." }]) },
  { id: "th-rhythm", t: "Beat, rhythm and time signature", g: "theory", k: "rhythm, beat, bar, measure, time signature, four four, three four, counting, count the beat, steady beat, pulse, how to keep time",
    a: "The beat is the steady pulse you tap your foot to. Beats are grouped into bars, usually four at a time, written 4/4. Rhythm is the pattern of long and short notes on top of the beat.",
    s: gdP().concat([{ say: "The beat is the steady pulse. Count with me, one, two, three, four." }, { keys: ["C4", "C4", "C4", "C4"], gap: 900, say: "Four even beats make one bar of four four." },
      { keys: ["C4", "C4", "C4", "C4", "C4"], gap: 450, say: "Rhythm is the pattern. Same note, but now short and long mixed." }, { say: "Use the metronome in Tools to keep your beat steady. Ask me to show it." }]) },
  { id: "th-tempo", t: "Tempo and BPM", g: "theory", k: "tempo, bpm, beats per minute, fast slow, speed of music, how fast, allegro, ritardando, 60 bpm",
    a: "Tempo is how fast the beat is, counted in beats per minute, BPM. 60 BPM is one beat per second, a calm walk. 120 is a brisk march. Ballads sit around 70, pop around 100 to 120.",
    s: [{ view: "tools", say: "Tempo is the speed of the beat, counted in BPM." }, { point: "#mt-bpm", say: "Here it is on the metronome. First, a slow 60.", fn: function () { toolMetSet(60); } }, { tap: "#mt-go", say: "One click every second." }, { wait: 3500 },
      { point: "#mt-bpm", say: "Now double it to 120.", fn: function () { toolMetSet(120); } }, { wait: 3000 }, { tap: "#mt-go", say: "Stopped. Slow songs sit near 70, pop near 100 to 120." }] },
  { id: "th-dynamics", t: "Loud and soft (dynamics)", g: "theory", k: "dynamics, loud, soft, volume of notes, velocity, piano forte, expression, play louder, press harder, how hard to press",
    a: "Dynamics are how loud or soft you play. On the on-screen piano, tap lower on a key for a louder note and higher on it for a softer one. Real expression comes from changing loudness inside a phrase.",
    s: gdP().concat([{ say: "Loud and soft are part of the music. I'll play the same note softly, then loudly." }, { fn: function () { initAudio(); lrnVoice("piano"); var t = ctx.currentTime + 0.05; playMidi(60, t, 0.9, 0.3); playMidi(60, t + 1, 0.9, 0.95); }, wait: 2200, say: "Soft, then loud." },
      { say: "On the on-screen piano, tap near the bottom of a key to play louder and near the top to play softer." }]) },
  { id: "th-pentatonic", t: "The pentatonic scale", g: "theory", k: "pentatonic, five note scale, improvise, solo, minor pentatonic, always sounds good, blues scale",
    a: "The pentatonic scale has only five notes and almost nothing sounds wrong with it, which makes it perfect for improvising. A minor pentatonic is A, C, D, E and G.",
    s: gdP().concat([{ say: "Five notes that always sound good together: A, C, D, E, G." }, { keys: ["A3", "C4", "D4", "E4", "G4", "A4"], gap: 600, say: "Listen." }, { say: "Try making up your own melody with only these. Start the backing beat and play along." }, { expect: { notes: ["A3", "C4", "D4", "E4", "G4"], any: true, order: false }, say: "Play each of the five notes, A, C, D, E, G, in any order.", praise: "Those five are all you need to improvise." }]) },
  { id: "th-blues", t: "The 12-bar blues", g: "theory", k: "blues, twelve bar blues, 12 bar blues, blues progression, blues chords, blues form, shuffle",
    a: "The 12-bar blues is a pattern of twelve bars using three chords: I, IV and V. In A, those are A, D and E. It is the basis of rock and roll, jazz and much more.",
    s: gdG().concat([{ say: "The twelve bar blues uses three chords. In A they are A, D and E. I'll play the pattern, four bars on A first." }, { chords: ["A", "A", "A", "A"], gap: 1000 }, { say: "Then two bars on D, back to A, then E, D, and home to A." }, { chords: ["D", "D", "A", "A"], gap: 1000 }, { chords: ["E", "D", "A", "E"], gap: 1000, say: "That's the turnaround." }]) },
  { id: "th-seventh", t: "Seventh chords", g: "theory", k: "seventh chord, 7th chord, dominant seventh, major seventh, maj7, g7, c7, am7, jazz chord, extended chord, colour chord",
    a: "A seventh chord adds a fourth note, which gives it more colour. A dominant seventh like G7 sounds bluesy and wants to move on. A major seventh like Cmaj7 sounds dreamy.",
    s: gdP().concat([{ say: "Plain C major first." }, { together: ["C4", "E4", "G4"], say: "C." }, { say: "Add the B on top and it becomes C major seventh. Dreamy." }, { together: ["C4", "E4", "G4", "B4"], say: "C major seventh." }, { say: "Now lower it to B flat, and it becomes C seven. Bluesy." }, { together: ["C4", "E4", "G4", "A#4"], say: "C seven." }]) },
  { id: "th-chordnames", t: "What chord names mean (Am, G7, Cmaj7)", g: "theory", k: "7 in a chord name, chord names, chord symbols, what does am mean, what does m mean, sus4, dim, aug, read chord, chord letters, slash chord",
    a: "The letter is the root note. A small m means minor, 7 adds a seventh, maj7 adds a major seventh, sus4 swaps the third for a fourth, and dim is a tense diminished chord. No extra letters means a plain major chord.",
    s: [{ say: "A chord name tells you the recipe. The capital letter is the root. Nothing after it means major, like G or C." }, { say: "A small m means minor, so Am is A minor. A seven adds a seventh note, so G7 is bluesy. Maj7 adds a dreamy major seventh. Sus4 swaps the middle note, and dim is a tense chord." },
      { say: "In the Tools tab, the chord finder lets you try any of them." }] },
  { id: "th-transpose", t: "Transposing and the capo", g: "theory", k: "transpose, transposing, capo, change key, move to another key, too high to sing, shift key, raise the key",
    a: "Transposing means moving a whole song up or down so every note keeps the same relationships, for example to suit your voice. On a guitar, a capo clamps across the neck and does the same thing without changing your chord shapes.",
    s: [{ say: "Transposing slides everything up or down together. A song in C moved up two steps is in D." }, { say: "A capo on the second fret turns the shapes you know into chords two steps higher. In the Studio, choose a different key at the top and new chords and riffs follow it." }] },
  { id: "th-barre", t: "Barre chords", g: "theory", k: "barre chord, barre, bar chord, f chord hard, bm, index finger across, full barre",
    a: "A barre chord uses your first finger flat across all the strings like a movable capo, so the same shape can slide up the neck to make a different chord. F and B minor are the classic ones. Press close behind the fret and keep your wrist relaxed.",
    s: gdG().concat([{ say: "The F chord is a barre chord. Your first finger lies across all six strings.", light: { chord: "F" } }, { chords: ["F"], say: "Here it sounds." }, { say: "It's hard at first. Press right behind the fret, roll your finger slightly onto its bony side, and give it a few minutes a day." }]) },
  { id: "th-tab", t: "Reading guitar tab and chord diagrams", g: "theory", k: "tab, tablature, read tab, chord diagram, chord box, dots on neck, numbers on lines, how to read guitar music",
    a: "Tab shows six lines, one per string, with the thinnest at the bottom. A number is the fret to press, and zero is an open string. A chord diagram shows the neck with dots where your fingers go.",
    s: gdG().concat([{ say: "Guitar tab has six lines for the six strings, thickest at the top here. A number tells you which fret to press on that string. Zero means open." }, { gfrets: [[0, 0], [0, 3], [1, 0], [1, 2]], gap: 700, say: "These are four notes, open low E, third fret, open A, second fret." },
      { say: "In this app the glowing dots on the neck are your chord diagram." }]) },
  { id: "th-practice", t: "How to practise well", g: "theory", k: "practice, practise, how to practice, how long, get better, improve faster, learn faster, routine, practice tips, daily practice, stuck, plateau",
    a: "Short and regular beats long and rare. Fifteen focused minutes a day is better than two hours on Sunday. Play slowly with the metronome until it is clean, then speed up. Repeat the hard bar, not the whole song.",
    s: [{ say: "Fifteen focused minutes a day beats two hours once a week." }, { say: "Start slow, so slow it feels easy, and with the metronome. Make it clean before you make it fast. Repeat the hard bar, not the whole piece." }, { view: "learn", say: "Today's session on the Learn tab plans a short practice for you." }, { point: "#lrn-today", say: "Warm up, learn something new, then play a piece." }] },

  /* ================= sound and recording concepts ================= */
  { id: "au-reverb", t: "What is reverb?", g: "sound", k: "reverb, what is reverb, echo of a room, space, hall sound, wet dry, reverberation, room sound",
    a: "Reverb is the sound of a space: the countless tiny echoes you hear in a hall or bathroom. A little makes a recording feel natural, a lot makes it dreamy and distant. Ask me to let you hear the difference and I will play it.",
    s: gdToStudio().concat([{ say: "Reverb is the sound of a room. A little makes things feel natural, a lot makes them dreamy." }, gdStTab("fx", "On the Effects tab, each track has a reverb amount."), { point: ".st-panel", say: "Raise the reverb slider to put the sound in a bigger space. Vocals like some, bass usually likes none." }]) },
  { id: "au-eq", t: "What is EQ?", g: "sound", k: "what does an eq do, what does eq do to a sound, what is an equalizer for, eq, equalizer, equaliser, bass treble, boost cut, frequencies, low mid high, tone control, muddy, harsh",
    a: "EQ is a tone control. It makes the low, middle or high part of a sound louder or quieter. Cut low rumble from voices, cut muddy mids from a crowded mix, and add a little top for sparkle. Ask me to let you hear the difference and I will play it.",
    s: gdToStudio().concat([gdStTab("fx", "EQ is on the Effects tab."), { point: ".st-panel", say: "Low is the rumble and warmth, mid is the body, high is the air and sparkle. Lowering one that's too much is usually better than raising the others." }]) },
  { id: "au-compression", t: "What is a compressor?", g: "sound", k: "compressor, compression, evens out volume, dynamics processor, squash, limiter, loud and quiet parts, glue, punch",
    a: "A compressor turns down the loudest parts so loud and quiet parts sit closer together. That makes a voice steady and a drum punchy. A limiter is a very strict compressor that stops the whole song from distorting. Ask me to let you hear the difference and I will play it.",
    s: gdToStudio().concat([gdStTab("fx", "The compressor is on the Effects tab."), { point: ".st-panel", say: "More compression makes the volume more even. It's great on vocals and bass. Use the Master effects for a limiter on the whole song." }]) },
  { id: "au-pan", t: "What is panning?", g: "sound", k: "pan, panning, left right, stereo, stereo image, wide, centre, balance left right",
    a: "Panning places a sound between your left and right ears. Put the kick, bass and vocal in the centre and spread guitars, keys and percussion to the sides to make room for everything.",
    s: gdToStudio().concat([gdStTab("mixer", "Pan is on the Mixer."), { point: ".st-mix", say: "Each track has a pan control. Centre is the middle, and turning it moves the sound to one side." }]) },
  { id: "au-mixing", t: "How to mix a song", g: "sound", k: "mixing, how to mix, mix a song, balance tracks, mix tips, make it sound professional, mixing basics, finish a song, mastering, mastering basics",
    a: "Mixing is balancing all the tracks so every part is heard. Start with the drums and bass, set levels so nothing is clipping, pan things apart, cut what clashes with EQ, then add reverb for space. Finish with the master limiter.",
    s: gdToStudio().concat([{ say: "Here's a simple order for mixing." }, gdStTab("mixer", "One. Set levels in the Mixer. Start with drums and bass, then add the rest until everything is clear. Leave the loudest part just under the red."), { point: ".st-mix", say: "Two. Pan things apart so they don't fight." },
      gdStTab("fx", "Three. Use EQ to cut what clashes, and a little reverb for space."), { say: "Four. On the master section, use the limiter to keep the whole song from distorting. Then Export." }]) },
  { id: "au-quantize", t: "Quantize and timing", g: "sound", k: "quantize, quantise, snap to grid, tidy timing, fix timing, timing correction, in time, off beat, grid",
    a: "Quantize moves notes onto the nearest grid line so sloppy timing becomes exact. It makes music tight, but too much sounds robotic, so humanize it afterwards.",
    s: gdToStudio().concat([gdStTab("edit", "Tidy timing is on the Edit tab."), { point: ".st-panel .stb|Tidy timing", say: "Tidy timing snaps your notes to the grid chosen next to it." }, { say: "If it sounds too stiff, the Chords tab has Humanize to bring back a little human looseness." }]) },
  { id: "au-midi", t: "MIDI vs audio", g: "sound", k: "midi, audio vs midi, what is midi, midi file, notes vs recording, instrument tracks, why two kinds of tracks",
    a: "An audio track holds a real recording, like a voice, as a sound wave. An instrument track holds notes as data. You can change them freely, move them to another key or swap the sound. A MIDI file is those notes, which any music program can open.",
    s: [{ say: "Audio is a recording of real sound, like your voice. An instrument track is just notes, like sheet music, that the app plays with a sound." }, { say: "Notes are easy to change: move them, change the key, or swap the instrument. Recordings can be trimmed, faded and tuned, but not rewritten." }, { say: "Export gives you a MIDI file of the notes, or WAV and MP3 for the final sound." }] },
  { id: "au-formats", t: "WAV, MP3 and MIDI: which to save?", g: "sound", k: "wav or mp3, which format, file format, audio format, difference wav mp3, best quality, small file, share song format",
    a: "WAV is full quality and large, good for archiving or more editing. MP3 is small enough to send and share. MIDI saves only the notes. A project file lets you reopen the whole song in the Studio.",
    s: gdToStudio().concat([{ tap: "#st-export", say: "Export offers each of them." }, { point: "#st-menu", say: "WAV for the best quality, MP3 for sharing, stems for each track separately, MIDI for just the notes, and a backup file to reopen the song later." }, { tap: "#st-export", when: "#st-menu" }]) },
  { id: "au-latency", t: "Delay when recording (latency)", g: "sound", k: "latency, delay, lag, out of sync recording, bluetooth delay, echo when recording, hear myself late, monitoring delay, headphones, feedback",
    a: "Latency is the small delay between playing and hearing. Bluetooth headphones add a lot of it. Use wired headphones when you record, and use headphones, not speakers, when you monitor yourself, or the microphone will pick up the speakers and squeal.",
    s: gdToStudio().concat([gdStTab("rec", "Record settings are here."), { point: ".st-panel", say: "Wired headphones give the least delay. If you hear yourself with speakers, the mic feeds back, so always monitor with headphones." }]) },
  { id: "au-autotune", t: "How does auto-tune work?", g: "sound", k: "autotune, how auto tune works, how does autotune work, what is auto tune, pitch correction explained, pitch detection, snap to note, tune a voice",
    a: "Auto-tune measures the pitch of every sung note, finds the nearest note of your song's key, and gently moves the sound to it without changing its speed or tone. The Voice tab does this for you.",
    s: [{ say: "The app listens to your recording and works out the pitch of each sung note. Then it finds the closest note of your key, and nudges the voice onto it, keeping the same speed and tone." }, { say: "Set the correct key first, because the corrected notes follow the key. Then use the Voice tab." }] },

  /* ================= samples and demos ================= */
  { id: "demo-ode", t: "Play me a sample song: Ode to Joy", g: "demo", k: "play me a song, sample song, demo song, play something, play ode to joy, play a tune, listen to a song, sample, example song, play me something, hear a song",
    a: "I'll play the opening of Beethoven's Ode to Joy on the piano, which is in the public domain, and show you which keys I use.",
    s: gdP().concat([{ say: "This is the opening of Ode to Joy by Beethoven. Watch which keys I press." }, { keys: ["E4", "E4", "F4", "G4", "G4", "F4", "E4", "D4", "C4", "C4", "D4", "E4", "E4", "D4", "D4"], gap: 480 },
      { say: "That's it. Only the white keys, mostly stepping up and down. Want to try the first four notes yourself?" }, { expect: { notes: ["E4", "E4", "F4", "G4"], any: false }, say: "Play E, E, F, G.", praise: "That's how Ode to Joy begins." }]) },
  { id: "demo-twinkle", t: "Play me Twinkle Twinkle", g: "demo", k: "twinkle twinkle, twinkle, little star, nursery rhyme, baby song, play twinkle, simple song, easy song",
    a: "I'll play Twinkle, Twinkle, Little Star, a traditional tune that is free to use.",
    s: gdP().concat([{ say: "Twinkle, Twinkle. The first line only uses three different notes, C, G and A." }, { keys: ["C4", "C4", "G4", "G4", "A4", "A4", "G4", "F4", "F4", "E4", "E4", "D4", "D4", "C4"], gap: 520 }, { say: "The big jump from C up to G in the first two notes is called a fifth." }]) },
  { id: "demo-guitar", t: "Play me a guitar sample", g: "demo", k: "guitar sample, play guitar, demo guitar, strum for me, guitar example, listen to guitar, chords demo guitar",
    a: "I'll strum a four-chord loop on the guitar, G, C, D, and E minor, one of the most-used patterns in popular music.",
    s: gdG().concat([{ say: "Four chords, G, E minor, C and D. Watch the chord buttons." }, { chords: ["G", "Em", "C", "D", "G", "Em", "C", "D"], gap: 1500 }, { say: "These four chords can play hundreds of songs. Try the pattern yourself." }]) },
  { id: "demo-styles", t: "Hear the backing band styles", g: "demo", k: "hear styles, listen to beats, demo beat, backing styles, sample beats, drum styles demo, show beat styles, all beats, rock vs reggae",
    a: "I'll play a few of the backing styles one after the other, so you can hear how different they feel.",
    s: gdP().concat([{ tap: "#pl-beat", unless: "#bt-go", say: "Open the beat panel." }, { tap: "#pl-beatpop [data-style=rock]", say: "Rock." }, { tap: "#bt-go", say: "Start." }, { wait: 4000 }, { tap: "#pl-beatpop [data-style=reggae]", say: "Now reggae, with the beat on the off-beats." }, { wait: 4000 },
      { tap: "#pl-beatpop [data-style=funk]", say: "Funk, busy and tight." }, { wait: 4000 }, { tap: "#bt-go", say: "Stop." }]) },
  { id: "demo-studio", t: "Play me a Studio sample", g: "demo", k: "studio sample, demo studio, play a song from the studio, show me what the studio can do, studio example, hear studio",
    a: "I'll build a short song in the Studio and play it so you hear what it can do.",
    s: function () { return gdTopic("studio-make-song").s; } },

  /* ================= things the first round missed ================= */
  { id: "lesson-practice", t: "Practising a lesson: Wait for me and Keep time", g: "learn", k: "practise lesson, practice lesson, wait for me, keep time, start lesson, play the lesson, hear it, lesson modes, how do i practise, practice mode, timing test, stars for lesson",
    a: "Tap Practise on a lesson. In Wait for me, the lesson waits until you play the right glowing note. In Keep time, notes arrive on a beat and you are scored for timing. Press Hear to listen first, and finish clean to earn up to three stars.",
    s: [{ view: "learn", say: "Let's open a lesson." }, { tap: "#lrn-level .skill", say: "I'll tap a skill." }, { tap: "#sh-practice", say: "Then Practise." }, { stage: "piano", wait: 200 },
      { point: "#ls-bar", say: "This is the lesson bar. The glowing keys show what to play." }, { point: "#ls-mode", say: "Wait for me pauses until you play the right note. Keep time moves along with a beat and scores your timing." },
      { point: "#ls-hear", say: "Hear plays it to you first." }, { point: "#ls-start", say: "Press Start when you're ready. Finish clean and you earn stars." }, { tap: "#ls-exit", say: "I'll leave the lesson for now." }] },
  { id: "lesson-sheet", t: "Inside a lesson: explain, show, hear, quiz", g: "learn", k: "lesson page, lesson sheet, explain this lesson, more detail, quick check, quiz in lesson, exercises, hear exercise, show exercise, next exercise, save for offline, lesson tutor, lesson buttons",
    a: "A lesson has a short explanation, exercises you can Hear, Show or Play, a quick check question, and More detail if you want it. Save for offline keeps a tutor lesson on your device.",
    s: [{ view: "learn", say: "Opening a lesson." }, { tap: "#lrn-level .skill", say: "Tap a skill." }, { point: "#sh-body", say: "Here is the goal, a short explanation, and the exercises." }, { point: "#sh-body .mini|Hear", say: "Hear plays the exercise to you." }, { point: "#sh-body .mini|Show", say: "Show lights it up on the instrument." },
      { point: "#sh-body .mini|Play", say: "Play opens it so you can try. In this one the lesson waits for you." }, { point: "#sh-ask", say: "Ask tutor opens the online tutor with this lesson, when you have internet." }, { tap: "#sh-close", say: "Closing it." }] },
  { id: "diplomas", t: "Diplomas and levels", g: "learn", k: "what diplomas are there, how many diplomas, types of diploma, diploma, foundation diploma, intermediate diploma, professional diploma, levels, how many levels, pro level, level 9, level 10, graduate, complete the course, level exam",
    a: "There are eight levels from first sounds to creating your own music, then two Pro levels. Passing level exams earns diplomas: Foundation for the first four levels, Intermediate for the next four, and Professional for the two Pro levels.",
    s: [{ view: "learn", say: "There are ten levels." }, { point: "#lrn-path", say: "One to eight take you from your first sound to writing and performing your own music. Nine and ten are the Pro levels." }, { view: "me", say: "Passing the level exams earns diplomas." },
      { point: "#me-awards", say: "Foundation covers levels one to four, Intermediate five to eight, and Professional the two Pro levels. Tap one to see or share it." }] },
  { id: "reset", t: "Reset my progress or delete saved lessons", g: "app", k: "reset progress, delete progress, start over, clear data, erase, delete saved lessons, wipe, begin again, remove my data, new user",
    a: "In Me, Settings, you can delete the lessons you saved for offline use or reset all your progress. Both ask you to confirm, and resetting can't be undone.",
    s: [{ view: "me", say: "Progress and saved data are managed in Settings." }, { tap: ".menurow[data-page=settings]", say: "Open Settings." }, { point: "#pg-body .chip|Reset my progress", say: "Reset my progress erases your levels and stars. It asks you to confirm first." }, { tap: "#pg-close", say: "Closing." }] },
  { id: "about", t: "About YoBeat and terms", g: "app", k: "about, terms, terms of use, credits, licence, license, who made, version, open source, legal",
    a: "The About page explains the app and credits the open-source pieces it uses. The Terms page has the rules for using it.",
    s: [{ view: "me", say: "These pages are at the bottom of Me." }, { tap: ".menurow[data-page=about]", say: "About." }, { point: "#pg-body", say: "It credits everything the app uses." }, { tap: "#pg-close", say: "Closing." }] },
  { id: "beat-styles", t: "Backing beat styles and settings", g: "play", k: "beat styles, drum styles, ballad, disco, afrobeat, hip hop, jazz swing, waltz, click only, drum fills, beat volume, beat tempo, beat speed, backing options, what styles are there",
    a: "The beat has styles from rock, pop and funk to reggae, disco, Afrobeat, hip-hop, jazz swing, a waltz in three, and a plain click. You can set the speed and the volume, and turn Drum fills on for little flourishes.",
    s: gdP().concat([{ tap: "#pl-beat", unless: "#bt-go", say: "Open the beat panel." }, { point: "#pl-beatpop [data-style=rock]", say: "Styles are listed here: rock, pop, funk, reggae, disco, Afrobeat, hip-hop, jazz swing, ballad, waltz and a plain click." }, { point: "#bt-tempo", say: "This is the speed, with minus and plus to nudge it." },
      { point: "#bt-vol", say: "This sets how loud the band is." }, { point: "#pl-beatpop .chip|Drum fills", say: "Drum fills adds little drum flourishes now and then." }, { tap: "#bt-x", say: "Close the panel." }]) },
  { id: "songs-perform", t: "How performing a song is scored", g: "play", k: "score, scoring, perform song, song stars, how am i scored, accuracy, timing score, pass mark, perform, song exam, level exam songs, parts of a song",
    a: "In Perform the notes come to you in time and you are scored on getting the right notes at the right moment. Reach the pass mark to earn stars. Level exams ask you to perform every piece of that level once.",
    s: [{ view: "songs", say: "Songs are listed by level." }, { tap: "#sg-list .skill", say: "Open a piece." }, { point: "#sg-body", say: "Here you see the chords or notes and the parts of the piece." }, { point: "#sg-listen", say: "Listen first, so you know how it goes." }, { point: "#sg-play", say: "Perform plays along with a beat and scores your notes and timing. A good run earns stars, and the level exam needs every piece at the pass mark." }, { tap: "#sg-close", say: "Closing it." }] },
  { id: "tuner-modes", t: "Tuner: guitar strings or any note", g: "tools", k: "tuner any note, tune any instrument, tune piano, tuner modes, tune one string, string buttons, any note mode, tuning all strings",
    a: "In the tuner, tap a string to tune to that string, or choose Any note to tune anything, like a piano or a voice. The needle shows sharp or flat.",
    s: [{ view: "tools", say: "The tuner has a button for each guitar string." }, { point: "#tn-strings", say: "Tap a string to tune it, for example the thick E at the top." }, { point: "#tool-tuner button|Any note", say: "Any note works for a piano, a ukulele, or your voice." }, { point: "#tn-btn", say: "Press Start tuner and play the note." }] },
  { id: "studio-transport", t: "Studio transport: play, rewind, position, zoom", g: "studio", k: "rewind, go to start, transport, position, time display, bar beat, zoom, zoom in, zoom out, bigger timeline, scroll timeline, playhead, bar counter",
    a: "Rewind sends the playhead to the start, Play and Stop control playback, and the counter shows the bar and beat. Zoom changes how wide the timeline is, and you can click the ruler to put the playhead anywhere.",
    s: gdToStudio().concat([{ point: "#st-rew", say: "Rewind jumps back to the start." }, { point: "#st-play", say: "Play and stop. The space bar does the same." }, { point: "#st-time", say: "The counter shows the bar and beat, then the time." }, { point: "#st-zoom", when: gdWide, say: "Zoom makes the timeline wider or narrower." }, { point: "#st-scroll", say: "Tap the ruler on top to place the playhead anywhere." }]) },
  { id: "studio-snap", t: "Snap, note length and grid", g: "studio", k: "snap, grid, note length, 1/16, 1/8, sixteenth, eighth, quarter, grid size, snap to grid, draw longer notes, note duration, resolution",
    a: "Snap decides which grid line notes stick to, and Note length is the length of a new note. A grid of one sixteenth is detailed, one eighth or one quarter is simpler. Choose a finer grid for fast notes.",
    s: gdToStudio().concat([gdStTab("edit", "These settings are on the Edit tab."), { point: ".st-panel select", say: "Snap sets how finely notes line up. Note length sets how long a new note is. Sixteenths are good for fast patterns, quarters for slow ones." }]) },
  { id: "studio-presets", t: "Effect presets and adding effects", g: "studio", k: "preset, presets, clean vocal, warm vocal, radio, telephone, big hall, vocal polish, guitar crunch, dreamy keys, add effect, delay time, chorus, de-esser, effect list",
    a: "Presets are ready-made effect settings, such as Clean vocal, Warm vocal, Radio, Telephone, Big hall, Vocal polish, Guitar crunch and Dreamy keys. Add effect puts more effects in a chain, and you can adjust each one.",
    s: gdToStudio().concat([gdStTab("fx", "Presets are on the Effects tab."), { point: ".st-panel .chip|Warm vocal", say: "Pick a preset to set up the track in one tap." }, { point: ".st-panel select|Parametric", say: "Add effect lets you build your own chain, like EQ, compressor, de-esser, chorus and more." }, { say: "Each effect has its own controls, and you can switch it off to compare." }]) },
  { id: "studio-bus", t: "Group buses and master effects", g: "studio", k: "group bus, bus, master fx, master effects, group tracks, submix, drums bus, master limiter, loudness, final mix, whole song effect",
    a: "A group bus lets several tracks share one channel, so you can set the volume and effects of all the drums together. Master FX works on the whole song, with a limiter that stops it from distorting.",
    s: gdToStudio().concat([gdStTab("mixer", "Both live on the Mixer."), { point: ".st-panel .st-addbus", say: "Add a group bus, then send tracks to it. Now one fader controls all of them." }, { point: ".st-panel .stb|Master FX", say: "Master FX processes the whole song: EQ, compressor and a limiter." }]) },
  { id: "studio-pads", t: "Drum pads and the on-screen keyboard", g: "studio", k: "drum pads, play drums, kick snare, pads, octave up down, finger drumming, play drums in the studio, beat box, tap drums",
    a: "On a drum track, the Keyboard tab becomes a set of pads: Kick, Snare, Closed hat, Open hat, Tom, Crash, Clap and Shaker. On an instrument track you see keys, with Octave minus and plus to reach lower or higher notes.",
    s: gdToStudio().concat([{ fn: function () { var d = ST.proj.tracks.filter(function (t) { return t.kind === "drums"; })[0]; if (d) { ST.sel = d.id; sHeads(); sPanel(); } else sAddTrack("drums"); } }, gdStTab("keys", "With a drum track selected, the Keyboard tab shows pads."), { point: ".st-panel", say: "Kick, snare, hi-hats, tom, crash, clap and shaker. Tap them to play, and arm the track to record your beat." }]) },
  { id: "studio-steps", t: "Step sequencer for drums", g: "studio", k: "step sequencer, steps, drum steps, grid, drum grid, make a drum pattern, program drums, beat pattern, steps or grid, drum machine",
    a: "A drum track can be edited as Steps, a row of buttons for each drum where you tap a step to turn the hit on, or as a Grid, the piano-roll style view. Steps is easiest on a phone. Tap Play and the pattern loops while you edit.",
    s: gdToStudio().concat([{ fn: function () { var d = ST.proj.tracks.filter(function (t) { return t.kind === "drums"; })[0]; if (d) { ST.sel = d.id; sHeads(); sPanel(); } else sAddTrack("drums"); } }, gdStTab("edit", "Drum patterns are edited on the Edit tab."), { point: ".st-modes .stb|Steps", when: ".st-modes", say: "Steps shows one row per drum. Tap a square to add or remove a hit." }, { point: ".st-modes .stb|Grid", when: ".st-modes", say: "Grid is the piano-roll view, for finer timing." }]) },
  { id: "studio-stretch", t: "Tempo changes and recordings", g: "studio", k: "change tempo recording, stretch, time stretch, recording follows tempo, speed up recording, slow down recording, bpm and recordings, pitch stays",
    a: "When you change the tempo, your recordings follow it without changing pitch. Each recording remembers its original sound, so you can change the tempo again and again and it never gets damaged.",
    s: gdToStudio().concat([{ point: "#st-bpm", say: "Change the BPM here. Instruments follow instantly, and recordings are stretched to match, with the pitch unchanged." }]) },
  { id: "studio-guide", t: "The Guide button in the Studio", g: "studio", k: "guide button studio, ask guide in studio, help in studio, studio help, where is the guide, get help while making music",
    a: "The Guide button on the Studio's top bar is always there. Tap it any time, ask how something works and I'll show you on screen without leaving your song.",
    s: gdToStudio().concat([{ point: "#st-guide", say: "This Guide button opens me right here in the Studio. Your song stays exactly as it is." }]) },
  { id: "studio-views", t: "Phone views: Arrange, Edit, Mix and Sounds", g: "studio", k: "phone views, arrange edit mix sounds, bottom bar, bottom navigation, switch views, studio on phone, studio on a small screen, tabs on phone",
    a: "On a phone the Studio has four views along the bottom. Arrange is the timeline. Edit has notes, keyboard, chords, voice and recording. Mix has the mixer, effects and automation. Sounds has loops, riffs and sound effects.",
    s: gdToStudio().concat([{ point: ".st-nav", when: gdNarrow, say: "On a phone these four buttons switch the view." }, { say: "Arrange is the timeline. Edit is for notes and recording. Mix is for levels and effects. Sounds is your library of loops and riffs. On a bigger screen the same things are the tabs under the timeline." }]) },
  { id: "studio-sounds", t: "Sounds: loops, riffs and sound effects", g: "studio", k: "sounds tab, search sounds, find a sound, sound library, loops library, sound effects, riser, impact, downlifter, vinyl crackle, melody riffs, drum grooves, add a loop, add riff, where do loops land, call and answer",
    a: "The Loops tab, called Sounds on a phone, is your library. Drum grooves make a drum track in one tap. Melody riffs are written by scale degree, so they always fit your key. Sound effects like risers and impacts are made inside the app. Everything lands at the playhead on a new track, and there is a search box to find sounds fast.",
    s: gdToStudio().concat([gdStTab("loops", "Loops and riffs live here."), { point: ".st-find", say: "Type here to search the sounds." }, { point: ".st-panel .chip|Rising line", when: ".st-panel .chip|Rising line", say: "Tap a riff and it becomes a new track, in your song's key." }, { say: "Drum grooves, riffs and sound effects all land at the playhead, on their own track, so you can move, mute or delete them freely." }]) },
  { id: "studio-notetools", t: "Snap, tidy timing and copy notes", g: "studio", k: "snap, note length, tidy timing, copy to next bar, delete selected notes, duplicate notes, fix timing, quantise notes, repeat a bar, copy a pattern, clean up notes",
    a: "On the Edit tab, Snap sets how notes line up to the beat and Note length sets how long new notes are. Tidy timing pulls the selected notes onto the beat. Copy to next bar repeats a pattern. Delete selected removes notes. With nothing selected, they work on the whole track.",
    s: gdToStudio().concat([{ fn: gdInstTrack }, gdStTab("edit", "These tools are on the Edit tab."), { point: ".st-panel .stb|Tidy timing", say: "Tidy timing moves the notes onto the beat. It uses your Snap setting." }, { point: ".st-panel .stb|Copy to next bar", say: "Copy to next bar repeats what you selected. Great for building a loop quickly." }, { point: ".st-panel .stb|Delete selected", say: "And this deletes the selected notes. You can always undo." }]) },
  { id: "studio-punch", t: "Punch in, takes and comping", g: "studio", k: "punch in, punch out, re-record a part, fix a mistake in recording, takes, comp, keep old take, replace take, loop recording, overdub section, record again",
    a: "Punch lets you record over only a chosen section, to fix one line without redoing the whole thing. When you record over something, you can keep the old take muted or replace it.",
    s: gdToStudio().concat([gdStTab("rec", "Punch and takes are on the Record tab."), { point: ".st-panel .chip|Punch", say: "Turn Punch on, set the in and out points on the ruler, and record. Only that part is replaced." }, { point: ".st-panel select|Keep", say: "Choose whether the old take is kept, muted underneath, or replaced." }]) },
  { id: "studio-autowrite", t: "Automation: write with the fader and edit points", g: "studio", k: "write with fader, automation points, delete point, clear lane, reverb send, echo send, automate volume while playing, record fader moves, automation lane",
    a: "Pick what to automate: volume, pan, reverb send or echo send. Draw points on the timeline, or press Write with fader, play, and move the fader while the song plays. Delete point and Clear lane tidy up.",
    s: gdToStudio().concat([gdStTab("auto", "Automation is on its own tab."), { point: ".st-panel .chip|Volume", say: "Choose what to change: volume, pan, reverb or echo." }, { point: ".st-panel .chip|Write with fader", say: "Write with fader records your fader moves while the song plays." }, { point: ".st-panel .chip|Clear lane", say: "Clear lane removes everything for that setting, and Delete point removes just one." }]) },
  { id: "studio-layout", t: "Studio layout and the phone view", g: "studio", k: "hide panel, show panel, more button, phone layout, small screen, studio too small, make timeline bigger, full screen studio, close studio, exit studio, back to app",
    a: "Hide panel gives the timeline the whole screen, and Show panel brings the tools back. On a phone, the More button reveals the extra controls like key, scale, loop and help. The arrow at the top left closes the Studio and returns to the app.",
    s: gdToStudio().concat([{ point: "#st-fold", when: gdWide, say: "Hide panel gives the timeline the whole screen." }, { point: "#st-more", when: "#st-more", say: "On a phone, More shows the extra controls." }, { point: "#st-back", say: "The arrow in the corner closes the Studio and returns to the app. Your song is already saved." }]) }
]);

/* =========================================================================================
   The brain: context, follow-ups, lesson finder, quiz, small helpers
   ========================================================================================= */
/* some Studio controls only exist on a wide screen */
function gdWide() { return window.innerWidth > 640 ? document.body : null; }
function gdNarrow() { return window.innerWidth <= 640 ? document.body : null; }
function gdSetPace(p) {
  GD.pace = p; var b = document.getElementById("gd-pace"); if (b) b.textContent = "Speed " + (p < 1.2 ? "1x" : p < 2 ? "0.6x" : "0.4x");
}
var GD_TABNAME = { edit: "Edit", mixer: "Mixer", fx: "Effects", keys: "Keyboard", rec: "Record", chords: "Chords", loops: "Loops", auto: "Automate", pitch: "Voice" };
var GD_CTX_TAB = { edit: ["studio-edit", "studio-snap", "au-quantize"], mixer: ["studio-mixer", "diff-comp", "studio-bus"], fx: ["studio-fx", "diff-reverb", "diff-eq"], keys: ["studio-keyboard", "studio-pads"], rec: ["studio-record", "studio-punch", "au-latency"], chords: ["studio-chords", "diff-arp", "diff-prog"], loops: ["studio-loops", "recipes", "studio-make-song"], auto: ["studio-auto", "studio-autowrite"], pitch: ["studio-voice", "au-autotune"] };
function gdContext() {
  var lessonOn = typeof LS !== "undefined" && LS.on;
  if (typeof SU !== "undefined" && SU.open) return { id: "studio", label: "the Studio" + (GD_TABNAME[SU.tab] ? ", " + GD_TABNAME[SU.tab] + " tab" : ""), ids: (GD_CTX_TAB[SU.tab] || ["studio-intro", "recipes", "diffs"]).slice(0, 3) };
  if (lessonOn) return { id: "lesson", label: "a lesson", ids: ["lesson-practice", "th-practice", "beat"] };
  if (PL.open && PL.mode === "guitar") return { id: "guitar", label: "the guitar", ids: ["guitar-basics", "guitar-chords", "beat"] };
  if (PL.open) return { id: "piano", label: "the piano", ids: ["piano-basics", "piano-options", "th-chord"] };
  var v = document.body.getAttribute("data-view") || "learn";
  var m = { learn: ["learn", "lesson-practice", "exams"], songs: ["songs", "songs-perform"], play: ["piano-basics", "guitar-basics", "studio-intro"], tools: ["tuner", "metronome", "finder"], me: ["progress", "settings", "diplomas"] };
  var lab = { learn: "the Learn tab", songs: "the Songs tab", play: "the Play tab", tools: "the Tools tab", me: "the Me tab" };
  return { id: v, label: lab[v] || "the app", ids: m[v] || ["tour"] };
}
/* find a lesson by what it teaches */
function gdSkillFind(q) {
  var qt = gdTokens(q), best = null, bs = 0, df = {}, all = [];
  Object.keys(CUR_BY_ID).forEach(function (id) { var sk = CUR_BY_ID[id]; sk._t = {}; gdTokens(sk.title + " " + sk.goal + " " + sk.unit).forEach(function (w) { sk._t[w] = 1; df[w] = (df[w] || 0) + 1; }); sk._tt = {}; gdTokens(sk.title).forEach(function (w) { sk._tt[w] = 1; }); all.push(sk); });
  var n = all.length;
  all.forEach(function (sk) {
    var sc = 0, hit = 0; qt.forEach(function (w) { if (sk._t[w]) { sc += Math.log(1 + n / df[w]) * (sk._tt[w] ? 1.5 : 1); hit++; } });
    if (hit && qt.length) sc *= 0.6 + 0.4 * (hit / qt.length);
    if (sc > bs) { bs = sc; best = sk; }
  });
  return best ? { sk: best, s: bs } : null;
}
function gdSkillScript(sk) {
  var instName = sk.inst === "piano" ? "piano" : "guitar";
  return [{ view: "learn", say: "That lesson is in the " + instName + " course, Level " + sk.lv + "." },
    { tap: "#lrn-inst [data-i=" + sk.inst + "]", when: "#lrn-inst [data-i=" + (sk.inst === "piano" ? "guitar" : "piano") + "][aria-pressed=true]", say: "First I switch to " + instName + "." },
    { tap: "#lrn-path [data-lv=\"" + sk.lv + "\"]", say: "Level " + sk.lv + ": " + CUR[sk.inst][sk.lv - 1].title + "." },
    { tap: ".skill[data-skill=\"" + sk.id + "\"]", say: "Here it is: " + sk.title + ". " + sk.goal },
    { point: "#sh-practice", say: "Tap Practise to try it on the instrument. I'll leave it open for you." }];
}
var GD_FOLLOW = {
  again: /^(again|repeat|replay|once more|one more time|do that again|show (me )?(it )?again|run it again|play (it )?again)\b/,
  slower: /\b(slower|slow down|too fast|more slowly|go slow)\b/,
  faster: /\b(faster|speed up|too slow|quicker)\b/,
  next: /^(what next|what'?s next|next topic|what else|what now|more topics|anything else|then what)\b/,
  more: /^(more|tell me more|explain (it )?(more|again|better)|why|go deeper|more detail|i don'?t understand|what do you mean|huh)\b/,
  here: /\b(where am i|what is this (screen|page|tab)?|what can i do here|help me here|what is this|help with this|this screen|this page|i'?m lost|i am lost|help$)/,
  quiz: /\b(quiz|test me|test my knowledge|ask me (a )?question|challenge me)\b/,
  yes: /^(yes|yeah|yep|sure|ok|okay|go ahead|please do|do it)\b/
};
function gdNextTopics(t) {
  var same = GD_TOPICS.filter(function (x) { return x.g === t.g && x.id !== t.id && x.s; }), i = GD_TOPICS.indexOf(t), out = [];
  same.forEach(function (x) { if (GD_TOPICS.indexOf(x) > i && out.length < 3) out.push(x); });
  same.forEach(function (x) { if (out.length < 3 && out.indexOf(x) < 0) out.push(x); });
  return out;
}
function gdOffer(list) { return list.map(function (x) { return [x.t, function () { gdUser(x.t); gdSay(x.a); gdRunTopic(x); }]; }); }
/* returns true when the question was handled here */
function gdBrain(q, low) {
  var t = GD.lastTopic, F = GD_FOLLOW, c;
  if (F.again.test(low)) { if (t) { gdSay("Sure, once more."); gdRunTopic(t); } else gdSay("I haven't shown anything yet. Ask me how to do something!"); return true; }
  if (F.slower.test(low) && low.length < 40) { gdSetPace(GD.pace < 1.2 ? 1.6 : 2.4); gdSay("I'll go slower."); if (t && t.s) gdRunTopic(t); return true; }
  if (F.faster.test(low) && low.length < 40) { gdSetPace(1); gdSay("Back to normal speed."); return true; }
  if (F.quiz.test(low)) { gdQuiz(); return true; }
  if (F.here.test(low) && low.length < 45) {
    c = gdContext(); var opts = c.ids.map(gdTopic).filter(Boolean);
    gdSay("You're in " + c.label + ". Here's what I can show you here.", gdOffer(opts)); return true;
  }
  if (t && F.next.test(low)) { var nx = gdNextTopics(t); gdSay(nx.length ? "Good ones to learn next:" : "Ask me anything, or open the list of topics.", nx.length ? gdOffer(nx) : null); return true; }
  if (t && F.more.test(low) && low.length < 30) {
    gdSay(t.x || (t.a + " " + (t.g === "studio" ? "Want to see it again, or try a related tool?" : "Want me to show it again, or play an example?")), (t.s ? [["Show it again", function () { gdRunTopic(t); }]] : []).concat(gdOffer(gdNextTopics(t).slice(0, 2)))); return true;
  }
  if (t && F.yes.test(low) && low.length < 24 && t.s) { gdRunTopic(t); return true; }
  /* lessons by name */
  if (/\b(lesson|skill|exercise|level|where (do|can) i (learn|find)|take me to|open the lesson)\b/.test(low) && typeof CUR_BY_ID !== "undefined") {
    var f = gdSkillFind(q); if (f && f.s >= 2.4) { gdOfferSkill(f.sk); return true; }
  }
  return false;
}
function gdOfferSkill(sk) {
  var tp = { id: "skill:" + sk.id, t: sk.title, a: "I found a lesson: \"" + sk.title + "\" in " + (sk.inst === "piano" ? "Piano" : "Guitar") + ", Level " + sk.lv + ". " + sk.goal, s: gdSkillScript(sk) };
  GD.lastTopic = tp; gdSay(tp.a, [["Take me there", function () { gdRunTopic(tp); }]]); gdRunTopic(tp);
}
/* typing mistakes: a word the guide has never seen is matched to the nearest word it knows */
function gdLev(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  var prev = [], i, j; for (j = 0; j <= b.length; j++) prev[j] = j;
  for (i = 1; i <= a.length; i++) { var cur = [i], best = i; for (j = 1; j <= b.length; j++) { var v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1)); cur[j] = v; if (v < best) best = v; } if (best > max) return max + 1; prev = cur; }
  return prev[b.length];
}
function gdFuzz(toks) {
  var ix = gdIndex(), vocab = Object.keys(ix.df);
  return toks.map(function (w) {
    if (ix.df[w] || w.length < 5 || /\d/.test(w)) return w;
    var max = w.length >= 9 ? 2 : 1, best = w, bd = max + 1;
    vocab.forEach(function (v) { if (v.length < 4) return; var d = gdLev(w, v, max); if (d < bd) { bd = d; best = v; } });
    return best;
  });
}

/* ---- quiz ---- */
var GD_QUIZ = [
  ["Which key is the note C on the piano?", ["The white key just left of the two black keys", "The black key between F and G", "The last white key on the right", "The white key between E and F"], 0, "piano-basics", "C sits just left of each group of two black keys."],
  ["What makes a chord minor instead of major?", ["Its middle note is one step lower", "It is played louder", "It has four notes", "It uses only black keys"], 0, "th-majorminor", "Lowering the middle note by one step turns major into minor."],
  ["What does BPM stand for?", ["Beats per minute", "Bass pitch meter", "Bars per measure", "Best practice mode"], 0, "th-tempo", "Tempo is counted in beats per minute."],
  ["How many strings does a standard guitar have?", ["Six", "Four", "Five", "Eight"], 0, "guitar-basics", "From thickest to thinnest: E A D G B e."],
  ["What is an octave?", ["The next note with the same name, higher or lower", "A chord of eight notes", "A very loud note", "A broken chord"], 0, "th-octave", "C to the next C is an octave."],
  ["In the Studio, what does the R button on a track do?", ["Arms it for recording", "Repeats it", "Removes it", "Reverses it"], 0, "studio-tracks", "R is record-arm."],
  ["Which Studio tab writes notes from chords?", ["Chords", "Mixer", "Automate", "Voice"], 0, "studio-chords", "The Chords tab has progressions and pattern styles."],
  ["What does a limiter on the master do?", ["Stops the whole song from distorting", "Makes the song slower", "Adds reverb", "Cuts the bass"], 0, "au-compression", "A limiter is a strict compressor."],
  ["Which chord progression is the famous pop one in the key of C?", ["C G Am F", "C D E F", "Am Bm C D", "F G A B"], 0, "th-progression", "I V vi IV."],
  ["What does zero mean in guitar tab?", ["An open string", "Stop playing", "The thickest string", "A muted note"], 0, "th-tab", "Zero means play the string open."],
  ["Which feature fixes an out-of-tune voice recording?", ["Voice tab, snap pitches to the key", "The metronome", "Loops tab", "Export menu"], 0, "studio-voice", "The Voice tab corrects pitch."],
  ["For the least delay when recording, what should you use?", ["Wired headphones", "Bluetooth headphones", "Speakers", "No headphones"], 0, "au-latency", "Bluetooth adds delay."],
  ["How many notes does the pentatonic scale have?", ["Five", "Seven", "Twelve", "Three"], 0, "th-pentatonic", "Penta means five."],
  ["What does a sharp do to a note?", ["Raises it by one small step", "Lowers it by one step", "Makes it shorter", "Makes it louder"], 0, "th-sharpflat", "A semitone higher."],
  ["Where does the app keep your progress?", ["On your own device", "On a public server", "In the cloud account", "Nowhere"], 0, "privacy", "There are no accounts and no tracking."],
  ["Which file saves just the notes of your song?", ["MIDI", "MP3", "WAV", "ZIP"], 0, "au-formats", "MIDI holds notes, not sound."]
];
function gdQuiz() {
  var pool = GD_QUIZ.slice().sort(function () { return Math.random() - 0.5; }).slice(0, 5), i = 0, score = 0, miss = [];
  gdUser("Quiz me"); gdSay("Five quick questions. Tap the answer you think is right.");
  function ask() {
    if (i >= pool.length) {
      var msg = "You got " + score + " of " + pool.length + (score === pool.length ? ". Perfect!" : score >= 3 ? ". Nicely done." : ". Good start, let's review.");
      var back = miss.map(function (q) { var t = gdTopic(q[3]); return t ? [t.t, function () { gdUser(t.t); gdSay(t.a); gdRunTopic(t); }] : null; }).filter(Boolean);
      gdSay(msg + (back.length ? " Here's what to review:" : ""), back.concat([["Quiz me again", gdQuiz]])); return;
    }
    var q = pool[i], order = q[1].map(function (o, k) { return k; }).sort(function () { return Math.random() - 0.5; }), btns = [];
    order.forEach(function (k) {
      btns.push([q[1][k], function () {
        if (k === q[2]) { score++; gdSay("Correct! " + q[4]); } else { miss.push(q); gdSay("Not quite. " + q[4]); }
        i++; setTimeout(ask, 500);
      }]);
    });
    gdSay((i + 1) + ". " + q[0], btns);
  }
  ask();
}
