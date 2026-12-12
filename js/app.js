/* ==========================================================
   24 POUR CHRIST – ÉDITION 2026
   Site public : affichage, inscription, invitation
   ========================================================== */
(function () {
  'use strict';

  var PC = window.PC;
  var qs = PC.qs, esc = PC.esc;

  var EV = {};                 // informations de l'événement (venues du Sheet)
  var infosChargees = false;
  var photoData = '';          // photo recadrée (data URL)
  var photoEnCours = null;     // promesse de traitement de la photo
  var envoiEnCours = false;
  var dernierFocus = null;
  var jetonDessin = 0;

  var ROUGE = '#7D0000', OR = '#E3BA46';

  function $(id) { return document.getElementById(id); }

  function montrerErreur(el, msg) {
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
  }
  function cacherErreur(el) { if (el) { el.hidden = true; el.textContent = ''; } }

  function occupe(btn, oui, texteEnCours) {
    if (!btn) return;
    if (oui) {
      btn.setAttribute('data-texte', btn.textContent);
      btn.textContent = texteEnCours;
      btn.disabled = true;
      btn.classList.add('occupe');
    } else {
      var t = btn.getAttribute('data-texte');
      if (t) btn.textContent = t;
      btn.disabled = false;
      btn.classList.remove('occupe');
    }
  }

  /* ==========================================================
     1. INFORMATIONS DE L'ÉVÉNEMENT
     ========================================================== */
  function chargerInfos(essai) {
    essai = essai || 0;
    PC.infos().then(function (r) {
      if (r && r.ok) {
        infosChargees = true;
        appliquer(r);
      } else {
        var sel = $('f-district');
        if (sel && !infosChargees) {
          sel.innerHTML = '<option value="">Impossible de charger la liste, nouvelle tentative…</option>';
        }
        if (essai < 8) setTimeout(function () { chargerInfos(essai + 1); }, 6000);
        else if (sel) sel.innerHTML = '<option value="">Liste indisponible, rechargez la page</option>';
      }
    });
  }

  function appliquer(r) {
    EV = r.evenement || {};
    afficherAnnonce(EV.annonce);
    afficherEvenement(EV);
    afficherProgramme(r.programme || []);
    afficherDressCode(EV);
    afficherPartenaires(r.partenaires || []);
    afficherContacts(EV);
    remplirDistricts(r.districts || []);
    afficherEtatInscriptions(r.inscriptions || {});
    demarrerCompte(EV);
  }

  function afficherAnnonce(texte) {
    var bloc = $('annonce');
    if (!bloc) return;
    if (texte) { $('annonce-texte').textContent = texte; bloc.hidden = false; }
    else bloc.hidden = true;
  }

  function mettre(id, texte) {
    var el = $(id);
    if (el && texte) el.textContent = texte;
  }

  function afficherEvenement(ev) {
    var date = PC.majuscule(PC.dateLongue(ev.date));
    mettre('hero-date', date);
    mettre('ev-date', date);
    mettre('hero-heure', ev.heure);
    mettre('ev-heure', ev.heure);
    mettre('hero-lieu', ev.lieu);
    mettre('ev-lieu', ev.lieu);
    mettre('hero-adresse', ev.adresse);
    mettre('ev-adresse', ev.adresse);
  }

  /* ---------- Compte à rebours ---------- */
  var minuteurCompte = null;
  function demarrerCompte(ev) {
    var cible = PC.instantEvenement(ev.date, ev.heure);
    var bloc = $('compte');
    if (!cible) { if (bloc) bloc.hidden = true; return; }
    if (minuteurCompte) clearInterval(minuteurCompte);

    function deux(n) { return (n < 10 ? '0' : '') + n; }
    function tic() {
      var r = PC.resteAvant(cible);
      if (r.fini) {
        bloc.hidden = true;
        $('compte-fin').hidden = false;
        clearInterval(minuteurCompte);
        return;
      }
      bloc.hidden = false;
      $('compte-fin').hidden = true;
      $('cd-jours').textContent = r.jours;
      $('cd-heures').textContent = deux(r.heures);
      $('cd-minutes').textContent = deux(r.minutes);
      $('cd-secondes').textContent = deux(r.secondes);
    }
    tic();
    minuteurCompte = setInterval(tic, 1000);
  }

  /* ---------- Programme ---------- */
  function afficherProgramme(liste) {
    var ol = $('liste-programme');
    if (!ol || !liste.length) return;
    ol.innerHTML = liste.map(function (e) {
      return '<li><div class="programme-corps">' +
        (e.heure ? '<span class="programme-heure">' + esc(e.heure) + '</span>' : '') +
        '<h3>' + esc(e.titre) + '</h3>' +
        (e.description ? '<p>' + esc(e.description) + '</p>' : '') +
        '</div></li>';
    }).join('');
  }

  /* ---------- Dress code ---------- */
  function afficherDressCode(ev) {
    var h = $('dc-hommes-bloc'), f = $('dc-femmes-bloc'), n = $('dc-note');
    if (ev.dresscodeHommes) { $('dc-hommes').textContent = ev.dresscodeHommes; h.hidden = false; } else h.hidden = true;
    if (ev.dresscodeFemmes) { $('dc-femmes').textContent = ev.dresscodeFemmes; f.hidden = false; } else f.hidden = true;
    if (ev.dresscodeNote) { n.textContent = ev.dresscodeNote; n.hidden = false; } else n.hidden = true;

    var bloc = $('dc-visuel-bloc'), img = $('dc-visuel'), dc = $('dc');
    var visuel = ev.dresscodeVisuel ? String(ev.dresscodeVisuel).trim() : '';
    if (visuel) {
      var src = /^https?:/i.test(visuel) ? visuel : 'images/' + visuel;
      img.onerror = function () { bloc.hidden = true; dc.classList.remove('dc-avec-visuel'); };
      img.onload = function () { bloc.hidden = false; dc.classList.add('dc-avec-visuel'); };
      img.src = src;
      if (img.complete && img.naturalWidth > 0) {
        bloc.hidden = false;
        dc.classList.add('dc-avec-visuel');
      }
    } else {
      bloc.hidden = true;
      dc.classList.remove('dc-avec-visuel');
    }
  }

  /* ---------- Partenaires (carrousel centré infini) ---------- */
  var detruireCarrouselPartenaires = null;

  function creerTuilePartenaire(p, estClone) {
    var li = document.createElement('li');
    if (estClone) li.setAttribute('aria-hidden', 'true');
    var lien = /^https?:\/\//i.test(p.lien || '');
    var tuile = document.createElement(lien ? 'a' : 'div');
    tuile.className = 'partenaire-tuile';
    if (lien) {
      tuile.href = p.lien;
      tuile.target = '_blank';
      tuile.rel = 'noopener';
      tuile.setAttribute('aria-label', p.nom);
      if (estClone) tuile.tabIndex = -1;
    }
    function texte() {
      tuile.innerHTML = '';
      var s = document.createElement('span');
      s.className = 'partenaire-texte';
      s.textContent = p.nom;
      tuile.appendChild(s);
    }
    if (p.logo) {
      var img = document.createElement('img');
      img.alt = estClone ? '' : p.nom;
      img.draggable = false;
      img.addEventListener('error', texte);
      img.src = 'images/partenaires/' + p.logo;
      tuile.appendChild(img);
    } else {
      texte();
    }
    li.appendChild(tuile);
    return li;
  }

  function afficherPartenaires(liste) {
    var section = $('partenaires');
    var carrousel = $('carrousel-partenaires');
    var fenetre = $('fenetre-partenaires');
    var ul = $('liste-partenaires');
    var indicateurs = $('indicateurs-partenaires');
    if (!section || !ul) return;

    if (detruireCarrouselPartenaires) {
      detruireCarrouselPartenaires();
      detruireCarrouselPartenaires = null;
    }

    ul.innerHTML = '';
    if (indicateurs) indicateurs.innerHTML = '';
    ul.style.transform = '';
    ul.classList.remove('sans-transition');
    if (fenetre) fenetre.classList.remove('est-unique');

    if (!liste.length) {
      section.hidden = true;
      return;
    }

    var n = liste.length;
    if (n === 1) {
      var seul = creerTuilePartenaire(liste[0], false);
      seul.classList.add('est-centre');
      ul.appendChild(seul);
      if (fenetre) fenetre.classList.add('est-unique');
      if (indicateurs) indicateurs.hidden = true;
      section.hidden = false;
      return;
    }

    var CLONES = 2;
    var i, idx;
    for (i = -CLONES; i < n + CLONES; i++) {
      idx = ((i % n) + n) % n;
      var estClone = i < 0 || i >= n;
      var item = creerTuilePartenaire(liste[idx], estClone);
      item.setAttribute('data-pos', String(i + CLONES));
      ul.appendChild(item);
    }

    var boutons = [];
    if (indicateurs) {
      indicateurs.hidden = false;
      for (i = 0; i < n; i++) {
        var b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('aria-label', 'Afficher ' + (liste[i].nom || ('partenaire ' + (i + 1))));
        b.setAttribute('data-index', String(i));
        indicateurs.appendChild(b);
        boutons.push(b);
      }
    }

    section.hidden = false;

    var items = Array.prototype.slice.call(ul.children);
    var pos = CLONES;
    var timer = null;
    var enPause = false;
    var enGlissement = false;
    var glisseBloqueClic = false;
    var DELAI = 2400;

    function indexReel() {
      return (((pos - CLONES) % n) + n) % n;
    }

    function majEtats() {
      var reel = indexReel();
      for (var k = 0; k < items.length; k++) {
        var li = items[k];
        var d = k - pos;
        li.classList.toggle('est-centre', d === 0);
        li.classList.toggle('est-cote', d === -1 || d === 1);
      }
      for (var j = 0; j < boutons.length; j++) {
        if (j === reel) boutons[j].setAttribute('aria-current', 'true');
        else boutons[j].removeAttribute('aria-current');
      }
    }

    function calculerDecalage(decalagePx) {
      var fenW = fenetre ? fenetre.clientWidth : ul.parentNode.clientWidth;
      var itemW = items[0] ? items[0].offsetWidth : 140;
      var style = window.getComputedStyle(ul);
      var gap = parseFloat(style.columnGap || style.gap) || 0;
      var pas = itemW + gap;
      return (fenW / 2) - (pos * pas + itemW / 2) + (decalagePx || 0);
    }

    function positionner(sansAnim, decalagePx) {
      if (sansAnim) ul.classList.add('sans-transition');
      majEtats();
      ul.style.transform = 'translate3d(' + calculerDecalage(decalagePx).toFixed(2) + 'px, 0, 0)';
      if (sansAnim) {
        void ul.offsetWidth;
        ul.classList.remove('sans-transition');
      }
    }

    function recalerSiClone() {
      if (pos >= CLONES + n) {
        pos -= n;
        positionner(true);
      } else if (pos < CLONES) {
        pos += n;
        positionner(true);
      }
    }

    function allerA(nouvellePos) {
      recalerSiClone();
      var cible = nouvellePos;
      if (cible < 1) cible = 1;
      if (cible > items.length - 2) cible = items.length - 2;
      pos = cible;
      positionner(false);
    }

    function suivant() {
      recalerSiClone();
      pos += 1;
      positionner(false);
    }

    function precedent() {
      recalerSiClone();
      pos -= 1;
      positionner(false);
    }

    function arreterAuto() {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    }

    function demarrerAuto() {
      arreterAuto();
      if (enPause || document.hidden) return;
      timer = setInterval(suivant, DELAI);
    }

    function onTransitionEnd(e) {
      if (e.target !== ul || e.propertyName !== 'transform') return;
      recalerSiClone();
    }

    function onMouseEnter() {
      enPause = true;
      arreterAuto();
    }

    function onMouseLeave() {
      enPause = false;
      demarrerAuto();
    }

    function onFocusIn() {
      enPause = true;
      arreterAuto();
    }

    function onFocusOut(e) {
      if (carrousel && e.relatedTarget && carrousel.contains(e.relatedTarget)) return;
      enPause = false;
      demarrerAuto();
    }

    function onClickPiste(e) {
      if (glisseBloqueClic) {
        e.preventDefault();
        glisseBloqueClic = false;
        return;
      }
      var li = e.target && e.target.closest ? e.target.closest('li') : null;
      if (!li || !ul.contains(li)) return;
      if (li.classList.contains('est-cote')) {
        e.preventDefault();
        var k = items.indexOf(li);
        if (k !== -1) {
          allerA(k);
          demarrerAuto();
        }
      }
    }

    function onClickIndicateurs(e) {
      var btn = e.target && e.target.closest ? e.target.closest('button[data-index]') : null;
      if (!btn) return;
      var cibleIdx = parseInt(btn.getAttribute('data-index'), 10);
      if (isNaN(cibleIdx)) return;
      recalerSiClone();
      pos = CLONES + cibleIdx;
      positionner(false);
      demarrerAuto();
    }

    // Gestion tactile sur mobile (glissement horizontal sans gêner le scroll vertical)
    var debutX = 0, debutY = 0, dx = 0;
    var axeHorizontal = null;

    function onTouchStart(e) {
      if (!e.touches || e.touches.length !== 1) return;
      recalerSiClone();
      debutX = e.touches[0].clientX;
      debutY = e.touches[0].clientY;
      dx = 0;
      axeHorizontal = null;
      enGlissement = true;
      enPause = true;
      arreterAuto();
    }

    function onTouchMove(e) {
      if (!enGlissement || !e.touches || e.touches.length !== 1) return;
      var curX = e.touches[0].clientX;
      var curY = e.touches[0].clientY;
      dx = curX - debutX;
      var dy = curY - debutY;
      if (axeHorizontal === null) {
        if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
          axeHorizontal = Math.abs(dx) > Math.abs(dy);
        }
      }
      if (axeHorizontal) {
        if (e.cancelable) e.preventDefault();
        ul.classList.add('sans-transition');
        ul.style.transform = 'translate3d(' + calculerDecalage(dx).toFixed(2) + 'px, 0, 0)';
      }
    }

    function finTactile() {
      if (!enGlissement) return;
      enGlissement = false;
      ul.classList.remove('sans-transition');
      if (axeHorizontal) {
        if (Math.abs(dx) > 10) glisseBloqueClic = true;
        if (dx < -35) suivant();
        else if (dx > 35) precedent();
        else positionner(false);
      }
      enPause = false;
      demarrerAuto();
    }

    function onVisibility() {
      if (document.hidden) arreterAuto();
      else demarrerAuto();
    }

    function onResize() {
      positionner(true);
    }

    ul.addEventListener('transitionend', onTransitionEnd);
    ul.addEventListener('click', onClickPiste);
    if (indicateurs) indicateurs.addEventListener('click', onClickIndicateurs);
    if (carrousel) {
      carrousel.addEventListener('mouseenter', onMouseEnter);
      carrousel.addEventListener('mouseleave', onMouseLeave);
      carrousel.addEventListener('focusin', onFocusIn);
      carrousel.addEventListener('focusout', onFocusOut);
    }
    if (fenetre) {
      fenetre.addEventListener('touchstart', onTouchStart, { passive: true });
      fenetre.addEventListener('touchmove', onTouchMove, { passive: false });
      fenetre.addEventListener('touchend', finTactile, { passive: true });
      fenetre.addEventListener('touchcancel', finTactile, { passive: true });
    }
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('resize', onResize);

    // Placement initial immédiat (sans saut) puis lancement du défilement
    positionner(true);
    demarrerAuto();

    detruireCarrouselPartenaires = function () {
      arreterAuto();
      ul.removeEventListener('transitionend', onTransitionEnd);
      ul.removeEventListener('click', onClickPiste);
      if (indicateurs) indicateurs.removeEventListener('click', onClickIndicateurs);
      if (carrousel) {
        carrousel.removeEventListener('mouseenter', onMouseEnter);
        carrousel.removeEventListener('mouseleave', onMouseLeave);
        carrousel.removeEventListener('focusin', onFocusIn);
        carrousel.removeEventListener('focusout', onFocusOut);
      }
      if (fenetre) {
        fenetre.removeEventListener('touchstart', onTouchStart);
        fenetre.removeEventListener('touchmove', onTouchMove);
        fenetre.removeEventListener('touchend', finTactile);
        fenetre.removeEventListener('touchcancel', finTactile);
      }
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('resize', onResize);
    };
  }

  /* ---------- Contacts ---------- */
  function afficherContacts(ev) {
    [[ev.contact1, 'ct-1'], [ev.contact2, 'ct-2']].forEach(function (c) {
      var lien = $(c[1]), wa = $(c[1] + '-wa');
      if (!lien) return;
      var li = lien.parentNode;
      if (!c[0]) { li.hidden = true; return; }
      li.hidden = false;
      lien.textContent = PC.formatIntl(c[0]);
      lien.href = PC.lienTel(c[0]);
      wa.href = 'https://wa.me/225' + PC.numeroLocal(c[0]);
    });
  }

  /* ==========================================================
     2. ÉTAT DES INSCRIPTIONS
     ========================================================== */
  function afficherEtatInscriptions(ins) {
    if (ins.ouvertes === false) {
      var raison = ins.raison;
      var texte = raison === 'complet' ? 'Toutes les places sont prises.'
        : raison === 'date' ? 'La date limite d’inscription est dépassée.'
        : 'Les inscriptions sont momentanément closes.';
      fermerInscriptions(texte);
    } else {
      $('ins-fermee').hidden = true;
      $('form-inscription').hidden = false;
      $('ins-chapeau').hidden = false;
    }
  }

  function fermerInscriptions(texte) {
    $('form-inscription').hidden = true;
    $('ins-chapeau').hidden = true;
    $('ins-fermee-texte').textContent = texte +
      ' Si vous êtes déjà inscrit(e), retrouvez votre invitation dans la rubrique « Déjà inscrit(e) ? » ci-dessous.';
    $('ins-fermee').hidden = false;
  }

  /* ==========================================================
     3. DISTRICTS ET ASSEMBLÉES
     ========================================================== */
  var districts = [];

  function remplirDistricts(liste) {
    districts = liste;
    var sel = $('f-district');
    var courant = sel.value;
    var html = '<option value="">Choisissez votre district</option>';
    liste.forEach(function (d) {
      html += '<option value="' + esc(d.district) + '">' + esc(d.district) + '</option>';
    });
    sel.innerHTML = html;
    if (courant) sel.value = courant;
    majAssemblees();
  }

  function majAssemblees() {
    var nom = $('f-district').value;
    var d = districts.filter(function (x) { return x.district === nom; })[0];
    var champ = $('champ-assemblee'), sel = $('f-assemblee');
    if (d && d.assemblees && d.assemblees.length) {
      var html = '<option value="">Choisissez votre assemblée</option>';
      d.assemblees.forEach(function (a) {
        html += '<option value="' + esc(a) + '">' + esc(a) + '</option>';
      });
      sel.innerHTML = html;
      champ.hidden = false;
    } else {
      sel.innerHTML = '<option value=""></option>';
      champ.hidden = true;
    }
  }

  /* ==========================================================
     4. PHOTO (recadrage carré 480 px dans le navigateur)
     ========================================================== */
  function traiterPhoto(fichier) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(fichier);
      var img = new Image();
      img.onload = function () {
        try {
          var cote = Math.min(img.naturalWidth, img.naturalHeight);
          var sx = (img.naturalWidth - cote) / 2;
          // photos en portrait : on garde le haut (visage) plutôt que le centre exact
          var sy = (img.naturalHeight - cote) * 0.25;
          var c = document.createElement('canvas');
          c.width = 480; c.height = 480;
          var g = c.getContext('2d');
          g.fillStyle = '#FFFFFF';
          g.fillRect(0, 0, 480, 480);
          g.drawImage(img, sx, sy, cote, cote, 0, 0, 480, 480);
          var q = 0.86, data = c.toDataURL('image/jpeg', q);
          while (data.length > 400000 && q > 0.4) { q -= 0.1; data = c.toDataURL('image/jpeg', q); }
          URL.revokeObjectURL(url);
          resolve(data);
        } catch (e) { URL.revokeObjectURL(url); reject(e); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('lecture')); };
      img.src = url;
    });
  }

  function retirerPhoto() {
    photoData = '';
    photoEnCours = null;
    $('f-photo').value = '';
    var ap = $('photo-apercu');
    ap.style.backgroundImage = '';
    ap.classList.remove('a-photo');
    $('photo-retirer').hidden = true;
    $('photo-choisir').textContent = 'Ajouter une photo';
  }

  function initPhoto() {
    $('f-photo').addEventListener('change', function () {
      var f = this.files && this.files[0];
      if (!f) return;
      cacherErreur($('form-erreur'));
      photoEnCours = traiterPhoto(f).then(function (data) {
        photoData = data;
        var ap = $('photo-apercu');
        ap.style.backgroundImage = 'url(' + data + ')';
        ap.classList.add('a-photo');
        $('photo-retirer').hidden = false;
        $('photo-choisir').textContent = 'Changer la photo';
      }).catch(function () {
        retirerPhoto();
        montrerErreur($('form-erreur'),
          'Cette image ne peut pas être lue. Choisissez une autre photo (JPEG ou PNG), ou continuez sans photo.');
      });
    });
    $('photo-retirer').addEventListener('click', retirerPhoto);
  }

  /* ==========================================================
     5. INSCRIPTION
     ========================================================== */
  function numeroValide(brut) {
    var s = String(brut || '').replace(/[\s.\-()]/g, '');
    var intl = false;
    if (s.indexOf('+') === 0) { intl = true; s = s.slice(1); }
    else if (s.indexOf('00') === 0) { intl = true; s = s.slice(2); }
    if (!/^\d+$/.test(s)) return false;
    if (intl) return s.length >= 8 && s.length <= 15;
    return s.length === 10 || (s.length === 13 && s.indexOf('225') === 0);
  }

  function verifier() {
    var nom = $('f-nom'), pre = $('f-prenoms'), dis = $('f-district'), ass = $('f-assemblee'),
        wa = $('f-whatsapp'), cons = $('f-consentement');
    var genre = document.querySelector('input[name="genre"]:checked');

    [nom, pre, dis, ass, wa].forEach(function (c) { c.removeAttribute('aria-invalid'); });

    if (!nom.value.trim()) return { champ: nom, message: 'Veuillez saisir votre nom.' };
    if (!pre.value.trim()) return { champ: pre, message: 'Veuillez saisir vos prénoms.' };
    if (!genre) return { champ: document.querySelector('input[name="genre"]'), message: 'Veuillez indiquer si vous êtes un homme ou une femme.' };
    if (!dis.value) return { champ: dis, message: 'Veuillez choisir votre district.' };
    if (!$('champ-assemblee').hidden && !ass.value) return { champ: ass, message: 'Veuillez choisir votre assemblée.' };
    if (!numeroValide(wa.value)) return { champ: wa, message: 'Numéro WhatsApp invalide. Exemple : 07 00 00 00 00' };
    if (!cons.checked) return { champ: cons, message: 'Vous devez accepter les conditions pour vous inscrire.' };
    return null;
  }

  function envoyerInscription(e) {
    e.preventDefault();
    if (envoiEnCours) return;
    var zone = $('form-erreur');
    cacherErreur(zone);

    if (!infosChargees) {
      montrerErreur(zone, 'La page est encore en cours de chargement. Patientez quelques secondes puis réessayez.');
      chargerInfos();
      return;
    }

    var probleme = verifier();
    if (probleme) {
      if (probleme.champ.type !== 'radio' && probleme.champ.type !== 'checkbox') probleme.champ.setAttribute('aria-invalid', 'true');
      montrerErreur(zone, probleme.message);
      probleme.champ.focus();
      return;
    }

    envoiEnCours = true;
    var btn = $('btn-inscrire');
    occupe(btn, true, 'Envoi en cours…');

    // On attend la fin du traitement de la photo, s'il y en a un
    Promise.resolve(photoEnCours).then(function () {
      return PC.post({
        action: 'register',
        nom: $('f-nom').value,
        prenoms: $('f-prenoms').value,
        genre: document.querySelector('input[name="genre"]:checked').value,
        district: $('f-district').value,
        assemblee: $('champ-assemblee').hidden ? '' : $('f-assemblee').value,
        whatsapp: $('f-whatsapp').value,
        photo: photoData,
        consentement: true,
        hp: $('f-hp').value
      });
    }).then(function (r) {
      envoiEnCours = false;
      occupe(btn, false);
      if (r && r.ok && r.personne) {
        $('form-inscription').reset();
        retirerPhoto();
        majAssemblees();
        ouvrirInvitation(r.personne, 'Inscription confirmée');
      } else if (r && r.closed) {
        fermerInscriptions(r.error || 'Les inscriptions sont closes.');
        window.location.hash = '#inscription';
      } else {
        if (r && r.doublon) $('r-whatsapp').value = $('f-whatsapp').value;
        montrerErreur(zone, (r && r.error) || 'Une erreur est survenue. Merci de réessayer.');
        zone.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    });
  }

  /* ==========================================================
     6. « DÉJÀ INSCRIT(E) ? »
     ========================================================== */
  function retrouver(e) {
    e.preventDefault();
    var zone = $('retrouver-erreur');
    cacherErreur(zone);
    var champ = $('r-whatsapp');
    if (!numeroValide(champ.value)) {
      montrerErreur(zone, 'Numéro WhatsApp invalide. Exemple : 07 00 00 00 00');
      champ.focus();
      return;
    }
    var btn = $('btn-retrouver');
    occupe(btn, true, 'Recherche…');
    PC.post({ action: 'lookup', whatsapp: champ.value }).then(function (r) {
      occupe(btn, false);
      if (r && r.ok && r.personne) ouvrirInvitation(r.personne, 'Votre invitation');
      else montrerErreur(zone, (r && r.error) || 'Une erreur est survenue. Merci de réessayer.');
    });
  }

  /* ==========================================================
     7. FENÊTRE ET INVITATION (PNG)
     ========================================================== */
  var personneAffichee = null;

  function ouvrirInvitation(p, surtitre) {
    personneAffichee = p;
    $('inv-surtitre').textContent = surtitre;
    $('inv-code').textContent = p.code;
    $('inv-table').textContent = p.table;
    $('inv-whatsapp').href = PC.lienWhatsApp(p, EV);

    dernierFocus = document.activeElement;
    var modal = $('modal');
    modal.hidden = false;
    document.body.classList.add('modal-ouvert');
    modal.scrollTop = 0;
    qs('.fenetre', modal).focus();
    dessiner(p);
  }

  function fermerInvitation() {
    $('modal').hidden = true;
    document.body.classList.remove('modal-ouvert');
    if (dernierFocus && dernierFocus.focus) dernierFocus.focus();
  }

  function chargerImage(src) {
    return new Promise(function (resolve) {
      if (!src) { resolve(null); return; }
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { resolve(null); };
      img.src = src;
    });
  }

  function attendrePolices() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    var chargement = Promise.all([
      document.fonts.load('800 60px "Montserrat"'),
      document.fonts.load('700 30px "Montserrat"'),
      document.fonts.load('600 30px "Montserrat"'),
      document.fonts.load('400 30px "Montserrat"')
    ]).catch(function () {});
    var delai = new Promise(function (r) { setTimeout(r, 4000); });
    return Promise.race([chargement, delai]);
  }

  function dessiner(p) {
    var jeton = ++jetonDessin;
    Promise.all([
      chargerImage('images/logo.png'),
      chargerImage(p.photo),
      attendrePolices()
    ]).then(function (r) {
      if (jeton !== jetonDessin) return;
      peindre(r[0], r[1], p);
    });
  }

  // Texte centré avec espacement entre les lettres
  function texteEspace(g, txt, x, y, espace) {
    var total = 0, i, w = [];
    for (i = 0; i < txt.length; i++) { w[i] = g.measureText(txt.charAt(i)).width; total += w[i]; }
    total += espace * (txt.length - 1);
    var cur = x - total / 2;
    g.textAlign = 'left';
    for (i = 0; i < txt.length; i++) { g.fillText(txt.charAt(i), cur, y); cur += w[i] + espace; }
    g.textAlign = 'center';
  }
  function largeurEspacee(g, txt, espace) {
    var t = 0;
    for (var i = 0; i < txt.length; i++) t += g.measureText(txt.charAt(i)).width;
    return t + espace * (txt.length - 1);
  }

  function peindre(logo, photo, p) {
    var c = $('inv-canvas'), g = c.getContext('2d');
    var W = 1080, H = 1620, cx = W / 2;
    var TITRE = '"Montserrat", "Helvetica Neue", Arial, sans-serif';
    var CORPS = '"Montserrat", "Helvetica Neue", Arial, sans-serif';

    g.clearRect(0, 0, W, H);
    g.fillStyle = ROUGE;
    g.fillRect(0, 0, W, H);

    // double filet or
    g.strokeStyle = OR;
    g.lineWidth = 3;
    g.strokeRect(36, 36, W - 72, H - 72);
    g.globalAlpha = 0.5;
    g.lineWidth = 1.5;
    g.strokeRect(50, 50, W - 100, H - 100);
    g.globalAlpha = 1;

    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';

    // logo
    if (logo) {
      var lw = 520, lh = lw * logo.naturalHeight / logo.naturalWidth;
      g.drawImage(logo, (W - lw) / 2, 78, lw, lh);
    } else {
      g.fillStyle = '#FFFFFF';
      g.font = '800 84px ' + TITRE;
      g.fillText('24 Pour Christ', cx, 250);
    }

    // événement
    g.fillStyle = OR;
    g.font = '700 26px ' + CORPS;
    texteEspace(g, 'DÎNER DE GALA', cx, 508, 8);

    var quand = PC.majuscule(PC.dateLongue(EV.date)) || '24 décembre 2026';
    if (EV.heure) quand += '  ·  ' + EV.heure;
    g.fillStyle = '#FFFFFF';
    g.font = '600 28px ' + CORPS;
    g.fillText(quand, cx, 556);
    if (EV.lieu) {
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.font = '400 24px ' + CORPS;
      g.fillText(EV.lieu, cx, 596);
    }

    // photo ou initiales
    var py = 745, pr = 105;
    g.save();
    g.beginPath();
    g.arc(cx, py, pr, 0, Math.PI * 2);
    g.closePath();
    g.clip();
    if (photo) {
      g.drawImage(photo, cx - pr, py - pr, pr * 2, pr * 2);
    } else {
      g.fillStyle = '#5E0000';
      g.fillRect(cx - pr, py - pr, pr * 2, pr * 2);
      g.fillStyle = OR;
      g.font = '800 80px ' + TITRE;
      g.textBaseline = 'middle';
      var ini = (p.prenoms.charAt(0) + p.nom.charAt(0)).toUpperCase();
      g.fillText(ini, cx, py + 4);
      g.textBaseline = 'alphabetic';
    }
    g.restore();
    g.strokeStyle = OR;
    g.lineWidth = 5;
    g.beginPath();
    g.arc(cx, py, pr + 9, 0, Math.PI * 2);
    g.stroke();

    // nom
    var taille = 64;
    g.fillStyle = '#FFFFFF';
    g.font = '800 ' + taille + 'px ' + TITRE;
    while (g.measureText(p.prenoms).width > 860 && taille > 30) {
      taille -= 2;
      g.font = '800 ' + taille + 'px ' + TITRE;
    }
    g.fillText(p.prenoms, cx, 940);

    var nomTaille = 32, esp = 6;
    g.fillStyle = OR;
    g.font = '700 ' + nomTaille + 'px ' + CORPS;
    while (largeurEspacee(g, p.nom, esp) > 860 && nomTaille > 18) {
      nomTaille -= 2;
      esp = Math.max(2, esp - 0.5);
      g.font = '700 ' + nomTaille + 'px ' + CORPS;
    }
    texteEspace(g, p.nom, cx, 992, esp);

    var lieuInscrit = p.district + (p.assemblee ? '  ·  ' + p.assemblee : '');
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.font = '600 24px ' + CORPS;
    g.fillText(lieuInscrit, cx, 1038);

    // panneau blanc
    g.fillStyle = '#FFFFFF';
    g.fillRect(90, 1085, 900, 460);

    // QR code
    var qx = 130, qy = 1120, qt = 320;
    try {
      var qr = qrcode(0, 'M');
      qr.addData(p.code);
      qr.make();
      var n = qr.getModuleCount();
      var cell = Math.floor(qt / n);
      var taille2 = cell * n;
      var ox = qx + (qt - taille2) / 2, oy = qy + (qt - taille2) / 2;
      g.fillStyle = '#000000';
      for (var r = 0; r < n; r++) {
        for (var k = 0; k < n; k++) {
          if (qr.isDark(r, k)) g.fillRect(ox + k * cell, oy + r * cell, cell, cell);
        }
      }
    } catch (e) {
      g.fillStyle = '#5F5A52';
      g.font = '600 20px ' + CORPS;
      g.fillText('QR indisponible', qx + qt / 2, qy + qt / 2);
    }

    // table et code
    var colx = 725;
    g.fillStyle = '#5F5A52';
    g.font = '700 20px ' + CORPS;
    texteEspace(g, 'TABLE', colx, 1175, 6);

    g.fillStyle = ROUGE;
    g.font = '800 124px ' + TITRE;
    g.fillText(String(p.table), colx, 1305);

    g.strokeStyle = OR;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(535, 1345);
    g.lineTo(915, 1345);
    g.stroke();

    g.fillStyle = '#5F5A52';
    g.font = '700 20px ' + CORPS;
    texteEspace(g, 'CODE', colx, 1388, 6);

    g.fillStyle = '#000000';
    g.font = '800 42px ' + CORPS;
    g.fillText(p.code, colx, 1436);

    g.fillStyle = '#5F5A52';
    g.font = '600 22px ' + CORPS;
    g.fillText('Présentez ce QR code à l’entrée', cx, 1502);
  }

  function telecharger() {
    var c = $('inv-canvas');
    var nom = '24PC-invitation-' + (personneAffichee ? personneAffichee.code : 'invite') + '.png';
    function lien(href) {
      var a = document.createElement('a');
      a.href = href;
      a.download = nom;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
    if (c.toBlob) {
      c.toBlob(function (blob) {
        if (!blob) { lien(c.toDataURL('image/png')); return; }
        var url = URL.createObjectURL(blob);
        lien(url);
        setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      }, 'image/png');
    } else {
      lien(c.toDataURL('image/png'));
    }
  }

  /* ==========================================================
     8. MENU MOBILE & DÉMARRAGE
     ========================================================== */
  function initMenuMobile() {
    var btn = $('btn-menu'), nav = $('menu-principal');
    if (!btn || !nav) return;
    function fermer() {
      nav.classList.remove('ouvert');
      btn.setAttribute('aria-expanded', 'false');
      btn.setAttribute('aria-label', 'Ouvrir le menu');
    }
    btn.addEventListener('click', function () {
      var ouvert = nav.classList.toggle('ouvert');
      btn.setAttribute('aria-expanded', ouvert ? 'true' : 'false');
      btn.setAttribute('aria-label', ouvert ? 'Fermer le menu' : 'Ouvrir le menu');
    });
    nav.addEventListener('click', function (e) {
      if (e.target && e.target.tagName === 'A') fermer();
    });
    document.addEventListener('click', function (e) {
      if (nav.classList.contains('ouvert') && !nav.contains(e.target) && !btn.contains(e.target)) fermer();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && nav.classList.contains('ouvert')) fermer();
    });
  }

  PC.pret(function () {
    initMenuMobile();
    $('f-district').addEventListener('change', majAssemblees);
    $('form-inscription').addEventListener('submit', envoyerInscription);
    $('form-retrouver').addEventListener('submit', retrouver);
    initPhoto();

    $('inv-fermer').addEventListener('click', fermerInvitation);
    $('inv-telecharger').addEventListener('click', telecharger);
    $('modal').addEventListener('click', function (e) { if (e.target === this) fermerInvitation(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !$('modal').hidden) fermerInvitation();
    });

    chargerInfos();
  });
})();