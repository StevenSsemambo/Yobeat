/* a steady clock for the studio: worker timers are not slowed down like page timers in a hidden tab */
var id = 0;
onmessage = function (e) { clearInterval(id); if (e.data) id = setInterval(function () { postMessage(0); }, e.data); };
