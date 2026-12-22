/* ---------- Guide: song recipes and "hear the difference" demos ----------
   Every recipe is built live in the Studio with real taps, so the learner sees exactly which buttons make each part.
   All progressions, grooves and riffs here are generic building blocks or the app's own original material. */

function gdSlider(name) {
  return function () {
    var l = Array.prototype.slice.call(document.querySelectorAll(".st-panel .st-sl")).filter(function (x) { return x.textContent.indexOf(name) === 0; })[0];
    return l ? l.querySelector("input") : null;
  };
}
function gdPlayFor(ms, say) {
  return [{ tap: "#st-rew", say: say || "Back to the start." }, { tap: "#st-play", say: "Listen." }, { wait: ms || 6000 }, { tap: "#st-play", say: "Stop." }];
}
function gdNewSong(bpm, key, scale) {
  var s = [{ tap: "#st-proj", say: "Songs holds all your projects." }, { tap: "#sm-blank", say: "A fresh blank song. Your other songs are safe." }, { set: "#st-bpm", value: bpm, say: "Tempo: " + bpm + " beats per minute." }];
  if (key !== undefined) s.push({ set: "#st-key", value: key, say: "The key sets which notes and chords fit together." });
  if (scale) s.push({ set: "#st-scale", value: scale });
  return s;
}
function gdChordLayer(prog, style, say) {
  return [gdStTab("chords", say || "Chords tab."), { set: ".st-panel select", value: prog, say: "Progression: " + prog.replace(/ \(.*/, "") + "." }, { tap: ".st-panel .chip|" + style, say: style + "." }];
}
function gdAddLayer(menu, prog, style, say) {
  return [{ tap: ".st-add", say: say || "Add a track." }, { tap: "#st-menu button|" + menu, say: menu + "." }, gdStTab("chords", "Chords tab."), { tap: ".st-panel .chip|" + style, say: style + "." }];
}
function gdDrumLayer(name, say) { return [gdStTab("loops", "Loops tab, for drums."), { tap: ".st-panel .chip|" + name, say: say || (name + " groove.") }]; }
function gdRiffLayer(riff, on, say) {
  var a = [gdStTab("loops", "Loops tab again, for a melody.")];
  if (on) a.push({ set: ".st-panel select|on a marimba", value: on, say: "Played by " + on.replace("on a ", "a ").replace("on an ", "an ") + "." });
  a.push({ tap: ".st-panel .chip|" + riff, say: riff + ": " + (say || "a ready-made melody in your key.") });
  return a;
}

/* ---------- song recipes ---------- */
var GD_RECIPES = [
  { id: "afro", name: "Afrobeat", k: "afrobeat, afro beat, afro, afrobeats, african groove, afro pop", bpm: 102, key: 5, scale: "major",
    a: "Afrobeat leans on bouncing, off-beat rhythm. I'll build one: a simple I-IV-V-IV progression, chopped off the beat, an Afrobeat drum groove, a funky bass and a syncopated hook.",
    s: function () { return [{ say: "Here's an Afrobeat song, built from nothing. Watch each layer." }].concat(gdNewSong(102, 5, "major"),
      gdChordLayer("Anthem (I IV V IV)", "Offbeat chops", "Afrobeat rests on rhythm more than harmony, so the chords are simple and chopped between the beats."),
      gdDrumLayer("Afrobeat", "The Afrobeat groove: the kick and hats play against each other."),
      gdAddLayer("Bass", null, "Funk 16ths", "A bass track. Busy sixteenth notes keep the groove moving."),
      gdRiffLayer("Syncopated hook", "on a marimba", "a hook that lands between the beats, with a bright plucked sound."),
      [{ say: "Four parts: chords, drums, bass and a hook. Here it is." }], gdPlayFor(9000)); } },
  { id: "hiphop", name: "Hip-hop", k: "hip hop, hiphop, rap beat, trap beat, boom bap, make a rap beat", bpm: 88, key: 0, scale: "minor",
    a: "Hip-hop is built on a heavy beat and a deep bass. I'll use a dark minor progression, the Hip-hop drum groove, an 808 sub bass and a bouncing line on top.",
    s: function () { return [{ say: "A hip-hop beat, built live. The mood is dark and heavy." }].concat(gdNewSong(88, 0, "minor"),
      gdChordLayer("Dark (i VI III VII)", "Held chords", "A minor progression gives the dark mood. Held chords leave plenty of room for the beat."),
      gdDrumLayer("Hip-hop", "The hip-hop groove: a heavy kick and a snare on two and four."),
      gdAddLayer("808 sub bass", null, "Root notes", "The 808, a deep bass you feel more than hear. One long root note per chord is all it needs."),
      gdRiffLayer("Octave bounce", "on a synth lead", "a bouncing line that jumps an octave."),
      [{ say: "Chords, drums, 808 and a bounce. Listen." }], gdPlayFor(9000)); } },
  { id: "lofi", name: "Lo-fi chill", k: "lofi, lo fi, lo-fi, chill beat, chillhop, study beat, relaxing beat, jazzy beat", bpm: 76, key: 7, scale: "major",
    a: "Lo-fi is slow, jazzy and cozy. I'll use jazz chords, broken-chord piano, a lazy shuffle, simple bass, and vinyl crackle on top.",
    s: function () { return [{ say: "A lo-fi chill beat. Slow and warm." }].concat(gdNewSong(76, 7, "major"),
      gdChordLayer("Jazz (ii V I I)", "Broken chord", "Jazz chords, two five one, give that mellow, floating sound. Broken chords play the notes one after another."),
      gdDrumLayer("Shuffle", "A lazy shuffle. The off-beat notes are a little late, which feels relaxed."),
      gdAddLayer("Bass", null, "Root notes", "A quiet bass that just holds the roots."),
      [gdStTab("loops", "And now the secret of lo-fi."), { tap: ".st-panel .chip|Vinyl crackle", say: "Vinyl crackle. Old-record noise is half of the lo-fi sound." }],
      gdPlayFor(9000)); } },
  { id: "ballad", name: "Ballad", k: "ballad, slow song, love song, slow ballad, emotional song, piano ballad", bpm: 68, key: 0, scale: "major",
    a: "A ballad is slow and emotional. I'll use a long eight-chord progression, a flowing arpeggio, soft strings, a gentle bass, a ballad drum pattern, and long melody notes.",
    s: function () { return [{ say: "A slow ballad. Space and feeling matter more than speed." }].concat(gdNewSong(68, 0, "major"),
      gdChordLayer("Ballad (I V vi iii IV I IV V)", "Arpeggio (eighths)", "Eight chords before it repeats, so the song keeps moving. The arpeggio makes the piano flow."),
      gdAddLayer("Strings pad", null, "Held chords", "A strings pad. Held chords add warmth under the piano."),
      gdDrumLayer("Ballad", "A soft ballad drum pattern with a rim click instead of a hard snare."),
      gdAddLayer("Bass", null, "Root and fifth", "A gentle bass."),
      gdRiffLayer("Long notes", "on a piano", "long, singing notes, the tune of the song."),
      gdPlayFor(11000)); } },
  { id: "gospel", name: "Gospel", k: "gospel, church song, praise song, worship, worship song, hymn feel, choir feel", bpm: 84, key: 7, scale: "major",
    a: "Gospel feels uplifting and full. I'll use the classic gospel progression, organ, a rolling piano, a walking bass, and a shuffle groove.",
    s: function () { return [{ say: "A gospel feel: warm, full and uplifting." }].concat(gdNewSong(84, 7, "major"),
      gdChordLayer("Gospel (I iii IV V)", "Quarter pulse", "The gospel progression climbs step by step. The piano pulses on every beat."),
      gdAddLayer("Organ", null, "Held chords", "The organ, the sound of gospel. Held chords fill all the space."),
      gdDrumLayer("Shuffle", "A shuffle groove. It swings, so it sounds like clapping."),
      gdAddLayer("Bass", null, "Walking", "A walking bass that steps from chord to chord."),
      gdPlayFor(10000)); } },
  { id: "dance", name: "Pop and dance", k: "pop song, dance, dance song, edm, club beat, disco, party beat, four on the floor, house beat", bpm: 122, key: 9, scale: "major",
    a: "Dance music has a steady kick on every beat. I'll use the classic pop progression, a disco groove, a pumping bass, a rising melody and a riser sound effect that builds energy.",
    s: function () { return [{ say: "A pop and dance track. The kick lands on every beat, so people want to move." }].concat(gdNewSong(122, 9, "major"),
      gdChordLayer("Pop (I V vi IV)", "Offbeat chops", "The most used progression in pop. The chops hit between the beats, which is the dance feel."),
      gdDrumLayer("Disco", "Four on the floor: a kick on every beat."),
      gdAddLayer("Bass", null, "Octave disco", "The classic octave bass."),
      gdRiffLayer("Rising line", "on a synth lead", "a line that climbs, to lift the energy."),
      [gdStTab("loops", "One more thing for the drop."), { tap: ".st-panel .chip|Riser", say: "A riser. It builds tension, then the song drops into the groove." }],
      gdPlayFor(10000)); } },
  { id: "blues", name: "Blues shuffle", k: "blues, blues song, blues shuffle, rhythm and blues, twelve bar, 12 bar blues", bpm: 92, key: 9, scale: "major",
    a: "The blues is about the shuffle feel. I'll use a three-chord progression, an oom-pah piano, a shuffle beat, a walking bass and a guitar riff.",
    s: function () { return [{ say: "A blues shuffle. Three chords and a lazy, swinging feel." }].concat(gdNewSong(92, 9, "major"),
      gdChordLayer("Anthem (I IV V IV)", "Oom-pah", "Blues uses the one, four and five chords. Oom-pah plays bass note, chord, bass note, chord."),
      gdDrumLayer("Shuffle", "The shuffle is the heart of the blues."),
      gdAddLayer("Bass", null, "Walking", "A walking bass, one note on each beat."),
      gdRiffLayer("Call and answer", "on a guitar", "a short phrase and its reply, like a conversation."),
      gdPlayFor(10000)); } }
];

/* one topic per recipe */
GD_RECIPES.forEach(function (r) {
  GD_TOPICS.push({ id: "recipe-" + r.id, t: "Make a " + r.name + " song", g: "recipes",
    k: "make a " + r.name.toLowerCase() + " song, " + r.name.toLowerCase() + " recipe, build a " + r.name.toLowerCase() + " beat, " + r.k,
    a: r.a, s: gdToStudio().concat(r.s()) });
});
GD_TOPICS.push({ id: "recipes", t: "Song recipes: songs I can build for you", g: "recipes",
  k: "what kinds of songs can you make, kinds of songs, what songs can you make, song recipes, recipes, what songs can you make, what styles, which genres, genres, styles of music you can make, show me different songs, more songs, different kinds of songs, examples of songs, sample songs",
  a: "I can build these songs live in the Studio so you can watch how each one is made: Afrobeat, Hip-hop, Lo-fi chill, Ballad, Gospel, Pop and dance, and Blues shuffle. Say one, like make an Afrobeat song.",
  s: [{ say: "Seven styles: Afrobeat, Hip-hop, Lo-fi chill, Ballad, Gospel, Pop and dance, and Blues shuffle. Ask for any one, for example, make a gospel song, and I'll build it in the Studio." }] });

/* ---------- hear the difference ---------- */
function gdDemoBase(prog, style, bpm) {
  return gdNewSong(bpm || 100, 0, "major").concat(gdChordLayer(prog || "Pop (I V vi IV)", style || "Arpeggio (eighths)", "A short part to experiment on."));
}
var GD_DIFFS = [
  { id: "diff-reverb", t: "Hear the difference: reverb", k: "reverb difference, hear reverb, what does reverb sound like, dry and wet, reverb demo, reverb example, with and without reverb",
    a: "Reverb adds the sound of a space. I'll play a piano part with none, then add reverb so you can hear the difference.",
    s: function () { return gdDemoBase().concat([gdStTab("fx", "The Effects tab."), { set: gdSlider("Reverb"), value: 0, say: "First with no reverb at all. This is called dry. It sounds close and flat." }], gdPlayFor(6000),
      [{ set: gdSlider("Reverb"), value: 0.65, say: "Now lots of reverb. Same notes." }], gdPlayFor(7000), [{ say: "Hear how it sounds like a bigger room? Use a little on most things, and a lot for dreamy parts." }]); } },
  { id: "diff-echo", t: "Hear the difference: echo", k: "echo difference, hear echo, delay demo, echo example, what does echo sound like, with and without echo",
    a: "Echo repeats the sound. I'll play a part without it and then with it.",
    s: function () { return gdDemoBase("Pop (I V vi IV)", "Arpeggio (eighths)").concat([gdStTab("fx", "The Effects tab."), { set: gdSlider("Echo"), value: 0, say: "No echo first." }], gdPlayFor(6000),
      [{ set: gdSlider("Echo"), value: 0.6, say: "Now with echo. Each note repeats and fades." }], gdPlayFor(7000), [{ say: "Echo makes a part feel wider and more rhythmic. Too much blurs the notes, so keep it low on busy parts." }]); } },
  { id: "diff-eq", t: "Hear the difference: EQ and filters", k: "eq difference, hear eq, equalizer demo, telephone effect, radio effect, what does eq do, filter demo, eq example",
    a: "EQ changes how much bass, middle and treble you hear. I'll play a part flat, then through a Telephone setting that removes most of the bass and treble.",
    s: function () { return gdDemoBase().concat([gdStTab("fx", "The Effects tab has presets."), { tap: ".st-panel .chip|Flat", say: "Flat: nothing changed." }], gdPlayFor(6000),
      [{ tap: ".st-panel .chip|Telephone", say: "Telephone. This cuts the lows hard and boosts the middle." }], gdPlayFor(6000),
      [{ tap: ".st-panel .chip|Big hall", say: "And Big hall for comparison, which adds a lot of space." }], gdPlayFor(6000),
      [{ say: "Same notes, three completely different characters. That's what EQ and presets do." }]); } },
  { id: "diff-comp", t: "Hear the difference: compression", k: "compression difference, hear compression, compressor demo, what does a compressor do, loud and quiet evened, squash, punch, compressor example",
    a: "A compressor evens out loud and quiet. I'll play a drum groove with none and then with lots of compression. Listen for the quiet hits coming up.",
    s: function () { return gdNewSong(96, 0, "major").concat(gdDrumLayer("Hip-hop", "A drum groove."), [gdStTab("fx", "The Effects tab."), { set: gdSlider("Compressor"), value: 0, say: "No compression: loud hits and soft hits are very different." }], gdPlayFor(6000),
      [{ set: gdSlider("Compressor"), value: 0.9, say: "Heavy compression. The loud hits are pushed down and the soft hits come up." }], gdPlayFor(6000),
      [{ say: "It sounds thicker and more even. A little compression makes things sound professional. Too much squashes the life out of it." }]); } },
  { id: "diff-arp", t: "Hear the difference: block chords and arpeggio", k: "how do chord patterns change the sound, chord patterns change the sound, patterns change the sound, arpeggio difference, hear arpeggio, block chords vs arpeggio, chord styles demo, chord styles, strum demo, held chords vs arpeggio",
    a: "The same chords can sound very different depending on the pattern. I'll play held chords, then offbeat chops, then an arpeggio.",
    s: function () { return gdNewSong(100, 0, "major").concat(gdChordLayer("Pop (I V vi IV)", "Held chords", "Held chords: each chord rings for a whole bar."), gdPlayFor(6000),
      [{ tap: ".st-panel .chip|Offbeat chops", say: "Offbeat chops: short stabs between the beats. Energetic." }], gdPlayFor(6000),
      [{ tap: ".st-panel .chip|Arpeggio (eighths)", say: "Arpeggio: the chord played note by note. Flowing." }], gdPlayFor(6000),
      [{ say: "Same four chords, three feelings. The pattern is half of the style." }]); } },
  { id: "diff-swing", t: "Hear the difference: swing", k: "swing difference, hear swing, swing demo, straight vs swing, what does swing sound like, bouncy feel, shuffle demo",
    a: "Swing delays the off-beat notes to make a bouncy feel. I'll play a part straight, then swung.",
    s: function () { return gdDemoBase("Pop (I V vi IV)", "Arpeggio (eighths)", 108).concat(gdPlayFor(6000, "First, straight timing. Every eighth note is exactly even."),
      [gdStTab("chords", "The swing tool is at the bottom of the Chords tab."), { set: gdSlider("Swing"), value: 70, say: "Swing at seventy percent." }, { tap: ".st-panel .chip|Apply swing", say: "Apply swing." }], gdPlayFor(6000, "Back to the start."),
      [{ say: "Hear the bounce? The off-beat notes now lean late. It's the heart of jazz and blues." }]); } },
  { id: "diff-human", t: "Hear the difference: humanize", k: "humanize difference, hear humanize, robotic vs human, human feel demo, make it sound played, humanize demo",
    a: "Programmed music can sound stiff. Humanize adds small timing and loudness slips, like a real player. I'll play both.",
    s: function () { return gdDemoBase("Sad (vi IV I V)", "Arpeggio (eighths)", 92).concat(gdPlayFor(6000, "First exactly as programmed. Every note is perfectly even, like a machine."),
      [gdStTab("chords", "Now the humanize tool."), { set: gdSlider("Humanize"), value: 60, say: "Humanize at sixty percent." }, { tap: ".st-panel .chip|Apply humanize", say: "Apply." }], gdPlayFor(6000, "Back to the start."),
      [{ say: "Small slips in timing and loudness. It sounds like someone is playing it. Very subtle, but it changes the feel." }]); } },
  { id: "diff-bass", t: "Hear the difference: bass styles", k: "bass difference, hear bass styles, bass styles demo, bass patterns demo, walking bass demo, bass examples, which bass should i use",
    a: "The bass pattern changes the whole feel of a song. I'll play the same chords with root notes, then a walking bass, then an octave disco bass.",
    s: function () { return gdDemoBase("Pop (I V vi IV)", "Held chords").concat(gdAddLayer("Bass", null, "Root notes", "Root notes: the simplest. One long note per chord."), gdPlayFor(6000),
      [{ tap: ".st-panel .chip|Walking", say: "Walking: one note on every beat, stepping between chords. Jazzy." }], gdPlayFor(6000),
      [{ tap: ".st-panel .chip|Octave disco", say: "Octave disco: bouncing up and down. Dance music." }], gdPlayFor(6000),
      [{ say: "The same chords, but the bass turns it from calm to jazzy to dance." }]); } },
  { id: "diff-prog", t: "Hear the difference: chord progressions and mood", k: "progression difference, hear progressions, mood of chords, happy and sad chords, chord mood demo, sad chords vs happy chords, how chords change mood, progression demo",
    a: "Different chord progressions give different moods. I'll play a happy pop progression, then a sad one, then a dark one.",
    s: function () { return gdNewSong(96, 0, "major").concat(gdChordLayer("Pop (I V vi IV)", "Arpeggio (eighths)", "A happy, bright progression."), gdPlayFor(7000),
      [{ set: ".st-panel select", value: "Sad (vi IV I V)", say: "Now the sad one. It starts on the minor chord." }], gdPlayFor(7000),
      [{ set: ".st-panel select", value: "Gospel (I iii IV V)", say: "And the gospel progression, which climbs and feels hopeful." }], gdPlayFor(7000),
      [{ say: "You can feel the mood just from the order of the chords. When you write a song, choose the mood first." }]); } }
];
GD_DIFFS.forEach(function (d) {
  GD_TOPICS.push({ id: d.id, t: d.t, g: "recipes", k: d.k, a: d.a, s: gdToStudio().concat(d.s()) });
});
GD_TOPICS.push({ id: "diffs", t: "Hear the difference demos", g: "recipes",
  k: "hear the difference, demos, compare sounds, before and after, with and without, show me examples, sound examples, samples, sample demos, what can you demonstrate",
  a: "I can play a before and after for reverb, echo, EQ, compression, chord patterns, swing, humanize, bass styles and chord moods. Say, for example, hear the difference with reverb.",
  s: [{ say: "I have before and after demos for: reverb, echo, EQ, compression, chord patterns, swing, humanize, bass styles and chord moods. Ask for any, for example, hear the difference with reverb." }] });
