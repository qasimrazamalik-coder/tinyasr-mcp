// Writing systems and word fixes. No dependencies.

const has = (s, re) => re.test(s);

// ---- Gurmukhi to Shahmukhi (Punjabi as written in Pakistan) ----
const PA_WORDS = Object.fromEntries(`ਹੈ ہے|ਹਨ ہن|ਹਾਂ ہاں|ਸੀ سی|ਦਾ دا|ਦੇ دے|ਦੀ دی|ਨੂੰ نوں|ਨੇ نے|ਤੇ تے|ਅਤੇ اتے|ਵਿੱਚ وچ|ਵਿਚ وچ|ਕਿ کہ|ਇਹ ایہہ|ਉਹ اوہ|ਇਸ ایس|ਉਸ اوس|ਇਨ੍ਹਾਂ ایہناں|ਉਨ੍ਹਾਂ اوہناں|ਉਹਨਾਂ اوہناں|ਇੱਕ اک|ਇਕ اک|ਨਹੀਂ نہیں|ਲਈ لئی|ਵੀ وی|ਤੋਂ توں|ਨਾਲ نال|ਜੋ جو|ਜਾਂ یاں|ਤੱਕ تک|ਬਾਅਦ بعد|ਤੌਰ طور|ਵਕਤ وقت|ਵਖ਼ਤ وقت|ਸਾਹਿਬ صاحب|ਇਲਾਕਾ علاقہ|ਇਲਾਕੇ علاقے|ਹਾਲਾਤ حالات|ਹਾਲਤ حالت|ਸ਼ਹਿਰ شہر|ਸ਼ਹਿਰਾਂ شہراں|ਦੁਨੀਆ دنیا|ਦੁਨੀਆਂ دنیا|ਜ਼ਿਆਦਾ زیادہ|ਜ਼ਿਆਦਾਤਰ زیادہ تر|ਸਿਰਫ਼ صرف|ਸਿਰਫ صرف|ਤਰ੍ਹਾਂ طرحاں|ਤਰੀਕਾ طریقہ|ਤਰੀਕੇ طریقے|ਮਤਲਬ مطلب|ਸਾਲ سال|ਸਾਲਾਂ سالاں|ਖ਼ਾਸ خاص|ਖਾਸ خاص|ਅਸਲ اصل|ਅਸਰ اثر|ਸਬੂਤ ثبوت|ਹਿੱਸਾ حصہ|ਹਿੱਸੇ حصے|ਹਾਸਲ حاصل|ਹਕੂਮਤ حکومت|ਹੁਕਮ حکم|ਮੁਤਾਬਕ مطابق|ਮੁਤਾਬਿਕ مطابق|ਤਾਕਤ طاقت|ਮੌਸਮ موسم|ਸਵਾਲ سوال|ਜਵਾਬ جواب|ਇਤਿਹਾਸ اتہاس|ਪਾਕਿਸਤਾਨ پاکستان|ਪੰਜਾਬ پنجاب|ਪੰਜਾਬੀ پنجابی|ਅੰਗਰੇਜ਼ੀ انگریزی|ਉਰਦੂ اردو|ਇਸਲਾਮ اسلام|ਅੱਲਾਹ اللہ|ਅੱਲ੍ਹਾ اللہ|ਮੁਹੰਮਦ محمد|ਅਲੀ علی|ਸਲਾਮ سلام|ਸ਼ੁਕਰੀਆ شکریہ|ਇਨਸਾਨ انسان|ਆਦਮੀ آدمی|ਔਰਤ عورت|ਔਰਤਾਂ عورتاں|ਇਲਾਜ علاج|ਸਿਹਤ صحت|ਇਸਤੇਮਾਲ استعمال|ਮੁਸ਼ਕਲ مشکل|ਮੁਸ਼ਕਿਲ مشکل|ਲੇਕਿਨ لیکن|ਬਿਲਕੁਲ بالکل|ਦਫ਼ਤਰ دفتر|ਦਫਤਰ دفتر|ਕਿਤਾਬ کتاب|ਕਿਤਾਬਾਂ کتاباں|ਖ਼ਬਰ خبر|ਖ਼ਬਰਾਂ خبراں|ਜ਼ਰੂਰੀ ضروری|ਜ਼ਰੂਰ ضرور|ਜ਼ਰੂਰਤ ضرورت|ਹਜ਼ਾਰ ہزار|ਮਸਜਿਦ مسجد|ਸੂਬਾ صوبہ|ਸੂਬੇ صوبے|ਮੁੱਖ مکھ|ਸਦਰ صدر|ਵਜ਼ੀਰ وزیر|ਆਜ਼ਮ اعظم|ਅਦਾਲਤ عدالت|ਕਾਨੂੰਨ قانون|ਕੌਮ قوم|ਕੌਮੀ قومی|ਹੱਕ حق|ਇਜਾਜ਼ਤ اجازت|ਇਤਿਲਾਹ اطلاع|ਵਾਅਦਾ وعدہ|ਸਬਰ صبر|ਤਸਵੀਰ تصویر|ਸੜਕ سڑک|ਹਮਲਾ حملہ|ਹਮਲੇ حملے|ਮੈਂ میں|ਕਿਉਂ کیوں|ਕਿਉਂਕਿ کیونکہ|ਅਸੀਂ اسیں|ਤੁਸੀਂ تسیں|ਆਪਣਾ اپنا|ਆਪਣੇ اپنے|ਆਪਣੀ اپنی|ਆਪਣੀਆਂ اپنیاں|ਆਪ آپ`
  .split('|').map(p => { const i = p.indexOf(' '); return [p.slice(0, i).normalize('NFC'), p.slice(i + 1)]; }));
const PA = { ਕ: 'ک', ਖ: 'کھ', ਗ: 'گ', ਘ: 'گھ', ਙ: 'ن', ਚ: 'چ', ਛ: 'چھ', ਜ: 'ج', ਝ: 'جھ', ਞ: 'ن', ਟ: 'ٹ', ਠ: 'ٹھ', ਡ: 'ڈ', ਢ: 'ڈھ', ਣ: 'ن', ਤ: 'ت', ਥ: 'تھ', ਦ: 'د', ਧ: 'دھ', ਨ: 'ن', ਪ: 'پ', ਫ: 'پھ', ਬ: 'ب', ਭ: 'بھ', ਮ: 'م', ਯ: 'ی', ਰ: 'ر', ਲ: 'ل', ਵ: 'و', ੜ: 'ڑ', ਸ: 'س', ਹ: 'ہ' };
const PA_NUKTA = { ਸ: 'ش', ਖ: 'خ', ਗ: 'غ', ਜ: 'ز', ਫ: 'ف', ਲ: 'ل' };
const NUKTA_G = '\u0A3C';
function shahmukhiWord(w) {
  if (PA_WORDS[w]) return PA_WORDS[w];
  const c = [...w.normalize('NFD').replace(/\u0A4Dਹ/g, 'ھ').replace(/\u0A3F(?=[ਆਓਅ])/g, 'ی').replace(/(?<=[\u0A3E\u0A4B\u0A4Cਆ])ਇ(?=[ਆਓ])/g, 'ی').replace(/\u0A70(?=ਮ)/g, '').replace(/[\u0A70\u0A02](?=[ਬਪ])/g, 'ਮ')];
  let out = '', vowelBefore = false;
  for (let i = 0; i < c.length; i++) {
    const k = c[i], last = i === c.length - 1, start = out === '';
    if (PA[k]) {
      let n = i + 1;
      if (c[n] === NUKTA_G) { out += PA_NUKTA[k] || PA[k]; i++; } else out += PA[k];
      vowelBefore = false;
      continue;
    }
    switch (k) {
      case 'ਅ': out += start ? 'ا' : (c[i + 1] === 'ਾ' ? '' : 'ا'); vowelBefore = true; break;
      case 'ਆ': out += start ? 'آ' : 'ا'; vowelBefore = true; break;
      case 'ਇ': out += start ? 'ا' : 'ئ'; vowelBefore = false; break;
      case 'ਈ': out += start ? 'ای' : 'ئی'; vowelBefore = true; break;
      case 'ਉ': out += start ? 'ا' : 'ؤ'; vowelBefore = true; break;
      case 'ਊ': out += start ? 'او' : 'ؤ'; vowelBefore = true; break;
      case 'ਏ': case 'ਐ': out += start ? (last ? 'اے' : 'ای') : (last ? 'ئے' : 'ئی'); vowelBefore = true; break;
      case 'ਓ': case 'ਔ': out += start ? 'او' : 'ؤ'; vowelBefore = true; break;
      case '\u0A3E': out += 'ا'; vowelBefore = true; break; // aa
      case '\u0A3F': if (last) out += 'ی'; vowelBefore = true; break; // i
      case '\u0A40': out += 'ی'; vowelBefore = true; break; // ii
      case '\u0A41': if (last) out += 'و'; vowelBefore = true; break; // u
      case '\u0A42': out += 'و'; vowelBefore = true; break; // uu
      case '\u0A47': case '\u0A48': out += last ? 'ے' : 'ی'; vowelBefore = true; break; // e, ai
      case '\u0A4B': case '\u0A4C': out += 'و'; vowelBefore = true; break; // o, au
      case '\u0A70': case '\u0A02': case '\u0A01': out += last ? 'ں' : 'ن'; vowelBefore = false; break; // nasal
      default: if (!/[\u0A71\u0A4D\u0A3C\u0A51]/.test(k)) { out += k; vowelBefore = false; } // addak and joiners are not written
    }
  }
  return out;
}

// ---- Devanagari and Gurmukhi to Roman ----
const ROMAN_WORDS = Object.fromEntries(`है hai|हैं hain|हूँ hoon|हूं hoon|हो ho|था tha|थे thay|थी thi|थीं thin|में mein|मैं main|मैंने maine|नहीं nahi|यह yeh|ये yeh|वह woh|वो woh|और aur|कि ke|के ke|की ki|का ka|को ko|से se|ने ne|पर par|भी bhi|ही hi|तो to|जो jo|क्या kya|क्यों kyun|कैसे kaise|कैसा kaisa|कहाँ kahan|कहां kahan|यहाँ yahan|यहां yahan|वहाँ wahan|वहां wahan|बहुत bohat|एक aik|इस is|उस us|इन in|उन un|कर kar|गया gaya|गए gaye|गये gaye|गई gayi|लिए liye|लिये liye|साथ saath|बाद baad|आज aaj|कल kal|आप aap|हम hum|तुम tum|मेरा mera|मेरी meri|मेरे mere|अब ab|जब jab|तब tab|कुछ kuch|सब sab|रहा raha|रहे rahe|रही rahi|शुक्रिया shukriya|ਹੈ hai|ਹਨ han|ਸੀ si|ਵਿੱਚ vich|ਵਿਚ vich|ਨੂੰ nu|ਨਹੀਂ nahi|ਅਤੇ ate|ਇਹ eh|ਉਹ oh|ਤੇ te|ਦਾ da|ਦੇ de|ਦੀ di|ਇੱਕ ikk|ਇਕ ik|ਕਿ ke|ਤੋਂ ton|ਲਈ layi|ਨਾਲ naal|ਵੀ vi|ਕਿਉਂ kyun|ਕਿਉਂਕਿ kyunke`
  .split('|').map(p => p.split(' ')).map(([a, b]) => [a.normalize('NFC'), b]));
const R_CONS = { क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'n', च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'n', ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n', त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n', प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm', य: 'y', र: 'r', ल: 'l', ळ: 'l', व: 'w', श: 'sh', ष: 'sh', स: 's', ह: 'h' };
const R_NUKTA = { क: 'q', ख: 'kh', ग: 'gh', ज: 'z', फ: 'f', ड: 'r', ढ: 'rh', झ: 'zh' };
const R_SIGN = { 'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ॅ': 'e' };
const R_VOWEL = { अ: 'a', आ: 'aa', इ: 'i', ई: 'ee', उ: 'u', ऊ: 'oo', ऋ: 'ri', ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au', ऑ: 'o', ऍ: 'e' };
// Gurmukhi letters sit at the same places in Unicode as Devanagari ones, 0x100 higher
const toDevanagari = w => [...w].map(k => (k === '\u0A70' ? 'ं' : k === '\u0A71' ? '' : k === 'ੜ' ? 'ड़' : /[\u0A00-\u0A6F]/.test(k) ? String.fromCharCode(k.charCodeAt(0) - 0x100) : k)).join('');
function romanWord(word) {
  const w = word.normalize('NFC');
  if (ROMAN_WORDS[w]) return ROMAN_WORDS[w];
  const gurmukhi = has(w, /[\u0A00-\u0A7F]/), c = [...(gurmukhi ? toDevanagari(w.normalize('NFD')) : w).normalize('NFD')];
  const units = []; // [consonant, vowel]; a null vowel is the unwritten short "a"
  for (let i = 0; i < c.length; i++) {
    const k = c[i];
    if (R_CONS[k]) {
      let s = R_CONS[k];
      if (c[i + 1] === '़') { s = R_NUKTA[k] || s; i++; if (gurmukhi && k === 'स') s = 'sh'; }
      const n = c[i + 1];
      if (n === '्') { units.push([s, '']); i++; } else if (R_SIGN[n]) { units.push([s, R_SIGN[n]]); i++; } else units.push([s, null]);
    } else if (R_VOWEL[k]) units.push(['', R_VOWEL[k]]);
    else if ('ंँ'.includes(k)) { if (units.length) { const u = units[units.length - 1]; if (u[1] === null) u[1] = 'a'; units.push([/[पफबभम]/.test(c[i + 1]) ? 'm' : 'n', '']); } }
    else if (k === 'ः') units.push(['h', '']);
    else if (!'़्ऽ\u200c\u200d'.includes(k)) units.push([k, '']);
  }
  // Hindi and Punjabi do not say the short "a" at the end of a word, or between two full syllables
  for (let i = units.length - 1; i >= 0; i--) {
    if (units[i][1] !== null) continue;
    const before = units[i - 1], after = units[i + 1];
    if (!after) units[i][1] = units.length > 1 ? '' : 'a';
    else if (before && before[1] !== '' && after[0] && after[1] !== '' && after[1] !== null) units[i][1] = '';
    else units[i][1] = 'a';
  }
  const end = units.length - 1;
  if (units[end]?.[1] === 'aa') units[end][1] = 'a';
  if (units[end]?.[1] === 'ee') units[end][1] = 'i';
  return units.map(u => u.join('')).join('').replace(/chchh/g, 'chh').replace(/i(?=a)/g, 'iy').replace(/aaiy/g, 'aay');
}

const INDIC = /[\u0900-\u0963\u0971-\u097F\u0A01-\u0A65\u0A70-\u0A75\u200c\u200d]+/g;
export const SCRIPTS = {
  roman: {
    // spoken Urdu is written down in Hindi letters first: those show the vowels, Urdu letters leave them out
    listen: { ur: 'hi', hi: 'hi', pa: 'pa' },
    write: s => s.replace(INDIC, romanWord).replace(/\s*[।॥]/g, '.').replace(/[०-९]/g, d => d.charCodeAt(0) - 0x966).replace(/[੦-੯]/g, d => d.charCodeAt(0) - 0xA66),
  },
  shahmukhi: {
    listen: { pa: 'pa' },
    write: s => s.normalize('NFC').replace(/[\u0A01-\u0A65\u0A70-\u0A75\u200c\u200d]+/g, shahmukhiWord).replace(/\s*[।॥]/g, '۔').replace(/,/g, '،').replace(/\?/g, '؟'),
  },
};
SCRIPTS.urdu = SCRIPTS.shahmukhi;

// ---- your own word list ----
const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function fixer(fixes = {}) {
  const list = Object.entries(fixes).filter(([a]) => a.trim()).sort((a, b) => b[0].length - a[0].length);
  if (!list.length) return s => s;
  const all = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:${list.map(([a]) => escape(a.trim()).replace(/\s+/g, '\\s+')).join('|')})(?![\\p{L}\\p{M}\\p{N}])`, 'giu');
  const key = s => s.toLowerCase().replace(/\s+/g, ' ');
  const to = new Map(list.map(([a, b]) => [key(a.trim()), b]));
  return s => s.replace(all, m => to.get(key(m)) ?? m);
}
