/* Maintenance screen script (ADR 0011): counts down to data-until and reloads once the API says the service is back. */
(function () {
  var root = document.documentElement;
  var end = Date.parse(root.getAttribute("data-until") || "");
  var target = document.getElementById("eta-t");
  var unit = { h: root.getAttribute("data-u-h") || "h", m: root.getAttribute("data-u-m") || "m", s: root.getAttribute("data-u-s") || "s" };
  var soon = root.getAttribute("data-soon") || "";
  function two(n) { return n < 10 ? "0" + n : "" + n; }
  function tick() {
    if (!target || isNaN(end)) return;
    var s = Math.max(0, Math.round((end - Date.now()) / 1000));
    if (s === 0) {
      target.textContent = soon;
      target.style.fontSize = "clamp(28px, 6vw, 44px)";
      return;
    }
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    target.innerHTML = (h ? h + "<span>" + unit.h + "</span> " + two(m) : m) + "<span>" + unit.m + "</span> " + two(r) + "<span>" + unit.s + "</span>";
  }
  tick();
  setInterval(tick, 1000);
  setInterval(function () {
    fetch("/api/v1/maintenance", { cache: "no-store" })
      .then(function (r) { return r.json(); })
      .then(function (d) { if (d && d.enabled === false) location.reload(); })
      .catch(function () {});
  }, 20000);
})();
