const EZAN = 'https://raw.githubusercontent.com/felipemelo1033-source/ezan-app-main/main/data/';
const ADLAR = ['İmsak', 'Güneş', 'Öğle', 'İkindi', 'Akşam', 'Yatsı'];
const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);

let gunler = {};      // 'TT.MM.JJJJ' -> { v: [6 Minutenwerte], hicri, hicriGun }

const iki = n => String(n).padStart(2, '0');
const anahtar = d => `${iki(d.getDate())}.${iki(d.getMonth() + 1)}.${d.getFullYear()}`;
const dakika = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
const saatYaz = m => `${iki(Math.floor(m / 60))}:${iki(m % 60)}`;
const gunDakika = d => d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;

/* ---------- Stadt & Daten ---------- */
// foldForSearch und formatCityName sind identisch mit script.js (Besucherseite)
function foldForSearch(str) {
    return (str || '').toLocaleUpperCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function formatCityName(name) {
    if (!name) return "";
    const lowerCaseWords = ["an", "der", "den", "dem", "am", "im", "bei", "und", "d.", "a.", "v."];
    let words = name.toLowerCase().split(' ');
    const result = words.map((word, index) => {
        const cap = (w) => {
            if (w.includes('(')) return w.split('(').map(p => p.charAt(0).toUpperCase() + p.slice(1)).join('(');
            return w.charAt(0).toUpperCase() + w.slice(1);
        }
        if (word.includes('-')) return word.split('-').map(p => cap(p)).join('-');
        return (index === 0 || !lowerCaseWords.includes(word)) ? cap(word) : word;
    }).join(' ');
    // (Nicht-lokalisiertes) toLowerCase()/toUpperCase() zerlegt das türkische İ in
    // "I" + separates Punkt-Kombinationszeichen (Unicode-Standardverhalten). Als zwei
    // Zeichen platzieren viele Schriftarten den Punkt falsch statt sauber über dem I –
    // NFC setzt es wieder zu einem einzigen İ-Zeichen zusammen, das jede Schriftart
    // korrekt wie ein normales Zeichen rendert.
    return result.normalize('NFC');
}

async function json(yol) {
    const r = await fetch(yol);
    if (!r.ok) throw new Error(`${r.status} ${yol}`);
    return r.json();
}

// Adresse wie bisher: ?admin&city=STUTTGART&state=850. Ohne city gilt die auf diesem Gerät zuletzt gewählte Stadt.
async function sehirBul() {
    const aranan = foldForSearch(params.get('city'));
    if (!aranan) {
        const id = localStorage.getItem('userCityId');
        if (!id) throw new Error('Keine Stadt in der Adresse');
        return { id, name: localStorage.getItem('userCityName') };
    }
    const eyalet = params.get('state') || localStorage.getItem('userStateId');
    const sehirler = await json(`${EZAN}locations/cities_${eyalet}.json`);
    const sehir = sehirler.find(c => foldForSearch(c.name) === aranan);
    if (!sehir) throw new Error(`Stadt ${aranan} nicht in ${eyalet}`);
    return sehir;
}

async function vakitYukle(id) {
    const { data } = await json(`${EZAN}vakitler/${id}.json`);
    gunler = {};
    data.forEach(d => {
        gunler[d.gregorianDateShort] = {
            v: [d.fajr, d.sunrise, d.dhuhr, d.asr, d.maghrib, d.isha].map(dakika),
            hicri: d.hijriDateLong,
            hicriGun: d.hijriDateShort.split('.').slice(0, 2).join('.') // "1.9" = 1. Ramazan
        };
    });
}

/* ---------- Die sechs Zeiten ---------- */
// Achtzackiger Selçuklu-Stern; Spitzen berühren sich in der Reihe wie im Fliesenmuster
function yildiz(R) {
    const ic = R * Math.cos(Math.PI / 4) / Math.cos(Math.PI / 8);
    return 'M' + Array.from({ length: 16 }, (_, k) => {
        const r = k % 2 ? ic : R, a = k * Math.PI / 8;
        return `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`;
    }).join('L') + 'Z';
}

function vakitleriKur() {
    $('vakitler').innerHTML = ADLAR.map(ad => `
        <li>
          <svg class="yildiz" viewBox="-100 -100 200 200" aria-hidden="true"><path class="govde" d="${yildiz(100)}"/><path class="ic" d="${yildiz(93)}"/></svg>
          <span>${ad}</span><time>--:--</time>
        </li>`).join('');
}

/* ---------- Tag und Sekundentakt ---------- */
let gosterilenGun = '', gosterilenSn = '';

function gunuKur(d) {
    const gun = gunler[anahtar(d)];
    $('miladi').textContent = `${d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })}, ${d.toLocaleDateString('tr-TR', { weekday: 'long' })}`;
    if (!gun) return hataGoster('Bugünün vakitleri bulunamadı.');
    $('hata').hidden = true;
    document.body.classList.remove('yok');
    $('hicri').textContent = gun.hicri;
    document.querySelectorAll('#vakitler time').forEach((t, i) => { t.textContent = saatYaz(gun.v[i]); });
    ayetKur(d, gun.hicriGun);
}

// Ramazan, Bayram, Arefe, Hicri Yılbaşı und Aşure hängen am Hicri-Kalender und haben Vorrang;
// sonst gilt die normale Liste nach Tag und Monat, jedes Jahr gleich.
async function ayetKur(d, hicriGun) {
    try {
        const hicri = await json('./data/ayetler_hicri.json').catch(() => ({}));
        const liste = await json('./data/ayetler.json');
        const bul = gunAy => liste[Object.keys(liste).find(k => k.startsWith(gunAy))];
        const a = hicri[hicriGun] || bul(anahtar(d).slice(0, 6)) || bul('28.02.');
        $('ayet-metin').textContent = `“${a.text.trim()}”`;
        $('ayet-kaynak').textContent = a.quelle;
        $('ayet').hidden = false;
        sigdir();
    } catch (e) {
        console.error(e);
        $('ayet').hidden = true;
    }
}

function tik() {
    const d = new Date(), m = gunDakika(d), sn = iki(d.getSeconds());
    if (sn === gosterilenSn) return;
    gosterilenSn = sn;
    $('saat-sd').textContent = `${iki(d.getHours())}:${iki(d.getMinutes())}`;
    $('saat-sn').textContent = sn;

    if (!Object.keys(gunler).length) return; // noch keine Daten: nur die Uhr läuft
    if (anahtar(d) !== gosterilenGun) { gosterilenGun = anahtar(d); gunuKur(d); }
    const gun = gunler[gosterilenGun];
    if (!gun) return;

    let n = gun.v.findIndex(t => t > m);
    const icinde = n <= 0 ? 5 : n - 1;
    [...$('vakitler').children].forEach((li, i) => li.classList.toggle('simdi', i === icinde));

    const hedef = new Date(d);
    let dk = gun.v[n];
    if (n === -1) {
        hedef.setDate(hedef.getDate() + 1);
        dk = (gunler[anahtar(hedef)] || gun).v[0];
        n = 0;
    }
    hedef.setHours(Math.floor(dk / 60), dk % 60, 0, 0);
    $('sonraki').textContent = ADLAR[n];
    const kalan = Math.max(0, Math.ceil((hedef - d) / 1000));
    const haneler = iki(Math.floor(kalan / 3600)) + iki(Math.floor(kalan / 60) % 60) + iki(kalan % 60);
    document.querySelectorAll('#sayac i').forEach((el, i) => { if (el.textContent !== haneler[i]) el.textContent = haneler[i]; });
}

/* Lange Stadtnamen und Ayet-Texte verkleinern statt abschneiden */
function kucult(el, enBuyuk, enKucuk, sigiyor) {
    for (let boy = enBuyuk; boy >= enKucuk; boy -= .2) {
        el.style.setProperty('--boy', boy.toFixed(1));
        if (sigiyor()) return;
    }
}

function sigdir() {
    const sehir = $('sehir'), ayet = $('ayet');
    kucult(sehir, 9, 5, () => sehir.scrollWidth <= sehir.parentElement.clientWidth);
    kucult(ayet, 5, 2.8, () => $('ayet-metin').offsetHeight + $('ayet-kaynak').offsetHeight * 1.5 <= ayet.clientHeight && ayet.scrollWidth <= ayet.clientWidth);
}

function hataGoster(metin) {
    $('hata').textContent = metin;
    $('hata').hidden = false;
    document.body.classList.add('yok');
}

/* ---------- Start & Dauerbetrieb ---------- */
let sehir = null;

// Fernseher starten oft schneller als das WLAN: bei Fehlern jede halbe Minute erneut versuchen.
// Klappt nur das spätere Nachladen nicht, bleiben die vorhandenen Zeiten stehen.
async function yukle() {
    try {
        sehir = sehir || await sehirBul();
        await vakitYukle(sehir.id);
        $('sehir').textContent = formatCityName(sehir.name);
        gosterilenGun = gosterilenSn = '';
        tik();
        sigdir();
        setTimeout(yukle, 6 * 3600e3);
    } catch (e) {
        console.error(e);
        if (!gunler[anahtar(new Date())]) hataGoster('Vakitler yüklenemedi. İnternet bağlantısını ve adresteki şehri kontrol edin.');
        setTimeout(yukle, 30e3);
    }
}

vakitleriKur();
yukle();
setInterval(tik, 200);
document.fonts.ready.then(sigdir);
addEventListener('resize', sigdir);
