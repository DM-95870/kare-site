// Page « essai gratuit » : l'image reste dans le navigateur. Textes : site/textes.py (ESSAI), générés par faire_site.py.
(function () {
  "use strict";
  var $ = function (i) { return document.getElementById(i); }, T = JSON.parse($("textes").textContent), langue = T.langue, tour = 0, adresse = "";
  function t(k) { return T[k]; }
  // Compte un geste, une fois par visite : ni image, ni texte lu, ni cookie, ni page d'origine. Un échec du compteur ne gêne rien.
  // Nos contrôles ouvrent la page avec #sans-compter à la fin de l'adresse : rien n'est compté.
  var comptes = {};
  function compter(geste) {
    if (comptes[geste] || !T.compteur || location.hash === "#sans-compter" || navigator.webdriver || navigator.doNotTrack === "1") return;
    comptes[geste] = 1;
    // keepalive : le clic sur Télécharger ouvre aussitôt le guide, l'envoi doit survivre au changement de page.
    try { fetch(T.compteur + "?p=" + encodeURIComponent("/essai-web-" + geste) + "&rnd=" + Math.random().toString(36).slice(2), { mode: "no-cors", keepalive: true, credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" }).catch(function () {}); } catch (e) {}
  }
  function etat(m, p) { $("etat").textContent = m; $("barre").hidden = p === undefined; if (p !== undefined) $("barre").firstElementChild.style.width = Math.round(p * 100) + "%"; }
  function bilan() {
    var tds = [].slice.call($("table").querySelectorAll("td")), n = tds.filter(function (c) { return c.textContent; }).length, d = tds.filter(function (c) { return c.classList.contains("doute"); }).length;
    $("bilan").textContent = t(d === 0 ? "bilan0" : d === 1 ? "bilan1" : "bilan").replace("{n}", n).replace("{d}", d);
  }
  async function ouvrir(src, exemple) {
    var moi = ++tour, img = new Image(), pret = false; $("resultat").hidden = $("suite").hidden = true; etat(t("charge"), 0);
    try {
      img.src = src; await img.decode();
      var r = await KareTableau.lire(img, function (e, p) { if (moi !== tour) return; if (e === "cellules") pret = true; if (e === "cellules" || !pret) etat(t(e === "cellules" ? "lit" : "charge"), p); });
      if (moi !== tour) return;
      if (!r) { etat(t("rien")); return; }
      montrer(r, src); etat(""); compter(exemple ? "exemple" : "lu");
    } catch (e) { if (moi === tour) etat(t("erreur")); }
  }
  function montrer(r, src) {
    var tb = $("table"); tb.replaceChildren();
    r.forEach(function (l) {
      var tr = tb.insertRow(); l.forEach(function (c) {
        var td = tr.insertCell(); td.textContent = c.t; td.contentEditable = "true"; td.spellcheck = false;
        if (/^[-(]?[$€£]?\d[\d\s.,]*\s?[%€$£)]?$/.test(c.t)) td.className = "n"; if (c.t && c.sur < 80) td.classList.add("doute");
        td.addEventListener("input", function () { td.classList.remove("doute"); bilan(); });
        td.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); td.blur(); } });
      });
    });
    $("vue").src = src; $("vue").alt = t("image"); $("resultat").hidden = $("suite").hidden = false; bilan(); $("copier").textContent = t("copier");
    $("resultat").focus({ preventScroll: true }); $("resultat").scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }
  function fichier(f) { if (!f || !/^image\//.test(f.type)) { etat(t("erreur")); return; } if (adresse) URL.revokeObjectURL(adresse); adresse = URL.createObjectURL(f); ouvrir(adresse); }
  $("copier").addEventListener("click", async function () {
    var lignes = [].map.call($("table").rows, function (r) { return [].map.call(r.cells, function (c) { return c.textContent.trim(); }); });
    // Un texte lu dans une image ne doit jamais devenir une formule dans le tableur.
    var sur = function (v) { return /^[=+@]/.test(v) || (/^-/.test(v) && !/^-[\d$€£.,\s%]+$/.test(v)) ? "'" + v : v; };
    var ech = function (v) { return v.replace(/&/g, "&amp;").replace(/</g, "&lt;"); };
    var txt = lignes.map(function (l) { return l.map(sur).join("\t"); }).join("\n"), htm = "<table>" + lignes.map(function (l) { return "<tr>" + l.map(function (v) { return "<td>" + ech(sur(v)) + "</td>"; }).join("") + "</tr>"; }).join("") + "</table>";
    try {
      await navigator.clipboard.write([new ClipboardItem({ "text/plain": new Blob([txt], { type: "text/plain" }), "text/html": new Blob([htm], { type: "text/html" }) })]);
      compter("copie"); $("copier").textContent = t("copie"); setTimeout(function () { $("copier").textContent = t("copier"); }, 4000);
    } catch (e) { $("copier").textContent = t("refus"); }
  });
  if ($("telecharger")) $("telecharger").addEventListener("click", function () { compter("telecharger"); });
  $("fichier").addEventListener("change", function () { fichier(this.files[0]); this.value = ""; });
  $("exemple").addEventListener("click", function () { ouvrir("essai/exemple-" + langue + ".png", true); });
  ["dragover", "dragenter"].forEach(function (n) { document.addEventListener(n, function (e) { e.preventDefault(); $("depot").classList.add("sur"); }); });
  document.addEventListener("dragleave", function (e) { if (!e.relatedTarget) $("depot").classList.remove("sur"); });
  document.addEventListener("drop", function (e) { e.preventDefault(); $("depot").classList.remove("sur"); fichier(e.dataTransfer.files[0]); });
  document.addEventListener("paste", function (e) { var i = [].find.call(e.clipboardData.items, function (x) { return /^image\//.test(x.type); }); if (i) { e.preventDefault(); fichier(i.getAsFile()); } });
  document.documentElement.lang = langue;      // la langue de la page, pas celle retenue pour le reste du site
})();
