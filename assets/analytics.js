/* E.L.I public page analytics: cookieless, no keystrokes, no form capture.
 * Provider: Plausible (or any Plausible-compatible endpoint), configured in index.html
 * via window.ELI_ANALYTICS. Nothing is sent while siteId is the placeholder.
 *
 * Events (Plausible custom events, define them as goals - see ANALYTICS.md):
 *   Scroll Depth       {depth: 25|50|75|100}
 *   Section View       {section: status|assessment|progress|questions|pricing|...}
 *   Benchmarks Exit    {}  - left the page while the benchmarks section was the last one in view
 *   Pilot Click        {location}
 *   Commercial Click   {location, href}
 *   Plan Click         {tier, action: buy|subscribe|pilot|quote, location}
 *   Buyer Doc          {doc}
 *   Question Open      {question}
 *   Video Play         {}
 * Internal traffic: open the page once with ?internal=1 (stored in localStorage) to exclude
 * yourself from stats; ?internal=0 clears it.
 */
(function () {
  "use strict";
  var cfg = window.ELI_ANALYTICS || {};
  var PLACEHOLDER = /^REPLACE_/;
  var qs = new URLSearchParams(location.search);
  try {
    if (qs.get("internal") === "1") { localStorage.setItem("eli_internal", "1"); localStorage.setItem("plausible_ignore", "true"); }
    if (qs.get("internal") === "0") { localStorage.removeItem("eli_internal"); localStorage.removeItem("plausible_ignore"); }
  } catch (e) { /* storage blocked: treat as external */ }
  var internal = false;
  try { internal = localStorage.getItem("eli_internal") === "1"; } catch (e) {}

  var enabled = cfg.siteId && !PLACEHOLDER.test(cfg.siteId);
  window.plausible = window.plausible || function () { (window.plausible.q = window.plausible.q || []).push(arguments); };
  if (enabled) {
    var s = document.createElement("script");
    s.defer = true; s.src = cfg.src || "https://plausible.io/js/script.js";
    s.setAttribute("data-domain", cfg.siteId);
    document.head.appendChild(s);
  }
  function track(name, props) {
    if (internal) { try { console.info("[analytics:internal]", name, props || {}); } catch (e) {} }
    if (!enabled) return;
    window.plausible(name, props ? { props: props } : undefined);
  }
  window.eliTrack = track;

  /* ---- scroll depth 25/50/75/100, each once per page view ---- */
  var sent = {};
  function onScroll() {
    var d = document.documentElement;
    var max = d.scrollHeight - innerHeight;
    var pct = max <= 0 ? 100 : (scrollY / max) * 100;
    [25, 50, 75, 100].forEach(function (m) {
      if (!sent[m] && pct >= m - 0.5) { sent[m] = true; track("Scroll Depth", { depth: m }); }
    });
  }
  var ticking = false;
  addEventListener("scroll", function () {
    if (ticking) return; ticking = true;
    requestAnimationFrame(function () { ticking = false; onScroll(); });
  }, { passive: true });

  /* ---- section views + "bounce on benchmarks" ---- */
  var lastSection = "top", seen = {};
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        var id = e.target.id; lastSection = id;
        if (!seen[id]) { seen[id] = true; track("Section View", { section: id }); }
      });
    }, { rootMargin: "0px 0px -60% 0px" });
    document.querySelectorAll("main section[id]").forEach(function (el) { io.observe(el); });
  }
  var exitSent = false;
  function onExit() {
    if (exitSent || document.visibilityState !== "hidden") return;
    exitSent = true;
    if (lastSection === "status") track("Benchmarks Exit");
  }
  document.addEventListener("visibilitychange", onExit);

  /* ---- click-throughs ---- */
  function where(el) {
    var sec = el.closest("section[id]");
    if (sec) return sec.id;
    return el.closest(".hero") ? "hero" : el.closest("header") ? "header" : "page";
  }
  document.addEventListener("click", function (ev) {
    var a = ev.target.closest && ev.target.closest("a[href]");
    if (!a) return;
    var href = a.getAttribute("href") || "", loc = where(a);
    if (a.dataset.tier) {
      track("Plan Click", { tier: a.dataset.tier, action: a.dataset.action || "buy", location: loc });
    }
    if (/^mailto:/i.test(href) && /pilot/i.test(href)) track("Pilot Click", { location: loc });
    if (/^https?:\/\/(www\.)?eli-labz\.com/i.test(href)) track("Commercial Click", { location: loc, href: href.replace(/^https?:\/\//, "") });
    if (/^commercial\//.test(href)) track("Buyer Doc", { doc: href.replace(/^commercial\//, "") });
  }, true);

  document.addEventListener("toggle", function (ev) {
    var d = ev.target;
    if (d.tagName === "DETAILS" && d.open && d.dataset.q) track("Question Open", { question: d.dataset.q });
  }, true);
  document.addEventListener("play", function (ev) {
    if (ev.target.tagName === "VIDEO") track("Video Play");
  }, true);

  /* ---- optional session recording: OFF unless configured AND consented (or internal) ---- */
  var cid = cfg.recordingClarityId;
  if (!cid) return;
  var consent = null;
  try { consent = localStorage.getItem("eli_recording_consent"); } catch (e) {}
  function loadRecording() {
    (function (c, l, a, r, i, t, y) {
      c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments); };
      t = l.createElement(r); t.async = 1; t.src = "https://www.clarity.ms/tag/" + i;
      y = l.getElementsByTagName(r)[0]; y.parentNode.insertBefore(t, y);
    })(window, document, "clarity", "script", cid);
    window.clarity("consent");
  }
  if (internal || consent === "yes") { loadRecording(); return; }
  if (consent === "no") return;
  var bar = document.createElement("div");
  bar.setAttribute("role", "dialog");
  bar.setAttribute("aria-label", "Session recording consent");
  bar.style.cssText = "position:fixed;left:12px;right:12px;bottom:12px;max-width:620px;margin:0 auto;z-index:50;" +
    "background:var(--card);color:var(--fg);border:1px solid var(--line);border-radius:10px;padding:14px 16px;" +
    "font-size:15px;box-shadow:0 4px 18px rgba(0,0,0,.18)";
  bar.innerHTML = "<p style='margin:0 0 10px'>May we record how this page is used (clicks and scrolling, never what you type) to improve it? It stays off unless you say yes.</p>" +
    "<button type='button' data-c='no' class='btn ghost' style='margin:0 8px 0 0;cursor:pointer;font:inherit'>No thanks</button>" +
    "<button type='button' data-c='yes' class='btn' style='border:0;cursor:pointer;font:inherit'>Yes, allow</button>";
  bar.addEventListener("click", function (ev) {
    var c = ev.target.getAttribute && ev.target.getAttribute("data-c");
    if (!c) return;
    try { localStorage.setItem("eli_recording_consent", c); } catch (e) {}
    bar.remove();
    if (c === "yes") loadRecording();
  });
  document.body.appendChild(bar);
})();
