// Netz-Schutz ohne eigene Abhängigkeiten:
//  – TRUST_PROXY: Wem glaubt der Server X-Forwarded-For/-Proto (Absender-IP für die Fehlversuchsbremse, HTTPS für
//    Secure-Cookies und QR-Adressen)? Ohne Eintrag nur einem Proxy auf demselben Rechner (loopback).
//  – Hostnamen im offenen Betrieb (noch kein Konto): Eine fremde Webseite könnte ihren eigenen Namen per DNS auf die
//    Adresse des Servers umbiegen (DNS-Rebinding) und die App dann wie eine eigene Seite bedienen – Herkunft und
//    Ziel stimmen dabei überein, nur der Hostname verrät sie. Deshalb gelten ohne Konto nur Namen, die im Internet
//    niemand vergeben kann (IP-Adressen, localhost, Namen ohne Punkt, .lan, .local, .home.arpa, .internal,
//    .localdomain), dazu der Host aus PUBLIC_URL und die Liste ALLOWED_HOSTS (Komma-getrennt, Platzhalter *.domain).
//    Mit Konto ist die Prüfung nicht nötig: Eine fremde Domain hat kein Anmelde-Cookie.
import net from 'node:net';

// Namen, die im öffentlichen DNS nicht vorkommen (lokale Netze, mDNS, Router)
const LOCAL_SUFFIXES = ['.lan', '.local', '.home.arpa', '.internal', '.localdomain', '.localhost'];

/** Host-Kopfzeile → Name ohne Port, klein, ohne Punkt am Ende; IPv6 ohne eckige Klammern. */
export function hostName(header) {
  let h = String(header ?? '').trim().toLowerCase();
  if (h.startsWith('[')) {
    const end = h.indexOf(']');
    return end > 0 ? h.slice(1, end) : '';
  }
  // „name:port“ (genau ein Doppelpunkt); eine nackte IPv6-Adresse hat mehrere und bleibt ganz
  const i = h.indexOf(':');
  if (i >= 0 && i === h.lastIndexOf(':')) h = h.slice(0, i);
  return h.replace(/\.+$/, '');
}

/** Komma-Liste (ALLOWED_HOSTS) in Einträge zerlegen. */
export const parseHostList = (s) =>
  String(s || '')
    .split(',')
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);

function urlHost(u) {
  const s = String(u || '').trim();
  if (!s) return '';
  try {
    // PUBLIC_URL ohne Schema („dnd.example.org“) gilt als http://dnd.example.org
    return hostName(new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `http://${s}`).host);
  } catch {
    return '';
  }
}

/**
 * Eintrag aus ALLOWED_HOSTS → Hostname. Kopierte Adressen wie „https://dnd.example.org/“ oder „example.org:8080/x“
 * gelten mit ihrem Hostnamen (Schema, Anmeldedaten, Port und Pfad fallen weg). Leer = kein gültiger Name.
 */
export function hostEntry(e) {
  let s = String(e ?? '').trim().toLowerCase();
  s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, '');
  s = s.split(/[/?#]/)[0];
  s = s.slice(s.lastIndexOf('@') + 1);
  const wild = s.startsWith('*.');
  const h = hostName(wild ? s.slice(2) : s);
  if (s === '*') return '*';
  if (!h || !/^[a-z0-9_.:-]+$/.test(h)) return '';
  return wild ? `*.${h}` : h;
}

/**
 * Prüfung für den offenen Betrieb bauen. allowed: ALLOWED_HOSTS (z.B. „dnd.example.org, *.example.net“, „*“ = alle),
 * publicUrl: PUBLIC_URL. Liefert host => true|false (Host-Kopfzeile, wie der Browser sie schickt).
 */
export function createHostCheck({ allowed = process.env.ALLOWED_HOSTS, publicUrl = process.env.PUBLIC_URL, warn = false } = {}) {
  const exact = new Set();
  const domains = []; // aus *.example.org: der Name selbst und alles darunter
  let all = false;
  for (const raw of parseHostList(allowed)) {
    const e = hostEntry(raw);
    if (!e) {
      if (warn) console.warn(`ALLOWED_HOSTS: "${raw}" is not a host name and is ignored (expected e.g. dnd.example.org or *.example.org).`);
      continue;
    }
    if (warn && e !== raw) console.warn(`ALLOWED_HOSTS: using the host name "${e}" from "${raw}".`);
    if (e === '*') all = true;
    else if (e.startsWith('*.')) domains.push(e.slice(2));
    else exact.add(e);
  }
  const pub = urlHost(publicUrl);
  if (pub) exact.add(pub);
  return (header) => {
    // Ohne Host-Kopfzeile (HTTP/1.0, Werkzeuge): kein Browser, also auch kein Rebinding
    if (header == null || header === '') return true;
    const h = hostName(header);
    if (!h) return false;
    if (all || exact.has(h) || net.isIP(h)) return true;
    if (!h.includes('.')) return true; // localhost, nas, raspberrypi …
    if (LOCAL_SUFFIXES.some((s) => h.endsWith(s))) return true;
    return domains.some((d) => h === d || h.endsWith(`.${d}`));
  };
}

/** Erklärung für abgelehnte Namen – zweisprachig, weil die Seite selbst nicht erreichbar ist. */
export function hostRejectedText(host) {
  const name = hostName(host).replace(/[^\w.:-]/g, '').slice(0, 100) || '?';
  return [
    `This server does not accept the host name "${name}". As long as no account is set up, it only answers to local addresses (IP addresses, localhost, names without a dot, .lan, .local, .home.arpa, .internal, .localdomain). To allow this name, add it to the environment variable ALLOWED_HOSTS (e.g. ALLOWED_HOSTS=${name}) or set PUBLIC_URL, then restart the server. Better: open the app by its IP address and set up an account – then this check is no longer needed.`,
    `Dieser Server nimmt den Hostnamen „${name}“ nicht an. Solange kein Konto eingerichtet ist, antwortet er nur auf lokale Adressen (IP-Adressen, localhost, Namen ohne Punkt, .lan, .local, .home.arpa, .internal, .localdomain). Um diesen Namen freizugeben, ihn in die Umgebungsvariable ALLOWED_HOSTS eintragen (z. B. ALLOWED_HOSTS=${name}) oder PUBLIC_URL setzen und den Server neu starten. Besser: die App über ihre IP-Adresse öffnen und ein Konto einrichten – dann entfällt diese Prüfung.`,
  ];
}

const escHtml = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const PAGE_TEXT = {
  en: {
    title: 'Host name not accepted',
    lead: (n) => `This Tabletop Forge server does not accept the host name <b>${n}</b>.`,
    why: 'As long as no account is set up, it only answers to local addresses: IP addresses, localhost, names without a dot and names ending in .lan, .local, .home.arpa, .internal or .localdomain. This protects the open app from other websites (DNS rebinding).',
    fix: 'To use this name:',
    steps: (n) => [
      `Open the app by its IP address and set up an account (recommended) – then this check is no longer needed.`,
      `Or add the name to the environment variable <code>ALLOWED_HOSTS</code> (e.g. <code>ALLOWED_HOSTS=${n}</code>) and restart the server.`,
      `Or set <code>PUBLIC_URL</code> to the address you use (e.g. <code>https://${n}</code>) and restart the server.`,
    ],
  },
  de: {
    title: 'Hostname nicht erlaubt',
    lead: (n) => `Dieser Tabletop-Forge-Server nimmt den Hostnamen <b>${n}</b> nicht an.`,
    why: 'Solange kein Konto eingerichtet ist, antwortet er nur auf lokale Adressen: IP-Adressen, localhost, Namen ohne Punkt und Namen auf .lan, .local, .home.arpa, .internal oder .localdomain. Das schützt die offene App vor fremden Webseiten (DNS-Rebinding).',
    fix: 'So lässt sich dieser Name nutzen:',
    steps: (n) => [
      `Die App über ihre IP-Adresse öffnen und ein Konto einrichten (empfohlen) – dann entfällt diese Prüfung.`,
      `Oder den Namen in die Umgebungsvariable <code>ALLOWED_HOSTS</code> eintragen (z. B. <code>ALLOWED_HOSTS=${n}</code>) und den Server neu starten.`,
      `Oder <code>PUBLIC_URL</code> auf die genutzte Adresse setzen (z. B. <code>https://${n}</code>) und den Server neu starten.`,
    ],
  },
};

/** Dieselbe Erklärung als kleine Seite (Handy-tauglich, im Stil der App, ohne externe Dateien – die wären ebenfalls gesperrt). */
export function hostRejectedPage(host, lang = 'en') {
  const t = PAGE_TEXT[lang] || PAGE_TEXT.en;
  const name = escHtml(hostName(host).replace(/[^\w.:-]/g, '').slice(0, 100) || '?');
  const items = t.steps(name).map((x) => `<li>${x}</li>`).join('');
  return `<!doctype html>
<html lang="${lang === 'de' ? 'de' : 'en'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${t.title} – Tabletop Forge</title>
<style>
:root{color-scheme:dark}
body{margin:0;background:#15130f;color:#ece4d4;font:16px/1.5 'Segoe UI',system-ui,-apple-system,Roboto,sans-serif}
main{max-width:640px;margin:0 auto;padding:24px 16px}
.brand{color:#c9a24a;font-family:Georgia,'Times New Roman',serif;font-size:15px;letter-spacing:.04em}
h1{font-family:Georgia,'Times New Roman',serif;font-weight:normal;font-size:24px;margin:.3em 0 .6em}
.card{background:#262219;border:1px solid #4a4233;border-left:4px solid #c9a24a;border-radius:8px;padding:14px 16px}
p{margin:.5em 0}.muted{color:#a79c86}
ol{margin:.4em 0 0;padding-left:1.3em}li{margin:.45em 0}
code{background:#1e1b16;border:1px solid #4a4233;border-radius:4px;padding:1px 4px;font-size:14px;overflow-wrap:anywhere}
</style>
</head>
<body><main>
<div class="brand">Tabletop Forge</div>
<h1>${t.title}</h1>
<div class="card">
<p>${t.lead(name)}</p>
<p class="muted">${t.why}</p>
<p>${t.fix}</p>
<ol>${items}</ol>
</div>
</main></body>
</html>
`;
}

/**
 * TRUST_PROXY wie Express („loopback“, „10.0.0.2“, „loopback, 172.16.0.0/12“), dazu Zahlen (Anzahl Proxys davor)
 * und true/false. Ohne Eintrag: nur loopback.
 */
export function parseTrustProxy(v) {
  const s = String(v ?? '').trim();
  if (!s) return 'loopback';
  if (/^\d+$/.test(s)) return Number(s);
  if (/^true$/i.test(s)) return true;
  if (/^false$/i.test(s)) return false;
  return s;
}

/**
 * Warnung für TRUST_PROXY als Zahl oder true: Express vertraut dann dem direkten Gegenüber, egal wer es ist. Wer den
 * Server direkt erreicht (z.B. den Port im Heimnetz), kann so eine falsche Absenderadresse (Fehlversuchsbremse)
 * und HTTPS vortäuschen. Besser die Adresse des Proxys eintragen. null = keine Warnung nötig.
 */
export function trustProxyWarning(v) {
  const t = parseTrustProxy(v);
  if (t === true || (typeof t === 'number' && t > 0)) {
    return `TRUST_PROXY="${String(v).trim()}" trusts X-Forwarded-For/-Proto from ANY client that connects to this server directly – it counts proxy hops, not addresses. Anyone who can reach the server port without going through the proxy can then fake their address (bypassing the login and guest code rate limits) and pretend to use HTTPS. Use the address of your reverse proxy instead, e.g. TRUST_PROXY=192.168.1.20 (several: comma-separated, subnets like 10.0.0.0/24 work too).`;
  }
  return null;
}

/** Adresse für Meldungen (IPv4 ohne „::ffff:“-Vorsatz). */
export const plainAddress = (a) => String(a || '').replace(/^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/, '');
