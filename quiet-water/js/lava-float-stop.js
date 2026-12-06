/* Quiet Time is listening now, so the floating lava lamp (js/lava-float.js) stops,
   in this tab and in any other open tab, and forgets its "keep listening" flag.
   No audio, nothing recorded, nothing sent. */
(function () {
  try {
    sessionStorage.removeItem("lavafloat:listen");
    localStorage.setItem("lavafloat:qt", String(Date.now()));
    if (window.BroadcastChannel) { var lfc = new BroadcastChannel("lavafloat"); lfc.postMessage("quiet-time"); lfc.close(); }
  } catch (e) {}
})();
