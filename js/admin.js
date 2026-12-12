/* ==========================================================
   24 POUR CHRIST – ÉDITION 2026
   Espace organisation et accueil
   ========================================================== */
(function () {
  'use strict';

  var PC = window.PC;
  var esc = PC.esc;

  var session = { mdp: '', role: '' };
  var EV = {};                    // infos de l'événement (pour les messages WhatsApp)
  var etat = {
    vue: '',
    liste: null, listeHeure: 0,
    filtrees: [], limite: 50,
    validees: 0
  };
  var scanner = null;
  var enTraitement = false;
  var derniere = { code: '', t: 0 };
  var minuteurAuto = null;

  var TAILLE_PAGE = 50;

  function $(id) { return document.getElementById(id); }

  /* ---------- Petits outils ---------- */
  function montrerErreur(el, msg) { if (el) { el.textContent = msg; el.hidden = false; } }
  function cacherErreur(el) { if (el) { el.hidden = true; el.textContent = ''; } }

  function occupe(btn, oui, texte) {
    if (!btn) return;
    if (oui) {
      btn.setAttribute('data-texte', btn.textContent);
      btn.textContent = texte;
      btn.disabled = true;
    } else {
      var t = btn.getAttribute('data-texte');
      if (t) btn.textContent = t;
      btn.disabled = false;
    }
  }

  function pl(n, singulier, pluriel) { return n > 1 ? pluriel : singulier; }

  function pct(n, total) {
    return total > 0 ? Math.round(100 * n / total) + '\u00a0%' : '';
  }

  function sansAccent(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  function numeroAffiche(w) {
    var d = PC.chiffres(w);
    if ((d.length === 13 || d.length === 12) && d.indexOf('225') === 0) return PC.formatIntl(d);
    return d ? '+' + d : '';
  }

  function nomComplet(p) { return p.prenoms + ' ' + p.nom; }

  function initiales(p) {
    return ((p.prenoms || '').charAt(0) + (p.nom || '').charAt(0)).toUpperCase();
  }

  function photoHtml(p, classe) {
    if (p.photo && /^data:image\//.test(p.photo)) {
      return '<div class="' + classe + '"><img src="' + esc(p.photo) + '" alt="Photo de ' + esc(nomComplet(p)) + '"></div>';
    }
    return '<div class="' + classe + ' sans-photo"><span>' + esc(initiales(p)) + '</span></div>';
  }

  // Si le serveur refuse l'accès (mot de passe changé), on déconnecte.
  function sessionInvalide(r) {
    if (r && r.ok === false && /accès refusé/i.test(r.error || '')) {
      deconnecter('Votre session n’est plus valide. Veuillez vous reconnecter.');
      return true;
    }
    return false;
  }

  /* ==========================================================
     1. CONNEXION
     ========================================================== */
  function connexion(e) {
    e.preventDefault();
    var zone = $('connexion-erreur');
    cacherErreur(zone);
    var mdp = $('mdp').value;
    if (!mdp) { montrerErreur(zone, 'Veuillez saisir le mot de passe.'); $('mdp').focus(); return; }

    var btn = $('btn-connexion');
    occupe(btn, true, 'Connexion…');
    PC.post({ action: 'login', password: mdp }).then(function (r) {
      occupe(btn, false);
      if (r && r.ok && r.role) {
        PC.ecrireSession(mdp, r.role);
        demarrer(mdp, r.role);
      } else {
        montrerErreur(zone, (r && r.error) || 'Connexion impossible. Réessayez.');
        $('mdp').select();
      }
    });
  }

  function reprendreSession() {
    var s = PC.lireSession();
    if (!s.mdp) return;
    var btn = $('btn-connexion');
    occupe(btn, true, 'Vérification…');
    PC.post({ action: 'login', password: s.mdp }).then(function (r) {
      occupe(btn, false);
      if (r && r.ok && r.role) {
        PC.ecrireSession(s.mdp, r.role);
        demarrer(s.mdp, r.role);
      } else if (r && r.reseau) {
        montrerErreur($('connexion-erreur'), r.error);
      } else {
        PC.effacerSession();
      }
    });
  }

  function demarrer(mdp, role) {
    session = { mdp: mdp, role: role };
    $('mdp').value = '';
    cacherErreur($('connexion-erreur'));
    $('connexion').hidden = true;
    $('application').hidden = false;

    var admin = role === 'admin';
    $('role-libelle').textContent = admin ? 'Organisation' : 'Équipe d’accueil';
    $('onglet-tableau').hidden = !admin;
    $('onglet-inscrits').hidden = !admin;
    $('onglets').hidden = !admin;     // l'accueil n'a qu'une rubrique : pas besoin d'onglets

    PC.infos().then(function (r) { if (r && r.ok) EV = r.evenement || {}; });

    $('c-compteur').textContent = 'Entrées validées sur cet appareil : ' + etat.validees;
    afficherVue(admin ? 'tableau' : 'controle');

    if (minuteurAuto) clearInterval(minuteurAuto);
    minuteurAuto = setInterval(function () {
      if (session.role === 'admin' && etat.vue === 'tableau' && !document.hidden) chargerStats(true);
    }, 60000);
  }

  function deconnecter(message) {
    arreterScan();
    if (minuteurAuto) { clearInterval(minuteurAuto); minuteurAuto = null; }
    PC.effacerSession();
    session = { mdp: '', role: '' };
    etat.liste = null; etat.listeHeure = 0; etat.filtrees = []; etat.validees = 0; etat.vue = '';
    enTraitement = false;
    derniere = { code: '', t: 0 };

    reinitialiserFiche();
    $('c-resultats').innerHTML = '';
    $('c-code').value = '';
    $('c-nom').value = '';

    $('application').hidden = true;
    $('connexion').hidden = false;
    if (message) montrerErreur($('connexion-erreur'), message);
    else cacherErreur($('connexion-erreur'));
    $('mdp').focus();
  }

  /* ==========================================================
     2. NAVIGATION
     ========================================================== */
  function afficherVue(nom) {
    if (session.role !== 'admin' && nom !== 'controle') return;
    ['tableau', 'inscrits', 'controle'].forEach(function (v) {
      $('vue-' + v).hidden = (v !== nom);
      var o = $('onglet-' + v);
      o.classList.toggle('actif', v === nom);
      o.setAttribute('aria-current', v === nom ? 'page' : 'false');
    });
    if (nom !== 'controle') arreterScan();
    etat.vue = nom;
    if (nom === 'tableau') chargerStats(false);
    if (nom === 'inscrits') chargerListe(false);
    window.scrollTo(0, 0);
  }

  /* ==========================================================
     3. TABLEAU DE BORD
     ========================================================== */
  function chargerStats(silencieux) {
    var btn = $('btn-actualiser');
    if (!silencieux) occupe(btn, true, 'Actualisation…');
    PC.post({ action: 'stats', password: session.mdp }).then(function (r) {
      if (!silencieux) occupe(btn, false);
      if (sessionInvalide(r)) return;
      if (r && r.ok) {
        cacherErreur($('tableau-erreur'));
        rendreStats(r);
      } else if (!silencieux) {
        montrerErreur($('tableau-erreur'), (r && r.error) || 'Impossible de charger les statistiques.');
      }
    });
  }

  function barres(id, items, texteVide) {
    var el = $(id);
    if (!items.length) { el.innerHTML = '<p class="vide">' + esc(texteVide) + '</p>'; return; }
    var max = Math.max.apply(null, items.map(function (i) { return i.valeur; }));
    el.innerHTML = items.map(function (i) {
      var l = i.valeur > 0 && max > 0 ? Math.max(2, Math.round(100 * i.valeur / max)) : 0;
      return '<div class="barre-ligne">' +
        '<div class="barre-info">' +
          '<span class="barre-nom">' + esc(i.nom) + '</span>' +
          (i.detail ? '<span class="barre-detail">' + esc(i.detail) + '</span>' : '') +
          '<span class="barre-valeur">' + i.valeur + '</span>' +
        '</div>' +
        '<div class="barre-piste"><div class="barre-rempli" style="width:' + l + '%"></div></div>' +
      '</div>';
    }).join('');
  }

  function rendreStats(r) {
    var total = r.total || 0, cap = r.capacite || 0;
    $('kpi-total').textContent = total;
    $('kpi-capacite').textContent = cap ? 'sur ' + cap + ' places' : '';
    $('kpi-hommes').textContent = r.hommes || 0;
    $('kpi-hommes-pct').textContent = pct(r.hommes || 0, total);
    $('kpi-femmes').textContent = r.femmes || 0;
    $('kpi-femmes-pct').textContent = pct(r.femmes || 0, total);
    $('kpi-presents').textContent = r.presents || 0;
    $('kpi-presents-pct').textContent = total ? pct(r.presents || 0, total) + ' des inscrits' : '';
    $('remplissage-barre').style.width = (cap ? Math.min(100, Math.round(100 * total / cap)) : 0) + '%';

    barres('liste-districts', (r.parDistrict || []).map(function (d) {
      return { nom: d.district || '(non renseigné)', valeur: d.total,
               detail: d.hommes + ' H · ' + d.femmes + ' F' };
    }), 'Aucune inscription pour le moment.');

    barres('liste-assemblees', (r.parAssemblee || []).map(function (a) {
      return { nom: a.assemblee ? a.district + ' · ' + a.assemblee : a.district, valeur: a.total };
    }), 'Aucune inscription pour le moment.');

    // Tables
    var par = r.placesParTable || 8;
    var tables = r.tables || [];
    $('tables-resume').textContent = tables.length
      ? r.tablesOuvertes + ' ' + pl(r.tablesOuvertes, 'table ouverte', 'tables ouvertes') +
        ', dont ' + r.tablesPleines + ' ' + pl(r.tablesPleines, 'complète', 'complètes') +
        ' (' + par + ' places par table).'
      : 'Aucune table pour le moment.';
    $('tables-grille').innerHTML = tables.map(function (t) {
      return '<div class="table-case' + (t.count >= par ? ' pleine' : '') + '" title="Table ' + t.table +
        ' : ' + t.count + ' sur ' + par + '"><span class="table-num">' + t.table +
        '</span><span class="table-nb">' + t.count + '/' + par + '</span></div>';
    }).join('');

    // Par jour (30 derniers jours d'inscription)
    var jours = (r.parJour || []).slice(-30);
    barres('liste-jours', jours.map(function (j) {
      var d = String(j.jour);
      return { nom: d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4), valeur: j.total };
    }), 'Aucune inscription pour le moment.');

    var h = new Date();
    $('maj-heure').textContent = 'Mis à jour à ' +
      ('0' + h.getHours()).slice(-2) + ':' + ('0' + h.getMinutes()).slice(-2);
  }

  /* ==========================================================
     4. LISTE DES INSCRITS
     ========================================================== */
  function chargerListe(force) {
    var recente = etat.liste && (Date.now() - etat.listeHeure < 30000);
    if (recente && !force) { remplirFiltreDistrict(); appliquerFiltres(); return; }

    var btn = $('btn-liste-actualiser');
    occupe(btn, true, 'Actualisation…');
    PC.post({ action: 'list', password: session.mdp }).then(function (r) {
      occupe(btn, false);
      if (sessionInvalide(r)) return;
      if (r && r.ok) {
        cacherErreur($('liste-erreur'));
        etat.liste = r.inscrits || [];
        etat.listeHeure = Date.now();
        remplirFiltreDistrict();
        appliquerFiltres();
      } else {
        montrerErreur($('liste-erreur'), (r && r.error) || 'Impossible de charger la liste.');
      }
    });
  }

  function remplirFiltreDistrict() {
    var sel = $('i-district');
    var courant = sel.value;
    var vus = {}, noms = [];
    (etat.liste || []).forEach(function (p) {
      if (p.district && !vus[p.district]) { vus[p.district] = true; noms.push(p.district); }
    });
    noms.sort();
    sel.innerHTML = '<option value="">Tous</option>' + noms.map(function (n) {
      return '<option value="' + esc(n) + '">' + esc(n) + '</option>';
    }).join('');
    if (courant && vus[courant]) sel.value = courant;
  }

  function appliquerFiltres() {
    if (!etat.liste) return;
    var mots = sansAccent($('i-recherche').value).trim().split(/\s+/).filter(Boolean);
    var genre = $('i-genre').value;
    var district = $('i-district').value;
    var presence = $('i-presence').value;
    var tableTxt = $('i-table').value.trim();
    var tableNum = tableTxt === '' ? null : parseInt(tableTxt, 10);

    etat.filtrees = etat.liste.filter(function (p) {
      if (genre && p.genre !== genre) return false;
      if (district && p.district !== district) return false;
      if (presence === 'oui' && !p.present) return false;
      if (presence === 'non' && p.present) return false;
      if (tableNum !== null && !isNaN(tableNum) && p.table !== tableNum) return false;
      if (mots.length) {
        var foin = sansAccent([p.nom, p.prenoms, p.code, p.whatsapp, p.n].join(' '));
        for (var i = 0; i < mots.length; i++) if (foin.indexOf(mots[i]) < 0) return false;
      }
      return true;
    });
    etat.limite = TAILLE_PAGE;
    rendreListe();
  }

  function ligneInscrit(p) {
    var wa = PC.lienWhatsApp(p, EV);
    var presence = p.present
      ? '<span class="etat etat-present">Présent</span>' +
        (p.arrivee ? '<span class="etat-heure">' + esc(PC.heureSeule(p.arrivee)) + '</span>' : '')
      : '<span class="etat etat-attendu">Attendu(e)</span>';
    return '<tr>' +
      '<td data-label="N°">' + esc(p.n) + '</td>' +
      '<td data-label="Nom" class="cel-nom"><strong>' + esc(p.nom) + '</strong> ' + esc(p.prenoms) + '</td>' +
      '<td data-label="Genre">' + esc(p.genre) + '</td>' +
      '<td data-label="District">' + esc(p.district) +
        (p.assemblee ? '<span class="cel-sous">' + esc(p.assemblee) + '</span>' : '') + '</td>' +
      '<td data-label="WhatsApp">' + esc(numeroAffiche(p.whatsapp)) + '</td>' +
      '<td data-label="Table">' + esc(p.table) + '</td>' +
      '<td data-label="Code"><span class="code">' + esc(p.code) + '</span></td>' +
      '<td data-label="Présence">' + presence + '</td>' +
      '<td class="cel-action"><a class="bouton bouton-contour bouton-petit" href="' + esc(wa) +
        '" target="_blank" rel="noopener" aria-label="Renvoyer l’invitation à ' + esc(nomComplet(p)) +
        ' sur WhatsApp">Renvoyer</a></td>' +
    '</tr>';
  }

  function rendreListe() {
    var total = etat.liste ? etat.liste.length : 0;
    var L = etat.filtrees;
    var affichees = L.slice(0, etat.limite);

    $('i-corps').innerHTML = affichees.map(ligneInscrit).join('');
    $('i-tableau').parentNode.hidden = (L.length === 0);

    var filtre = L.length !== total;
    $('i-compte').textContent = L.length + ' ' + pl(L.length, 'inscrit', 'inscrits') +
      (filtre ? ' sur ' + total : '');

    var vide = $('i-vide');
    if (L.length === 0) {
      vide.textContent = total === 0 ? 'Aucune inscription pour le moment.'
                                     : 'Aucun inscrit ne correspond à cette recherche.';
      vide.hidden = false;
    } else vide.hidden = true;

    $('i-suite').hidden = !(L.length > etat.limite);
  }

  function reinitialiserFiltres() {
    $('i-recherche').value = '';
    $('i-genre').value = '';
    $('i-district').value = '';
    $('i-presence').value = '';
    $('i-table').value = '';
    appliquerFiltres();
  }

  /* ---------- Export CSV ---------- */
  function cellule(v) {
    var s = String(v === null || v === undefined ? '' : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;      // évite l'exécution de formules dans Excel
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function exporter() {
    var L = etat.filtrees;
    if (!L.length) { montrerErreur($('liste-erreur'), 'Aucune ligne à exporter.'); return; }
    cacherErreur($('liste-erreur'));

    var lignes = [[
      'N°', 'Code', "Date d'inscription", 'Nom', 'Prénoms', 'Genre', 'District',
      'Assemblée', 'WhatsApp', 'Table', 'Présent', "Heure d'arrivée"
    ].map(cellule).join(';')];

    L.forEach(function (p) {
      lignes.push([
        cellule(p.n), cellule(p.code), cellule(p.date), cellule(p.nom), cellule(p.prenoms),
        cellule(p.genre), cellule(p.district), cellule(p.assemblee),
        '"=""' + PC.chiffres(p.whatsapp) + '"""',       // garde le numéro entier dans Excel
        cellule(p.table), cellule(p.present ? 'Oui' : 'Non'), cellule(p.arrivee)
      ].join(';'));
    });

    var blob = new Blob(['\uFEFF' + lignes.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = '24PC-inscrits-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  /* ==========================================================
     5. CONTRÔLE D'ENTRÉE
     ========================================================== */
  function reinitialiserFiche() {
    var f = $('c-fiche');
    f.className = 'fiche fiche-attente';
    f.innerHTML = '<p class="fiche-attente-texte">Le résultat du contrôle s’affichera ici.</p>';
  }

  function ficheAttente(texte) {
    var f = $('c-fiche');
    f.className = 'fiche fiche-attente';
    f.innerHTML = '<p class="fiche-attente-texte">' + esc(texte) + '</p>';
  }

  function afficherFiche(type, p, r) {
    var f = $('c-fiche');
    if (type === 'erreur') {
      var titre = (r && r.reseau) ? 'Connexion impossible'
        : (r && /^Code inconnu/i.test(r.error || '')) ? 'Code non reconnu'
        : 'Contrôle impossible';
      f.className = 'fiche fiche-erreur';
      f.innerHTML = '<p class="fiche-statut">' + esc(titre) + '</p>' +
        '<p class="fiche-message">' + esc((r && r.error) || 'Une erreur est survenue.') + '</p>';
      return;
    }

    var deja = (type === 'deja');
    f.className = 'fiche ' + (deja ? 'fiche-deja' : 'fiche-ok');
    f.innerHTML =
      '<p class="fiche-statut">' + (deja ? 'Déjà entré(e)' : 'Entrée validée') + '</p>' +
      (deja && p.arrivee ? '<p class="fiche-message">Arrivée enregistrée le ' + esc(PC.dateHeure(p.arrivee)) + '</p>' : '') +
      '<div class="fiche-corps">' +
        photoHtml(p, 'fiche-photo') +
        '<div class="fiche-identite">' +
          '<h2>' + esc(p.prenoms) + '</h2>' +
          '<p class="fiche-nom">' + esc(p.nom) + '</p>' +
          '<p class="fiche-detail">' + esc(p.genre) + ' · ' + esc(p.district) +
            (p.assemblee ? ' · ' + esc(p.assemblee) : '') + '</p>' +
        '</div>' +
      '</div>' +
      '<div class="fiche-pied">' +
        '<div class="fiche-table"><span>Table</span><strong>' + esc(p.table) + '</strong></div>' +
        '<p class="fiche-code">' + esc(p.code) + '</p>' +
      '</div>';
  }

  function extraireCode(texte) {
    var t = String(texte || '').trim();
    var m = /24PC-[A-Z0-9]{5}/i.exec(t);
    return m ? m[0].toUpperCase() : t;
  }

  function valider(code) {
    if (enTraitement) return Promise.resolve();
    enTraitement = true;
    ficheAttente('Vérification en cours…');
    return PC.post({ action: 'checkin', password: session.mdp, code: code }).then(function (r) {
      enTraitement = false;
      if (sessionInvalide(r)) return;
      if (r && r.ok && r.personne) {
        if (r.deja) {
          afficherFiche('deja', r.personne);
          vibrer([200, 100, 200]);
        } else {
          etat.validees++;
          $('c-compteur').textContent = 'Entrées validées sur cet appareil : ' + etat.validees;
          afficherFiche('ok', r.personne);
          vibrer(120);
        }
        etat.listeHeure = 0;     // la liste sera rechargée à la prochaine ouverture
      } else {
        afficherFiche('erreur', null, r);
        vibrer([300, 100, 300]);
      }
      $('c-fiche').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  }

  function vibrer(motif) { try { if (navigator.vibrate) navigator.vibrate(motif); } catch (e) {} }

  /* ---------- Saisie du code ---------- */
  function soumettreCode(e) {
    e.preventDefault();
    var champ = $('c-code');
    var code = extraireCode(champ.value);
    if (!code) { champ.focus(); return; }
    var btn = $('btn-code');
    btn.disabled = true;
    valider(code).then(function () {
      btn.disabled = false;
      champ.value = '';
      champ.focus();
    });
  }

  /* ---------- Recherche par nom ---------- */
  function rechercher(e) {
    e.preventDefault();
    var zone = $('c-resultats');
    var q = $('c-nom').value.trim();
    if (q.length < 2) { zone.innerHTML = '<p class="vide">Saisissez au moins 2 caractères.</p>'; return; }

    var btn = $('btn-nom');
    occupe(btn, true, 'Recherche…');
    PC.post({ action: 'search', password: session.mdp, q: q }).then(function (r) {
      occupe(btn, false);
      if (sessionInvalide(r)) return;
      if (!(r && r.ok)) {
        zone.innerHTML = '<p class="vide">' + esc((r && r.error) || 'Recherche impossible.') + '</p>';
        return;
      }
      var L = r.resultats || [];
      if (!L.length) { zone.innerHTML = '<p class="vide">Aucun inscrit trouvé.</p>'; return; }
      zone.innerHTML = '<ul class="resultat-liste">' + L.map(function (p) {
        return '<li class="resultat">' +
          photoHtml(p, 'resultat-photo') +
          '<div class="resultat-texte">' +
            '<strong>' + esc(p.prenoms) + ' ' + esc(p.nom) + '</strong>' +
            '<span>Table ' + esc(p.table) + ' · ' + esc(p.code) + '</span>' +
            '<span>' + esc(p.district) + (p.assemblee ? ' · ' + esc(p.assemblee) : '') + '</span>' +
            (p.present ? '<span class="etat etat-present">Déjà entré(e)</span>' : '') +
          '</div>' +
          '<button type="button" class="bouton ' + (p.present ? 'bouton-contour' : 'bouton-rouge') +
            ' bouton-petit" data-code="' + esc(p.code) + '">' +
            (p.present ? 'Voir la fiche' : 'Valider l’entrée') + '</button>' +
        '</li>';
      }).join('') + '</ul>';
    });
  }

  /* ---------- Scan par caméra ---------- */
  function messageScan(texte) { $('scan-message').textContent = texte; }

  function surScan(texte) {
    var code = extraireCode(texte);
    var t = Date.now();
    if (!code || enTraitement) return;
    // Même QR code toujours devant la caméra : on l'ignore (évite le faux « Déjà entré(e) »)
    if (code === derniere.code && t - derniere.t < 8000) { derniere.t = t; return; }
    derniere = { code: code, t: t };
    valider(code);
  }

  function demarrerScan() {
    if (typeof Html5Qrcode === 'undefined') {
      messageScan('Le lecteur de QR code n’a pas pu être chargé. Vérifiez la connexion, rechargez la page, ou utilisez la saisie du code.');
      return;
    }
    var btn = $('btn-scan');
    btn.disabled = true;
    messageScan('Démarrage de la caméra…');
    $('scan-zone').hidden = false;

    var s = new Html5Qrcode('lecteur');
    scanner = s;
    s.start(
      { facingMode: 'environment' },
      {
        fps: 10,
        qrbox: function (w, h) {
          var c = Math.floor(Math.min(w, h) * 0.7);
          return { width: c, height: c };
        }
      },
      surScan,
      function () {}
    ).then(function () {
      btn.hidden = true;
      btn.disabled = false;
      $('btn-scan-stop').hidden = false;
      messageScan('Placez le QR code devant la caméra.');
    }).catch(function (err) {
      scanner = null;
      try { s.clear(); } catch (e) {}
      $('scan-zone').hidden = true;
      btn.disabled = false;
      var texte = String(err || '');
      if (/NotAllowed|Permission|denied/i.test(texte)) {
        messageScan('Accès à la caméra refusé. Dans Safari, autorisez la caméra pour ce site (menu « aA » de la barre d’adresse, puis Réglages du site), puis réessayez.');
      } else if (/NotFound|Requested device not found/i.test(texte)) {
        messageScan('Aucune caméra détectée sur cet appareil. Utilisez la saisie du code ou la recherche par nom.');
      } else {
        messageScan('La caméra n’a pas pu démarrer. Utilisez la saisie du code ou la recherche par nom.');
      }
    });
  }

  function arreterScan() {
    var s = scanner;
    scanner = null;
    $('scan-zone').hidden = true;
    $('btn-scan-stop').hidden = true;
    $('btn-scan').hidden = false;
    $('btn-scan').disabled = false;
    messageScan('La caméra ne s’active qu’à votre demande. Le navigateur vous demandera l’autorisation.');
    if (!s) return;
    try {
      s.stop().then(function () { try { s.clear(); } catch (e) {} }).catch(function () {});
    } catch (e) {}
  }

  /* ==========================================================
     6. DÉMARRAGE
     ========================================================== */
  PC.pret(function () {
    $('form-connexion').addEventListener('submit', connexion);
    $('btn-deconnexion').addEventListener('click', function () { deconnecter(''); });

    $('onglets').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button[data-vue]') : null;
      if (b) afficherVue(b.getAttribute('data-vue'));
    });

    $('btn-actualiser').addEventListener('click', function () { chargerStats(false); });
    $('btn-liste-actualiser').addEventListener('click', function () { chargerListe(true); });
    $('btn-export').addEventListener('click', exporter);

    ['i-recherche', 'i-table'].forEach(function (id) { $(id).addEventListener('input', appliquerFiltres); });
    ['i-genre', 'i-district', 'i-presence'].forEach(function (id) { $(id).addEventListener('change', appliquerFiltres); });
    $('i-reset').addEventListener('click', reinitialiserFiltres);
    $('i-plus').addEventListener('click', function () { etat.limite += TAILLE_PAGE; rendreListe(); });

    $('btn-scan').addEventListener('click', demarrerScan);
    $('btn-scan-stop').addEventListener('click', arreterScan);
    $('form-code').addEventListener('submit', soumettreCode);
    $('form-nom').addEventListener('submit', rechercher);
    $('c-resultats').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button[data-code]') : null;
      if (b) valider(b.getAttribute('data-code'));
    });

    reprendreSession();
  });
})();