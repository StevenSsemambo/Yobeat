  /* ---------- Curriculum: eight levels per instrument, from first sound to writing your own song ----------
     The AI tutor teaches inside this map. It never invents the order. Each skill is [id, title, goal]. */
  var CUR_SRC = {
    piano: [
      ["First sounds", [["Meet the keyboard", [["keys", "Find your way around the keys", "Name the white keys and find every C."], ["black", "Groups of black keys", "Use the groups of two and three black keys to find C, F, and the sharps."], ["beat", "Play a steady beat", "Play one note evenly for four beats."]]],
        ["Your first notes", [["hand", "Hand shape and fingers", "Number your fingers 1 to 5 and keep a relaxed, curved hand."], ["five", "Five-finger position", "Play C D E F G with fingers 1 to 5."], ["mary", "Your first tune", "Play a real tune today with a steady pulse."]]]]],
      ["Foundations", [["Find the notes", [["notes", "Play the C scale", "Play the notes of the C scale up and down."], ["steps", "Walk and jump", "Play notes that walk by step and notes that jump."], ["rhythm", "Short and long notes", "Hold notes for the right number of beats."]]],
        ["Melodies", [["twinkle", "Jumping a fifth", "Play a melody that jumps from C to G."], ["ode", "Repeated notes and steps", "Play a melody with repeats and neighbour notes."], ["thumb", "Thumb under", "Cross the thumb under to play a full octave."]]]]],
      ["Both hands", [["Left hand", [["lh", "Left-hand position", "Place the left hand in a five-finger position, C down to G."], ["bass", "Bass notes", "Play C and G in the left hand under a melody."], ["lhrh", "Hands together", "Play one note in each hand at the same time."]]],
        ["Chords", [["chordC", "The C major chord", "Play C, E and G together."], ["chordG", "G major and changing chords", "Move smoothly between C and G."], ["accomp", "Simple accompaniment", "Play a melody with a chord underneath."]]]]],
      ["Real songs", [["Chord skills", [["triads", "Triads in root position", "Play C, F and G major triads."], ["inv", "Inversions", "Change chords with the smallest movement."], ["prog", "The I IV V I progression", "Play the most common chord pattern in any song."]]],
        ["Playing songs", [["arps", "Broken chords", "Play the notes of a chord one at a time."], ["pop", "Four-chord pop loop", "Play C G Am F as a steady loop."], ["song", "A full song with a backing track", "Play a whole song from start to finish in time."]]]]],
      ["Play in any key", [["Scales you can use", [["major", "Major scales", "Play a major scale in any key you choose."], ["keys", "Keys and key signatures", "Know which notes belong to a key."], ["minor", "Minor scales", "Play natural minor and find the relative minor."]]],
        ["Make it fit", [["roman", "Chords that go together", "Pick the chords that sound right together in a key."], ["trans", "Transposing", "Move a melody to a new key."], ["vi", "I V vi IV in many keys", "Play the pop progression in three keys."]]]]],
      ["Style", [["Chord styles", [["gospel", "Gospel and church chords", "Add sixths and sevenths for a fuller sound."], ["blues", "The 12-bar blues", "Play the twelve-bar pattern with a left-hand groove."], ["ballad", "Pop ballad patterns", "Play flowing accompaniment under a singer."]]],
        ["Feel", [["afro", "Afrobeats chords and bass", "Play short chord stabs with a bouncing bass."], ["swing", "Swing and shuffle feel", "Play long-short rhythms."], ["comp", "Comping rhythms", "Play chords in rhythm patterns, not just on the beat."]]]]],
      ["Ear and improvisation", [["Ear", [["pent", "The pentatonic scale", "Play the five-note scale that always sounds good."], ["ear", "Hear intervals", "Name intervals by ear."], ["seventh", "Seventh chords", "Play and recognise seventh chords."]]],
        ["Making it up", [["improv", "Improvise over a loop", "Make up a melody over a chord loop."], ["answer", "Call and answer", "Answer a short phrase with a new one."], ["voicing", "Richer voicings", "Spread chords across both hands."]]]]],
      ["Creating", [["Write", [["write", "Write a four-bar melody", "Write a melody that starts and ends in the right place."], ["harm", "Harmonise your melody", "Add chords under your melody."], ["form", "Song form", "Plan a verse, chorus and bridge."]]],
        ["Finish", [["arrange", "Play with a steady beat", "Play your song along with the metronome at a steady tempo."], ["record", "Perform it", "Play your song from start to finish without stopping."], ["release", "Finish an original song", "Complete and share a song of your own."]]]]]
    ],
    guitar: [
      ["First sounds", [["Know your guitar", [["parts", "Parts of the guitar", "Name the parts and hold the guitar comfortably."], ["strings", "The open strings", "Name and play the six open strings, E A D G B e."], ["tune", "Tuning", "Tune each string with the tuner."]]],
        ["First notes", [["pick", "Holding the pick", "Play single strings with a relaxed pick."], ["frets", "Your first fretted notes", "Press a string just behind a fret and get a clear note."], ["riff", "Your first riff", "Play a short riff you can show a friend today."]]]]],
      ["Foundations", [["First chords", [["em", "The Em chord", "Play Em with two fingers."], ["am", "The Am chord", "Play Am with three fingers."], ["emam", "Changing between Em and Am", "Change chords without stopping the beat."]]],
        ["More chords", [["d", "The D chord", "Play D and use it with Em."], ["g", "The G and C chords", "Play G and C cleanly."], ["gcd", "Changing between G, C and D", "Play a three-chord loop."]]]]],
      ["Rhythm", [["Strumming", [["down", "Down strums on the beat", "Strum down on every beat."], ["downup", "Down and up strumming", "Strum down on the beat and up in between."], ["mute", "Stopping the strum", "Mute the strings to make a rhythm."]]],
        ["Songs", [["speed", "Faster chord changes", "Change chords in time at a steady tempo."], ["loop4", "A four-chord loop", "Play Em C G D."], ["song1", "Your first full song", "Play a whole song from start to finish."]]]]],
      ["Real songs", [["Bigger shapes", [["F", "The F chord", "Play F with a mini barre."], ["barre", "Barre chords", "Play the E-shape barre chord."], ["power", "Power chords", "Play two- and three-note power chords."]]],
        ["Playing songs", [["capo", "Capo and keys", "Change key with a capo."], ["pattern", "Strumming patterns", "Play a pattern with a pause on beat three."], ["play", "A song with a backing track", "Play a song in time with a beat."]]]]],
      ["Play in any key", [["Know the neck", [["neck", "Find any note on the neck", "Find any note on the low E and A strings."], ["major", "Major scale shapes", "Play a major scale in one position."], ["pent", "Minor pentatonic box", "Play the first pentatonic box."]]],
        ["Make it fit", [["shapes", "Chord shapes in more places", "See the same chord in a second place."], ["family", "Chords that go together", "Know which chords belong together in a key."], ["trans", "Change key", "Move a song to a new key with a capo."]]]]],
      ["Style", [["Picking", [["fingerpick", "A fingerpicking pattern", "Pick the strings of a chord one at a time."], ["ballad", "Ballad arpeggios", "Play flowing arpeggios under a singer."], ["blues", "Blues shuffle", "Play the 12-bar blues shuffle."]]],
        ["Grooves", [["funk", "Funk strumming", "Strum sixteenth notes with muting."], ["afro", "Afrobeat guitar groove", "Play short, bright, interlocking parts."], ["reggae", "Offbeat chops", "Play chords on the offbeat."]]]]],
      ["Ear and improvisation", [["Lead guitar", [["bend", "Bends and slides", "Bend a string up to pitch and slide between notes."], ["hammer", "Hammer-ons and pull-offs", "Play smooth runs with the fretting hand."], ["solo", "A first pentatonic solo", "Play a short solo over a loop."]]],
        ["Ear", [["improv", "Improvise over a loop", "Make up a melody over chords."], ["ear", "Hear intervals", "Name intervals by ear."], ["seventh", "Seventh chords", "Play and recognise seventh chords."]]]]],
      ["Creating", [["Write", [["write", "Write a riff", "Write a riff that repeats."], ["harm", "Chords for your song", "Choose chords that fit your melody."], ["form", "Song form", "Plan a verse, chorus and bridge."]]],
        ["Finish", [["arrange", "Play with a steady beat", "Play your song along with the metronome at a steady tempo."], ["record", "Perform it", "Play your song from start to finish without stopping."], ["release", "Finish an original song", "Complete and share a song of your own."]]]]]
    ]
  };
  var CUR = { piano: [], guitar: [] }, CUR_BY_ID = {};
  (function () {
    ["piano", "guitar"].forEach(function (inst) {
      CUR_SRC[inst].forEach(function (lv, li) {
        var level = { lv: li + 1, title: lv[0], units: [] };
        lv[1].forEach(function (u) {
          var unit = { title: u[0], skills: [] };
          u[1].forEach(function (s) {
            var sk = { id: (inst === "piano" ? "p" : "g") + (li + 1) + "." + s[0], inst: inst, lv: li + 1, unit: u[0], title: s[1], goal: s[2] };
            unit.skills.push(sk);
            CUR_BY_ID[sk.id] = sk;
          });
          level.units.push(unit);
        });
        CUR[inst].push(level);
      });
    });
  })();
  function curSkillsOf(inst, lv) { var out = []; CUR[inst][lv - 1].units.forEach(function (u) { out = out.concat(u.skills); }); return out; }
  function curAllSkills(inst) { var out = []; CUR[inst].forEach(function (l) { out = out.concat(curSkillsOf(inst, l.lv)); }); return out; }
  function curNext(id) { var sk = CUR_BY_ID[id], all = sk ? curAllSkills(sk.inst) : [], i = all.indexOf(sk); return i >= 0 && i < all.length - 1 ? all[i + 1] : null; }

  /* Lessons written by hand. They work with no internet and show the quality the AI lessons are held to. */
  var AUTH_RAW = {
    "p1.keys": { title: "Find your way around the keys", goal: "Name the white keys and find every C.", bpm: 60,
      explain: ["The keyboard repeats the same seven white-key names: C D E F G A B, then C again.", "Look at the black keys. They come in groups of two and groups of three. C is the white key just to the left of every group of two.", "One full repeat of the seven names is called an octave. The C near the middle of the piano is called middle C."],
      steps: [{ say: "Find a group of two black keys. The white key just to its left is C.", show: { notes: ["C4"] } }, { say: "Walk up the white keys one at a time: C D E F G A B, then C again.", show: { notes: ["C4", "D4", "E4", "F4", "G4", "A4", "B4", "C5"] } }],
      exercises: [{ name: "Walk up from C", seq: "C4 D4 E4 F4 G4 A4 B4 C5:2" }, { name: "Walk back down", seq: "C5 B4 A4 G4 F4 E4 D4 C4:2" }],
      quiz: [{ q: "Which white key sits just left of a group of two black keys?", options: ["C", "D", "F"], answer: 0, why: "C is just left of every group of two black keys." }, { q: "How many white-key names are there before the pattern repeats?", options: ["5", "7", "12"], answer: 1, why: "C D E F G A B, and then it starts again." }],
      tips: ["Sit tall with your forearms level and your wrists relaxed.", "Use any finger for now. Fingering comes in a few lessons."] },
    "p1.beat": { title: "Play a steady beat", goal: "Play one note evenly for four beats.", bpm: 70,
      explain: ["The beat is the steady pulse of music, like footsteps. Before you play tunes, learn to keep it even.", "Count 1 2 3 4 out loud and play on every count. Notes that last two counts are called half notes."],
      steps: [{ say: "Play middle C on every beat and count out loud.", show: { notes: ["C4"] } }],
      exercises: [{ name: "Four on the beat", seq: "C4 C4 C4 C4 C4 C4 C4 C4" }, { name: "Short and long", seq: "C4 C4 C4:2 C4 C4 C4:2" }],
      quiz: [{ q: "What is the beat?", options: ["The steady pulse", "The loudest note", "The fastest part"], answer: 0, why: "The beat is the steady pulse you could tap your foot to." }],
      tips: ["Tap your foot while you play.", "If you rush, slow down and count out loud."] },
    "p1.five": { title: "Five-finger position", goal: "Play C D E F G with fingers 1 to 5.", bpm: 70,
      explain: ["Number your fingers 1 to 5, starting with the thumb as 1. Rest your right hand so the thumb is on C and each finger sits on the next white key.", "Keep your fingers curved, like holding a small ball. Your hand does not need to jump around; each finger has its own key."],
      steps: [{ say: "Thumb (1) on C, then one finger on each key up to G.", show: { notes: ["C4", "D4", "E4", "F4", "G4"] } }],
      exercises: [{ name: "Up and down", seq: "C4/1 D4/2 E4/3 F4/4 G4/5 F4/4 E4/3 D4/2 C4/1:2" }, { name: "Skipping", seq: "C4/1 E4/3 G4/5 E4/3 C4/1:2" }],
      quiz: [{ q: "Which finger is number 1?", options: ["Thumb", "Index finger", "Little finger"], answer: 0, why: "The thumb is finger 1 and the little finger is finger 5." }],
      tips: ["Keep your wrist level, not drooping.", "Play from the finger, not from the arm."] },
    "p1.mary": { title: "First tune", goal: "Play a short tune with a steady pulse.", bpm: 80,
      explain: ["This tune uses only E, D, C and G, so your hand stays still. Look at the glowing keys, play each one in time and count steadily.", "Long notes are held for two beats. Listen to the tune once with Hear it before you play."],
      steps: [{ say: "The tune starts on E, steps down to C, then back up.", show: { notes: ["E4", "D4", "C4", "D4", "E4"] } }],
      exercises: [{ name: "Mary had a little lamb", seq: "E4/3 D4/2 C4/1 D4/2 E4/3 E4/3 E4/3:2 D4/2 D4/2 D4/2:2 E4/3 G4/5 G4/5:2" }],
      quiz: [{ q: "How long is a note marked with a 2?", options: ["Two beats", "Two seconds", "Twice as loud"], answer: 0, why: "The number is the number of beats the note is held." }],
      tips: ["Play it slowly first. Speed comes from being relaxed."] },
    "p2.twinkle": { title: "Jumping a fifth", goal: "Play a melody that jumps from C to G.", bpm: 80,
      explain: ["Most melodies move by steps, but sometimes they jump. From C to G is a jump of a fifth, and it sounds open and bright.", "Move your whole hand to the new position and look at the key, not your fingers."],
      steps: [{ say: "The tune jumps from C up to G, then climbs one step to A.", show: { notes: ["C4", "G4", "A4"] } }],
      exercises: [{ name: "Twinkle, twinkle", seq: "C4 C4 G4 G4 A4 A4 G4:2 F4 F4 E4 E4 D4 D4 C4:2" }],
      quiz: [{ q: "How many white keys apart are C and G, counting C as 1?", options: ["3", "5", "8"], answer: 1, why: "C D E F G: G is the fifth note counting from C." }],
      tips: ["Look ahead to the next note while you play the current one."] },
    "g1.strings": { title: "The open strings", goal: "Name and play the six open strings, E A D G B e.", bpm: 60,
      explain: ["A guitar has six strings. From the thickest, closest to your face, to the thinnest, they are E A D G B e.", "A way to remember: Eddie Ate Dynamite, Good Bye Eddie. The thickest string is called string 6 and the thinnest is string 1.", "In tab, each line is a string and a number is the fret. A zero means play the string open, with no finger."],
      steps: [{ say: "Play each string open, from the thickest to the thinnest.", show: { frets: ["6.0", "5.0", "4.0", "3.0", "2.0", "1.0"] } }],
      exercises: [{ name: "Thick to thin", type: "tab", seq: "6.0 5.0 4.0 3.0 2.0 1.0" }, { name: "Thin to thick", type: "tab", seq: "1.0 2.0 3.0 4.0 5.0 6.0" }],
      quiz: [{ q: "Which is the thickest string?", options: ["Low E (string 6)", "High e (string 1)", "G (string 3)"], answer: 0, why: "The low E is the thickest string and is called string 6." }, { q: "What does a 0 in tab mean?", options: ["Play it open", "Do not play", "Mute it"], answer: 0, why: "Zero is an open string with no finger pressing it." }],
      tips: ["Let each note ring before the next one."] },
    "g1.frets": { title: "Your first fretted notes", goal: "Press a string just behind a fret and get a clear note.", bpm: 60,
      explain: ["A fret is the metal bar on the neck. Press the string with your fingertip, just behind the fret, not on top of it. Press firmly and keep your thumb behind the neck.", "On the thin B string, fret 1 is C and fret 3 is D. On the high e string, fret 1 is F and fret 3 is G."],
      steps: [{ say: "Use your index finger for fret 1 and your ring finger for fret 3.", show: { frets: ["2.1", "2.3", "1.1", "1.3"] } }],
      exercises: [{ name: "B and e strings", type: "tab", seq: "2.0 2.1 2.3 1.0 1.1 1.3" }, { name: "Back down", type: "tab", seq: "1.3 1.1 1.0 2.3 2.1 2.0" }],
      quiz: [{ q: "Where on the fret should your fingertip press?", options: ["Just behind the fret bar", "On top of the fret bar", "In the middle of the gap"], answer: 0, why: "Just behind the fret gives a clear note with the lightest pressure." }],
      tips: ["If a note buzzes, move your finger closer to the fret and press a little harder."] },
    "g2.em": { title: "The Em chord", goal: "Play Em with two fingers.", bpm: 60,
      explain: ["Em, E minor, is the easiest chord and you only need two fingers. Put your middle finger on the A string at fret 2 and your ring finger on the D string at fret 2. All six strings ring.", "Strum down from the thickest string to the thinnest. Every string should sound clearly with no buzz."],
      steps: [{ say: "Middle finger on string 5, ring finger on string 4, both at fret 2.", show: { chord: "Em" } }],
      exercises: [{ name: "Strum Em", type: "chords", seq: "Em:4 Em:4 Em:4 Em:4" }],
      quiz: [{ q: "How many strings do you strum for Em?", options: ["All six", "Only the top three", "Four"], answer: 0, why: "Em uses all six strings, two of them fretted." }],
      tips: ["Arch your fingers so they do not touch the strings below.", "Strum slowly and listen for buzzing."] },
    "g2.am": { title: "The Am chord", goal: "Play Am with three fingers.", bpm: 60,
      explain: ["Am, A minor, uses three fingers. Index on the B string at fret 1, middle finger on the D string at fret 2, ring finger on the G string at fret 2.", "Do not play the thickest string. Start your strum on the A string, the second thickest."],
      steps: [{ say: "Index on string 2 fret 1, middle on string 4 fret 2, ring on string 3 fret 2.", show: { chord: "Am" } }],
      exercises: [{ name: "Strum Am", type: "chords", seq: "Am:4 Am:4 Am:4 Am:4" }],
      quiz: [{ q: "Which string is left out of Am?", options: ["Low E", "High e", "B"], answer: 0, why: "The lowest string is not part of this shape, so start from the A string." }],
      tips: ["Keep your thumb behind the neck, not over the top."] },
    "g2.emam": { title: "Changing between Em and Am", goal: "Change chords without stopping the beat.", bpm: 60,
      explain: ["A chord change should be smooth. Lift all fingers together, move, and land together. Your middle finger stays on the A or D string area, so use it as an anchor.", "Go slowly. A clean slow change turns into a fast one with practice. A wrong note is not a problem, only stopping is."],
      steps: [{ say: "Em then Am, four beats each. Look at where the middle finger goes.", show: { chord: "Em" } }],
      exercises: [{ name: "Four beats each", type: "chords", seq: "Em:4 Am:4 Em:4 Am:4 Em:4 Am:4" }, { name: "Two beats each", type: "chords", seq: "Em:2 Am:2 Em:2 Am:2 Em:2 Am:2 Em:2 Am:2" }],
      quiz: [{ q: "When the change feels hard, what should you do?", options: ["Slow down", "Press harder", "Stop and start over"], answer: 0, why: "Slow, clean changes build the muscle memory that makes it fast later." }],
      tips: ["Practise the change without strumming, just the fingers."] },
    "g2.d": { title: "The D chord", goal: "Play D and use it with Em.", bpm: 60,
      explain: ["D uses the four thinnest strings. Index finger on the G string at fret 2, middle finger on the high e string at fret 2, ring finger on the B string at fret 3. Start your strum on the D string.", "D and Em are a common pair. Practise the change between them."],
      steps: [{ say: "The three fingers form a small triangle.", show: { chord: "D" } }],
      exercises: [{ name: "Em and D", type: "chords", seq: "Em:4 D:4 Em:4 D:4 Em:4 D:4" }, { name: "Em, D and Am", type: "chords", seq: "Em:4 D:4 Am:4 D:4 Em:4 D:4" }],
      quiz: [{ q: "Which string does D start on?", options: ["D string", "Low E", "A string"], answer: 0, why: "D is played on the four thinnest strings, starting at the D string." }],
      tips: ["Make a small triangle with the three fingertips."] }
  };
  var AUTH_CACHE = {};
  function curAuthored(id) {
    if (!AUTH_RAW[id]) return null;
    if (AUTH_CACHE[id] === undefined) {
      var sk = CUR_BY_ID[id], r = tValidateLesson(AUTH_RAW[id], sk.inst, sk);
      AUTH_CACHE[id] = r.lesson ? r.lesson : null;
      if (r.lesson) r.lesson.source = "built-in";
    }
    return AUTH_CACHE[id];
  }
