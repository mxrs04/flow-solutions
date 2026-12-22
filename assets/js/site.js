// Gemeinsames Skript für alle Seiten. Jeder Teil prüft, ob seine Elemente auf der Seite existieren.
(() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const euro = (v, digits = 0) =>
    v.toLocaleString('de-DE', { style: 'currency', currency: 'EUR', minimumFractionDigits: digits, maximumFractionDigits: digits });
  const num = (v, digits = 0) => v.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---------- Menü ----------
  const menu = $('#siteMenu');
  const menuBtn = $('#menuBtn');
  const backdrop = $('#menuBackdrop');
  // perTastatur: nur dann springt der Fokus auf den ersten Link (mit sichtbarem Rahmen) – beim Antippen nicht
  function setMenu(open, perTastatur = false) {
    if (!menu) return;
    menu.classList.toggle('-translate-x-full', !open);
    menu.inert = !open;
    backdrop.classList.toggle('opacity-0', !open);
    backdrop.classList.toggle('pointer-events-none', !open);
    menuBtn.setAttribute('aria-expanded', String(open));
    if (open && perTastatur) $('a', menu)?.focus();
    else if (open) { menu.tabIndex = -1; menu.focus({ preventScroll: true }); }
    else menuBtn.focus({ preventScroll: true });
  }
  menuBtn?.addEventListener('click', (e) => setMenu(true, e.detail === 0));
  $('#menuClose')?.addEventListener('click', () => setMenu(false));
  backdrop?.addEventListener('click', () => setMenu(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menuBtn?.getAttribute('aria-expanded') === 'true') setMenu(false);
  });

  const path = location.pathname.replace(/\.html$/, '').replace(/\/index$/, '/') || '/';
  $$('.menu-link').forEach((a) => {
    if (a.getAttribute('href') === path) a.setAttribute('aria-current', 'page');
  });

  // ---------- Eigener Mauszeiger (nur Desktop mit Maus) ----------
  const cursor = $('#customCursor');
  if (cursor && matchMedia('(min-width: 768px) and (pointer: fine)').matches) {
    cursor.classList.remove('hidden');
    document.addEventListener('mousemove', (e) => {
      cursor.style.left = `${e.clientX}px`;
      cursor.style.top = `${e.clientY}px`;
    }, { passive: true });
    document.addEventListener('mouseover', (e) => {
      cursor.classList.toggle('active', !!e.target.closest('a, button, input, textarea, label, select, .hover-scale'));
    });
  }

  // ---------- Einblenden beim Scrollen ----------
  const revealTargets = [
    ...$$('[data-reveal]'),
    // Jede Gruppe bekommt ihren eigenen Auftritt (reihum): mal seitlich, mal aufsteigend, mal heranzoomend, mal aufklappend –
    // so wiederholt sich beim Scrollen nicht ständig dasselbe (Regeln in tailwind.css)
    ...$$('[data-reveal-stagger]').flatMap((group, gi) => {
      const stil = group.dataset.stil || ['aufsteigen', 'seitlich', 'zoom', 'kippen'][gi % 4];
      return [...group.children].map((child, i) => {
        child.style.transitionDelay = `${Math.min(i, 6) * 90}ms`;
        child.dataset.stil = stil;
        if (stil === 'seitlich') child.dataset.seite = i % 2 ? 'r' : 'l';
        return child;
      });
    }),
  ];
  if (!reducedMotion && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        el.classList.add('is-visible');
        io.unobserve(el);
        // aufräumen, damit Hover-Effekte wieder normal greifen
        setTimeout(() => {
          el.classList.remove('reveal', 'is-visible');
          el.style.transitionDelay = '';
        }, 1500);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    // Was beim Laden schon im Bild ist, bleibt einfach sichtbar (kein leerer Bildschirm, schneller erster Eindruck) –
    // eingeblendet wird nur, was man erst beim Scrollen erreicht.
    revealTargets.forEach((el) => {
      if (el.getBoundingClientRect().top < innerHeight * 0.9) { el.style.transitionDelay = ''; return; }
      el.classList.add('reveal');
      io.observe(el);
    });
  }

  // ---------- Aufklapp-Elemente (FAQ, Bausteine) ----------
  $$('.acc-item').forEach((item) => {
    const btn = $('.acc-btn', item);
    btn?.setAttribute('aria-expanded', 'false');
    btn?.addEventListener('click', () => {
      const open = !item.classList.contains('is-open');
      const group = item.closest('[data-acc-single]');
      if (group) $$('.acc-item.is-open', group).forEach((o) => {
        o.classList.remove('is-open');
        $('.acc-btn', o)?.setAttribute('aria-expanded', 'false');
      });
      item.classList.toggle('is-open', open);
      btn.setAttribute('aria-expanded', String(open));
    });
  });

  // ---------- Reiter ----------
  $$('[role="tablist"]').forEach((list) => {
    const tabs = $$('[role="tab"]', list);
    const select = (tab) => {
      tabs.forEach((t) => {
        const active = t === tab;
        t.setAttribute('aria-selected', String(active));
        t.tabIndex = active ? 0 : -1;
        document.getElementById(t.getAttribute('aria-controls')).hidden = !active;
      });
    };
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => {
        select(tab);
        // Auf schmalen Bildschirmen klappen die Details direkt unter dem Punkt auf (erneut tippen schließt)
        if (list.hasAttribute('data-inline-details') && innerWidth < 1024) {
          const item = tab.closest('.baustein-item');
          const open = !item.classList.contains('is-open');
          $$('.baustein-item', list).forEach((el) => el.classList.toggle('is-open', el === item && open));
        }
      });
      tab.addEventListener('keydown', (e) => {
        const dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (!dir) return;
        e.preventDefault();
        const next = tabs[(i + dir + tabs.length) % tabs.length];
        select(next);
        next.focus();
      });
    });
  });

  // ---------- App-Ansicht: Aufgaben abhaken & Fragevorschläge ----------
  $$('.task-toggle').forEach((btn) => {
    btn.addEventListener('click', () => {
      const done = btn.closest('.task').classList.toggle('task-done');
      btn.setAttribute('aria-pressed', String(done));
    });
  });
  const mockAnswer = $('#mockAnswer');
  $$('[data-answer]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const tpl = document.getElementById(chip.dataset.answer);
      mockAnswer.innerHTML = '';
      mockAnswer.appendChild(tpl.content.cloneNode(true));
      mockAnswer.hidden = false;
      $$('[data-answer]').forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
    });
  });

  // ---------- LEXIA-Demo (W1d): Mein LEXIA, Schritt für Schritt, „Was wäre, wenn …?“ – nur Beispieldaten ----------
  const demo = $('#app .lx-demo');
  if (demo) {
    // Aufgaben-Kreis und Checklisten-Fortschritt folgen dem Abhaken
    const aufgaben = $$('#panel-tasks .task');
    const liste = $$('[data-liste] .task');
    const ring = $('[data-ring]');
    const zaehlen = () => {
      const fertig = aufgaben.filter((t) => t.classList.contains('task-done')).length;
      const fertigListe = liste.filter((t) => t.classList.contains('task-done')).length;
      if (ring) ring.style.strokeDashoffset = String(163.4 * (1 - fertig / aufgaben.length));
      const rt = $('[data-ring-text]'); if (rt) rt.textContent = `${fertig} von ${aufgaben.length}`;
      const oz = $('[data-offen-zahl]'); if (oz) oz.textContent = String(aufgaben.length - fertig);
      const lz = $('[data-liste-zahl]'); if (lz) lz.textContent = `${fertigListe} von ${liste.length}`;
      const lb = $('[data-liste-balken]'); if (lb) lb.style.width = `${(100 * fertigListe) / liste.length}%`;
    };
    $$('#panel-tasks .task-toggle').forEach((b) => b.addEventListener('click', () => setTimeout(zaehlen, 0)));
    zaehlen();

    // Handy: gewählten Reiter in der waagrechten Leiste sichtbar halten
    const menue = $('.lx-menue', demo);
    $$('[role="tab"]', menue).forEach((t) => t.addEventListener('click', () => { menue.scrollLeft = t.offsetLeft - 16; }));

    // Uhr und Datum
    const heute = new Date();
    const uhr = $('[data-demo-uhr]');
    const stellen = () => { if (uhr) uhr.textContent = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }); };
    stellen(); setInterval(stellen, 15000);
    const dat = $('[data-demo-datum]'); if (dat) dat.textContent = heute.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
    $$('[data-demo-heute]').forEach((el) => { el.textContent = heute.toLocaleDateString('de-DE'); });

    // Ablauf „Schritt für Schritt“
    $$('[data-pfad-gehe]').forEach((b) => b.addEventListener('click', () => {
      $$('[data-pfad-schritt]').forEach((s) => { s.hidden = s.dataset.pfadSchritt !== b.dataset.pfadGehe; });
      $(`[data-pfad-schritt="${b.dataset.pfadGehe}"] button:last-of-type`)?.focus();
    }));

    // „Was wäre, wenn …?“ – feste Regeln wie in LEXIA (lib/absicherung/szenario.ts): Vertretung da → übernimmt;
    // keine Vertretung → wichtig: bleibt liegen, sonst: wird knapp; Fristen/Aufgaben im Zeitraum → wird knapp.
    const DATEN = {
      ben: { name: 'Ben', ablaeufe: [['Angebote freigeben', true, null], ['Reklamation bearbeiten', false, 'Clara'], ['Kundenbesuche planen', false, null]], termine: [['Frist', 'Quartalsbericht Vertrieb', 20], ['Projektaufgabe', 'Messestand bestellen', 6]] },
      lisa: { name: 'Lisa', ablaeufe: [['Lohnabrechnung vorbereiten', true, 'Clara'], ['Erster Arbeitstag', true, null], ['Urlaubsantrag', false, 'Clara']], termine: [['Frist', 'Meldung Sozialversicherung', 9], ['Projektaufgabe', 'Einarbeitung Max vorbereiten', 3]] },
      tom: { name: 'Tom', ablaeufe: [['Rechnungen prüfen', true, 'Ben'], ['Mahnungen versenden', true, null], ['Reisekosten abrechnen', false, null]], termine: [['Frist', 'Umsatzsteuer-Voranmeldung', 24], ['Projektaufgabe', 'Unterlagen Jahresabschluss sammeln', 12]] },
    };
    const STUFE = {
      kritisch: { text: 'Bleibt liegen', farbe: 'text-rose-400', d: 'M12 8v4M12 16h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0z' },
      achtung: { text: 'Wird knapp', farbe: 'text-amber-400', d: 'M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z' },
      gedeckt: { text: 'Jemand übernimmt', farbe: 'text-slate-400', d: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0zM8 12l3 3 5-6' },
    };
    const wahl = { person: 'ben', wochen: 2 };
    const zeigen = () => {
      const p = DATEN[wahl.person];
      const funde = [];
      p.ablaeufe.forEach(([titel, wichtig, vertretung]) => {
        if (vertretung) funde.push(['gedeckt', 'Ablauf', titel, `${vertretung} ist als Vertretung eingetragen und übernimmt.`]);
        else funde.push([wichtig ? 'kritisch' : 'achtung', wichtig ? 'Wichtiger Ablauf' : 'Ablauf', titel, `${p.name} ist verantwortlich, eine Vertretung ist nicht eingetragen.`]);
      });
      p.termine.forEach(([art, titel, tage]) => {
        if (tage > wahl.wochen * 7) return;
        const d = new Date(heute); d.setDate(d.getDate() + tage);
        funde.push(['achtung', art, titel, `Fällig am ${d.toLocaleDateString('de-DE')} – mitten in der Abwesenheit.`]);
      });
      const ordnung = { kritisch: 0, achtung: 1, gedeckt: 2 };
      funde.sort((a, b) => ordnung[a[0]] - ordnung[b[0]]);
      const n = (s) => funde.filter((f) => f[0] === s).length;
      $('[data-wenn-summe]').innerHTML = `Fehlt <b class="text-white">${p.name}</b> ${wahl.wochen === 1 ? 'eine Woche' : wahl.wochen + ' Wochen'}: <b class="text-rose-400">${n('kritisch')} bleibt liegen</b> · <b class="text-amber-400">${n('achtung')} wird knapp</b> · ${n('gedeckt')} übernimmt jemand`;
      // Nur feste Beispieldaten von oben – keine Eingaben der Besucher
      $('[data-wenn-liste]').innerHTML = funde.map(([stufe, art, titel, grund]) => {
        const s = STUFE[stufe];
        return `<li class="flex gap-3 px-4 py-3"><svg class="w-5 h-5 mt-0.5 shrink-0 ${s.farbe}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${s.d}"/></svg><span class="min-w-0"><span class="block text-xs ${s.farbe} font-semibold">${s.text} · ${art}</span><span class="block font-semibold">${titel}</span><span class="block text-xs text-slate-400 mt-0.5">${grund}</span></span></li>`;
      }).join('');
    };
    [['[data-wenn-person]', 'person'], ['[data-wenn-wochen]', 'wochen']].forEach(([sel, feld]) => {
      const knoepfe = $$(`${sel} button`);
      knoepfe.forEach((b) => b.addEventListener('click', () => {
        knoepfe.forEach((k) => k.setAttribute('aria-pressed', String(k === b)));
        wahl[feld] = feld === 'wochen' ? Number(b.dataset.wert) : b.dataset.wert;
        zeigen();
      }));
    });
    if ($('[data-wenn-liste]')) zeigen();
    const hk = $('[data-handbuch-knopf]');
    hk?.addEventListener('click', () => {
      const box = $('#demo-handbuch');
      box.hidden = !box.hidden;
      hk.setAttribute('aria-expanded', String(!box.hidden));
      hk.textContent = box.hidden ? 'Notfallhandbuch' : 'Notfallhandbuch schließen';
    });
  }

  // ---------- Zahlen hochzählen ----------
  function countUp(el) {
    const target = parseFloat(el.dataset.count);
    if (reducedMotion) { el.textContent = num(target); return; }
    const start = performance.now();
    const step = (now) => {
      const t = Math.min((now - start) / 1400, 1);
      el.textContent = num(Math.round(target * (1 - Math.pow(1 - t, 3))));
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  const counters = $$('[data-count]');
  if (counters.length) {
    const io = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (entry.isIntersecting) { countUp(entry.target); io.unobserve(entry.target); }
    }), { threshold: 0.5 });
    counters.forEach((el) => io.observe(el));
  }

  // ---------- Startseite: Slogan in Buchstaben zerlegen; beim Scrollen (Bereich bleibt stehen) im Flow auflösen ----------
  const heroFlow = $('#hero-flow');
  if (heroFlow) {
    let n = 0;
    const zerlegen = (knoten) => {
      [...knoten.childNodes].forEach((k) => {
        if (k.nodeType === 3) {
          // Wörter zusammenhalten (kein Umbruch mitten im Wort), darin jeder Buchstabe einzeln animiert
          const frag = document.createDocumentFragment();
          k.textContent.split(/(\s+)/).forEach((wort) => {
            if (!wort) return;
            if (/^\s+$/.test(wort)) { frag.appendChild(document.createTextNode(' ')); return; }
            const w = document.createElement('span');
            w.style.whiteSpace = 'nowrap'; w.style.display = 'inline-block';
            for (const z of wort) {
              const s = document.createElement('span');
              s.className = 'fl-b'; s.textContent = z; s.style.setProperty('--i', n++);
              w.appendChild(s);
            }
            frag.appendChild(w);
          });
          k.replaceWith(frag);
        } else if (k.nodeType === 1) zerlegen(k);
      });
    };
    $$('[data-zeile]', heroFlow).forEach(zerlegen);
    const buchstaben = $$('.fl-b', heroFlow);
    const handy = matchMedia('(max-width: 639px)').matches;
    const welle = $('#heroWelle'), unten = $('#heroUnten'), hinweis = $('#heroHinweis');
    const klemmen = (x) => Math.min(Math.max(x, 0), 1);
    // Das fehlende Zahnrad: 150 Einzelbilder (Blender) im Canvas, Bild je nach Scrollstelle – am Desktop quer, am Handy hoch.
    // Das Bild folgt der Scrollstelle weich nach (nicht sprunghaft); bei „Bewegung reduzieren“ nur ein Standbild.
    const zr = $('#heroZahnrad');
    const leinwand = zr ? $('canvas', zr) : null;
    const folge = !!(leinwand && !reducedMotion);
    const BILDER = 150, ORDNER = handy ? 'hoch' : 'quer', bilder = [];
    let ziel = 0, weich = 0, aktuell = 0, gezeigt = -1, hoch = 0, laeuft = false;
    const zeichnen = () => {
      // Lädt das Bild noch, das nächste schon geladene davor zeigen
      let k = aktuell;
      while (k > 0 && !(bilder[k] && bilder[k].complete && bilder[k].naturalWidth)) k--;
      const b = bilder[k];
      if (!b || !b.complete || !b.naturalWidth || k === gezeigt) return;
      gezeigt = k;
      const w = leinwand.width, h = leinwand.height;
      const f = Math.max(w / b.naturalWidth, h / b.naturalHeight);
      const bw = b.naturalWidth * f, bh = b.naturalHeight * f;
      leinwand.getContext('2d').drawImage(b, (w - bw) / 2, (h - bh) / 2, bw, bh);
    };
    const groesse = () => {
      if (!folge) return;
      const r = leinwand.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
      leinwand.width = Math.round(r.width * d); leinwand.height = Math.round(r.height * d);
      gezeigt = -1; zeichnen();
      // Der Satz unter dem Slogan rückt nach oben, damit das Getriebe darunter frei liegt (Handy: bleibt unten stehen)
      if (handy) { hoch = 0; return; }
      const basis = unten.offsetTop + (unten.offsetParent ? unten.offsetParent.offsetTop : 0);
      hoch = Math.min(0, innerHeight * 0.13 + 48 - basis);
    };
    if (folge) {
      leinwand.hidden = false;
      $('img', zr).hidden = true;
      const laden = () => {
        for (let i = 0; i < BILDER; i++) {
          const b = new Image();
          b.decoding = 'async';
          b.onload = () => { if (i <= aktuell) { gezeigt = -1; zeichnen(); } };
          b.src = `/assets/img/zahnrad/${ORDNER}/zahnrad-${String(i).padStart(3, '0')}.webp`;
          bilder[i] = b;
        }
      };
      if (document.readyState === 'complete') laden(); else addEventListener('load', laden, { once: true });
    }
    // Weiches Nachführen: jedes Bild rückt ein Stück auf die Scrollstelle zu, bis es angekommen ist
    const nachfuehren = () => {
      weich += (ziel - weich) * 0.14;
      if (Math.abs(ziel - weich) < 0.02) weich = ziel;
      aktuell = Math.round(weich);
      zeichnen();
      laeuft = weich !== ziel;
      if (laeuft) requestAnimationFrame(nachfuehren);
    };
    if (!reducedMotion) {
      let tick = false;
      const update = () => {
        tick = false;
        const weg = Math.max(heroFlow.offsetHeight - innerHeight, 1);
        const p = Math.min(Math.max(-heroFlow.getBoundingClientRect().top / weg, 0), 1);
        // Buchstaben lösen sich auf (am Desktop im ersten Drittel, dann übernimmt das Zahnrad), die Welle tritt früher zurück
        const q = folge ? klemmen((p - 0.02) / (handy ? 0.2 : 0.26)) : klemmen((p - 0.04) / 0.96);
        const e = q * q * (3 - 2 * q);
        buchstaben.forEach((b, i) => {
          if (!e) { b.style.transform = ''; b.style.opacity = ''; b.style.filter = ''; return; }
          const phase = i * 0.55;
          const dx = Math.sin(phase) * 70 * e;
          const dy = (-40 - 90 * Math.abs(Math.cos(phase))) * e - Math.sin(phase + e * 3) * 18 * e;
          b.style.transform = `translate3d(${dx}px, ${dy}px, 0) rotate(${Math.sin(phase) * 20 * e}deg)`;
          b.style.opacity = String(Math.max(1 - e * 1.15, 0));
          // Weichzeichnen kostet auf dem Handy viel Rechenzeit – dort nur Bewegung und Ausblenden
          if (!handy) b.style.filter = `blur(${(e * 6).toFixed(2)}px)`;
        });
        const u = folge ? klemmen((p - 0.04) / 0.16) : klemmen((p - 0.15) / 0.45);
        if (welle) { welle.style.transform = `translate(-50%, -50%) scale(${1 + e * 0.35})`; welle.style.opacity = String(1 - u * 0.9); }
        // Der Satz „Wenn jemand fehlt oder geht …“ bleibt stehen; am Desktop rückt er nach oben
        if (unten) unten.style.transform = `translateY(${folge && !handy ? hoch * e : -50 * e}px)`;
        if (hinweis) hinweis.style.opacity = String(Math.max(1 - p * 8, 0));
        if (folge) {
          zr.style.opacity = String(klemmen((p - 0.06) / 0.16));
          // Bilder laufen über den größten Teil der Strecke; am Ende bleibt das laufende Getriebe kurz stehen
          ziel = klemmen((p - 0.18) / 0.72) * (BILDER - 1);
          if (!laeuft) { laeuft = true; requestAnimationFrame(nachfuehren); }
        } else if (zr) zr.style.opacity = String(0.85 * u);
      };
      addEventListener('scroll', () => { if (!tick) { tick = true; requestAnimationFrame(update); } }, { passive: true });
      addEventListener('resize', () => { groesse(); update(); }, { passive: true });
      groesse();
      update();
    }
  }

  // ---------- Startseite: Netz mit Ausfall – vier Momente je nach Scrollstelle; „Bewegung reduzieren“: Endbild ----------
  const netz = $('#absicherung[data-moment]');
  if (netz) {
    if (reducedMotion) netz.dataset.moment = '3';
    else {
      const moment = () => {
        const p = -netz.getBoundingClientRect().top / Math.max(netz.offsetHeight - innerHeight, 1);
        const m = p < 0.16 ? 0 : p < 0.38 ? 1 : p < 0.64 ? 2 : 3;
        if (netz.dataset.moment !== String(m)) netz.dataset.moment = String(m);
      };
      addEventListener('scroll', moment, { passive: true });
      addEventListener('resize', moment, { passive: true });
      moment();
    }
  }

  // ---------- Startseite: „Erzählen. LEXIA zeichnet.“ spielt einmal ab, sobald es zu sehen ist ----------
  const erzaehlen = $('.ez');
  if (erzaehlen && !reducedMotion) {
    erzaehlen.classList.add('ez-bereit');
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { erzaehlen.classList.add('ez-an'); io.disconnect(); } }, { threshold: 0.35 });
    io.observe(erzaehlen);
  }

  // ---------- Startseite: das Λ in 3D dreht sich beim Scrollen herein (90 Bilder, laden erst in der Nähe) ----------
  const lam = $('#lambda3d');
  if (lam && !reducedMotion) {
    const c = $('canvas', lam), N = 90, ordner = innerWidth < 640 ? 'klein' : 'gross', bilder = [];
    let ziel = 0, weich = 0, gezeigt = -1, laeuft = false, geladen = false;
    const malen = () => {
      let k = Math.round(weich);
      while (k > 0 && !(bilder[k] && bilder[k].complete && bilder[k].naturalWidth)) k--;
      const b = bilder[k];
      if (!b || !b.complete || !b.naturalWidth || k === gezeigt) return;
      if (c.hidden) { c.hidden = false; $('img', lam).hidden = true; masse(); }
      gezeigt = k;
      const f = Math.max(c.width / b.naturalWidth, c.height / b.naturalHeight), bw = b.naturalWidth * f, bh = b.naturalHeight * f;
      c.getContext('2d').drawImage(b, (c.width - bw) / 2, (c.height - bh) / 2, bw, bh);
    };
    const masse = () => {
      const r = c.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
      c.width = Math.round(r.width * d); c.height = Math.round(r.height * d); gezeigt = -1;
    };
    const schritt = () => {
      weich += (ziel - weich) * 0.14;
      if (Math.abs(ziel - weich) < 0.02) weich = ziel;
      malen();
      laeuft = weich !== ziel;
      if (laeuft) requestAnimationFrame(schritt);
    };
    const stelle = () => {
      const r = lam.getBoundingClientRect();
      // von „taucht unten auf“ bis „steht in der Bildmitte“
      ziel = Math.min(Math.max((innerHeight - r.top) / (innerHeight * 0.5 + r.height * 0.5), 0), 1) * (N - 1);
      if (geladen && !laeuft) { laeuft = true; requestAnimationFrame(schritt); }
    };
    new IntersectionObserver((e, io) => {
      if (!e.some((x) => x.isIntersecting)) return;
      io.disconnect(); geladen = true;
      for (let i = 0; i < N; i++) {
        const b = new Image(); b.decoding = 'async';
        b.onload = () => { if (i <= Math.round(weich)) { gezeigt = -1; malen(); } };
        b.src = `/assets/img/lambda/${ordner}/lambda-${String(i).padStart(3, '0')}.webp`; bilder[i] = b;
      }
      stelle();
    }, { rootMargin: '1200px' }).observe(lam);
    addEventListener('scroll', stelle, { passive: true });
    addEventListener('resize', () => { if (!c.hidden) masse(); stelle(); malen(); }, { passive: true });
  }

  // ---------- Startseite: Slogan-Animation beim Scrollen ----------
  const hero = $('#hero-section');
  const heroLines = [$('#hero-line1'), $('#hero-line2')];
  const heroBottom = [$('#hero-h1'), $('#hero-cta-container')].filter(Boolean);
  if (hero && heroLines.every(Boolean) && !reducedMotion) {
    const update = () => {
      if (innerWidth < 768) {
        [...heroLines, ...heroBottom].forEach((el) => { el.style.transform = ''; el.style.opacity = ''; });
        return;
      }
      // Animation läuft auf den ersten 40 % der Hero-Höhe; der Slogan wird dabei mitgeführt
      const range = (hero.offsetHeight || 600) * 0.4;
      const p = Math.min(Math.max(scrollY / range, 0), 1);
      const eased = p * p * (3 - 2 * p);
      const pinY = Math.min(Math.max(scrollY, 0), range);
      const opacity = Math.max(1 - p * 1.1, 0);
      heroLines.forEach((el, i) => {
        el.style.transform = `translate3d(${(i ? 1 : -1) * eased * 100}%, ${pinY}px, 0)`;
        el.style.opacity = opacity;
      });
      heroBottom.forEach((el) => {
        el.style.transform = `translate3d(0, ${p * 120}px, 0)`;
        el.style.opacity = opacity;
      });
    };
    addEventListener('scroll', update, { passive: true });
    addEventListener('resize', update, { passive: true });
    update();
  }

  // ---------- Sprungleiste: markiert den Abschnitt, in dem man gerade ist ----------
  const sprungleiste = $('[data-sprungleiste]');
  if (sprungleiste && 'IntersectionObserver' in window) {
    const links = $$('a[href^="#"]', sprungleiste);
    const ziele = links.map((a) => document.getElementById(a.getAttribute('href').slice(1))).filter(Boolean);
    const markieren = (id) => links.forEach((a) => {
      const an = a.getAttribute('href') === `#${id}`;
      a.toggleAttribute('aria-current', an);
      // Am Handy die Leiste seitlich nachziehen – ohne die Seite selbst zu bewegen
      const leiste = a.closest('ul');
      if (an && leiste && (a.offsetLeft < leiste.scrollLeft || a.offsetLeft + a.offsetWidth > leiste.scrollLeft + leiste.clientWidth)) {
        leiste.scrollTo({ left: a.offsetLeft - 16, behavior: 'smooth' });
      }
    });
    // Ein Abschnitt gilt als „aktuell“, sobald er die Mitte des Bildschirms erreicht
    const beobachter = new IntersectionObserver((eintraege) => {
      eintraege.forEach((e) => { if (e.isIntersecting) markieren(e.target.id); });
    }, { rootMargin: '-50% 0px -50% 0px' });
    ziele.forEach((z) => beobachter.observe(z));
  }

  // ---------- LEXIA: Verweis "In der Demo ausprobieren" öffnet den passenden Reiter ----------
  $$('[data-demo-tab]').forEach((link) => link.addEventListener('click', () => {
    document.getElementById(link.dataset.demoTab)?.click();
  }));

  // ---------- Endlos-Animationen nur, solange sie zu sehen sind ----------
  // Leuchten, La-Ola und laufende Linien zeichnen sonst bei jedem Bild neu – auch weit außerhalb des Bildschirms.
  // Auf dem Mac merkt man das nicht, auf iPad und Handy ruckelt dadurch das Scrollen (z. B. im Rundgang).
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((eintraege) => eintraege.forEach((e) => e.target.classList.toggle('pausiert', !e.isIntersecting)));
    $$('#lexiaMark, .glow-wave, .flow-line').forEach((el) => io.observe(el));
  }

  // ---------- LEXIA: Buchstaben der Wortmarke fliegen beim Scrollen auseinander ----------
  const mark = $('#lexiaMark');
  if (mark && !reducedMotion) {
    const letters = $$('.lx-l', mark);
    // Richtung je Buchstabe (x, y in SVG-Einheiten, Drehung in Grad)
    const dirs = [[-520, -260, -40], [-260, 380, 25], [0, -460, 140], [240, 420, -30], [520, -240, 45]];
    let ticking = false;
    let vorher = -1;
    const update = () => {
      ticking = false;
      // Die Wortmarke bleibt beim Scrollen stehen, bis die Buchstaben auseinandergeflogen sind
      const range = innerHeight * 0.45;
      const y = Math.min(Math.max(scrollY, 0), range);
      // Weiter unten ändert sich nichts mehr – dann nichts schreiben (spart auf iPad und Handy Rechenzeit beim Scrollen)
      if (y === vorher) return;
      vorher = y;
      const p = y / range;
      // Auseinandergeflogen: La-Ola und Leuchten anhalten, sie wären ohnehin unsichtbar
      mark.classList.toggle('angehalten', p >= 1);
      const e = p * p * (3 - 2 * p);
      mark.style.transform = y ? `translate3d(0, ${y}px, 0)` : '';
      letters.forEach((el, i) => {
        const [x, yy, r] = dirs[i] || [0, 0, 0];
        el.style.transform = p ? `translate(${x * e}px, ${yy * e}px) rotate(${r * e}deg)` : '';
        el.style.opacity = p ? Math.max(1 - p * 1.15, 0) : '';
      });
    };
    addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    update();
  }

  // ---------- LEXIA: Symbole wandern in zufälliger Reihenfolge von den Quellen zu LEXIA ----------
  const stage = $('#flowStage');
  if (stage && !reducedMotion) {
    const sources = $$('.flow-src', stage);
    const desktopPaths = $$('.flow-path', stage);
    const mobilePath = $('.flow-path-mobile', stage);
    const hub = $('#flowHub');
    const icons = $$('template[data-flow-icon]', stage).map((t) => t.innerHTML);
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    let visible = false, timer = 0, last = -1;

    const fly = () => {
      const desktop = innerWidth >= 1024;
      let i;
      do { i = Math.floor(Math.random() * sources.length); } while (sources.length > 1 && i === last && Math.random() < 0.7);
      last = i;
      const path = desktop ? desktopPaths[i] : mobilePath;
      if (!path || !path.getBoundingClientRect().width && !path.getBoundingClientRect().height) return;
      const token = document.createElement('div');
      token.className = 'flow-token';
      token.innerHTML = icons[i] || '';
      stage.appendChild(token);
      sources[i].classList.add('is-sending');
      setTimeout(() => sources[i].classList.remove('is-sending'), 600);
      const len = path.getTotalLength();
      const dur = 1700 + Math.random() * 900;
      const start = performance.now();
      const step = (now) => {
        const t = Math.min((now - start) / dur, 1);
        // Punkt auf dem Pfad in Bildschirm-Koordinaten umrechnen (SVG ist verzerrt skaliert)
        const pt = path.getPointAtLength(ease(t) * len).matrixTransform(path.getScreenCTM());
        const box = stage.getBoundingClientRect();
        const fade = Math.min(t / 0.12, (1 - t) / 0.15, 1);
        token.style.opacity = fade;
        token.style.transform = `translate3d(${pt.x - box.left}px, ${pt.y - box.top}px, 0) scale(${0.7 + 0.3 * fade})`;
        if (t < 1) requestAnimationFrame(step);
        else {
          token.remove();
          hub.classList.add('is-hit');
          setTimeout(() => hub.classList.remove('is-hit'), 450);
        }
      };
      requestAnimationFrame(step);
    };

    // unregelmäßige Abstände; manchmal zwei Symbole kurz nacheinander
    const schedule = () => {
      clearTimeout(timer);
      if (!visible) return;
      timer = setTimeout(() => { if (!document.hidden) fly(); schedule(); }, Math.random() < 0.25 ? 180 + Math.random() * 250 : 550 + Math.random() * 1500);
    };
    // Sobald der Bereich ins Bild kommt, sofort das erste Symbol schicken – nicht erst nach der Zufallspause
    new IntersectionObserver(([entry]) => {
      const neu = entry.isIntersecting && !visible;
      visible = entry.isIntersecting;
      if (neu && !document.hidden) fly();
      schedule();
    }, { threshold: 0.1 }).observe(stage);
  }

  // ---------- Über uns: Hände kommen beim Scrollen aufeinander zu und berühren sich ----------
  const band = $('#haendeBand');
  if (band) {
    const links = $('.haende-links', band), rechts = $('.haende-rechts', band), text = $('.haende-text', band);
    if (reducedMotion) { band.classList.add('beruehrt'); text.style.opacity = '1'; }
    else {
      let tick = false;
      const update = () => {
        tick = false;
        const r = band.getBoundingClientRect();
        // 0 = Band taucht unten auf, 1 = Mitte des Bandes bei ca. 40 % der Bildschirmhöhe (etwas später als vorher)
        const p = Math.min(Math.max((innerHeight - r.top) / (innerHeight * 0.6 + r.height * 0.5), 0), 1);
        const e = 1 - Math.pow(1 - p, 3);
        const abstand = (1 - e) * 16;
        links.style.transform = `translate3d(${-abstand}%, 0, 0)`;
        rechts.style.transform = `translate3d(${abstand}%, 0, 0)`;
        // Aussage blendet im letzten Stück ein, während sich die Finger finden – fließend mit dem Scrollen
        const t2 = Math.min(Math.max((p - 0.78) / 0.22, 0), 1);
        text.style.opacity = String(t2);
        text.style.transform = `translate3d(0, ${(1 - t2) * 18}px, 0)`;
        if (p >= 0.97) band.classList.add('beruehrt');
        else if (p < 0.6) band.classList.remove('beruehrt');
      };
      addEventListener('scroll', () => { if (!tick) { tick = true; requestAnimationFrame(update); } }, { passive: true });
      addEventListener('resize', update, { passive: true });
      update();
    }
  }

  // ---------- Karten: Lichtschein folgt der Maus (nur mit Maus) ----------
  if (matchMedia('(pointer: fine)').matches) {
    $$('[data-reveal-stagger] > *').forEach((k) => {
      if (!/rounded-(2xl|3xl)/.test(k.className)) return;
      k.classList.add('karte');
      k.addEventListener('pointermove', (e) => {
        const r = k.getBoundingClientRect();
        k.style.setProperty('--mx', `${e.clientX - r.left}px`);
        k.style.setProperty('--my', `${e.clientY - r.top}px`);
      });
    });
  }

  // ---------- Symbole zeichnen sich beim Hineinscrollen (Klasse bleibt dauerhaft) ----------
  $$('[data-zeichnen]').forEach((el) => {
    if (reducedMotion || !('IntersectionObserver' in window)) return el.classList.add('gezeichnet');
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { el.classList.add('gezeichnet'); io.disconnect(); }
    }, { threshold: 0.25 });
    io.observe(el);
  });

  // ---------- Startseite: Wörter leuchten beim Scrollen auf ----------
  const revealSec = $('#text-reveal-section');
  const revealText = $('#reveal-text');
  if (revealSec && revealText) {
    const words = revealText.textContent.trim().split(/\s+/);
    revealText.innerHTML = words.map((w) => `<span class="transition-colors duration-300 text-slate-600">${w}</span>`).join(' ');
    const spans = $$('span', revealText);
    // Ein Wort leuchtet auf, sobald es die Lese-Linie erreicht – Handy bei 85 %, sonst 70 % der Bildschirmhöhe.
    // So folgt das Aufleuchten dem Lesen, statt hinterherzuhinken.
    let tick = false;
    const update = () => {
      tick = false;
      const linie = innerHeight * (innerWidth < 640 ? 0.85 : 0.7);
      spans.forEach((s) => {
        const an = reducedMotion || s.getBoundingClientRect().top < linie;
        s.classList.toggle('text-white', an);
        s.classList.toggle('text-slate-600', !an);
      });
    };
    addEventListener('scroll', () => { if (!tick) { tick = true; requestAnimationFrame(update); } }, { passive: true });
    addEventListener('resize', update, { passive: true });
    update();
  }

  // ---------- Startseite: „Der Unterschied“ ----------
  const roi = $('#roi-cards-container');
  if (roi) {
    if (reducedMotion) roi.classList.add('animated');
    else {
      const update = () => {
        if (innerWidth < 768) return;
        const rect = roi.getBoundingClientRect();
        roi.classList.toggle('animated', rect.top + rect.height / 2 <= innerHeight && rect.bottom >= 0);
      };
      addEventListener('scroll', update, { passive: true });
      update();
    }
  }

  // ---------- Startseite: Wissens-Rechner ----------
  const kOut = $('#kCalcResult');
  if (kOut) {
    const inputs = ['kPeople', 'kMinutes', 'kDays'].map((id) => document.getElementById(id));
    const lohn = document.getElementById('kLohn');
    const wert = document.getElementById('kWert');
    let shown = 0;
    let timer;
    const update = () => {
      const [people, minutes, days] = inputs.map((el) => Math.max(parseFloat(el.value) || 0, 0));
      const target = (people * minutes * days) / 60;
      // Wert der Hälfte der Suchzeit – bewusst vorsichtig gerechnet
      if (wert && lohn) wert.textContent = num(Math.round((target / 2) * Math.max(parseFloat(lohn.value) || 0, 0)), 0);
      const from = shown;
      const start = performance.now();
      clearInterval(timer);
      timer = setInterval(() => {
        const t = reducedMotion ? 1 : Math.min((performance.now() - start) / 400, 1);
        shown = from + (target - from) * (1 - Math.pow(1 - t, 3));
        kOut.textContent = num(shown, 1);
        if (t === 1) clearInterval(timer);
      }, 16);
    };
    [...inputs, lohn].filter(Boolean).forEach((el) => el.addEventListener('input', update));
    update();
  }

  // ---------- LEXIA: animierte Chat-Demo ----------
  const chat = $('#chatDemo');
  if (chat) {
    const scenes = JSON.parse($('#chatScenes').textContent);
    const body = $('#chatBody', chat);
    const input = $('#chatInput', chat);
    const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const bubble = (html, cls) => {
      const el = document.createElement('div');
      el.className = `chat-msg ${cls}`;
      el.innerHTML = html;
      body.appendChild(el);
      requestAnimationFrame(() => el.classList.add('show'));
      body.scrollTop = body.scrollHeight;
      return el;
    };
    const answerHtml = (s) => `
      <p>${esc(s.answer)}</p>
      <div class="flex flex-wrap gap-2 mt-3">${s.sources.map((src) =>
        `<span class="inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-full border border-lexia/30 bg-lexia/10 text-lexia">
           <svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/></svg>${esc(src)}</span>`).join('')}
      </div>
      <button type="button" tabindex="-1" class="mt-3 inline-flex items-center gap-2 text-xs font-semibold px-3.5 py-2 rounded-full bg-lexia text-[#0C0C0C]">${esc(s.action)}</button>`;

    async function play() {
      for (;;) {
        for (const s of scenes) {
          body.innerHTML = '';
          bubble(`<p class="text-slate-400 text-xs mb-1">LEXIA</p><p>${esc(s.greeting)}</p>`, 'self-start bg-slate-800/70 rounded-2xl rounded-tl-md px-4 py-3 max-w-[85%]');
          await sleep(900);
          input.classList.add('typing-caret');
          for (let i = 1; i <= s.question.length; i++) {
            input.textContent = s.question.slice(0, i);
            await sleep(38 + Math.random() * 40);
          }
          await sleep(450);
          input.classList.remove('typing-caret');
          input.textContent = '';
          bubble(esc(s.question), 'self-end bg-lexia/15 border border-lexia/30 text-white rounded-2xl rounded-tr-md px-4 py-3 max-w-[85%]');
          await sleep(500);
          const dots = bubble('<span class="dots"><span></span><span></span><span></span></span>', 'self-start bg-slate-800/70 rounded-2xl rounded-tl-md px-4 py-3');
          await sleep(1300);
          dots.remove();
          bubble(answerHtml(s), 'self-start bg-slate-800/70 rounded-2xl rounded-tl-md px-4 py-3 max-w-[92%] text-sm leading-relaxed');
          await sleep(4800);
        }
      }
    }
    if (reducedMotion) {
      const s = scenes[0];
      bubble(esc(s.question), 'show self-end bg-lexia/15 border border-lexia/30 rounded-2xl px-4 py-3 max-w-[85%]');
      bubble(answerHtml(s), 'show self-start bg-slate-800/70 rounded-2xl px-4 py-3 max-w-[92%] text-sm');
    } else {
      const io = new IntersectionObserver((entries) => {
        if (entries[0].isIntersecting) { io.disconnect(); play(); }
      }, { threshold: 0.3 });
      io.observe(chat);
    }
  }

  // ---------- Startseite: Live-Vorschau – Frage wird getippt, Antwort erscheint mit Quelle ----------
  const live = $('#liveDemo');
  if (live) {
    const fragen = JSON.parse(live.dataset.fragen);
    const knoepfe = $$('[data-frage]');
    const frageEl = $('#liveFrage'), antwortEl = $('#liveAntwort'), quellenEl = $('#liveQuellen'), box = $('#liveAntwortBox');
    let aktuell = 0, lauf = 0, auto = 0, sichtbar = false;
    const chip = (q) => q.map(([art, text]) => art === 'luecke'
      ? `<span class="inline-flex items-center gap-1.5 rounded-full border border-yellow-300/40 bg-yellow-300/10 px-3 py-1 text-xs text-yellow-300">${text}</span>`
      : `<span class="inline-flex items-center gap-1.5 rounded-full border border-lexia/30 bg-lexia/10 px-3 py-1 text-xs text-lexia">${text}</span>`).join('');
    const warte = (ms) => new Promise((r) => setTimeout(r, ms));
    const zeigen = async (i) => {
      const meinLauf = ++lauf;
      aktuell = i;
      knoepfe.forEach((k) => k.setAttribute('aria-pressed', String(+k.dataset.frage === i)));
      const f = fragen[i];
      if (reducedMotion) { frageEl.textContent = f.f; antwortEl.textContent = f.a; quellenEl.innerHTML = chip(f.q); return; }
      box.style.opacity = '0';
      frageEl.textContent = '';
      for (const z of f.f) { if (meinLauf !== lauf) return; frageEl.textContent += z; await warte(38); }
      await warte(450);
      if (meinLauf !== lauf) return;
      antwortEl.textContent = ''; quellenEl.innerHTML = '';
      box.style.opacity = '1';
      const woerter = f.a.split(' ');
      for (let w = 0; w < woerter.length; w++) { if (meinLauf !== lauf) return; antwortEl.textContent += (w ? ' ' : '') + woerter[w]; await warte(55); }
      quellenEl.innerHTML = chip(f.q);
    };
    const weiter = () => { clearTimeout(auto); if (sichtbar) auto = setTimeout(() => { zeigen((aktuell + 1) % fragen.length).then(weiter); }, 6500); };
    box.style.transition = 'opacity .3s ease';
    knoepfe.forEach((k) => k.addEventListener('click', () => { clearTimeout(auto); zeigen(+k.dataset.frage).then(weiter); }));
    if ('IntersectionObserver' in window) {
      let erstes = true;
      new IntersectionObserver(([e]) => {
        sichtbar = e.isIntersecting;
        if (sichtbar && erstes) { erstes = false; zeigen(0).then(weiter); } else weiter();
      }, { threshold: 0.35 }).observe(live);
    }
  }

  // ---------- LEXIA: Rollen-Umschalter („Wer sind Sie?“) ----------
  $$('.rollen').forEach((box) => {
    const tabs = $$('[role="tab"]', box);
    const zeigen = (tab) => {
      tabs.forEach((t) => {
        const an = t === tab;
        t.setAttribute('aria-selected', String(an));
        t.tabIndex = an ? 0 : -1;
        $('#' + t.getAttribute('aria-controls')).hidden = !an;
      });
    };
    tabs.forEach((t, i) => {
      t.tabIndex = i === 0 ? 0 : -1;
      t.addEventListener('click', () => zeigen(t));
      t.addEventListener('keydown', (e) => {
        const n = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!n) return;
        e.preventDefault();
        const ziel = tabs[(i + n + tabs.length) % tabs.length];
        zeigen(ziel);
        ziel.focus();
      });
    });
  });

  // ---------- Download-Seite: Versionen und App-Adresse aus assets/downloads.json ----------
  const dl = $('#dlDateien');
  if (dl || $('[data-app-link]')) {
    fetch('/assets/downloads.json', { cache: 'no-store' }).then((r) => r.json()).then((d) => {
      $$('[data-app-link]').forEach((a) => { if (d.app_url) a.href = d.app_url + (a.dataset.appPfad || ''); });
      if (!dl) return;
      const a = d.aktuell || {};
      const datum = a.datum ? new Date(a.datum).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
      $('#dlVersion').textContent = a.version ? `Version ${a.version}${datum ? ' · ' + datum : ''}` : '';
      $('#dlHinweis').textContent = a.hinweis || '';
      dl.innerHTML = (a.dateien || []).map((f) => f.url
        ? `<a href="${f.url}" class="flex items-center justify-between gap-3 rounded-2xl bg-lexia text-[#0C0C0C] px-5 py-4 font-bold hover:bg-white transition-colors"><span>Für ${f.name} herunterladen</span><span class="text-sm font-semibold opacity-75">${f.groesse || ''}</span></a>`
        : `<div class="flex items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 px-5 py-4"><span class="font-semibold">${f.name}</span><span class="text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full border border-slate-700 text-slate-400">Bald verfügbar</span></div>`).join('');
      const alt = d.frueher || [];
      $('#dlFrueher').innerHTML = alt.length ? `<details><summary class="cursor-pointer text-sm text-slate-400">Frühere Versionen</summary><ul class="mt-3 space-y-2 text-sm">${alt.map((v) => `<li>${v.version} · ${v.datum}${(v.dateien || []).filter((f) => f.url).map((f) => ` · <a class="text-lexia" href="${f.url}">${f.name}</a>`).join('')}</li>`).join('')}</ul></details>` : '';
    }).catch(() => {});
  }

  // ---------- Kaufseite: Zusammenfassung live rechnen, Bestellung an LEXIA senden ----------
  const kauf = $('#kaufForm');
  if (kauf) {
    const p = new URLSearchParams(location.search).get('paket');
    if (p === 'start' || p === 'business') $$('input[name="paket"]', kauf).forEach((r) => { r.checked = r.value === p; });
    const geld = (x) => x.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
    const stand = () => {
      const paket = $('input[name="paket"]:checked', kauf).value;
      const personen = Math.max(1, Math.round(+$('#kPersonen').value || 1));
      const plan = paket === 'start' ? { base: 149, perPerson: 0, incl: 15, credit: 20, creditPP: 0 } : { base: 199, perPerson: 6, incl: 15, credit: 20, creditPP: 1 };
      const weitere = paket === 'start' ? 0 : Math.max(0, personen - plan.incl);
      const netto = plan.base + weitere * plan.perPerson;
      return { paket, personen, plan, weitere, netto, guthaben: plan.credit + weitere * plan.creditPP };
    };
    const zeigen = () => {
      const s = stand();
      $('#kPersonenFeld').hidden = s.paket === 'start';
      $('#kPaket').textContent = s.paket === 'start' ? 'START' : 'BUSINESS';
      $('#kGrund').textContent = geld(s.plan.base);
      $('#kWeitere').textContent = s.paket === 'start' ? 'bis 15 inklusive' : s.weitere ? `15 inkl. + ${s.weitere} × 6 € = ${geld(s.weitere * 6)}` : '15 inklusive';
      $('#kGuthaben').textContent = `${geld(s.guthaben)} inklusive`;
      $('#kNetto').textContent = geld(s.netto);
      $('#kUst').textContent = geld(s.netto * 0.19);
      $('#kBrutto').textContent = geld(s.netto * 1.19);
    };
    kauf.addEventListener('input', zeigen);
    kauf.addEventListener('change', zeigen);
    zeigen();
    kauf.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fehler = $('#kFehler');
      const zeige = (t) => { fehler.textContent = t; fehler.classList.toggle('hidden', !t); };
      const f = new FormData(kauf);
      const s = stand();
      const daten = {
        paket: s.paket, personen: s.paket === 'start' ? 1 : s.personen, zahlweise: f.get('zahlweise') || 'rechnung',
        firma: f.get('firma'), anschrift: f.get('anschrift'), ust_id: f.get('ust_id'), name: f.get('name'), email: f.get('email'),
        telefon: f.get('telefon'), nachricht: f.get('nachricht'), website: f.get('website'), netto_monat: s.netto, zustimmung: $('#kZustimmung').checked,
      };
      if (!String(daten.firma || '').trim() || !String(daten.name || '').trim()) return zeige('Bitte Firma und Ihren Namen angeben.');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(daten.email || ''))) return zeige('Bitte eine gültige E-Mail-Adresse angeben.');
      if (!daten.zustimmung) return zeige('Bitte bestätigen Sie die Hinweise zur Bestellung.');
      zeige('');
      const knopf = $('#kSenden'); knopf.disabled = true; knopf.textContent = 'Wird gesendet …';
      try {
        const cfg = await fetch('/assets/downloads.json', { cache: 'no-store' }).then((r) => r.json());
        const r = await fetch(`${cfg.app_url}/api/bestellung`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(daten) });
        const a = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(a.fehler || 'Fehler');
        kauf.hidden = true; $('#kDanke').classList.remove('hidden'); scrollTo({ top: 0, behavior: 'smooth' });
      } catch (err) {
        // Notfall: Bestellung per E-Mail-Programm schicken, damit nichts verloren geht
        const text = `Bestellung LEXIA ${s.paket === 'start' ? 'Start' : 'Business'}${s.paket === 'business' ? ` (${s.personen} Personen)` : ''}%0D%0AFirma: ${encodeURIComponent(daten.firma)}%0D%0AAnschrift: ${encodeURIComponent(daten.anschrift || '')}%0D%0AUSt-IdNr.: ${encodeURIComponent(daten.ust_id || '')}%0D%0AAnsprechperson: ${encodeURIComponent(daten.name)}, ${encodeURIComponent(daten.email)} ${encodeURIComponent(daten.telefon || '')}%0D%0AZahlung: Rechnung%0D%0A${encodeURIComponent(daten.nachricht || '')}`;
        zeige(`${err.message && err.message !== 'Fehler' && err.message !== 'Failed to fetch' ? err.message + ' ' : ''}Sie können die Bestellung auch per E-Mail senden: `);
        const link = document.createElement('a'); link.href = `mailto:flowsolutions.digital@gmail.com?subject=Bestellung LEXIA&body=${text}`; link.textContent = 'E-Mail öffnen'; link.className = 'underline font-semibold';
        fehler.appendChild(link);
        knopf.disabled = false; knopf.textContent = 'Bestellung absenden';
      }
    });
  }

  // ---------- Abo: monatlich / jährlich ----------
  const billing = $('.billing-toggle');
  if (billing) {
    const set = (mode) => {
      $$('button', billing).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
      $$('[data-show]').forEach((el) => { el.hidden = el.dataset.show !== mode; });
    };
    $$('button', billing).forEach((b) => b.addEventListener('click', () => set(b.dataset.mode)));
    set('monthly');
  }

  // ---------- Abo: Preisrechner ----------
  // Muss mit der Preistabelle in LEXIA übereinstimmen (Plattform → Finanzen → Preise):
  // Grundpreis + max(0, Personen − enthaltene Personen) × € je Person + max(0, KI-Kosten − KI-Guthaben)  (KI zum Einkaufspreis)
  // KI-Kosten je Antwort sind hier nur Schätzwerte; LEXIA rechnet den echten Verbrauch ab.
  const PLANS = {
    start: { name: 'Start', base: 149, perPerson: 0, peopleIncluded: 0, credit: 20, creditPerPerson: 0, maxPeople: 15 },
    business: { name: 'Business', base: 199, perPerson: 6, peopleIncluded: 15, credit: 20, creditPerPerson: 1, maxPeople: Infinity },
  };
  const PER_ANSWER = { schnell: 0.0005, standard: 0.002, gruendlich: 0.015 };
  const monthlyPrice = (plan, people, answers, stufe = 'standard') => {
    const extraPeople = Math.max(0, people - plan.peopleIncluded);
    const credit = plan.credit + extraPeople * plan.creditPerPerson;
    const ai = answers * (PER_ANSWER[stufe] ?? PER_ANSWER.standard);
    const overCost = Math.max(0, ai - credit);
    return { plan, people, extraPeople, credit, ai, overCost,
      fixed: plan.base + plan.perPerson * extraPeople,
      total: plan.base + plan.perPerson * extraPeople + overCost };
  };
  window.lexiaPrice = (planKey, people, perDay, days = 21, stufe = 'standard') => {
    const answers = people * perDay * days;
    return { answers, ...monthlyPrice(PLANS[planKey], people, answers, stufe) };
  };
  const calc = $('#priceCalc');
  if (calc) {
    const people = $('#pcPeople'), perDay = $('#pcQuestions'), days = $('#pcDays'), stufe = $('#pcStufe');
    const pick = $$('#pcPlanPick button');
    let chosen = 'start';
    const fmt = (r) => euro(r.total, r.overCost % 1 ? 2 : 0);
    const update = () => {
      $('#pcPeopleOut').textContent = people.value;
      $('#pcQuestionsOut').textContent = perDay.value;
      const p = +people.value, q = +perDay.value, d = Math.max(+days.value || 0, 0);
      const startOk = p <= PLANS.start.maxPeople;
      pick[0].disabled = !startOk;
      const key = startOk ? chosen : 'business';
      pick.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.plan === key)));
      const st = stufe ? stufe.value : 'standard';
      const b = window.lexiaPrice(key, p, q, d, st);
      $('#pcPlan').textContent = b.plan.name;
      $('#pcTotal').textContent = fmt(b);
      $('#pcAnswers').textContent = num(b.answers);
      $('#pcBase').textContent = euro(b.plan.base);
      $('#pcPersons').textContent = !b.plan.perPerson || !b.extraPeople ? 'im Grundpreis enthalten' : `${b.plan.peopleIncluded} enthalten + ${b.extraPeople} × ${euro(b.plan.perPerson)} = ${euro(b.plan.perPerson * b.extraPeople)}`;
      $('#pcKi').textContent = euro(b.ai, 2);
      $('#pcIncluded').textContent = euro(b.credit, 0);
      $('#pcOver').textContent = b.overCost > 0 ? euro(b.overCost, 2) : 'nichts';

      $('#pcCompare').textContent = !startOk
        ? 'Start gilt für bis zu 15 Personen – ab 16 Personen ist Business das passende Paket.'
        : key === 'start'
          ? `Mit Business (Organigramm, Einarbeitung, Vier-Augen-Prinzip, Nachweise) wären es ${fmt(window.lexiaPrice('business', p, q, d, st))}.`
          : `Ohne die Business-Funktionen reicht Start für ${fmt(window.lexiaPrice('start', p, q, d, st))}.`;
    };
    pick.forEach((btn) => btn.addEventListener('click', () => { chosen = btn.dataset.plan; update(); }));
    [people, perDay, days, stufe].filter(Boolean).forEach((el) => el.addEventListener('input', update));
    update();
  }

  // ---------- Rückmeldung: einheitliches Fenster wie in LEXIA (grüner Siegel-Haken / rotes Kreuz) ----------
  const SIEGEL = 'M' + Array.from({ length: 120 }, (_, i) => {
    const a = (2 * Math.PI * i) / 120, r = 44 + 3.4 * Math.cos(12 * a);
    return `${(50 + r * Math.sin(a)).toFixed(1)} ${(50 - r * Math.cos(a)).toFixed(1)}`;
  }).join(' L') + 'Z';
  window.lexiaRueckmeldung = (ok, titel, text = '', danach) => {
    const symbol = ok
      ? `<svg viewBox="0 0 100 100" class="w-20 h-20" aria-hidden="true"><path d="${SIEGEL}" fill="#62B54B"/><path d="M30 52 L44 66 L71 37" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="square"/></svg>`
      : '<svg viewBox="0 0 100 100" class="w-20 h-20" aria-hidden="true"><path d="M18 18 L82 82 M82 18 L18 82" fill="none" stroke="#E83A33" stroke-width="13" stroke-linecap="round"/></svg>';
    const huelle = document.createElement('div');
    huelle.className = 'fixed inset-0 z-[300] flex items-center justify-center bg-black/60 p-4';
    huelle.innerHTML = `<div role="${ok ? 'status' : 'alertdialog'}" aria-live="${ok ? 'polite' : 'assertive'}" class="w-full max-w-sm rounded-3xl border border-slate-800 bg-[#0C0C0C] p-7 flex flex-col items-center gap-4 text-center shadow-2xl">${symbol}<p class="text-lg font-bold text-white"></p>${text ? '<p class="text-sm text-slate-400"></p>' : ''}${ok ? '' : '<button type="button" class="w-full rounded-xl bg-lexia py-3.5 font-bold text-[#0C0C0C] hover:bg-white transition-colors">OK</button>'}</div>`;
    const [t, x] = huelle.querySelectorAll('p');
    t.textContent = titel;
    if (x) x.textContent = text;
    const zu = () => { huelle.remove(); document.removeEventListener('keydown', taste); if (danach) danach(); };
    const taste = (e) => e.key === 'Escape' && zu();
    document.addEventListener('keydown', taste);
    huelle.addEventListener('click', (e) => { if (e.target === huelle) zu(); });
    huelle.querySelector('button')?.addEventListener('click', zu);
    document.body.appendChild(huelle);
    huelle.querySelector('button')?.focus();
    if (ok) setTimeout(zu, 2000);
  };

  // ---------- Kontakt: Anliegen + vorausgefüllte E-Mail ----------
  const form = $('#contactForm');
  if (form) {
    const chips = $$('.toggle-chip', form);
    const other = $('#sonstigesContainer');
    const syncOther = () => other.classList.toggle('hidden', !chips.some((c) => c.dataset.topic === 'sonstiges' && c.getAttribute('aria-pressed') === 'true'));
    chips.forEach((chip) => {
      chip.setAttribute('aria-pressed', 'false');
      chip.addEventListener('click', () => {
        chip.setAttribute('aria-pressed', String(chip.getAttribute('aria-pressed') !== 'true'));
        syncOther();
      });
    });
    const presets = {
      demo: ['demo'], pilot: ['pilot'], mitdenken: ['pilot'], enterprise: ['sonstiges', 'Enterprise'], buchen: ['pilot'],
      unterlagen: ['unterlagen', '', 'Bitte senden Sie mir den AV-Vertrag (AVV), die technischen und organisatorischen Maßnahmen (TOMs) und die Liste der Unterauftragsverarbeiter.'],
      download: ['sonstiges', 'Bitte benachrichtigen Sie mich, sobald die Desktop-App verfügbar ist.'],
    };
    const preset = presets[new URLSearchParams(location.search).get('anliegen')];
    if (preset) {
      chips.find((c) => c.dataset.topic === preset[0])?.setAttribute('aria-pressed', 'true');
      if (preset[1]) $('#sonstigesText').value = preset[1];
      if (preset[2] && !$('#message').value) $('#message').value = preset[2];
      syncOther();
    }
    // Nachricht geht direkt an LEXIA (Liste auf der Plattform + Mail an Flow Solutions + Bestätigung an den Absender).
    // Klappt das nicht, öffnet sich wie bisher das E-Mail-Programm – es geht nichts verloren.
    const ANLIEGEN = { demo: 'Demo', pilot: 'Pilot', enterprise: 'Enterprise', buchen: 'Buchen', unterlagen: 'Unterlagen', sonstiges: 'Sonstiges' };
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const val = (id) => (document.getElementById(id)?.value || '').trim();
      const gewaehlt = chips.filter((c) => c.getAttribute('aria-pressed') === 'true');
      const topics = gewaehlt.map((c) => c.textContent.trim());
      const name = [val('first-name'), val('last-name')].filter(Boolean).join(' ');
      const nachricht = [val('sonstigesText') ? `Sonstiges: ${val('sonstigesText')}` : '', val('message')].filter(Boolean).join('\n\n');
      const knopf = $('button[type="submit"]', form);
      const alterText = knopf ? knopf.innerHTML : '';
      if (knopf) { knopf.disabled = true; knopf.textContent = 'Wird gesendet …'; }
      try {
        const cfg = await fetch('/assets/downloads.json', { cache: 'no-store' }).then((r) => r.json());
        const r = await fetch(`${cfg.app_url}/api/kontakt`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, firma: val('company'), email: val('email'), anliegen: gewaehlt.map((c) => ANLIEGEN[c.dataset.topic]).filter(Boolean), nachricht, website: (form.querySelector('[name="website"]') || {}).value || '' }),
        });
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).fehler || 'Fehler');
        window.lexiaRueckmeldung(true, 'Danke – Ihre Nachricht ist angekommen.');
        form.innerHTML = '<div class="rounded-3xl border border-lexia/40 bg-[#0b1817] p-8 text-center"><p class="text-2xl font-extrabold">Danke – Ihre Nachricht ist angekommen.</p><p class="mt-3 text-slate-300">Wir melden uns in der Regel innerhalb von zwei Werktagen. Eine Bestätigung ist per E-Mail unterwegs.</p></div>';
      } catch (err) {
        if (knopf) { knopf.disabled = false; knopf.innerHTML = alterText; }
        const lines = [`Name: ${name}`, `Firma: ${val('company') || '–'}`, `E-Mail: ${val('email')}`, `Anliegen: ${topics.join(', ') || '–'}`, '', nachricht];
        const subject = `Anfrage über die Website${name ? ' – ' + name : ''}`;
        // Es geht nichts verloren: Nach „OK“ öffnet sich das E-Mail-Programm mit der fertigen Nachricht
        window.lexiaRueckmeldung(false, 'Das hat nicht geklappt', 'Mit „OK“ öffnet sich Ihr E-Mail-Programm – Ihre Nachricht ist schon eingetragen.', () => {
          location.href = `mailto:flowsolutions.digital@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join('\n'))}`;
        });
      }
    });
  }
})();
