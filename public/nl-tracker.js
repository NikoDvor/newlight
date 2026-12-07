/*! NewLight website tracker. Records page views, where visitors came from, and form submissions.
 *  Form contents are never read, EXCEPT on forms the site marks as lead forms with data-nl-lead:
 *  there only the fields named name / first_name / last_name / email / phone / message are sent,
 *  so the lead lands in the client's CRM with the channel that brought the visitor.
 *  A hidden field named nl_hp is a spam trap: if it has a value, nothing is sent.
 *  Install on a client site:
 *  <script async src="https://newlight-app.com/nl-tracker.js" data-client="CLIENT_ID"></script>
 */
(function () {
  try {
    var s = document.currentScript || document.querySelector('script[data-client][src*="nl-tracker"]');
    var client = s && s.getAttribute("data-client");
    if (!client || window.__nlTrackerLoaded) return;
    window.__nlTrackerLoaded = true;
    if (navigator.webdriver) return;

    var ENDPOINT = "https://irvrmkshjcyabjubihmp.supabase.co/functions/v1/site-track";

    function rid() { return Math.random().toString(36).slice(2) + Date.now().toString(36); }
    function store(kind, key) {
      try { var st = window[kind]; var v = st.getItem(key); if (!v) { v = rid(); st.setItem(key, v); } return v; }
      catch (e) { return rid(); }
    }
    var visitor = store("localStorage", "nl_vid");
    var session = store("sessionStorage", "nl_sid");

    // First-touch UTM for this session, so form submits keep the source that brought the visitor.
    var q = new URLSearchParams(location.search);
    var utm = {};
    ["utm_source", "utm_medium", "utm_campaign"].forEach(function (k) { if (q.get(k)) utm[k] = q.get(k); });
    try {
      if (utm.utm_source) sessionStorage.setItem("nl_utm", JSON.stringify(utm));
      else utm = JSON.parse(sessionStorage.getItem("nl_utm") || "{}");
    } catch (e) {}
    var ref = document.referrer && document.referrer.indexOf(location.host) === -1 ? document.referrer : "";
    try {
      if (ref) sessionStorage.setItem("nl_ref", ref); else ref = sessionStorage.getItem("nl_ref") || "";
    } catch (e) {}

    function send(type, extra) {
      var body = JSON.stringify(Object.assign({
        c: client, t: type, p: location.pathname, r: ref, v: visitor, s: session,
        us: utm.utm_source || "", um: utm.utm_medium || "", uc: utm.utm_campaign || "",
      }, extra || {}));
      if (navigator.sendBeacon && navigator.sendBeacon(ENDPOINT, body)) return;
      try { fetch(ENDPOINT, { method: "POST", body: body, mode: "no-cors", keepalive: true }); } catch (e) {}
    }

    // The page's first H1: its text and whether it renders bold (NewLight H1 standard).
    function h1Info() {
      try {
        var h = document.querySelector("h1");
        if (!h) return { h1: "", hb: false, hc: 0 };
        var w = parseInt(getComputedStyle(h).fontWeight, 10) || 400;
        var strong = h.querySelector("b,strong");
        var bold = w >= 600 || (!!strong && (strong.textContent || "").trim().length >= (h.textContent || "").trim().length * 0.5);
        return { h1: (h.textContent || "").replace(/\s+/g, " ").trim().slice(0, 200), hb: bold, hc: document.querySelectorAll("h1").length };
      } catch (e) { return {}; }
    }

    // Send the page view shortly after load so client-rendered pages have their H1;
    // flush right away if the visitor leaves first.
    var pending = null;
    function flush(sameView) {
      if (!pending) return;
      clearTimeout(pending.t);
      // H1 only belongs to this view if we're still on the same path
      var extra = sameView !== false && location.pathname === pending.p ? h1Info() : {};
      extra.p = pending.p;
      send("pageview", extra);
      pending = null;
    }
    function pageview() { flush(false); pending = { p: location.pathname, t: setTimeout(flush, 1200) }; }
    window.addEventListener("pagehide", function () { flush(); });

    pageview();

    // Single-page sites: count route changes too.
    var last = location.pathname;
    function onRoute() { if (location.pathname !== last) { last = location.pathname; pageview(); } }
    var push = history.pushState;
    history.pushState = function () { push.apply(this, arguments); setTimeout(onRoute, 0); };
    window.addEventListener("popstate", onRoute);

    function val(f, names) {
      for (var i = 0; i < names.length; i++) {
        var el = f.elements && f.elements.namedItem(names[i]);
        if (el && typeof el.value === "string" && el.value.trim()) return el.value.trim();
      }
      return "";
    }

    document.addEventListener("submit", function (e) {
      var f = e.target;
      if (!f || f.tagName !== "FORM") return;
      var name = f.getAttribute("name") || f.getAttribute("id") || "";
      if (f.hasAttribute("data-nl-lead")) {
        if (val(f, ["nl_hp"])) return; // spam trap filled: a bot
        var full = val(f, ["name", "full_name", "fullname"]) ||
          (val(f, ["first_name", "firstname"]) + " " + val(f, ["last_name", "lastname"])).trim();
        send("lead", {
          f: String(name).slice(0, 80),
          ln: full.slice(0, 120),
          le: val(f, ["email"]).slice(0, 200),
          lp: val(f, ["phone", "tel"]).slice(0, 40),
          lm: val(f, ["message", "comments", "notes"]).slice(0, 2000),
        });
        return;
      }
      send("form_submit", { f: String(name).slice(0, 80) });
    }, true);
  } catch (e) {}
})();
