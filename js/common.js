/* ==========================================================
   24 POUR CHRIST – ÉDITION 2026
   Fonctions communes au site public et à l'administration
   ========================================================== */
(function (w) {
  'use strict';

  var DELAI_MAX = 45000;

  /* ---------- Appels au serveur ---------- */
  function urlServeur() {
    var u = (typeof CONFIG !== 'undefined' && CONFIG.API_URL) ? String(CONFIG.API_URL).trim() : '';
    return (u && u.indexOf('/exec') > 0) ? u : '';
  }

  function requete(url, options) {
    if (!url) {
      return Promise.resolve({
        ok: false,
        error: "L'adresse du serveur n'est pas configurée (fichier js/config.js)."
      });
    }
    var ctrl = ('AbortController' in w) ? new AbortController() : null;
    var minuteur = setTimeout(function () { if (ctrl) ctrl.abort(); }, DELAI_MAX);
    options = options || {};
    if (ctrl) options.signal = ctrl.signal;

    return fetch(url, options)
      .then(function (r) { return r.text(); })
      .then(function (t) {
        clearTimeout(minuteur);
        try { return JSON.parse(t); }
        catch (e) { return { ok: false, error: 'Réponse inattendue du serveur. Réessayez dans un instant.' }; }
      })
      .catch(function () {
        clearTimeout(minuteur);
        return { ok: false, reseau: true,
          error: 'Connexion impossible. Vérifiez votre accès à internet puis réessayez.' };
      });
  }

  // POST : en-tête text/plain obligatoire (évite le blocage CORS d'Apps Script)
  function post(donnees) {
    return requete(urlServeur(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(donnees)
    });
  }

  function infos() {
    var u = urlServeur();
    return requete(u ? u + (u.indexOf('?') < 0 ? '?' : '&') + 'action=info' : '');
  }

  /* ---------- Session administrateur (mot de passe gardé le temps de l'onglet) ---------- */
  function lireSession() {
    try {
      return { mdp: sessionStorage.getItem('pc_mdp') || '', role: sessionStorage.getItem('pc_role') || '' };
    } catch (e) { return { mdp: '', role: '' }; }
  }
  function ecrireSession(mdp, role) {
    try { sessionStorage.setItem('pc_mdp', mdp); sessionStorage.setItem('pc_role', role); } catch (e) {}
  }
  function effacerSession() {
    try { sessionStorage.removeItem('pc_mdp'); sessionStorage.removeItem('pc_role'); } catch (e) {}
  }

  /* ---------- Outils de texte ---------- */
  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function chiffres(s) { return String(s || '').replace(/\D/g, ''); }

  // Normalise un numéro ivoirien sur 10 chiffres (rétablit le 0 initial si Google Sheets l'a retiré)
  function numeroLocal(n) {
    var d = chiffres(n);
    if (d.indexOf('00225') === 0 && d.length >= 14) d = d.slice(5);
    else if (d.indexOf('225') === 0 && d.length >= 12) d = d.slice(3);
    if (d.length === 9) d = '0' + d;
    return d.slice(-10);
  }

  // 0768273705 -> 07 68 27 37 05
  function formatLocal(n) {
    return numeroLocal(n).replace(/(\d{2})(?=\d)/g, '$1 ').trim();
  }
  // 2250768273705 -> +225 07 68 27 37 05
  function formatIntl(n) { return '+225 ' + formatLocal(n); }
  function lienTel(n) { return 'tel:+225' + numeroLocal(n); }

  function majuscule(s) {
    s = String(s || '');
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  /* ---------- Dates ---------- */
  // 2026-12-24 -> jeudi 24 décembre 2026
  function dateLongue(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
    if (!m) return '';
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.toLocaleDateString('fr-FR',
      { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  }

  // Instant exact de l'événement. Abidjan = heure UTC (pas d'heure d'été),
  // donc le compte à rebours est juste quel que soit le fuseau du visiteur.
  function instantEvenement(iso, heure) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
    if (!m) return null;
    var h = 0, mn = 0;
    var t = /(\d{1,2})\s*[h:]\s*(\d{0,2})/i.exec(heure || '');
    if (t) { h = +t[1]; mn = +(t[2] || 0); }
    return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], h, mn));
  }

  function resteAvant(cible) {
    var ms = cible.getTime() - Date.now();
    if (ms <= 0) return { fini: true, jours: 0, heures: 0, minutes: 0, secondes: 0 };
    var s = Math.floor(ms / 1000);
    return {
      fini: false,
      jours: Math.floor(s / 86400),
      heures: Math.floor((s % 86400) / 3600),
      minutes: Math.floor((s % 3600) / 60),
      secondes: s % 60
    };
  }

  // 2026-12-01 14:03:22 -> 01/12/2026 à 14:03
  function dateHeure(str) {
    var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(str || '');
    return m ? m[3] + '/' + m[2] + '/' + m[1] + ' à ' + m[4] + ':' + m[5] : (str || '');
  }
  function heureSeule(str) {
    var m = /[ T](\d{2}):(\d{2})/.exec(str || '');
    return m ? m[1] + ':' + m[2] : '';
  }

  /* ---------- WhatsApp (lien wa.me avec message prérempli) ---------- */
  function urlSite() {
    return location.origin + location.pathname.replace(/[^\/]*$/, '');
  }

  function messageWhatsApp(p, ev) {
    ev = ev || {};
    var l = [];
    l.push('Bonjour ' + p.prenoms + ',');
    l.push('');
    l.push('Votre inscription au dîner de gala « 24 Pour Christ – Édition 2026 » est confirmée.');
    l.push('');
    l.push('Code d’invitation : ' + p.code);
    l.push('Table : ' + p.table);
    if (ev.date) l.push('Date : ' + dateLongue(ev.date) + (ev.heure ? ' à ' + ev.heure : ''));
    if (ev.lieu) l.push('Lieu : ' + ev.lieu + (ev.adresse ? ', ' + ev.adresse : ''));
    l.push('');
    l.push('Présentez ce code ou votre QR code à l’entrée.');
    l.push('Retrouvez votre invitation à tout moment : ' + urlSite());
    return l.join('\n');
  }

  function lienWhatsApp(p, ev) {
    return 'https://wa.me/' + chiffres(p.whatsapp) + '?text=' + encodeURIComponent(messageWhatsApp(p, ev));
  }

  /* ---------- Raccourcis DOM ---------- */
  function qs(sel, ctx) { return (ctx || document).querySelector(sel); }
  function qsa(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function pret(fn) {
    if (document.readyState !== 'loading') fn();
    else document.addEventListener('DOMContentLoaded', fn);
  }

  w.PC = {
    post: post, infos: infos,
    lireSession: lireSession, ecrireSession: ecrireSession, effacerSession: effacerSession,
    esc: esc, chiffres: chiffres, numeroLocal: numeroLocal, formatLocal: formatLocal, formatIntl: formatIntl, lienTel: lienTel,
    majuscule: majuscule,
    dateLongue: dateLongue, instantEvenement: instantEvenement, resteAvant: resteAvant,
    dateHeure: dateHeure, heureSeule: heureSeule,
    urlSite: urlSite, messageWhatsApp: messageWhatsApp, lienWhatsApp: lienWhatsApp,
    qs: qs, qsa: qsa, pret: pret
  };
})(window);