  /* ---------- Songs: listen, learn the sections, perform with a backing band, get marked, fix the weak bars ----------
     Only public-domain tunes and original pieces are used. Every section is checked by the same tSeq parser as the lessons. */
  var SG_SRC = [
    { id: "p.bun", inst: "piano", lv: 1, bpm: 66, tag: "Nursery rhyme", title: "Hot Cross Buns",
      blurb: "Three notes, one famous tune. Your first real song: right hand only, thumb on C.",
      tips: ["Fingers 3, 2, 1 walk down: E, D, C.", "In the second part the notes are quick. Say “one-and, two-and” as you play."],
      sec: [{ n: "Part A", seq: "E4/3 D4/2 C4/1:2 E4/3 D4/2 C4/1:2", bk: "C C" }, { n: "Part B", seq: "C4:0.5 C4:0.5 C4:0.5 C4:0.5 D4:0.5 D4:0.5 D4:0.5 D4:0.5 E4/3 D4/2 C4/1:2", bk: "C C" }, { n: "Part A again", seq: "E4/3 D4/2 C4/1:2 E4/3 D4/2 C4/1:2", bk: "C C" }] },
    { id: "p.mary", inst: "piano", lv: 1, bpm: 72, tag: "Nursery rhyme", title: "Mary Had a Little Lamb",
      blurb: "Four notes: C D E G. Learn the shape of the tune, then play it with the band.",
      tips: ["Thumb on C, then 2 on D, 3 on E, 5 on G.", "The long notes last two beats. Count them: one, two."],
      sec: [{ n: "First half", seq: "E4/3 D4/2 C4/1 D4/2 E4/3 E4/3 E4/3:2 D4/2 D4/2 D4/2:2 E4/3 G4/5 G4/5:2", bk: "C C G C" }, { n: "Second half", seq: "E4/3 D4/2 C4/1 D4/2 E4/3 E4/3 E4/3 E4/3 D4/2 D4/2 E4/3 D4/2 C4/1:4", bk: "C C G C" }] },
    { id: "p.lune", inst: "piano", lv: 1, bpm: 70, tag: "French folk song", title: "Au Clair de la Lune",
      blurb: "A gentle old French tune. The slow notes let you practise a smooth, even touch.",
      tips: ["Play each note the same loudness.", "Hold the long notes until the next beat starts."],
      sec: [{ n: "The tune", seq: "C4 C4 C4 D4 E4:2 D4:2 C4 E4 D4 D4 C4:4", bk: "C C G C" }, { n: "Once more", seq: "C4 C4 C4 D4 E4:2 D4:2 C4 E4 D4 D4 C4:4", bk: "C C G C" }] },
    { id: "p.twinkle", inst: "piano", lv: 2, bpm: 76, tag: "Traditional", title: "Twinkle, Twinkle, Little Star",
      blurb: "Your hand moves out to A. Steps and jumps, the same tune everyone knows.",
      tips: ["Move your whole hand so the thumb sits on C and the little finger reaches A.", "Notice that the first and last lines are the same."],
      sec: [{ n: "Line 1 and 2", seq: "C4/1 C4/1 G4/5 G4/5 A4/5 A4/5 G4/5:2 F4/4 F4/4 E4/3 E4/3 D4/2 D4/2 C4/1:2", bk: "C F C G" }, { n: "Line 3 and 4", seq: "G4/5 G4/5 F4/4 F4/4 E4/3 E4/3 D4/2:2 G4/5 G4/5 F4/4 F4/4 E4/3 E4/3 D4/2:2", bk: "C C C G" }, { n: "Line 5 and 6", seq: "C4/1 C4/1 G4/5 G4/5 A4/5 A4/5 G4/5:2 F4/4 F4/4 E4/3 E4/3 D4/2 D4/2 C4/1:2", bk: "C F C G" }] },
    { id: "p.jingle", inst: "piano", lv: 2, bpm: 96, tag: "Traditional carol", title: "Jingle Bells (chorus)",
      blurb: "A bouncy tune with a quick dotted rhythm. Great for timing.",
      tips: ["The long-short pair (C then D) is the “all the way” bit: count 3, 3-and, 4.", "Keep the beat steady even when the notes get busy."],
      sec: [{ n: "Jingle all the way", seq: "E4 E4 E4:2 E4 E4 E4:2 E4 G4 C4:1.5 D4:0.5 E4:4", bk: "C C C C" }, { n: "Oh what fun", seq: "F4 F4 F4:1.5 F4:0.5 F4 E4 E4 E4:0.5 E4:0.5 E4 D4 D4 E4 D4:2 G4:2", bk: "F C G G" }] },
    { id: "p.ode", inst: "piano", lv: 3, bpm: 84, tag: "Classical, Beethoven", title: "Ode to Joy",
      blurb: "One of the best-known melodies in the world, and it fits under one hand.",
      tips: ["Think of the tune as steps: up, up, then back down.", "In the last bar of each part the dotted note leans into the next one."],
      sec: [{ n: "Part A", seq: "E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 E4:1.5 D4:0.5 D4:2", bk: "C C C G" }, { n: "Part B", seq: "E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 D4:1.5 C4:0.5 C4:2", bk: "C C G C" }] },
    { id: "p.light", inst: "piano", lv: 3, bpm: 88, tag: "Original", title: "First Light",
      blurb: "A rolling pattern that climbs through three chords. Written for YoBeat, so the tune is yours to keep.",
      tips: ["Each bar is a small arpeggio: play the notes of a chord one at a time.", "Let the last note ring for the full four beats."],
      sec: [{ n: "Climb", seq: "C4 E4 G4 E4 C4 E4 G4:2 D4 F4 A4 F4 D4 F4 A4:2", bk: "C C Dm Dm" }, { n: "Rise and settle", seq: "E4 G4 B4 G4 E4:2 D4 C4 C4:4", bk: "Em C C" }] },
    { id: "p.moon", inst: "piano", lv: 4, bpm: 80, tag: "Original", title: "Moonlit Walk",
      blurb: "A minor-key piece with a flowing right hand. Your first piece that sounds like real music.",
      tips: ["Keep your wrist loose; the arpeggios should flow, not jump.", "The sharp note, G#, is the black key just left of A."],
      sec: [{ n: "Verse", seq: "A4 C5 E5 C5 A4 C5 E5:2 G4 B4 D5 B4 G4 B4 D5:2", bk: "Am Am G G" }, { n: "Bridge", seq: "F4 A4 C5 A4 F4 A4 C5:2 E4 G#4 B4 G#4 E4:4", bk: "F F E E" }, { n: "Ending", seq: "A4 C5 E5 C5 E5 C5 A4:2 A4:4", bk: "Am Am Am" }] },

    { id: "p.lightly", inst: "piano", lv: 2, bpm: 84, tag: "Traditional", title: "Lightly Row",
      blurb: "A cheerful old folk tune that moves by steps and small jumps. A good test of your hand position.",
      tips: ["Thumb on C. The tune stays inside one five-finger position plus G.", "Listen for the two matching halves."],
      sec: [{ n: "First half", seq: "G4/5 E4/3 E4/3:2 F4/4 D4/2 D4/2:2 C4/1 D4/2 E4/3 F4/4 G4/5 G4/5 G4/5:2", bk: "C G C C" }, { n: "Second half", seq: "G4/5 E4/3 E4/3:2 F4/4 D4/2 D4/2:2 C4/1 E4/3 G4/5 G4/5 E4/3:4", bk: "C G C C" }] },
    { id: "p.frere", inst: "piano", lv: 2, bpm: 88, tag: "Traditional round", title: "Frere Jacques",
      blurb: "A tune built from short phrases that each play twice. Notice the pattern and it becomes easy.",
      tips: ["Every phrase is played twice. Learn it once and repeat.", "The low G at the end is played by your thumb moving down."],
      sec: [{ n: "Phrases 1 and 2", seq: "C4 D4 E4 C4 C4 D4 E4 C4 E4 F4 G4:2 E4 F4 G4:2", bk: "C C C C" }, { n: "Phrases 3 and 4", seq: "G4:0.5 A4:0.5 G4:0.5 F4:0.5 E4 C4 G4:0.5 A4:0.5 G4:0.5 F4:0.5 E4 C4 C4 G3 C4:2 C4 G3 C4:2", bk: "C C G C" }] },
    { id: "p.rain", inst: "piano", lv: 3, bpm: 80, tag: "Original", title: "Rain Taps",
      blurb: "Both hands together: a bass note on every bar with a gentle patter above. Written for YoBeat.",
      tips: ["The first note of every bar is two notes together.", "Keep the patter light, like raindrops."],
      sec: [{ n: "Drizzle", seq: "C3+E4 G4 E4 G4 C3+E4 G4 E4 G4 G3+D4 G4 D4 G4 G3+D4 G4 D4 G4", bk: "C C G G" }, { n: "Downpour", seq: "F3+C4 A4 C4 A4 F3+C4 A4 C4 A4 C3+E4 G4 E4 G4 C3+C4:4", bk: "F F C C" }] },
    { id: "p.walk", inst: "piano", lv: 3, bpm: 84, tag: "Original", title: "Walking Home",
      blurb: "The left hand walks up a scale while the right hand sings above it.",
      tips: ["Watch the bottom note: it climbs one step each bar.", "Keep the walking line steady."],
      sec: [{ n: "Out the door", seq: "C3+E4:2 D3+F4 E3+G4 F3+A4:2 G3+G4:2", bk: "C G" }, { n: "Home again", seq: "A3+C5 G3+B4 F3+A4 E3+G4 D3+F4:2 G3+D4:2 C3+C4:4", bk: "Am Dm C" }] },
    { id: "p.sunrise", inst: "piano", lv: 4, bpm: 76, tag: "Original", title: "Slow Sunrise",
      blurb: "The C G Am F loop with a melody on top. The kind of piece that fits a singer.",
      tips: ["Think of two hands as two voices: low roots, high tune.", "Take the tempo slowly and let the chords ring."],
      sec: [{ n: "Dawn", seq: "C3+E4:2 C3+G4:2 G3+D4:2 G3+B4:2 A3+C5:2 A3+E4:2 F3+A4:2 F3+C5:2", bk: "C G Am F" }, { n: "Light", seq: "F3+C5:2 F3+A4:2 C3+G4:2 C3+E4:2 G3+D5:2 G3+B4:2 C3+C5:4", bk: "F C G C" }] },
    { id: "p.market", inst: "piano", lv: 4, bpm: 92, tag: "Original", title: "Night Market",
      blurb: "A minor-key groove with a bouncing rhythm. Your right hand plays the tune and the left plays the bass.",
      tips: ["The first note of each bar is long, then two quick notes.", "G sharp is the black key between G and A."],
      sec: [{ n: "Lights up", seq: "A3+A4:1.5 C5:0.5 E5 C5 A3+A4:1.5 C5:0.5 E5 C5 G3+G4:1.5 B4:0.5 D5 B4 G3+G4:1.5 B4:0.5 D5 B4", bk: "Am Am G G" }, { n: "Crowd", seq: "F3+F4:1.5 A4:0.5 C5 A4 E3+E4:1.5 G#4:0.5 B4 G#4 A3+A4:4 A3+E4:4", bk: "F E Am Am" }] },

    { id: "g.camp", inst: "guitar", lv: 1, bpm: 70, tag: "Original", title: "Campfire Two",
      blurb: "Two chords, Em and Am, and a steady strum. Perfect for your first song.",
      tips: ["Switch chords on the beat, even if it feels slow at first.", "Tap the chord, then look ahead at the next one."],
      sec: [{ n: "Verse", seq: "Em:2 Em:2 Em:2 Em:2 Am:2 Am:2 Am:2 Am:2", bk: "Em Em Am Am" }, { n: "Chorus", seq: "Em:2 Em:2 Am:2 Am:2 Em:2 Em:2 Em:4", bk: "Em Am Em Em" }] },
    { id: "g.bun", inst: "guitar", lv: 1, bpm: 66, tag: "Nursery rhyme", title: "Hot Cross Buns (single notes)",
      blurb: "Pick the tune on the top two strings. Three notes, the same tune you know.",
      tips: ["Number 1 is the thin top string. Open means no finger on the fret.", "Pick down on every note at first."],
      sec: [{ n: "Part A", seq: "1.0 2.3 2.1:2 1.0 2.3 2.1:2", bk: "C C" }, { n: "Part B", seq: "2.1:0.5 2.1:0.5 2.1:0.5 2.1:0.5 2.3:0.5 2.3:0.5 2.3:0.5 2.3:0.5 1.0 2.3 2.1:2", bk: "C C" }, { n: "Part A again", seq: "1.0 2.3 2.1:2 1.0 2.3 2.1:2", bk: "C C" }] },
    { id: "g.mary", inst: "guitar", lv: 1, bpm: 72, tag: "Nursery rhyme", title: "Mary Had a Little Lamb (single notes)",
      blurb: "The same tune as the piano version, played as single notes on two strings.",
      tips: ["Fret 3 on the second string is D, fret 1 is C, and the top string open is E.", "Keep your fretting fingers close to the fret wire."],
      sec: [{ n: "First half", seq: "1.0 2.3 2.1 2.3 1.0 1.0 1.0:2 2.3 2.3 2.3:2 1.0 1.3 1.3:2", bk: "C C G C" }, { n: "Second half", seq: "1.0 2.3 2.1 2.3 1.0 1.0 1.0 1.0 2.3 2.3 1.0 2.3 2.1:4", bk: "C C G C" }] },
    { id: "g.road", inst: "guitar", lv: 2, bpm: 80, tag: "Original", title: "Three Chord Road",
      blurb: "G, C and D: the three chords behind thousands of songs. Strum them in time.",
      tips: ["D to G is the trickiest change. Practise it alone, slowly.", "Strum on the beat; every chord here lasts two beats."],
      sec: [{ n: "Verse", seq: "G:2 G:2 C:2 C:2 G:2 G:2 D:2 D:2", bk: "G C G D" }, { n: "Chorus", seq: "C:4 D:4 G:2 G:2 G:4", bk: "C D G G" }, { n: "Verse again", seq: "G:2 G:2 C:2 C:2 G:2 G:2 D:2 D:2", bk: "G C G D" }] },
    { id: "g.ode", inst: "guitar", lv: 2, bpm: 84, tag: "Classical, Beethoven", title: "Ode to Joy (single notes)",
      blurb: "Beethoven's famous tune on the top two strings. Careful, steady picking.",
      tips: ["Use fingers 1 and 3 on the second string for C and D.", "Slide nothing: lift and place each finger cleanly."],
      sec: [{ n: "Part A", seq: "1.0 1.0 1.1 1.3 1.3 1.1 1.0 2.3 2.1 2.1 2.3 1.0 1.0:1.5 2.3:0.5 2.3:2", bk: "C C C G" }, { n: "Part B", seq: "1.0 1.0 1.1 1.3 1.3 1.1 1.0 2.3 2.1 2.1 2.3 1.0 2.3:1.5 2.1:0.5 2.1:2", bk: "C C G C" }] },
    { id: "g.sun", inst: "guitar", lv: 3, bpm: 72, tag: "Traditional folk progression", title: "Rising Sun Blues",
      blurb: "A haunting minor-key chord pattern from folk tradition: Am, C, D, F. Play it with feeling.",
      tips: ["F is a big chord. Take it slowly and use the shape on screen.", "Lean on the first beat of every bar."],
      sec: [{ n: "Verse", seq: "Am:2 Am:2 C:2 C:2 D:2 D:2 F:2 F:2", bk: "Am C D F" }, { n: "Turnaround", seq: "Am:2 Am:2 C:2 C:2 E:2 E:2 E:4", bk: "Am C E E" }] },
    { id: "g.loop", inst: "guitar", lv: 3, bpm: 84, tag: "Original", title: "Pop Four Loop",
      blurb: "G, D, Em, C. Four chords that fit hundreds of pop songs. This one is original.",
      tips: ["Keep the strum even: down on every chord.", "The chorus starts on C, so look ahead."],
      sec: [{ n: "Verse", seq: "G:2 G:2 D:2 D:2 Em:2 Em:2 C:2 C:2", bk: "G D Em C" }, { n: "Chorus", seq: "C:2 C:2 G:2 G:2 D:4 D:4", bk: "C G D D" }, { n: "Verse again", seq: "G:2 G:2 D:2 D:2 Em:2 Em:2 C:2 C:2", bk: "G D Em C" }] },
    { id: "g.canon", inst: "guitar", lv: 4, bpm: 76, tag: "Classical progression", title: "Canon Colours",
      blurb: "The eight-chord pattern from Pachelbel's Canon. Smooth changes make it beautiful.",
      tips: ["B minor is a barre chord. Use the shape shown and press firmly.", "Think of the pattern in two halves of four chords."],
      sec: [{ n: "First four", seq: "D:4 A:4 Bm:4 F#m:4", bk: "D A Bm F#m" }, { n: "Last four", seq: "G:4 D:4 G:4 A:4", bk: "G D G A" }, { n: "Round again", seq: "D:4 A:4 Bm:4 F#m:4", bk: "D A Bm F#m" }] },
    { id: "g.blues", inst: "guitar", lv: 4, bpm: 80, tag: "Twelve-bar blues", title: "Blues in E",
      blurb: "The twelve-bar blues with E7, A7 and B7. The pattern every band knows.",
      tips: ["Three chords, twelve bars. Learn the form and you can jam with anyone.", "B7 is the turnaround. It tells everyone the form is about to repeat."],
      sec: [{ n: "Bars 1 to 4", seq: "E7:2 E7:2 E7:2 E7:2 E7:2 E7:2 E7:2 E7:2", bk: "E7 E7 E7 E7" }, { n: "Bars 5 to 8", seq: "A7:2 A7:2 A7:2 A7:2 E7:2 E7:2 E7:2 E7:2", bk: "A7 A7 E7 E7" }, { n: "Bars 9 to 12", seq: "B7:2 B7:2 A7:2 A7:2 E7:2 E7:2 B7:4", bk: "B7 A7 E7 B7" }] },
    { id: "g.lightly", inst: "guitar", lv: 2, bpm: 84, tag: "Traditional", title: "Lightly Row (single notes)",
      blurb: "The folk tune from the piano list, picked on the top strings.",
      tips: ["G is on the top string at fret 3.", "Pick alternately down and up once it feels easy."],
      sec: [{ n: "First half", seq: "1.3 1.0 1.0:2 1.1 2.3 2.3:2 2.1 2.3 1.0 1.1 1.3 1.3 1.3:2", bk: "C G C C" }, { n: "Second half", seq: "1.3 1.0 1.0:2 1.1 2.3 2.3:2 2.1 1.0 1.3 1.3 1.0:4", bk: "C G C C" }] },
    { id: "g.minor", inst: "guitar", lv: 3, bpm: 78, tag: "Original", title: "Minor Morning",
      blurb: "Am, G, C and Em with a gentle strum. A moody little piece with a bright ending.",
      tips: ["Look ahead to the next chord while the current one rings.", "Let the Dm in the chorus feel like a deep breath."],
      sec: [{ n: "Verse", seq: "Am:2 Am:2 G:2 G:2 C:2 C:2 Em:2 Em:2", bk: "Am G C Em" }, { n: "Chorus", seq: "Dm:2 Dm:2 Am:2 Am:2 G:2 G:2 Em:2 Em:2", bk: "Dm Am G Em" }] },
    { id: "g.frere", inst: "guitar", lv: 3, bpm: 88, tag: "Traditional round", title: "Frere Jacques (single notes)",
      blurb: "Short phrases, each played twice, picked across three strings.",
      tips: ["The low note at the end is the open third string.", "Each phrase repeats, so learn one and copy it."],
      sec: [{ n: "Phrases 1 and 2", seq: "2.1 2.3 1.0 2.1 2.1 2.3 1.0 2.1 1.0 1.1 1.3:2 1.0 1.1 1.3:2", bk: "C C C C" }, { n: "Phrases 3 and 4", seq: "1.3:0.5 1.5:0.5 1.3:0.5 1.1:0.5 1.0 2.1 1.3:0.5 1.5:0.5 1.3:0.5 1.1:0.5 1.0 2.1 2.1 3.0 2.1:2 2.1 3.0 2.1:2", bk: "C C G C" }] },
    { id: "g.power", inst: "guitar", lv: 4, bpm: 96, tag: "Original", title: "Power Rock",
      blurb: "Power chords and a chugging rhythm. Short, loud and fun to play.",
      tips: ["Mute the strings you are not playing with the side of your hand.", "Chug on the short chords, then let the long one ring."],
      sec: [{ n: "Riff", seq: "E5:1 E5:1 E5:2 A5:1 A5:1 A5:2 D5:1 D5:1 D5:2 E5:4", bk: "E A D E" }, { n: "Turn", seq: "A5:2 A5:2 E5:2 E5:2 D5:2 D5:2 E5:4", bk: "A E D E" }] },
    { id: "g.barre", inst: "guitar", lv: 4, bpm: 70, tag: "Original", title: "Barre Ballad",
      blurb: "Gm, Cm, Bb and F. Barre chords in a slow, heartfelt pattern.",
      tips: ["Press with the side of your index finger, near the fret.", "Take breaks between runs: barre chords are tiring."],
      sec: [{ n: "Verse", seq: "Gm:2 Gm:2 Cm:2 Cm:2 Bb:2 Bb:2 F:2 F:2", bk: "Gm Cm Bb F" }, { n: "Chorus", seq: "Cm:2 Cm:2 Gm:2 Gm:2 F:2 F:2 Gm:4", bk: "Cm Gm F Gm" }] }
    ,{ id: "p.canon", inst: "piano", lv: 5, bpm: 66, tag: "Classical, Pachelbel", title: "Canon in D (melody)",
      blurb: "The famous descending tune over its famous bass. Key of D, so watch the F sharp and C sharp.",
      tips: ["Two sharps: F sharp and C sharp. Set your hand before you start.", "Each bar holds two bass notes and two tune notes. Keep it slow and even."],
      sec: [{ n: "The tune", seq: "D3+F#4:2 A3+E4:2 B3+D4:2 F#3+C#4:2 G3+B3:2 D3+A3:2 G3+B3:2 A3+C#4:2", bk: "D Bm G A" }, { n: "Moving on", seq: "D3+F#4 A4 D5 A4 A3+E4 A4 C#5 A4 B3+D4 F#4 B4 F#4 F#3+C#4 E4 A4 E4", bk: "D A Bm F#m" }, { n: "Round again", seq: "D3+F#4:2 A3+E4:2 B3+D4:2 F#3+C#4:2 G3+B3:2 D3+A3:2 G3+B3:2 A3+C#4:2", bk: "D Bm G A" }] },
    { id: "p.garden", inst: "piano", lv: 5, bpm: 88, tag: "Original", title: "Garden in G",
      blurb: "A rolling piece in G major with both hands working. One sharp to remember.",
      tips: ["F sharp is the black key just right of F.", "Keep the pattern even: bass note, then three notes of the chord."],
      sec: [{ n: "Morning", seq: "G3+G4 B4 D5 B4 G3+G4 B4 D5 B4 C4+E4 G4 C5 G4 C4+E4 G4 C5 G4", bk: "G G C C" }, { n: "Afternoon", seq: "D4+F#4 A4 D5 A4 D4+F#4 A4 D5 A4 G3+B3 D4 G4 D4 G3+B3 D4 G4:2", bk: "D D G G" }, { n: "Evening", seq: "E4+G4 B4 E5 B4 C4+E4 G4 C5 G4 D4+F#4 A4 D5 A4 G3+B3+D4+G4:4", bk: "Em C D G" }] },
    { id: "p.gospel", inst: "piano", lv: 6, bpm: 72, tag: "Original", title: "Sunday Feeling",
      blurb: "Rich four-note chords with a gospel push. Press them together and let them ring.",
      tips: ["The long chord, then the short one, gives the push. Count one-two-three-and.", "Four notes at once: curve your fingers and press them as one."],
      sec: [{ n: "Gather", seq: "C4+E4+G4+A4:3 C4+E4+G4+A4:1 F4+A4+C5+E5:3 F4+A4+C5+E5:1 C4+E4+G4+A4:3 C4+E4+G4+A4:1 G3+B3+D4+F4:4", bk: "C F C G" }, { n: "Rise", seq: "A3+C4+E4+G4:3 A3+C4+E4+G4:1 D4+F4+A4+C5:3 D4+F4+A4+C5:1 G3+B3+D4+F4:3 G3+B3+D4+F4:1 C4+E4+G4+B4:4", bk: "Am Dm G C" }, { n: "Amen", seq: "F4+A4+C5+E5:3 F4+A4+C5+E5:1 C4+E4+G4+A4:3 C4+E4+G4+A4:1 G3+B3+D4+F4:3 G3+B3+D4+F4:1 C4+E4+G4+A4:4", bk: "F C G C" }] },
    { id: "p.shuffle", inst: "piano", lv: 6, bpm: 84, tag: "Original", title: "Blue Shuffle",
      blurb: "A twelve-bar blues with a swinging long-short feel. Lean into the long notes.",
      tips: ["Long note, short note, long note, short note: like skipping.", "B flat and E flat are the black keys that give it the blues sound."],
      sec: [{ n: "Bars 1 to 4", seq: "C4:1.5 E4:0.5 G4:1.5 A4:0.5 Bb4:1.5 A4:0.5 G4:1.5 E4:0.5 C4:1.5 E4:0.5 G4:1.5 A4:0.5 Bb4:1.5 A4:0.5 G4:1.5 E4:0.5", bk: "C7 C7 C7 C7" }, { n: "Bars 5 to 8", seq: "F4:1.5 A4:0.5 C5:1.5 D5:0.5 Eb5:1.5 D5:0.5 C5:1.5 A4:0.5 C4:1.5 E4:0.5 G4:1.5 A4:0.5 Bb4:1.5 A4:0.5 G4:1.5 E4:0.5", bk: "F7 F7 C7 C7" }, { n: "Bars 9 to 12", seq: "G4:1.5 B4:0.5 D5:1.5 E5:0.5 F5:1.5 E5:0.5 D5:1.5 B4:0.5 C4:1.5 E4:0.5 G4:1.5 E4:0.5 C4:4", bk: "G7 G7 C7 C7" }] },
    { id: "p.sprint", inst: "piano", lv: 7, bpm: 104, tag: "Original", title: "Pentatonic Sprint",
      blurb: "Fast runs on the A minor pentatonic scale, with a bluesy twist. Built for speed and control.",
      tips: ["Fingers, not wrist: keep your hand quiet and let each finger do the work.", "E flat is the blue note. It slides between D and E."],
      sec: [{ n: "The run", seq: "A3:0.5 C4:0.5 D4:0.5 E4:0.5 G4:0.5 E4:0.5 D4:0.5 C4:0.5 A3:0.5 C4:0.5 D4:0.5 E4:0.5 G4:0.5 A4:0.5 G4:0.5 E4:0.5 D4:0.5 E4:0.5 G4:0.5 A4:0.5 C5:0.5 A4:0.5 G4:0.5 E4:0.5 A4:4", bk: "Am Am Dm E" }, { n: "Blue note", seq: "A3:0.5 C4:0.5 D4:0.5 Eb4:0.5 E4:0.5 G4:0.5 A4:1 A4:0.5 G4:0.5 E4:0.5 Eb4:0.5 D4:0.5 C4:0.5 A3:1 A3:4", bk: "Am Am Am" }] },
    { id: "p.jazz", inst: "piano", lv: 7, bpm: 84, tag: "Original", title: "Autumn Rooms",
      blurb: "A jazz-style ii V I with seventh chords. The chords move smoothly in a small space.",
      tips: ["Each chord has four notes. Notice how few notes actually move.", "The gap after the short chord is a rest: keep counting."],
      sec: [{ n: "Walk in", seq: "D3+F4+A4+C5:2 D3+F4+A4+C5:1 r:1 G3+F4+B4+D5:2 G3+F4+B4+D5:1 r:1 C4+E4+G4+B4:3 C4+E4+G4+B4:1 A3+G4+C5+E5:4", bk: "Dm G C Am" }, { n: "Settle", seq: "D3+F4+A4+C5:4 G3+F4+B4+D5:4 C4+E4+G4+B4:4 C4+E4+G4+B4:4", bk: "Dm G C C" }] },
    { id: "p.suite", inst: "piano", lv: 8, bpm: 92, tag: "Original", title: "Evening Suite",
      blurb: "A full-length piece in five parts: intro, theme, bridge, return and finale. Your assessment piece.",
      tips: ["Plan the five parts: they repeat the theme, so learn it once.", "In the finale hold every chord for its full length."],
      sec: [{ n: "Intro", seq: "C4+E4 G4 C5 G4 A3+E4 A4 C5 A4 F3+F4 A4 C5 A4 G3+D4 G4 B4 G4", bk: "C Am F G" }, { n: "Theme", seq: "C4+E5 D5 C5 D5 G3+B4 C5 D5 B4 A3+C5 E5 D5 C5 F3+A4 C5 A4 F4", bk: "C G Am F" }, { n: "Bridge", seq: "D3+F4+A4+C5:4 G3+F4+B4+D5:4 C4+E4+G4+B4:4 A3+G4+C5+E5:4", bk: "Dm G C Am" }, { n: "Return", seq: "C4+E5 D5 C5 D5 G3+B4 C5 D5 B4 A3+C5 E5 D5 C5 F3+A4 C5 A4 F4", bk: "C G Am F" }, { n: "Finale", seq: "C4+E4+G4+C5:4 F3+A3+C4+F4:4 G3+B3+D4+G4:4 C4+E4+G4+C5:8", bk: "C F G C C" }] },
    { id: "p.prelude", inst: "piano", lv: 8, bpm: 88, tag: "Original", title: "Rolling Prelude",
      blurb: "A flowing study of broken chords in the style of the great preludes. Steady eighth notes all the way.",
      tips: ["Eight notes to a bar, the same shape on each chord.", "Let your hand glide. Do not jump."],
      sec: [{ n: "First turn", seq: "C4:0.5 E4:0.5 G4:0.5 C5:0.5 E5:0.5 C5:0.5 G4:0.5 E4:0.5 A3:0.5 C4:0.5 E4:0.5 A4:0.5 C5:0.5 A4:0.5 E4:0.5 C4:0.5 F3:0.5 A3:0.5 C4:0.5 F4:0.5 A4:0.5 F4:0.5 C4:0.5 A3:0.5 G3:0.5 B3:0.5 D4:0.5 G4:0.5 B4:0.5 G4:0.5 D4:0.5 B3:0.5", bk: "C Am F G" }, { n: "Second turn", seq: "D4:0.5 F4:0.5 A4:0.5 D5:0.5 A4:0.5 F4:0.5 A4:0.5 F4:0.5 G3:0.5 B3:0.5 D4:0.5 G4:0.5 B4:0.5 G4:0.5 D4:0.5 B3:0.5 C4:0.5 E4:0.5 G4:0.5 C5:0.5 E5:0.5 C5:0.5 G4:0.5 E4:0.5 C4:0.5 E4:0.5 G4:0.5 C5:0.5 G4:0.5 E4:0.5 G4:0.5 E4:0.5", bk: "Dm G C C" }, { n: "Third turn", seq: "A3:0.5 C4:0.5 E4:0.5 A4:0.5 C5:0.5 A4:0.5 E4:0.5 C4:0.5 E4:0.5 G4:0.5 B4:0.5 E5:0.5 B4:0.5 G4:0.5 B4:0.5 G4:0.5 F3:0.5 A3:0.5 C4:0.5 F4:0.5 A4:0.5 F4:0.5 C4:0.5 A3:0.5 G3:0.5 B3:0.5 D4:0.5 G4:0.5 B4:0.5 G4:0.5 D4:0.5 B3:0.5", bk: "Am Em F G" }, { n: "Close", seq: "C4:0.5 E4:0.5 G4:0.5 C5:0.5 E5:0.5 C5:0.5 G4:0.5 E4:0.5 C4+E4+G4+C5:4", bk: "C C" }] },

    { id: "g.canonmel", inst: "guitar", lv: 5, bpm: 66, tag: "Classical, Pachelbel", title: "Canon in D (single notes)",
      blurb: "The famous descending tune on the top strings. Key of D, so F sharp and C sharp appear.",
      tips: ["F sharp is the top string at fret 2. C sharp is the second string at fret 2.", "Keep the long notes ringing until the next one."],
      sec: [{ n: "The tune", seq: "1.2:2 1.0:2 2.3:2 2.2:2 2.0:2 3.2:2 2.0:2 2.2:2", bk: "D Bm G A" }, { n: "Moving on", seq: "1.2 1.0 2.3 2.2 2.0 3.2 2.0 2.2 1.2 1.0:0.5 1.2:0.5 1.0 2.3 2.2 2.0:0.5 2.2:0.5 2.0 2.2", bk: "D Bm G A" }] },
    { id: "g.openroad", inst: "guitar", lv: 5, bpm: 92, tag: "Original", title: "Open Road in G",
      blurb: "A chord piece with a bouncy pattern and a surprise Bm. Strum, pause, strum.",
      tips: ["Strum on beats one, two and four. Let beat three ring.", "Bm is a barre chord. Press firmly and look for the shape on screen."],
      sec: [{ n: "Set off", seq: "G:1 G:2 G:1 Em:1 Em:2 Em:1 C:1 C:2 C:1 D:1 D:2 D:1", bk: "G Em C D" }, { n: "The turn", seq: "Am:1 Am:2 Am:1 Bm:1 Bm:2 Bm:1 C:1 C:2 C:1 D:1 D:2 D:1", bk: "Am Bm C D" }, { n: "Home", seq: "G:1 G:2 G:1 D:1 D:2 D:1 Em:1 Em:2 Em:1 C:4", bk: "G D Em C" }] },
    { id: "g.shuffle", inst: "guitar", lv: 6, bpm: 92, tag: "Original", title: "Shuffle Night",
      blurb: "A twelve-bar blues with a gap in every bar. The rests are the groove.",
      tips: ["Strum, rest, strum, strum: count one, two, three, four and keep your arm moving.", "Learn where the chord changes: bar 5, bar 7, bar 9."],
      sec: [{ n: "Bars 1 to 4", seq: "E7:1 r:1 E7:1 E7:1 E7:1 r:1 E7:1 E7:1 E7:1 r:1 E7:1 E7:1 E7:1 r:1 E7:1 E7:1", bk: "E7 E7 E7 E7" }, { n: "Bars 5 to 8", seq: "A7:1 r:1 A7:1 A7:1 A7:1 r:1 A7:1 A7:1 E7:1 r:1 E7:1 E7:1 E7:1 r:1 E7:1 E7:1", bk: "A7 A7 E7 E7" }, { n: "Bars 9 to 12", seq: "B7:1 r:1 B7:1 B7:1 A7:1 r:1 A7:1 A7:1 E7:1 r:1 E7:1 E7:1 B7:1 r:1 B7:1 B7:1", bk: "B7 A7 E7 B7" }] },
    { id: "g.island", inst: "guitar", lv: 6, bpm: 80, tag: "Original", title: "Island Offbeat",
      blurb: "Reggae chops: play only on beats two and four, and let the band hold the beat.",
      tips: ["Count one, TWO, three, FOUR and strike only on the capitals.", "Keep chops short: lift your fingers right after the strum."],
      sec: [{ n: "Verse", seq: "r:1 Am:1 r:1 Am:1 r:1 Am:1 r:1 Am:1 r:1 Dm:1 r:1 Dm:1 r:1 Dm:1 r:1 Dm:1", bk: "Am Am Dm Dm" }, { n: "Chorus", seq: "r:1 G:1 r:1 G:1 r:1 C:1 r:1 C:1 r:1 Am:1 r:1 Am:1 r:1 Am:1 r:1 Am:1", bk: "G C Am Am" }] },
    { id: "g.boxsolo", inst: "guitar", lv: 7, bpm: 92, tag: "Original", title: "Box Solo",
      blurb: "A solo built on the A minor pentatonic box: a question, an answer and a fast run.",
      tips: ["Stay in the box: frets 5 to 8.", "The fast run uses alternate picking: down, up, down, up."],
      sec: [{ n: "Question", seq: "1.5 1.8 1.5 2.8 2.5 3.7 3.5:2 1.5 1.8 1.5 2.8 2.5 3.7 3.5:2", bk: "Am Am G G" }, { n: "Answer", seq: "3.7 3.5 3.7 2.8 2.5 2.8 2.5:2 1.8 1.5 2.8 2.5 3.7 3.5 5.5:2", bk: "Am Am G G" }, { n: "Fast run", seq: "1.5:0.5 1.8:0.5 1.5:0.5 2.8:0.5 2.5:0.5 2.8:0.5 2.5:0.5 3.7:0.5 3.5:0.5 3.7:0.5 3.5:0.5 4.7:0.5 4.5:0.5 4.7:0.5 4.5:0.5 5.7:0.5 5.5:4", bk: "Am Am Am" }] },
    { id: "g.autumn", inst: "guitar", lv: 7, bpm: 78, tag: "Original", title: "Autumn Chords",
      blurb: "Seventh chords that glide from one to the next. Warm and a little jazzy.",
      tips: ["Many of these chords share fingers. Look for the finger that stays.", "Play every chord cleanly before you worry about speed."],
      sec: [{ n: "Falling leaves", seq: "Am7:2 Am7:2 D7:2 D7:2 Gmaj7:2 Gmaj7:2 Cmaj7:4", bk: "Am7 D7 Gmaj7 Cmaj7" }, { n: "Fireside", seq: "Dm7:2 Dm7:2 G7:2 G7:2 Cmaj7:2 Cmaj7:2 Am7:4", bk: "Dm7 G7 Cmaj7 Am7" }] },
    { id: "g.finale", inst: "guitar", lv: 8, bpm: 88, tag: "Original", title: "Full Band Finale",
      blurb: "Five parts, twenty bars, chords with different patterns. Your guitar assessment piece.",
      tips: ["Plan the five parts: verse and chorus are the heart.", "Keep the beat steady through the bridge: it is the hardest part."],
      sec: [{ n: "Verse", seq: "G:1 G:2 G:1 D:1 D:2 D:1 Em:1 Em:2 Em:1 C:1 C:2 C:1", bk: "G D Em C" }, { n: "Chorus", seq: "C:4 G:4 D:4 Em:2 Em:2", bk: "C G D Em" }, { n: "Bridge", seq: "Am7:2 Am7:2 D7:2 D7:2 Bm:4 Bm:4", bk: "Am7 D7 Bm Bm" }, { n: "Last chorus", seq: "C:4 G:4 D:4 Em:2 Em:2", bk: "C G D Em" }, { n: "Outro", seq: "G:4 Gmaj7:4 C:4 G:4", bk: "G Gmaj7 C G" }] },
    { id: "g.stadium", inst: "guitar", lv: 8, bpm: 100, tag: "Original", title: "Stadium",
      blurb: "Power chords, chugs and gaps at speed. A rock piece to prove your control.",
      tips: ["Chug on the short ones and let the last chord ring.", "Mute the strings you are not playing."],
      sec: [{ n: "Riff", seq: "E5:1 E5:1 E5:1 r:1 A5:1 A5:1 A5:1 r:1 D5:1 D5:1 D5:1 r:1 E5:4", bk: "E A D E" }, { n: "Chorus", seq: "G5:2 G5:2 A5:2 A5:2 D5:2 D5:2 E5:4", bk: "G A D E" }, { n: "Riff again", seq: "A5:1 A5:1 A5:1 r:1 E5:1 E5:1 E5:1 r:1 G5:1 G5:1 G5:1 r:1 D5:2 D5:2", bk: "A E G D" }, { n: "Bridge", seq: "C5:4 C5:4 D5:4 D5:4", bk: "C C D D" }, { n: "Last riff", seq: "E5:1 E5:1 E5:1 r:1 A5:1 A5:1 A5:1 r:1 D5:1 D5:1 D5:1 r:1 E5:4", bk: "E A D E" }] }
    ,{ id: "p.waltz", inst: "piano", lv: 9, bpm: 112, bpb: 3, tag: "Original, 3/4", title: "Moonlit Waltz",
      blurb: "A waltz in A minor with a bass note and chords in the left hand and a singing tune above. Three beats to the bar.",
      tips: ["Count one-two-three. The bass lands on one, the chords on two and three.", "Four notes at once on some beats: curve your fingers and press together.", "Shape the phrase: lean into the first beat of each bar."],
      sec: [{ n: "Theme", seq: "A3+E5:1 E4+A4+C5:1 E4+A4+B4:1 D4+D5:1 F4+A4+C5:1 F4+A4+D5:1 E3+B4:1 G#4+B4+D5:1 G#4+B4+E5:1 A3+C5:1 E4+A4:2", bk: "Am Dm E Am" }, { n: "Bridge", seq: "C4+E5:1 E4+G4+C5:1 E4+G4+C5:1 G3+D5:1 D4+G4+B4:1 D4+G4+B4:1 A3+C5:1 E4+A4+C5:1 E4+A4+B4:1 E3+B4:1 G#4+B4+D5:1 G#4+B4+E5:1", bk: "C G Am E" }, { n: "Return", seq: "D4+D5:1 F4+A4+C5:1 F4+A4+D5:1 E3+B4:1 G#4+B4+D5:1 G#4+B4+E5:1 A3+C5:1 E4+A4+C5:1 E4+A4+E5:1 A3+A4+C5+E5:3", bk: "Dm E Am Am" }] },
    { id: "p.groove", inst: "piano", lv: 9, bpm: 96, tag: "Original, funk", title: "Sixteenth Street",
      blurb: "A funk-style groove in sixteenth notes, then a break of short stabs. Fast, exact and relentless.",
      tips: ["Sixteen notes to a bar: count one-e-and-a, two-e-and-a.", "Keep your wrist loose and let your fingers do the work.", "In the break, the rests are as important as the chords."],
      sec: [{ n: "Groove", seq: "A3+A4:0.25 C5:0.25 E5:0.25 C5:0.25 A4:0.25 C5:0.25 E5:0.25 D5:0.25 A3+C5:0.25 E5:0.25 G5:0.25 E5:0.25 D5:0.25 C5:0.25 A4:0.25 G4:0.25 A3+A4:0.25 C5:0.25 E5:0.25 C5:0.25 A4:0.25 C5:0.25 E5:0.25 D5:0.25 A3+C5:0.25 E5:0.25 G5:0.25 E5:0.25 E5:0.25 D5:0.25 C5:0.25 A4:0.25 D4+D5:0.25 F5:0.25 G5:0.25 F5:0.25 D5:0.25 F5:0.25 G5:0.25 G5:0.25 D4+F5:0.25 G5:0.25 G5:0.25 F5:0.25 D5:0.25 F5:0.25 A4:0.25 D5:0.25 A3+A4:0.25 C5:0.25 E5:0.25 C5:0.25 A4:0.25 C5:0.25 E5:0.25 C5:0.25 A3+A4+C5+E5:2", bk: "Am Am Dm Am" }, { n: "Break", seq: "A3+F4+A4+C5:0.75 r:0.25 A3+F4+A4+C5:0.75 r:0.25 A3+F4+A4+C5:0.5 r:0.5 F4+A4+C5:1 G3+G4+B4+D5:0.75 r:0.25 G3+G4+B4+D5:0.75 r:0.25 G3+G4+B4+D5:0.5 r:0.5 G4+B4+D5:1 A3+A4+C5+E5:0.75 r:0.25 A3+A4+C5+E5:0.75 r:0.25 A3+A4+C5+E5:0.5 r:0.5 A4+C5+E5:1 A3+A4+C5+E5:0.75 r:0.25 A3+A4+C5+E5:0.75 r:0.25 A3+A4+C5+E5:2", bk: "F G Am Am" }] },
    { id: "p.barca", inst: "piano", lv: 10, bpm: 144, bpb: 6, tag: "Original, 6/8", title: "Barcarolle by Lamplight",
      blurb: "A rocking 6/8 piece with a rolling left hand and a long melody on top. The kind of piece that shows control.",
      tips: ["Six pulses to the bar: feel it as two groups of three.", "The melody sits on pulses one and four. Everything else is the gentle roll.", "Keep the roll even and quiet so the tune sings."],
      sec: [{ n: "Theme", seq: "C4+E5:1 E4:1 G4:1 C4+D5:1 E4:1 G4:1 G3+D5:1 B3:1 D4:1 G3+B4:1 B3:1 D4:1 A3+C5:1 C4:1 E4:1 A3+B4:1 C4:1 E4:1 F3+A4:1 A3:1 C4:1 F3+G4:1 A3:1 C4:1", bk: "C G Am F" }, { n: "Rising", seq: "F3+C5:1 A3:1 C4:1 F3+A4:1 A3:1 C4:1 C4+E5:1 E4:1 G4:1 C4+D5:1 E4:1 G4:1 G3+B4:1 B3:1 D4:1 G3+D5:1 B3:1 D4:1 C4+E4+G4+C5:6", bk: "F C G C" }, { n: "Return", seq: "E3+B4:1 G3:1 B3:1 E3+G4:1 G3:1 B3:1 A3+E5:1 C4:1 E4:1 A3+C5:1 C4:1 E4:1 F3+C5:1 A3:1 C4:1 F3+A4:1 A3:1 C4:1 G3+D4+G4+B4:6", bk: "Em Am F G" }] },

    { id: "g.waltz", inst: "guitar", lv: 9, bpm: 120, bpb: 3, tag: "Original, 3/4", title: "Moonlit Waltz (fingerstyle)",
      blurb: "A fingerstyle waltz: a bass note then two higher notes, bar after bar. Three beats to the bar.",
      tips: ["Thumb on the bass strings, fingers on the high strings.", "Count one-two-three with the bass on one.", "Keep the chord shape held down for the whole bar."],
      sec: [{ n: "Theme", seq: "5.0:1 3.2:0.5 2.1:0.5 1.0:1 4.0:1 3.2:0.5 2.3:0.5 1.1:1 6.0:1 3.1:0.5 2.0:0.5 1.0:1 5.0:1 3.2:0.5 2.1:0.5 1.0:1", bk: "Am Dm E Am" }, { n: "Bridge", seq: "5.3:1 3.0:0.5 2.1:0.5 1.0:1 6.3:1 3.0:0.5 2.0:0.5 1.3:1 5.0:1 3.2:0.5 2.1:0.5 1.0:1 6.0:1 3.1:0.5 2.0:0.5 1.0:1", bk: "C G Am E" }, { n: "Return", seq: "4.0:1 3.2:0.5 2.3:0.5 1.1:1 6.0:1 3.1:0.5 2.0:0.5 1.0:1 5.0:1 3.2:0.5 2.1:0.5 1.0:1 5.0:3", bk: "Dm E Am Am" }] },
    { id: "g.funk", inst: "guitar", lv: 9, bpm: 96, tag: "Original, funk", title: "Sixteenth Funk",
      blurb: "Short, tight chord chops with gaps, sixteenth-note funk. Stay relaxed and keep the arm moving.",
      tips: ["Think of the strumming arm as a constant swing. You only hit on the marked beats.", "Cut each chop short with your fretting hand.", "Learn one bar and repeat it."],
      sec: [{ n: "Verse", seq: "Em7:0.5 Em7:0.25 r:0.25 Em7:0.5 r:0.5 Em7:0.25 Em7:0.25 r:0.5 Em7:1 Em7:0.5 Em7:0.25 r:0.25 Em7:0.5 r:0.5 Em7:0.25 Em7:0.25 r:0.5 Em7:1 Am7:0.5 Am7:0.25 r:0.25 Am7:0.5 r:0.5 Am7:0.25 Am7:0.25 r:0.5 Am7:1 Em7:0.5 Em7:0.25 r:0.25 Em7:0.5 r:0.5 Em7:0.25 Em7:0.25 r:0.5 Em7:1", bk: "Em7 Em7 Am7 Em7" }, { n: "Turn", seq: "Am7:0.5 Am7:0.25 r:0.25 Am7:0.5 r:0.5 Am7:0.25 Am7:0.25 r:0.5 Am7:1 D7:0.5 D7:0.25 r:0.25 D7:0.5 r:0.5 D7:0.25 D7:0.25 r:0.5 D7:1 Em7:0.5 Em7:0.25 r:0.25 Em7:0.5 r:0.5 Em7:0.25 Em7:0.25 r:0.5 Em7:1 Em7:0.5 r:0.5 Em7:0.5 r:0.5 Em7:2", bk: "Am7 D7 Em7 Em7" }] },
    { id: "g.barca", inst: "guitar", lv: 10, bpm: 138, bpb: 6, tag: "Original, 6/8", title: "Barcarolle (fingerstyle)",
      blurb: "A rolling 6/8 fingerstyle piece across four chords. Six steady pulses to the bar.",
      tips: ["Feel two groups of three in every bar.", "Hold each chord shape and let the notes ring into each other.", "Keep the thumb steady: it sets the pulse."],
      sec: [{ n: "Theme", seq: "5.3:1 3.0:1 2.1:1 1.0:1 2.1:1 3.0:1 6.3:1 4.0:1 3.0:1 2.0:1 3.0:1 4.0:1 5.0:1 3.2:1 2.1:1 1.0:1 2.1:1 3.2:1 6.1:1 3.2:1 2.1:1 1.1:1 2.1:1 3.2:1", bk: "C G Am F" }, { n: "Rising", seq: "6.1:1 3.2:1 2.1:1 1.1:1 2.1:1 3.2:1 5.3:1 3.0:1 2.1:1 1.0:1 2.1:1 3.0:1 6.3:1 4.0:1 3.0:1 2.0:1 3.0:1 4.0:1 5.3:6", bk: "F C G C" }, { n: "Return", seq: "6.0:1 4.2:1 3.0:1 2.0:1 3.0:1 4.2:1 5.0:1 3.2:1 2.1:1 1.0:1 2.1:1 3.2:1 6.1:1 3.2:1 2.1:1 1.1:1 2.1:1 3.2:1 6.3:6", bk: "Em Am F G" }] }
    ,{ id: "pc.pop", inst: "piano", lv: 9, bpm: 78, tag: "Chart", title: "Chart: Pop Ballad",
      blurb: "A lead sheet for a pop ballad. Accompany it from the chords alone, with the backing band.",
      tips: ["Know your triads in root position before you start.", "Look one chord ahead: the chart tells you what is coming."],
      chart: { pat: "whole", form: [{ n: "Verse", bars: ["C", "G", "Am", "F", "C", "G", "F", "G"] }, { n: "Chorus", bars: ["F", "C", "G", "Am", "F", "C", "G", "C"] }] } },
    { id: "pc.soul", inst: "piano", lv: 9, bpm: 84, tag: "Chart", title: "Chart: Soul Sevenths",
      blurb: "Seventh chords with a 3-3-2 push. Keep the rhythm and find every chord from the name.",
      tips: ["Seventh chords have four notes: stack thirds from the root.", "The 3-3-2 rhythm is: one-two-three, one-two-three, one-two."],
      chart: { pat: "332", form: [{ n: "Verse", bars: ["Cmaj7", "Am7", "Dm7", "G7", "Em7", "A7", "Dm7", "G7"] }, { n: "Chorus", bars: ["Fmaj7", "Em7", "Dm7", "G7", "Cmaj7", "A7", "Dm7|G7", "Cmaj7"] }] } },
    { id: "pc.blues", inst: "piano", lv: 10, bpm: 92, tag: "Chart", title: "Chart: Blues in A",
      blurb: "A twelve-bar blues chart with stabs. Know the form and the sevenths.",
      tips: ["A7, D7 and E7: A is I, D is IV and E is V.", "Stabs: hit on one, hit on three, hit on the and of three, hit on four."],
      chart: { pat: "stab", form: [{ n: "Bars 1 to 4", bars: ["A7", "A7", "A7", "A7"] }, { n: "Bars 5 to 8", bars: ["D7", "D7", "A7", "A7"] }, { n: "Bars 9 to 12", bars: ["E7", "D7", "A7", "E7"] }] } },
    { id: "pc.key", inst: "piano", lv: 10, bpm: 88, tag: "Chart", title: "Chart: Key Change",
      blurb: "A verse in C, a chorus that lifts to D, and a bar that changes chords half way. Read ahead.",
      tips: ["The key change happens at the chorus. Every chord moves up a step.", "Where two chords share a bar, give each two beats."],
      chart: { pat: "332", form: [{ n: "Verse in C", bars: ["C", "Am", "F", "G", "C", "Am", "F|G", "C"] }, { n: "Chorus in D", bars: ["D", "Bm", "G", "A", "D", "Bm", "G|A", "D"] }] } },
    { id: "gc.pop", inst: "guitar", lv: 9, bpm: 78, tag: "Chart", title: "Chart: Pop Ballad",
      blurb: "A lead sheet for a pop ballad. Accompany it from the chords alone, with the backing band.",
      tips: ["Strum once on each chord and change on time.", "Look one chord ahead: the chart tells you what is coming."],
      chart: { pat: "whole", form: [{ n: "Verse", bars: ["C", "G", "Am", "F", "C", "G", "F", "G"] }, { n: "Chorus", bars: ["F", "C", "G", "Am", "F", "C", "G", "C"] }] } },
    { id: "gc.soul", inst: "guitar", lv: 9, bpm: 84, tag: "Chart", title: "Chart: Soul Sevenths",
      blurb: "Seventh chords with a 3-3-2 push. Keep the rhythm and find every shape from the name.",
      tips: ["Many seventh shapes are small changes to the chord you know.", "The 3-3-2 rhythm is: one-two-three, one-two-three, one-two."],
      chart: { pat: "332", form: [{ n: "Verse", bars: ["Cmaj7", "Am7", "Dm7", "G7", "Em7", "A7", "Dm7", "G7"] }, { n: "Chorus", bars: ["Fmaj7", "Em7", "Dm7", "G7", "Cmaj7", "A7", "Dm7|G7", "Cmaj7"] }] } },
    { id: "gc.blues", inst: "guitar", lv: 10, bpm: 92, tag: "Chart", title: "Chart: Blues in A",
      blurb: "A twelve-bar blues chart with stabs. Know the form and the sevenths.",
      tips: ["A7, D7 and E7: A is I, D is IV and E is V.", "Stabs: hit on one, hit on three, hit on the and of three, hit on four."],
      chart: { pat: "stab", form: [{ n: "Bars 1 to 4", bars: ["A7", "A7", "A7", "A7"] }, { n: "Bars 5 to 8", bars: ["D7", "D7", "A7", "A7"] }, { n: "Bars 9 to 12", bars: ["E7", "D7", "A7", "E7"] }] } },
    { id: "gc.key", inst: "guitar", lv: 10, bpm: 88, tag: "Chart", title: "Chart: Key Change",
      blurb: "A verse in C, a chorus that lifts to D, and a bar that changes chords half way. Read ahead.",
      tips: ["The key change happens at the chorus. Every chord moves up a step.", "Where two chords share a bar, give each two beats."],
      chart: { pat: "332", form: [{ n: "Verse in C", bars: ["C", "Am", "F", "G", "C", "Am", "F|G", "C"] }, { n: "Chorus in D", bars: ["D", "Bm", "G", "A", "D", "Bm", "G|A", "D"] }] } }
    ,{ id: "pc.folk", inst: "piano", lv: 9, bpm: 100, tag: "Chart", title: "Chart: Folk Rock in G",
      blurb: "A driving folk-rock chart. Four chords, a chorus that starts on the IV, and no room to hesitate.",
      tips: ["G, D, Em and C are the four chords of this song. Learn the order, then the feel.","The chorus starts on C. Look ahead one bar so the change is on time."],
      chart: { pat: "332", form: [{ n: "Verse", bars: ["G","D","Em","C","G","D","C","G"] },{ n: "Chorus", bars: ["C","G","D","Em","C","G","D","D"] }] } }
    ,{ id: "pc.gospel", inst: "piano", lv: 10, bpm: 86, tag: "Chart", title: "Chart: Gospel Turnaround",
      blurb: "A gospel-style chart with the sad minor IV chord and a turnaround. The Fm is the colour of the whole piece.",
      tips: ["F to Fm is one note moving. Hear how it darkens the sound.","The turnaround at the end of each part (A7, Dm7, G7) pulls you back to the start."],
      chart: { pat: "332", form: [{ n: "Verse", bars: ["C","C7","F","Fm","C","G7","C","G7"] },{ n: "Chorus", bars: ["F","C","Dm7","G7","C","A7","Dm7","G7"] }] } }
    ,{ id: "pc.minor", inst: "piano", lv: 10, bpm: 92, tag: "Chart", title: "Chart: Minor Turn",
      blurb: "A minor-key chart that uses sevenths and a major chord borrowed from outside the key. Read every symbol.",
      tips: ["Am, Am7, Dm7, G7 then Cmaj7 and Fmaj7: the chords walk down a ladder.","Bb is a colour chord. Expect it and place it on the beat."],
      chart: { pat: "332", form: [{ n: "Verse", bars: ["Am","Am7","Dm7","G7","Cmaj7","Fmaj7","E7","Am"] },{ n: "Chorus", bars: ["Dm7","G7","Cmaj7","Fmaj7","Bb","E7","Am","E7"] }] } }
    ,{ id: "pc.lift", inst: "piano", lv: 10, bpm: 90, tag: "Chart", title: "Chart: Step Up",
      blurb: "A verse in G whose chorus lifts to A. Every chord moves up a step, and two bars share chords.",
      tips: ["The key change is a plain move up a step. G becomes A, Em becomes F#m, C becomes D, D becomes E.","In the shared bars, give each chord two beats."],
      chart: { pat: "332", form: [{ n: "Verse in G", bars: ["G","Em","C","D","G","Em","C|D","G"] },{ n: "Chorus in A", bars: ["A","F#m","D","E","A","F#m","D|E","A"] }] } }
    ,{ id: "gc.folk", inst: "guitar", lv: 9, bpm: 100, tag: "Chart", title: "Chart: Folk Rock in G",
      blurb: "A driving folk-rock chart. Four chords, a chorus that starts on the IV, and no room to hesitate.",
      tips: ["G, D, Em and C are the four chords of this song. Learn the order, then the feel.","The chorus starts on C. Look ahead one bar so the change is on time."],
      chart: { pat: "332", form: [{ n: "Verse", bars: ["G","D","Em","C","G","D","C","G"] },{ n: "Chorus", bars: ["C","G","D","Em","C","G","D","D"] }] } }
    ,{ id: "gc.gospel", inst: "guitar", lv: 10, bpm: 86, tag: "Chart", title: "Chart: Gospel Turnaround",
      blurb: "A gospel-style chart with the sad minor IV chord and a turnaround. The Fm is the colour of the whole piece.",
      tips: ["F to Fm is one note moving. Hear how it darkens the sound.","The turnaround at the end of each part (A7, Dm7, G7) pulls you back to the start."],
      chart: { pat: "332", form: [{ n: "Verse", bars: ["C","C7","F","Fm","C","G7","C","G7"] },{ n: "Chorus", bars: ["F","C","Dm7","G7","C","A7","Dm7","G7"] }] } }
    ,{ id: "gc.minor", inst: "guitar", lv: 10, bpm: 92, tag: "Chart", title: "Chart: Minor Turn",
      blurb: "A minor-key chart that uses sevenths and a major chord borrowed from outside the key. Read every symbol.",
      tips: ["Am, Am7, Dm7, G7 then Cmaj7 and Fmaj7: the chords walk down a ladder.","Bb is a colour chord. Expect it and place it on the beat."],
      chart: { pat: "332", form: [{ n: "Verse", bars: ["Am","Am7","Dm7","G7","Cmaj7","Fmaj7","E7","Am"] },{ n: "Chorus", bars: ["Dm7","G7","Cmaj7","Fmaj7","Bb","E7","Am","E7"] }] } }
    ,{ id: "gc.lift", inst: "guitar", lv: 10, bpm: 90, tag: "Chart", title: "Chart: Step Up",
      blurb: "A verse in G whose chorus lifts to A. Every chord moves up a step, and two bars share chords.",
      tips: ["The key change is a plain move up a step. G becomes A, Em becomes F#m, C becomes D, D becomes E.","In the shared bars, give each chord two beats."],
      chart: { pat: "332", form: [{ n: "Verse in G", bars: ["G","Em","C","D","G","Em","C|D","G"] },{ n: "Chorus in A", bars: ["A","F#m","D","E","A","F#m","D|E","A"] }] } }
    ,{ id: "p.strut", inst: "piano", lv: 10, bpm: 112, tag: "Original, ragtime", title: "Lamplight Strut",
      blurb: "An original ragtime-style piece: an oom-pah left hand with a syncopated tune above. Steady hands, bouncing rhythm.",
      tips: ["Left hand is a bass note, then a chord, then a bass note, then a chord. Keep it like a metronome.", "The tune lands between the beats. Count one-and-two-and and play the tune on the ands.", "Four notes on a beat are four fingers pressing together. Curve your fingers."],
      sec: [{ n: "Strut", seq: "C4+E5:0.5 G5:0.5 E4+G4+E5:0.5 C5:0.5 C4+E5:0.5 G5:0.5 E4+G4+C5:1 C4+D5:0.5 E5:0.5 E4+G4+C5:0.5 A4:0.5 C4+G4:1 E4+G4:1 D4+F5:0.5 D5:0.5 F4+B4+D5:0.5 G5:0.5 D4+F5:0.5 D5:0.5 F4+B4+D5:1 C4+E5:1 E4+G4+C5:1 C4+G4+E5:2", bk: "C C G7 C" }, { n: "Climb", seq: "F4+A5:0.5 F5:0.5 A4+C5+F5:0.5 C5:0.5 F4+A4:0.5 C5:0.5 A4+C5+F5:1 C4+G5:0.5 E5:0.5 E4+G4+C5:0.5 G4:0.5 C4+E5:0.5 G5:0.5 E4+G4+C5+E5:1 D4+B4:0.5 D5:0.5 F4+B4+D5:0.5 B4:0.5 D4+G4:0.5 B4:0.5 F4+B4+D5:1 C4+C5:1 E4+G4:0.5 E4+G4:0.5 C4+E4+G4+C5:2", bk: "F C G7 C" }] }
    ,{ id: "g.study", inst: "guitar", lv: 10, bpm: 100, tag: "Original, fingerstyle", title: "Arpeggio Study in A minor",
      blurb: "A classical-style fingerstyle study: eight even notes in every bar, a different chord shape under each. It rewards patience and a relaxed hand.",
      tips: ["The thumb plays the bass note on the beat. The other fingers take the higher strings.", "Keep every note even. Slow and clean beats fast and rough.", "Hold the whole chord shape down for the whole bar so the notes ring together."],
      sec: [{ n: "Theme", seq: "5.0:0.5 3.2:0.5 2.1:0.5 1.0:0.5 2.1:0.5 3.2:0.5 2.1:0.5 1.0:0.5 4.0:0.5 3.2:0.5 2.3:0.5 1.1:0.5 2.3:0.5 3.2:0.5 2.3:0.5 1.1:0.5 6.0:0.5 4.2:0.5 3.1:0.5 2.0:0.5 1.0:0.5 2.0:0.5 3.1:0.5 2.0:0.5 5.0:0.5 3.2:0.5 2.1:0.5 1.0:0.5 2.1:0.5 3.2:0.5 2.1:0.5 1.0:0.5", bk: "Am Dm E Am" }, { n: "Turn", seq: "5.3:0.5 3.0:0.5 2.1:0.5 1.0:0.5 2.1:0.5 3.0:0.5 2.1:0.5 1.0:0.5 6.3:0.5 4.0:0.5 3.0:0.5 2.0:0.5 1.3:0.5 2.0:0.5 3.0:0.5 2.0:0.5 4.0:0.5 3.2:0.5 2.3:0.5 1.1:0.5 2.3:0.5 3.2:0.5 2.3:0.5 1.1:0.5 6.0:0.5 4.2:0.5 3.1:0.5 2.0:0.5 1.0:0.5 2.0:0.5 3.1:0.5 2.0:0.5", bk: "C G Dm E" }, { n: "Return", seq: "5.0:0.5 3.2:0.5 2.1:0.5 1.0:0.5 2.1:0.5 3.2:0.5 2.1:0.5 1.0:0.5 4.0:0.5 3.2:0.5 2.3:0.5 1.1:0.5 2.3:0.5 3.2:0.5 2.3:0.5 1.1:0.5 6.0:0.5 4.2:0.5 3.1:0.5 2.0:0.5 1.0:0.5 2.0:0.5 3.1:0.5 2.0:0.5 5.0:4", bk: "Am Dm E Am" }] }
  ];

  var SONGS = [], SG_BY = {}, SG = { inst: null, cur: null, bk: true, queue: [], qi: 0, listening: false }, SGP = {};
  try { SGP = JSON.parse(localStorage.getItem("yobeat-songs") || "{}") || {}; } catch (e) { SGP = {}; }
  try { SG.bk = localStorage.getItem("yobeat-bk") !== "0"; } catch (e) {}
  function sgSave() { try { localStorage.setItem("yobeat-songs", JSON.stringify(SGP)); } catch (e) {} }

  /* ---- Chart songs: only the chords are given. The player must know the notes (piano) or the shapes (guitar). ---- */
  var SG_PAT = { whole: [[4, 1]], "332": [[1.5, 1], [1.5, 1], [1, 1]], stab: [[1, 1], [1, 0], [0.5, 1], [0.5, 0], [1, 1]] };
  function sgNoteName(m) { return NOTE_NAMES[m % 12] + (Math.floor(m / 12) - 1); }
  /* Root position, root as the lowest note, nearest at or above the G below middle C. */
  function sgVoice(name) {
    var c = tChord(name), cur, out, k, n;
    if (!c) return null;
    cur = 55 + (((c.root - 55) % 12) + 12) % 12; out = [cur];
    for (k = 1; k < c.pcs.length; k++) { n = cur + 1; while (n % 12 !== c.pcs[k] % 12) n++; cur = n; out.push(n); }
    return out;
  }
  function sgChartExpand(src) {
    var inst = src.inst, bp = src.bpb || 4, secs = [];
    src.chart.form.forEach(function (f) {
      var toks = [], bk = [], names = {}, b = 0;
      f.bars.forEach(function (bar) {
        var parts = bar.split("|"), slot = bp / parts.length;
        bk.push(bar);
        parts.forEach(function (ch) {
          var pat = parts.length === 1 && slot === 4 ? SG_PAT[src.chart.pat || "whole"] : [[slot, 1]];
          pat.forEach(function (h) {
            if (!h[1]) { toks.push("r:" + h[0]); }
            else {
              var v = inst === "piano" ? sgVoice(ch) : null;
              toks.push((v ? v.map(sgNoteName).join("+") : ch) + ":" + h[0]);
              names[String(Math.round(b * 1000))] = ch;
            }
            b += h[0];
          });
        });
      });
      secs.push({ n: f.n, seq: toks.join(" "), bk: bk.join(" "), names: names });
    });
    return secs;
  }
  function sgBuild(src) {
    if (src.chart) src.sec = sgChartExpand(src);
    var errs = [], off = 0, ev = [], bk = [], secs = [], bp = src.bpb || 4;
    src.sec.forEach(function (s) {
      var type = src.inst === "piano" ? "melody" : (/^\d\./.test(s.seq) ? "tab" : "chords"), e = [], rel = tSeq(src.inst, type, s.seq, e, 110);
      if (!rel.length) { errs.push(src.id + " " + s.n + ": " + (e[0] || "invalid")); return; }
      var len = Math.ceil(rel.reduce(function (m, x) { return Math.max(m, x.b + x.d); }, 0) / bp - 1e-9) * bp, bars = len / bp, chs = s.bk.split(" ");
      while (chs.length < bars) chs.push(chs[chs.length - 1]);
      chs = chs.slice(0, bars);
      secs.push({ n: s.n, start: off, len: len, bars: bars, ev: rel, bk: chs });
      if (s.names) {
        var seen = {};
        rel.forEach(function (x) {
          var nm = s.names[String(Math.round(x.b * 1000))], k2 = String(Math.round(x.b * 1000));
          if (nm) { if (seen[k2]) x.hide = true; else { seen[k2] = 1; x.label = nm; } }
        });
      }
      rel.forEach(function (x) { ev.push({ b: x.b + off, d: x.d, kind: x.kind, key: x.key, label: x.label, hide: !!x.hide }); });
      bk = bk.concat(chs);
      off += len;
    });
    if (errs.length) return { err: errs };
    return { id: src.id, inst: src.inst, lv: src.lv, bpm: src.bpm, tag: src.tag, title: src.title, blurb: src.blurb, tips: src.tips, secs: secs, ev: ev, bk: bk, bars: off / bp, bpb: bp, chart: src.chart ? src.chart : null };
  }
  SG_SRC.forEach(function (s, n) { var r = sgBuild(s); r.n = n; if (r.err) { if (window.console) console.warn(r.err.join("; ")); } else { SONGS.push(r); SG_BY[r.id] = r; } });
  SONGS.sort(function (a, b) { return a.inst === b.inst ? a.lv - b.lv || a.n - b.n : a.n - b.n; });
  function sgPass(song) { return song.lv <= 4 ? 0.7 : song.lv <= 6 ? 0.75 : song.lv <= 8 ? 0.8 : song.lv === 9 ? 0.85 : 0.88; }
  function sgGold(song) { return Math.max(0.9, sgPass(song) + 0.05); }
  var SG_PRO = { 9: "Pro I: session ready", 10: "Pro II: stage ready" };
  function sgLvTitle(inst, L) { return L <= 8 ? CUR[inst][L - 1].title : SG_PRO[L]; }
  function sgPassed(id) { return (lsStars["song:" + id] || 0) >= 2; }
  function sgPctFmt(id) { return SGP[id] ? Math.round(SGP[id].best * 100) + "%" : ""; }

  /* ---- Backing band: a soft bass line and a light drum kit, made from oscillators and noise ---- */
  var SG_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function sgRoot(ch) { var m = /^([A-G])([#b]?)/.exec(ch || "C"); return m ? (SG_PC[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + 12) % 12 : 0; }
  function sgBass(t, midi, dur) {
    var o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = "triangle"; o.frequency.value = midiFreq(midi);
    f.type = "lowpass"; f.frequency.value = 520;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.34, t + 0.015); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(f); f.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function sgKick(t) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.22);
  }
  function sgNoiseHit(t, type, freq, peak, dur) {
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; f.type = type; f.frequency.value = freq;
    g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random() * 0.4); s.stop(t + dur + 0.02);
  }
  /* One beat of backing. beat counts from the first bar of the song (or of the practice slice). */
  function sgBeat(bkBars, beat, t, spb, bpb) {
    var bp = bpb || 4, bar = Math.floor(beat / bp), bt = beat % bp, ch = bkBars[bar];
    if (!ch) return;
    if (ch.indexOf("|") >= 0) { var pp = ch.split("|"); ch = bt < bp / 2 ? pp[0] : pp[1]; }
    var root = 36 + sgRoot(ch);
    if (bp === 3) {
      if (bt === 0) { sgBass(t, root, spb * 1.8); sgKick(t); }
      else sgNoiseHit(t, "highpass", 1800, 0.12, 0.09);
    } else if (bp === 6) {
      if (bt === 0) { sgBass(t, root, spb * 2.6); sgKick(t); }
      else if (bt === 3) { sgBass(t, root + 7, spb * 2.4); sgNoiseHit(t, "highpass", 1800, 0.2, 0.13); }
    } else {
      if (bt === 0) sgBass(t, root, spb * 1.6);
      else if (bt === 2) sgBass(t, root + 7, spb * 1.4);
      else if (bt === 3) sgBass(t + spb * 0.5, root + 12, spb * 0.4);
      if (bt === 0 || bt === 2) sgKick(t);
      else sgNoiseHit(t, "highpass", 1800, 0.22, 0.13);
    }
    sgNoiseHit(t, "highpass", 7000, bp === 6 ? 0.05 : 0.07, 0.04);
    if (bp !== 6) sgNoiseHit(t + spb / 2, "highpass", 7000, 0.04, 0.03);
  }

  /* ---- Listen: the whole song, or one section, with the band ---- */
  function sgPlayEv(inst, ev, bpm, t0) {
    var spb = 60 / bpm;
    ev.forEach(function (e) {
      var t = t0 + e.b * spb;
      if (e.kind === "n") playMidi(e.key, t, Math.max(0.25, e.d * spb * 0.95), 0.8);
      else if (e.kind === "f") { var q = e.key.split("-"); playMidi(G_LOW[Number(q[0])] + Number(q[1]), t, Math.max(0.3, e.d * spb * 0.95), 0.8); }
      else G_LIB[e.key].forEach(function (f, k) { if (f >= 0) playMidi(G_LOW[k] + f, t + k * 0.028, Math.max(1.2, e.d * spb * 0.9), 0.75); });
    });
  }
  function sgListen(song, k) {
    initAudio(); lrnVoice(song.inst);
    var sec = k === undefined ? null : song.secs[k], ev = sec ? sec.ev : song.ev, bks = sec ? sec.bk : song.bk, beats = (sec ? sec.len : song.bars * song.bpb), t0 = ctx.currentTime + 0.2, spb = 60 / song.bpm, i;
    sgPlayEv(song.inst, ev, song.bpm, t0);
    if (SG.bk) for (i = 0; i < beats; i++) sgBeat(bks, i, t0 + i * spb, spb, song.bpb);
    SG.listening = true; sgRender();
    clearTimeout(SG.lt);
    SG.lt = setTimeout(function () { SG.listening = false; sgRender(); }, (beats * spb + 1.2) * 1000);
  }

  /* ---- Items for the lesson player ---- */
  function sgSongItem(song) {
    return { id: "song:" + song.id, inst: song.inst, name: song.title, level: "Song · Level " + song.lv, bpm: song.bpm, ev: song.ev, song: { id: song.id, perform: true, bkBars: song.bk, bpb: song.bpb, chart: !!song.chart } };
  }
  function sgSecItem(song, k) {
    var s = song.secs[k];
    return { id: "song:" + song.id + ":" + k, inst: song.inst, name: song.title + " · " + s.n, level: "Song · Level " + song.lv, bpm: song.bpm, ev: s.ev, song: { id: song.id, k: k, bkBars: s.bk, bpb: song.bpb, chart: !!song.chart } };
  }
  function sgFixItem(song, a, b) {
    var lo = a * song.bpb, hi = (b + 1) * song.bpb, ev = song.ev.filter(function (e) { return e.b >= lo - 1e-6 && e.b < hi - 1e-6; }).map(function (e) { return { b: e.b - lo, d: e.d, kind: e.kind, key: e.key, label: e.label }; });
    return { id: "song:" + song.id + ":fix", inst: song.inst, name: "Fix " + (a === b ? "bar " + (a + 1) : "bars " + (a + 1) + " to " + (b + 1)), level: "Slow practice · " + song.title, bpm: Math.max(40, Math.round(song.bpm * 0.75)), ev: ev, song: { id: song.id, fix: true, bkBars: song.bk.slice(a, b + 1), bpb: song.bpb, chart: !!song.chart } };
  }
  function sgOpenSection(song, k) { LS.mode = "wait"; lsOpen(sgSecItem(song, k)); }
  function sgOpenPerform(song, inExam) { if (!inExam) SG.ex = null; LS.mode = "time"; lsOpen(sgSongItem(song)); }
  function sgOpenFix(song, i) {
    SG.qi = i;
    var r = SG.queue[i];
    LS.mode = "wait";
    lsOpen(sgFixItem(song, r[0], r[1]));
    lsEl.prog.textContent = "Listen first, then play it";
    setTimeout(function () { if (LS.on && LS.state === "ready") lsHear(); }, 800);
  }

  /* ---- Marking, called by the lesson player when a song item finishes ---- */
  function sgScore(e) { return e.state === "perfect" ? 1 : e.state === "good" ? 0.7 : e.state === "ok" ? 0.4 : 0; }
  function sgRanges(bars) {
    var out = [];
    bars.forEach(function (b) {
      var last = out[out.length - 1];
      if (last && b - last[1] <= 1 && last[1] - last[0] < 2) last[1] = b; else out.push([b, b]);
    });
    return out;
  }
  function sgRangeText(r) { return r[0] === r[1] ? "bar " + (r[0] + 1) : "bars " + (r[0] + 1) + " to " + (r[1] + 1); }
  function songAfter(l) {
    if (typeof acadMark === "function") acadMark("s");
    var sg = l.song, song = sg && SG_BY[sg.id];
    if (!song) return null;
    var out = { mark: false, coach: "", next: null, nextLabel: "" }, i;
    lsEl.retry.hidden = false;
    if (sg.fix) {
      if (SG.qi + 1 < SG.queue.length) { out.next = function () { sgOpenFix(song, SG.qi + 1); }; out.nextLabel = "Next weak spot"; }
      else { out.next = function () { sgOpenPerform(song); }; out.nextLabel = "Play the whole song"; }
      out.coach = "Good. Play it a few times until it feels easy, then try the whole song again.";
      return out;
    }
    if (sg.k !== undefined) {
      if (sg.k + 1 < song.secs.length) { out.next = function () { sgOpenSection(song, sg.k + 1); }; out.nextLabel = "Next section"; }
      else { out.next = function () { sgOpenPerform(song); }; out.nextLabel = "Perform the song"; }
      out.coach = "Switch to Keep time when you can play it with no mistakes, then perform the whole song.";
      return out;
    }
    if (!sg.perform || LS.mode !== "time") return out;
    var bars = {}, acc = 0, n = LS.events.length;
    LS.events.forEach(function (e) {
      var bi = Math.floor((e.b + 1e-6) / song.bpb), o = bars[bi] || (bars[bi] = { n: 0, s: 0, miss: 0, early: 0, late: 0 }), s = sgScore(e);
      o.n++; o.s += s; acc += s;
      if (e.state === "miss") o.miss++;
      else if (e.state === "ok") { if (e.dt < 0) o.early++; else o.late++; }
    });
    acc /= n;
    var weak = [], lines = [];
    Object.keys(bars).map(Number).sort(function (a, b) { return a - b; }).forEach(function (bi) {
      var o = bars[bi], w = (LS.wb && LS.wb[bi]) || 0;
      o.wrong = w;
      if (o.s / o.n < 0.8 || w >= 2) {
        weak.push(bi);
        var why = [];
        if (o.miss) why.push("missed " + o.miss + (o.miss === 1 ? " note" : " notes"));
        if (o.early > o.late && o.early) why.push("played early");
        else if (o.late) why.push("played late");
        if (w >= 2) why.push(w + " wrong taps");
        lines.push("Bar " + (bi + 1) + ": " + (why.join(", ") || "timing was off") + ".");
      }
    });
    var thr = sgPass(song), gold = sgGold(song), stars = acc >= gold ? 3 : acc >= thr ? 2 : acc >= thr * 0.57 ? 1 : 0, pct = Math.floor(acc * 100);
    var p = SGP[sg.id] || { best: 0, tries: 0 };
    p.tries++; p.best = Math.max(p.best, acc); SGP[sg.id] = p; sgSave();
    out.mark = true; out.stars = stars;
    out.title = stars === 3 ? "Gold! " + pct + "%" : stars === 2 ? "Passed: " + pct + "%" : stars === 1 ? "Close: " + pct + "%" : "Not yet: " + pct + "%";
    out.detail = "Pass mark " + Math.round(thr * 100) + "%, gold " + Math.round(gold * 100) + "%. " + (weak.length ? weak.length + (weak.length === 1 ? " bar needs" : " bars need") + " work." : stars >= 2 ? "Every bar was solid." : "Keep the beat steady.");
    out.coach = lines.slice(0, 3).join(" ");
    if (!lines.length) out.coach = stars >= 2 ? "Clean playing all the way through." : "Your timing drifted a little. Try the sections again in Wait mode, then perform.";
    var ex = SG.ex;
    if (ex && ex.inst === song.inst && ex.lv === song.lv && ex.queue[ex.i] === song.id) {
      ex.results.push({ id: song.id, pct: pct, ok: stars >= 2 });
      out.coach = (stars >= 2 ? "Passed. " : "Below the pass mark. ") + lines.slice(0, 2).join(" ");
      if (ex.i + 1 < ex.queue.length) { out.next = function () { ex.i++; sgOpenPerform(SG_BY[ex.queue[ex.i]], true); }; out.nextLabel = "Next exam piece"; }
      else if (ex.needEar) { out.next = function () { earStart(ex.inst, ex.lv >= 10 ? "p2" : "p1", "exam", function (res) { ex.ear = res; var fin = function () { sgExamFinish(ex); showView("songs"); sgOpenExamView(ex.inst, ex.lv); }; if (ex.needCmp) cmpStart(ex.inst, "exam", function (r) { ex.cmp = r; fin(); }); else fin(); }); }; out.nextLabel = "Ear and skills check"; }
      else { sgExamFinish(ex); out.next = function () { showView("songs"); sgOpenExamView(ex.inst, ex.lv); }; out.nextLabel = "See your result"; }
      lsEl.retry.hidden = true;
      return out;
    }
    if (weak.length) {
      SG.queue = sgRanges(weak);
      out.next = function () { sgOpenFix(song, 0); };
      out.nextLabel = stars >= 2 ? "Polish " + sgRangeText(SG.queue[0]) : "Fix " + sgRangeText(SG.queue[0]);
      out.coach += " Tap the button and I will play it for you, then you try it slowly.";
    } else if (stars >= 2) {
      var nx = SONGS.filter(function (s) { return s.inst === song.inst && !sgPassed(s.id) && s.id !== song.id; })[0];
      if (nx) { out.next = function () { showView("songs"); sgOpen(nx.id); }; out.nextLabel = "Next song: " + nx.title; }
    }
    return out;
  }

  /* ---- Songs tab ---- */
    function sgSongStars(id) { return lsStars["song:" + id] || 0; }
  function sgRenderList() {
    var inst = SG.inst || STU.inst || "piano", list = $id("sg-list"), done = 0, all = SONGS.filter(function (s) { return s.inst === inst; });
    list.innerHTML = "";
    all.forEach(function (s) { if (sgPassed(s.id)) done++; });
    $id("sg-sub").textContent = done + " of " + all.length + " songs passed. Play them all on the on-screen " + (inst === "piano" ? "piano" : "guitar") + ".";
    Array.prototype.forEach.call($id("sg-inst").children, function (c) { c.setAttribute("aria-pressed", c.getAttribute("data-i") === inst ? "true" : "false"); });
    var lvls = [];
    all.forEach(function (s) { if (lvls.indexOf(s.lv) < 0) lvls.push(s.lv); });
    lvls.forEach(function (L) {
      list.appendChild(mk("h3", "sg-lv", "Level " + L + " · " + sgLvTitle(inst, L)));
      var group = all.filter(function (s) { return s.lv === L; });
      group.forEach(function (s) {
        var b = mk("button", "skill"), ic = mk("span", "sico" + (sgPassed(s.id) ? " done" : ""), sgPassed(s.id) ? "\u2713" : "\u266A"), tx = mk("span", "stx"), st = sgSongStars(s.id);
        tx.appendChild(mk("strong", "", s.title));
        tx.appendChild(mk("small", "", s.tag + " \u00B7 " + s.secs.length + " parts \u00B7 " + s.bars + " bars" + (SGP[s.id] ? " \u00B7 best " + sgPctFmt(s.id) : "")));
        b.appendChild(ic); b.appendChild(tx); b.appendChild(mk("span", "sg-st", starsText(st)));
        b.addEventListener("click", function () { sgOpen(s.id); });
        list.appendChild(b);
      });
      var rec = SGE[sgExKey(inst, L)], eb = mk("button", "skill sg-exam"), ei = mk("span", "sico" + (rec && rec.pass ? " done" : ""), rec && rec.pass ? "\u2713" : "\u2605"), et = mk("span", "stx");
      et.appendChild(mk("strong", "", "Level " + L + " exam"));
      et.appendChild(mk("small", "", rec && rec.pass ? "Passed \u00B7 " + Math.round(rec.avg) + "% \u00B7 view your certificate" : "Perform all " + group.length + " pieces once" + (L >= 9 ? ", then pass the ear and skills check," : "") + " to earn your certificate"));
      eb.appendChild(ei); eb.appendChild(et);
      eb.addEventListener("click", function () { sgOpenExamView(inst, L); });
      list.appendChild(eb);
    });
    if (typeof earRenderCards === "function") earRenderCards(list, inst);
  }
  function sgOpen(id) {
    SG.cur = id; SG.view = null;
    $id("song-sheet").hidden = false;
    document.body.classList.add("sheet-open");
    sgRender();
    $id("sg-body").scrollTop = 0;
  }
  function sgRender() {
    var sh = $id("song-sheet");
    if (sh.hidden) return;
    if (SG.view) { sgRenderExam(); return; }
    if (!SG.cur) return;
    $id("sg-listen").hidden = false; $id("sg-play").textContent = "Perform";
    var song = SG_BY[SG.cur], body = $id("sg-body"), st = sgSongStars(song.id);
    $id("sg-meta").textContent = (song.inst === "piano" ? "Piano" : "Guitar") + " · Level " + song.lv + " · " + song.tag;
    $id("sg-title").textContent = song.title;
    body.innerHTML = "";
    body.appendChild(mk("p", "sg-blurb", song.blurb));
    if (song.chart) {
      var ch = mk("div", "sg-chart");
      song.chart.form.forEach(function (f) {
        ch.appendChild(mk("h4", "sg-cs", f.n));
        var g = mk("div", "sg-bars");
        f.bars.forEach(function (b) { g.appendChild(mk("span", "sg-bar", b.split("|").join("  "))); });
        ch.appendChild(g);
      });
      body.appendChild(ch);
      body.appendChild(mk("p", "sg-p", song.inst === "piano" ? "Only the chords are shown. Play each chord in root position: the root is the lowest note, starting at or just above the G below middle C. Use Learn to see the notes light up, then Perform without them." : "Only the chords are shown. Tap the right chord on time. Use Learn to practise with the chords lit, then Perform without them."));
    }
    var res = mk("div", "sg-res");
    res.appendChild(mk("span", "sg-bigst", starsText(st)));
    res.appendChild(mk("span", "", SGP[song.id] ? "Best " + sgPctFmt(song.id) + " after " + SGP[song.id].tries + (SGP[song.id].tries === 1 ? " try" : " tries") + (sgPassed(song.id) ? ". Passed." : ". Pass mark is " + Math.round(sgPass(song) * 100) + "%.") : "Not played yet. Pass mark " + Math.round(sgPass(song) * 100) + "%, gold " + Math.round(sgGold(song) * 100) + "%."));
    body.appendChild(res);
    var bkc = mk("button", "chip", SG.bk ? "Backing band: on" : "Backing band: off");
    bkc.setAttribute("aria-pressed", SG.bk ? "true" : "false");
    bkc.addEventListener("click", function () { SG.bk = !SG.bk; try { localStorage.setItem("yobeat-bk", SG.bk ? "1" : "0"); } catch (e) {} sgRender(); });
    body.appendChild(bkc);
    body.appendChild(mk("h3", "sg-h", "1. Listen"));
    body.appendChild(mk("p", "sg-p", "Hear the whole piece with the band. Count along: one, two, three, four."));
    var h = mk("h3", "sg-h", "2. Learn each part");
    body.appendChild(h);
    song.secs.forEach(function (s, k) {
      var row = mk("div", "sg-row"), tx = mk("span", "sg-rt");
      tx.appendChild(mk("strong", "", s.n)); tx.appendChild(mk("small", "", s.bars + (s.bars === 1 ? " bar" : " bars")));
      var hb = mk("button", "chip small", "Hear"), lb = mk("button", "chip small", "Learn");
      hb.addEventListener("click", function () { sgListen(song, k); });
      lb.addEventListener("click", function () { sgOpenSection(song, k); });
      row.appendChild(tx); row.appendChild(hb); row.appendChild(lb);
      body.appendChild(row);
    });
    body.appendChild(mk("h3", "sg-h", "3. Perform"));
    body.appendChild(mk("p", "sg-p", "Play the whole song in time with the band. You are marked bar by bar. If a bar goes wrong, I play it for you and you try it slowly."));
    if (song.tips && song.tips.length) {
      body.appendChild(mk("h3", "sg-h", "Tips"));
      var ul = mk("ul", "sg-tips");
      song.tips.forEach(function (t) { ul.appendChild(mk("li", "", t)); });
      body.appendChild(ul);
    }
    $id("sg-listen").textContent = SG.listening ? "Playing…" : "Listen";
    $id("sg-listen").disabled = SG.listening;
  }
  function sgClose() {
    SG.view = null;
    $id("song-sheet").hidden = true;
    if ($id("lesson-sheet").hidden && $id("tutor-sheet").hidden && $id("pg-sheet").hidden && $id("ear-sheet").hidden) document.body.classList.remove("sheet-open");
    sgRenderList();
  }
  function songRefresh() { sgRenderList(); sgRender(); }

  /* ---- Level exams: perform every piece of a level once, no fixes between pieces ---- */
  var SGE = {};
  try { SGE = JSON.parse(localStorage.getItem("yobeat-exams") || "{}") || {}; } catch (e) { SGE = {}; }
  function sgExSave() { try { localStorage.setItem("yobeat-exams", JSON.stringify(SGE)); } catch (e) {} }
  function sgExKey(inst, lv) { return inst + ":" + lv; }
  function sgLevelSongs(inst, lv) { return SONGS.filter(function (s) { return s.inst === inst && s.lv === lv; }); }
  function sgExamStart(inst, lv) {
    var q = sgLevelSongs(inst, lv).map(function (s) { return s.id; });
    if (!q.length) return;
    SG.ex = { inst: inst, lv: lv, queue: q, i: 0, results: [], needEar: lv >= 9, needCmp: lv >= 10 };
    sgOpenPerform(SG_BY[q[0]], true);
  }
  function sgExamFinish(ex) {
    var songsOk = ex.results.every(function (r) { return r.ok; }) && ex.results.length === ex.queue.length, all = songsOk && (!ex.needEar || !!(ex.ear && ex.ear.pass)) && (!ex.needCmp || !!(ex.cmp && ex.cmp.pass));
    var avg = ex.results.reduce(function (t, r) { return t + r.pct; }, 0) / Math.max(1, ex.results.length), key = sgExKey(ex.inst, ex.lv), old = SGE[key];
    ex.done = { pass: all, avg: avg, songsOk: songsOk };
    var rec = old || { pass: false, avg: 0, tries: 0 };
    rec.tries++;
    if (all && (!rec.pass || avg > rec.avg)) { rec.pass = true; rec.avg = avg; rec.date = new Date().toISOString().slice(0, 10); }
    SGE[key] = rec; sgExSave();
    if (all && !(old && old.pass)) acadXp(ex.lv >= 9 ? 150 : 100, "Level " + ex.lv + " exam passed");
    if (typeof acadCheckDiplomas === "function") acadCheckDiplomas();
    if (all && ex.lv < 8) { STU.lv[ex.inst] = Math.max(STU.lv[ex.inst] || 1, ex.lv + 1); stuSave(); lrnRefresh(); }
  }
  function sgOpenExamView(inst, lv) {
    SG.view = { inst: inst, lv: lv };
    $id("song-sheet").hidden = false;
    document.body.classList.add("sheet-open");
    sgRender();
    $id("sg-body").scrollTop = 0;
  }
  function sgCert(inst, lv, pct, date) {
    var c = document.createElement("canvas"), g, i, name = (STU.name || "").trim() || "Learner", lt = sgLvTitle(inst, lv);
    c.width = 1200; c.height = 800; c.className = "sg-cert"; g = c.getContext("2d");
    g.fillStyle = "#0B1411"; g.fillRect(0, 0, 1200, 800);
    g.strokeStyle = "#DDB252"; g.lineWidth = 6; g.strokeRect(30, 30, 1140, 740); g.lineWidth = 2; g.strokeRect(48, 48, 1104, 704);
    g.strokeStyle = "rgba(221,178,82,0.28)"; g.lineWidth = 2;
    for (i = 0; i < 5; i++) { g.beginPath(); g.moveTo(110, 650 + i * 14); g.lineTo(1090, 650 + i * 14); g.stroke(); }
    g.textAlign = "center"; g.fillStyle = "#DDB252"; g.font = "700 46px Fraunces, Georgia, serif"; g.fillText("YoBeat", 600, 128);
    g.fillStyle = "#EFE8D6"; g.font = "400 30px Fraunces, Georgia, serif"; g.fillText(lv === 8 ? "Certificate of graduation" : "Certificate of achievement", 600, 184);
    g.fillStyle = "#9DB0A6"; g.font = "400 24px Figtree, Arial, sans-serif"; g.fillText("This certifies that", 600, 262);
    var fs = 76; g.font = "700 " + fs + "px Fraunces, Georgia, serif";
    while (g.measureText(name).width > 900 && fs > 36) { fs -= 4; g.font = "700 " + fs + "px Fraunces, Georgia, serif"; }
    g.fillStyle = "#FFFFFF"; g.fillText(name, 600, 360);
    g.fillStyle = "#EFE8D6"; g.font = "400 32px Figtree, Arial, sans-serif";
    g.fillText(lv === 8 ? "has completed all eight levels on the " + inst : "has passed the Level " + lv + " exam on the " + inst, 600, 448);
    g.fillStyle = "#DDB252"; g.font = "italic 400 34px Fraunces, Georgia, serif"; g.fillText("“" + lt + "”", 600, 502);
    g.fillStyle = "#9DB0A6"; g.font = "400 24px Figtree, Arial, sans-serif"; g.fillText("Average score " + Math.round(pct) + "%" + (date ? "  ·  " + date : ""), 600, 568);
    g.font = "400 20px Figtree, Arial, sans-serif"; g.fillText("Certificate ID " + acadId(name, inst, "L" + lv, date || ""), 600, 738);
    g.beginPath(); g.arc(1000, 540, 62, 0, 6.2832); g.fillStyle = "#DDB252"; g.fill();
    g.fillStyle = "#0B1411"; g.font = "700 64px Fraunces, Georgia, serif"; g.fillText(String(lv), 1000, 562);
    return c;
  }
  function sgSaveCert(c, lv) {
    c.toBlob(function (b) {
      if (!b) return;
      var a = document.createElement("a");
      a.href = URL.createObjectURL(b); a.download = "yobeat-level-" + lv + "-certificate.png";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    });
  }
  function sgRenderExam() {
    var v = SG.view, body = $id("sg-body"), key = sgExKey(v.inst, v.lv), rec = SGE[key], songs = sgLevelSongs(v.inst, v.lv), pb = $id("sg-play"), ex = SG.ex && SG.ex.done && SG.ex.inst === v.inst && SG.ex.lv === v.lv ? SG.ex : null, thr = songs.length ? Math.round(sgPass(songs[0]) * 100) : 70;
    $id("sg-meta").textContent = (v.inst === "piano" ? "Piano" : "Guitar") + " · Level " + v.lv + " · " + sgLvTitle(v.inst, v.lv);
    $id("sg-title").textContent = "Level " + v.lv + " exam";
    $id("sg-listen").hidden = true;
    body.innerHTML = "";
    function certBlock() {
      var c = sgCert(v.inst, v.lv, rec.avg, rec.date), b = mk("button", "chip", "Save certificate image");
      body.appendChild(c);
      b.addEventListener("click", function () { sgSaveCert(c, v.lv); });
      body.appendChild(b);
      if (v.lv < 8) body.appendChild(mk("p", "sg-p", "Level " + (v.lv + 1) + " is now your current level on the Learn tab."));
    }
    if (ex) {
      body.appendChild(mk("p", "sg-blurb", ex.done.pass ? "You passed. Well played." : ex.done.songsOk && ex.ear ? ex.done.songsOk && ex.ear && !ex.ear.pass ? "Your pieces passed, but the ear and skills check came up short. You need " + Math.round(ex.ear.need * 100) + "% on it. Train in the Ear and skills section, then retake." : ex.done.songsOk && ex.cmp ? "Your pieces and ear and skills check passed, but your song scored " + ex.cmp.score + " out of 10. You need " + ex.cmp.need + ". Practise Write a song, then retake." : "Not this time." : "Not this time. You need " + thr + "% on every piece. Practise the pieces that fell short, then retake it."));
      ex.results.forEach(function (r) {
        var row = mk("div", "sg-row"), tx = mk("span", "sg-rt");
        tx.appendChild(mk("strong", "", SG_BY[r.id].title)); tx.appendChild(mk("small", "", r.pct + "%" + (r.ok ? " · passed" : " · below " + thr + "%")));
        row.appendChild(tx); row.appendChild(mk("span", "sg-st", r.ok ? "✓" : "✗"));
        body.appendChild(row);
      });
      if (ex.ear) { var er = mk("div", "sg-row"), et2 = mk("span", "sg-rt"); et2.appendChild(mk("strong", "", "Ear and skills check")); et2.appendChild(mk("small", "", Math.round(ex.ear.pct * 100) + "%" + (ex.ear.pass ? " \u00B7 passed" : " \u00B7 below " + Math.round(ex.ear.need * 100) + "%"))); er.appendChild(et2); er.appendChild(mk("span", "sg-st", ex.ear.pass ? "\u2713" : "\u2717")); body.appendChild(er); }
      if (ex.cmp) { var cr = mk("div", "sg-row"), ct = mk("span", "sg-rt"); ct.appendChild(mk("strong", "", "Write a song")); ct.appendChild(mk("small", "", ex.cmp.score + " out of 10" + (ex.cmp.pass ? " \u00B7 passed" : " \u00B7 below " + ex.cmp.need))); cr.appendChild(ct); cr.appendChild(mk("span", "sg-st", ex.cmp.pass ? "\u2713" : "\u2717")); body.appendChild(cr); }
      if (ex.done.pass && rec) certBlock();
      pb.textContent = ex.done.pass ? "Done" : "Retake exam";
      v.act = ex.done.pass ? sgClose : function () { SG.view = null; $id("song-sheet").hidden = true; sgExamStart(v.inst, v.lv); };
    } else if (rec && rec.pass) {
      body.appendChild(mk("p", "sg-blurb", "You passed this exam. Here is your certificate."));
      certBlock();
      pb.textContent = "Retake exam";
      v.act = function () { SG.view = null; $id("song-sheet").hidden = true; sgExamStart(v.inst, v.lv); };
    } else {
      body.appendChild(mk("p", "sg-blurb", "Show what you can do. You will perform every piece of Level " + v.lv + " once, with the backing band, and earn a certificate." + (v.lv >= 9 ? " After the pieces there is a short ear and skills check: intervals, chords, progressions, playing a phrase back and transposing." + (v.lv >= 10 ? " Then you write and perform a song of your own." : "") : "")));
      body.appendChild(mk("p", "sg-p", "You need " + thr + "% on every piece. There are no fixes between pieces and no retries until the end. If you do not pass, practise and retake it."));
      songs.forEach(function (s) {
        var row = mk("div", "sg-row"), tx = mk("span", "sg-rt");
        tx.appendChild(mk("strong", "", s.title)); tx.appendChild(mk("small", "", s.bars + " bars" + (SGP[s.id] ? " · best " + sgPctFmt(s.id) : " · not played yet")));
        row.appendChild(tx); row.appendChild(mk("span", "sg-st", starsText(sgSongStars(s.id))));
        body.appendChild(row);
      });
      if (v.lv >= 9) body.appendChild(mk("p", "sg-p", "Ear and skills pass mark: " + (v.lv >= 10 ? "80" : "70") + "%." + (v.lv >= 10 ? " Level 10 also asks you to write and perform a short song of your own (7 out of 10)." : "") + " Practise any time in Ear and skills training on the Songs tab."));
      body.appendChild(mk("p", "sg-p", "Tip: play each piece in practice first. Pieces you have already passed are the best ones to bet on."));
      pb.textContent = "Start exam";
      v.act = function () { SG.view = null; $id("song-sheet").hidden = true; sgExamStart(v.inst, v.lv); };
    }
  }
  function buildSongs() {
    var ic = $id("sg-inst");
    [["piano", "Piano"], ["guitar", "Guitar"]].forEach(function (x) {
      var c = mk("button", "chip", x[1]); c.setAttribute("data-i", x[0]); c.setAttribute("aria-pressed", "false");
      c.addEventListener("click", function () { SG.inst = x[0]; sgRenderList(); });
      ic.appendChild(c);
    });
    $id("sg-close").addEventListener("click", sgClose);
    $id("sg-listen").addEventListener("click", function () { if (SG.cur) sgListen(SG_BY[SG.cur]); });
    $id("sg-play").addEventListener("click", function () { if (SG.view) { if (SG.view.act) SG.view.act(); } else if (SG.cur) sgOpenPerform(SG_BY[SG.cur]); });
    sgRenderList();
  }
