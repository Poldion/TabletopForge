// Einstellungen › Kampagne „…“: alles, was für genau diese Kampagne gilt (auf allen Geräten gleich).
// Allgemein (Name, Pitch) · Anzeigen (Sprache von Spieltisch und Spieler-Display, Einheiten, Pausenbildschirm; die
// Darstellung flüssig/sparsam gilt seit Runde 3 je Gerät) · Regeln & Kampf (Regelversion, was Spieler im Kampf sehen, Würfel) · BasaltNotes · Sicherung ·
// Gefahrenzone. Früher Kampagne › Einstellungen, Bildschirme und das Kampf-Panel; die Formulare sind umgezogen.
import { h, fill, api, toast, bindInput, prompt2 } from './util.js';
import { icon } from './icons.js';
import { tr, lang, LANGUAGES } from './i18n.js';
import { UNIT_SYSTEMS, unitsOf } from '../../shared/units.js';
import { RULES_VERSIONS, rulesVersionOf } from '../../shared/rules-version.js';
import { basalt, loadBasalt, basaltVault } from './basalt.js';
import { backupCard } from './backup.js';
import { group, goLink } from './settings-sections.js';

const field = (label, input, hint) => h('div.settings-field', h('label', label), input, hint ? h('div.small.muted', hint) : null);
const card = (title, ...children) => h('section.card.settings-card', title ? h('h3', { style: { marginTop: 0 } }, title) : null, ...children);

// Was Spieler im Kampf von den TP sehen (dieselben Texte wie im Kampf-Panel, combat-panel.js)
const HP_MODES = () => ({ none: tr('TP für Spieler verborgen'), bloodied: tr('Nur „Blutend“-Symbol'), bar: tr('TP-Balken zeigen') });
const COMBAT_DEFAULTS = { hpPlayers: 'bloodied', bloodied: 0.25, conditionsPlayers: false };

const select = (options, value, onchange) => {
  const el = h('select', options.map(([v, l]) => h('option', { value: v, selected: String(v) === String(value) }, l)));
  el.addEventListener('change', () => onchange(el.value));
  return el;
};

export async function campaignSection(ctx) {
  let sync;
  try {
    sync = await ctx.campaignSync();
  } catch (err) {
    return card(null, h('p', err.message || tr('Kampagne nicht gefunden')));
  }
  if (!sync?.state) return card(null, h('p', tr('Kampagne nicht gefunden')));
  await loadBasalt();
  const S = () => sync.state;
  const cid = sync.campaignId;
  // Nie in der Spielleitung geöffnete Kampagne (z.B. aus der Startseite hier eingestellt): wie beim ersten Öffnen einmal
  // die Sprache dieses Geräts und passende Einheiten fest eintragen – sonst sprängen sie später (vgl. dm.js)
  if (S().display && !LANGUAGES[S().display.lang]) {
    const ops = [{ t: 'set', p: ['display', 'lang'], v: lang }];
    if (!UNIT_SYSTEMS[S().units]) ops.push({ t: 'set', p: ['units'], v: unitsOf(null, lang) });
    sync.do(ops);
  }
  const refreshers = [];
  /** Auswahl, die dem Zustand folgt (Änderungen auf anderen Geräten), solange niemand darin arbeitet. */
  const live = (make) => {
    let el = make();
    const wrap = h('div.settings-live', el);
    refreshers.push(() => {
      if (wrap.contains(document.activeElement)) return;
      const next = make();
      wrap.replaceChildren(next);
      el = next;
    });
    return wrap;
  };

  // --- Allgemein ---
  const name = h('input', { maxlength: 120 });
  const desc = h('textarea', { rows: 4 });
  const stats = h('div.small');
  refreshers.push(
    bindInput(name, () => S().name, (v) => sync.set(['name'], v.trim() || 'Unbenannt')),
    bindInput(desc, () => S().description, (v) => sync.set(['description'], v)),
    () => {
      const st = S();
      // Einzahl/Mehrzahl je Zahl (englisch „1 adventure“, „2 adventures“)
      const n = (o) => Object.keys(o || {}).length;
      const [a, s, m, f, l] = [n(st.adventures), n(st.sessions), n(st.maps), n(st.assets), n(st.lore)];
      stats.textContent = [
        a === 1 ? tr('1 Abenteuer') : tr('{n} Abenteuer', { n: a }),
        s === 1 ? tr('1 Session') : tr('{n} Sessions', { n: s }),
        m === 1 ? tr('1 Karte') : tr('{n} Karten', { n: m }),
        f === 1 ? tr('1 Datei') : tr('{n} Dateien', { n: f }),
        l === 1 ? tr('1 Lore-Eintrag') : tr('{n} Lore-Einträge', { n: l }),
      ].join(' · ');
    },
  );
  const general = card(
    tr('Allgemein'),
    field(tr('Name'), name),
    field(tr('Beschreibung / Pitch'), desc),
    h('div.section-title', tr('Umfang')),
    stats,
    ctx.mode === 'page' ? h('div.row', { style: { marginTop: '10px' } }, h('a.btn', { href: `/dm.html?c=${encodeURIComponent(cid)}` }, icon('play'), tr(' Kampagne öffnen'))) : null,
  );

  // --- Anzeigen (Spieltisch und Spieler-Display dieser Kampagne) ---
  const displayLang = live(() => select(Object.entries(LANGUAGES), LANGUAGES[S().display?.lang] ? S().display.lang : lang, (v) => LANGUAGES[v] && sync.set(['display', 'lang'], v)));
  // Einheiten fest je Kampagne (beim Laden auf dem Server bzw. beim ersten Öffnen eingetragen, shared/display-lang.js)
  const units = live(() => select(Object.entries(UNIT_SYSTEMS).map(([k, l]) => [k, tr(l)]), unitsOf(S(), S().display?.lang || 'de'), (v) => sync.set(['units'], v)));
  const pause = live(() => {
    const t = S().display.table;
    const input = h('input', { type: 'checkbox', checked: t.pauseScreen !== false });
    input.addEventListener('change', () => sync.set(['display', 'table', 'pauseScreen'], input.checked));
    return h('label.inline', input, h('span', tr('Beim Verdunkeln Pausenbildschirm zeigen')));
  });
  const pauseText = h('input', {
    placeholder: tr('Eigene Nachricht – leer = wechselnde Sprüche'),
    title: tr('Erscheint auf dem verdunkelten Tisch, z.B. „5 Minuten Pause – Pizza ist da!“'),
  });
  refreshers.push(bindInput(pauseText, () => S().display.table.pauseText || '', (v) => sync.set(['display', 'table', 'pauseText'], v.trim()), { event: 'change' }));
  // Darstellung (flüssig/sparsam) gilt jetzt je Gerät (Frage 3): Einstellungen › Dieses Gerät bzw. die Geräteliste unter
  // Anzeigen & Geräte. Ein früher gesetzter Wert der Kampagne bleibt Vorgabe für Anzeigen ohne eigene Darstellung – er
  // wird nur noch angezeigt, nicht mehr hier geändert (und nicht gelöscht).
  const perf = live(() => {
    const old = S().display?.table?.perf;
    const links = h('div.row', { style: { marginTop: '6px', gap: '6px' } }, goLink(ctx, tr('Dieses Gerät'), 'device', 'display'), goLink(ctx, tr('Geräte'), 'displays', 'devices'));
    if (old !== 'high' && old !== 'low') return h('div', h('p.small.muted', tr('Flüssig oder sparsam stellst du je Gerät ein: für diesen Browser unter Dieses Gerät, für Kiosks und freigegebene Anzeigen in der Geräteliste.')), links);
    return h(
      'div',
      h('p.small', tr('Ältere Vorgabe dieser Kampagne: {x}. Sie gilt nur noch für Anzeigen, die keine eigene Darstellung haben.', { x: old === 'high' ? tr('Flüssig') : tr('Sparsam') })),
      h('p.small.muted', tr('Flüssig oder sparsam stellst du je Gerät ein: für diesen Browser unter Dieses Gerät, für Kiosks und freigegebene Anzeigen in der Geräteliste.')),
      links,
    );
  });
  const displays = card(
    tr('Anzeigen'),
    h(
      'div.grid2',
      field(tr('Sprache für Spieltisch & Spieler-Display'), displayLang),
      field(tr('Einheiten'), units),
    ),
    h('p.small.muted', tr('Spieltisch und Spieler-Display zeigen immer diese Sprache – egal, wer die Kampagne öffnet. Einheiten: metrisch rechnet nach den deutschen Regelwerken (1 Feld = 1,5 m, 1 Meile = 1,5 km, 1 Pfund = 0,5 kg); gespeichert wird intern immer in Fuß, ein Wechsel ändert keine Daten.')),
    h('div.section-title', tr('Pausenbildschirm')),
    pause,
    field(tr('Nachricht beim Verdunkeln'), pauseText),
    h('div.section-title', tr('Darstellung')),
    perf,
    // Eigener Abschnitt: die Maße gehören nicht zur Darstellung und gelten für alle Kampagnen
    h('div.section-title', tr('Spieltisch-Maße')),
    h('p.small.muted', tr('Größe und Auflösung des Fernsehers gelten für alle Kampagnen – unter Anzeigen & Geräte.')),
    h('div.row', goLink(ctx, tr('Spieltisch-Maße'), 'displays', 'table')),
  );

  // --- Regeln & Kampf ---
  const combatOpts = () => S().display?.combat || {};
  const setCombat = (k, v) => sync.set(['display', 'combat'], { ...COMBAT_DEFAULTS, ...combatOpts(), [k]: v });
  const rulesSel = live(() =>
    select(
      RULES_VERSIONS.map((v) => [v, v === '2014' ? tr('Regeln 2014') : tr('Regeln 2024')]),
      rulesVersionOf(S()),
      (v) => RULES_VERSIONS.includes(v) && sync.set(['rulesVersion'], v),
    ),
  );
  const hpSel = live(() => select(Object.entries(HP_MODES()), combatOpts().hpPlayers || 'bloodied', (v) => setCombat('hpPlayers', v)));
  const bloodied = live(() =>
    select(
      [
        [0.25, tr('Blutend ab 25 %')],
        [0.5, tr('Blutend ab 50 %')],
      ],
      combatOpts().bloodied ?? 0.25,
      (v) => setCombat('bloodied', Number(v)),
    ),
  );
  const conditions = live(() => {
    const input = h('input', { type: 'checkbox', checked: !!combatOpts().conditionsPlayers });
    input.addEventListener('change', () => setCombat('conditionsPlayers', input.checked));
    return h('label.inline', input, h('span', tr('Zustände zeigen')));
  });
  const dice = live(() => {
    const cur = combatOpts().dice || 'table';
    return h(
      'div.seg',
      { role: 'group', 'aria-label': tr('Wer würfelt für die Gegner?') },
      h('button', { type: 'button', class: cur === 'table' ? 'active' : '', onclick: () => setCombat('dice', 'table') }, icon('d20'), tr(' am Tisch')),
      h('button', { type: 'button', class: cur === 'digital' ? 'active' : '', onclick: () => setCombat('dice', 'digital') }, tr('digital')),
    );
  });
  const rules = card(
    tr('Regeln & Kampf'),
    field(tr('Regelversion'), rulesSel, tr('Vorgabe für neue Reise-Routen (Tempo im Gelände). Jede Route lässt sich weiter einzeln umstellen.')),
    h('div.section-title', tr('Anzeige für Spieler')),
    h('div.grid2', field(tr('TP der Gegner'), hpSel), field(tr('Ab wann ein Token als „blutend“ gilt'), bloodied)),
    h('div.settings-check', conditions, h('div.small.muted', tr('Zustände (vergiftet, liegend …) auf Spieltisch und Spieler-Display zeigen.'))),
    h('div.section-title', tr('Würfel für Gegner')),
    dice,
    h('p.small.muted', tr('Am Tisch würfelst du selbst und trägst das Ergebnis ein; digital würfelt der Manager Angriffe und Schaden der Gegner.')),
  );

  // --- BasaltNotes: Vault und Kampagne (für Charaktere und Hintergründe) ---
  let basaltBox = null;
  if (basalt.enabled) {
    const setB = (v) => sync.set(['basalt'], { ...(S().basalt || {}), ...v });
    const sel = h('select', { onchange: (e) => setB({ campaign: e.target.value || null }) });
    const hint = h('p.small.muted', tr('Lädt aus BasaltNotes …'));
    const loadCampaigns = () => {
      fill(sel, h('option', { value: '' }, tr('gleichnamig („{name}“)', { name: S().name })));
      // Ohne eigenen Vault und ohne Standard-Vault in den Diensten gibt es nichts abzufragen
      if (!basaltVault(S())) return (hint.textContent = tr('Für diese Kampagne ist noch kein Vault gewählt.'));
      api('GET', `/api/basalt/campaigns?vault=${encodeURIComponent(basaltVault(S()))}`)
        .then((list) => {
          const cur = S().basalt?.campaign;
          sel.append(...list.map((c) => h('option', { value: c.title, selected: c.title === cur }, c.title)));
          if (cur && !list.some((c) => c.title === cur)) sel.append(h('option', { value: cur, selected: true }, cur));
          hint.textContent = list.length ? tr('Charaktere der Gruppe lassen sich mit ihren Notizen in dieser Kampagne verknüpfen.') : tr('In diesem Vault gibt es noch keine Kampagnen.');
        })
        .catch((err) => (hint.textContent = err.message));
    };
    // Vault wechseln: Kampagnenauswahl zurücksetzen (die alte gibt es dort meist nicht)
    const vaultSel = h('select', { onchange: (e) => (setB({ vault: e.target.value || null, campaign: null }), loadCampaigns()) }, h('option', { value: '' }, basalt.vault ? tr('Standard („{vault}“)', { vault: basalt.vault }) : tr('– Vault wählen –')));
    api('GET', '/api/basalt/vaults')
      .then((list) => {
        const cur = S().basalt?.vault;
        vaultSel.append(...list.map((v) => h('option', { value: v.id, selected: v.id === cur }, v.name === v.id ? v.id : `${v.name} (${v.id})`)));
        if (cur && !list.some((v) => v.id === cur)) vaultSel.append(h('option', { value: cur, selected: true }, cur));
      })
      .catch((err) => (hint.textContent = err.message));
    loadCampaigns();
    basaltBox = card(tr('BasaltNotes'), h('div.grid2', field(tr('Vault'), vaultSel), field(tr('Kampagne in BasaltNotes'), sel)), hint);
  }

  // --- Gefahrenzone ---
  const remove = async () => {
    const n = S().name;
    const typed = await prompt2(tr('Zum Löschen den Namen „{name}“ eingeben. Alle Karten, Notizen und Dateien gehen verloren.', { name: n }), '', { ok: tr('Löschen'), danger: true, label: tr('Name der Kampagne'), placeholder: String(n).trim(), match: String(n).trim() });
    if (typed == null) return;
    if (typed !== n.trim()) return toast(tr('Der Name stimmt nicht – nichts gelöscht.'), 4000);
    // Die eigene Meldung „Kampagne wurde gelöscht“ (sync.js) ist hier überflüssig
    sync.socket.off('campaign-deleted');
    try {
      await api('DELETE', `/api/campaigns/${encodeURIComponent(cid)}`);
    } catch (err) {
      return toast(err.message, 5000);
    }
    toast(tr('Kampagne gelöscht'));
    location.href = '/';
  };
  const danger = h(
    'section.card.settings-card.danger-zone',
    h('h3', { style: { marginTop: 0 } }, icon('alert'), ' ', tr('Gefahrenzone')),
    h('p.small.muted', tr('Löscht die Kampagne mit allen Abenteuern, Karten, Notizen und Dateien – für alle Geräte. Das lässt sich nicht rückgängig machen; lade vorher eine Sicherung herunter.')),
    h('button.danger', { type: 'button', onclick: remove }, icon('trash'), tr(' Kampagne löschen …')),
  );

  const el = h(
    'div',
    group('general', null, general),
    group('displays', null, displays),
    group('rules', null, rules),
    basaltBox ? group('basalt', null, basaltBox) : null,
    group('backup', null, backupCard({ cid, name: () => S().name })),
    group('danger', null, danger),
  );
  const refresh = () => refreshers.forEach((f) => f());
  refresh();
  const off = sync.on(() => (el.isConnected ? refresh() : off()));
  return el;
}
