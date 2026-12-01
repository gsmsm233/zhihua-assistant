// Internal beta is served over plain HTTP by IP. In a non-secure context
// crypto.randomUUID() is unavailable and the chat send path throws before
// it can POST. Provide the standard UUID v4 implementation as a fallback.
(function () {
  var c = window.crypto || (window.crypto = {});
  if (typeof c.randomUUID === "function") return;
  c.randomUUID = function () {
    var b = new Uint8Array(16);
    c.getRandomValues(b);
    b[6] = (b[6] & 15) | 64;
    b[8] = (b[8] & 63) | 128;
    var h = "";
    for (var i = 0; i < 16; i += 1) {
      h += (b[i] + 256).toString(16).slice(1);
    }
    return (
      h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) +
      "-" + h.slice(16, 20) + "-" + h.slice(20)
    );
  };
})();
