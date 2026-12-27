'use strict';
/* Kruti Dev 010 (old Hindi typing font) to Unicode Hindi. Old court files typed in Kruti Dev look like
   "U;k;ky;" in other fonts; this turns them into proper Hindi (न्यायालय) that works everywhere. */
const KRUTI = (() => {
  // longer keys first; order matters
  const PAIRS = [
    ['ñ', '॰'], ['Q+Z', 'QZ+'], ['sas', 'sa'], ['aa', 'a'], [')Z', 'र्द्ध'], ['ZZ', 'Z'],
    ['å', '०'], ['ƒ', '१'], ['„', '२'], ['…', '३'], ['†', '४'], ['‡', '५'], ['ˆ', '६'], ['‰', '७'], ['Š', '८'], ['‹', '९'],
    ['¶+', 'फ़्'], ['d+', 'क़'], ['[+k', 'ख़'], ['[+', 'ख़्'], ['x+', 'ग़'], ['T+', 'ज़्'], ['t+', 'ज़'], ['M+', 'ड़'], ['<+', 'ढ़'], ['Q+', 'फ़'], [';+', 'य़'], ['j+', 'ऱ'], ['u+', 'ऩ'],
    ['Ùk', 'त्त'], ['Ù', 'त्त्'], ['Dr', 'क्त'], ['–', 'दृ'], ['—', 'कृ'], ['é', 'न्न'], ['™', 'न्न्'], ['=kk', '=k'], ['f=k', 'f='],
    ['à', 'ह्न'], ['á', 'ह्य'], ['â', 'हृ'], ['ã', 'ह्म'], ['ºz', 'ह्र'], ['º', 'ह्'], ['í', 'द्द'], ['{k', 'क्ष'], ['{', 'क्ष्'], ['=', 'त्र'], ['«', 'त्र्'],
    ['Nî', 'छ्य'], ['Vî', 'ट्य'], ['Bî', 'ठ्य'], ['Mî', 'ड्य'], ['<î', 'ढ्य'], ['|', 'द्य'], ['K', 'ज्ञ'], ['}', 'द्व'],
    ['J', 'श्र'], ['Vª', 'ट्र'], ['Mª', 'ड्र'], ['<ªª', 'ढ्र'], ['Nª', 'छ्र'], ['Ø', 'क्र'], ['Ý', 'फ्र'], ['nzZ', 'र्द्र'], ['æ', 'द्र'], ['ç', 'प्र'], ['Á', 'प्र'], ['xz', 'ग्र'], ['#', 'रु'], [':', 'रू'],
    ['v‚', 'ऑ'], ['vks', 'ओ'], ['vkS', 'औ'], ['vk', 'आ'], ['v', 'अ'], ['b±', 'ईं'], ['Ã', 'ई'], ['bZ', 'ई'], ['b', 'इ'], ['m', 'उ'], ['Å', 'ऊ'], [',s', 'ऐ'], [',', 'ए'], ['_', 'ऋ'],
    ['ô', 'क्क'], ['d', 'क'], ['Dk', 'क'], ['D', 'क्'], ['[k', 'ख'], ['[', 'ख्'], ['x', 'ग'], ['Xk', 'ग'], ['X', 'ग्'], ['Ä', 'घ'], ['?k', 'घ'], ['?', 'घ्'], ['³', 'ङ'],
    ['p', 'च'], ['Pk', 'च'], ['P', 'च्'], ['N', 'छ'], ['t', 'ज'], ['Tk', 'ज'], ['T', 'ज्'], ['>', 'झ'], ['÷', 'झ्'], ['¥', 'ञ'],
    ['ê', 'ट्ट'], ['ë', 'ट्ठ'], ['V', 'ट'], ['B', 'ठ'], ['ì', 'ड्ड'], ['ï', 'ड्ढ'], ['M', 'ड'], ['<', 'ढ'], ['.k', 'ण'], ['.', 'ण्'],
    ['r', 'त'], ['Rk', 'त'], ['R', 'त्'], ['Fk', 'थ'], ['F', 'थ्'], [')', 'द्ध'], ['n', 'द'], ['/k', 'ध'], ['èk', 'ध'], ['/', 'ध्'], ['Ë', 'ध्'], ['è', 'ध्'], ['u', 'न'], ['Uk', 'न'], ['U', 'न्'],
    ['i', 'प'], ['Ik', 'प'], ['I', 'प्'], ['Q', 'फ'], ['¶', 'फ्'], ['c', 'ब'], ['Ck', 'ब'], ['C', 'ब्'], ['Hk', 'भ'], ['H', 'भ्'], ['e', 'म'], ['Ek', 'म'], ['E', 'म्'],
    [';', 'य'], ['¸', 'य्'], ['j', 'र'], ['y', 'ल'], ['Yk', 'ल'], ['Y', 'ल्'], ['G', 'ळ'], ['o', 'व'], ['Ok', 'व'], ['O', 'व्'],
    ["'k", 'श'], ["'", 'श्'], ['"k', 'ष'], ['"', 'ष्'], ['l', 'स'], ['Lk', 'स'], ['L', 'स्'], ['g', 'ह'],
    ['È', 'ीं'], ['z', '्र'],
    ['Ì', 'द्द'], ['Í', 'ट्ट'], ['Î', 'ट्ठ'], ['Ï', 'ड्ड'], ['Ñ', 'कृ'], ['Ò', 'भ'], ['Ó', '्य'], ['Ô', 'ड्ढ'], ['Ö', 'झ्'], ['Ü', 'श्'],
    ['‚', 'ॉ'], ['ks', 'ो'], ['kS', 'ौ'], ['k', 'ा'], ['h', 'ी'], ['q', 'ु'], ['w', 'ू'], ['`', 'ृ'], ['s', 'े'], ['S', 'ै'],
    ['a', 'ं'], ['¡', 'ँ'], ['%', 'ः'], ['W', 'ॅ'], ['•', 'ऽ'], ['·', 'ऽ'], ['~j', '्र'], ['~', '्'], ['\\', '?'], ['+', '़'],
    ['^', '‘'], ['*', '’'], ['Þ', '“'], ['ß', '”'], ['¼', '('], ['½', ')'], ['¿', '{'], ['À', '}'], ['¾', '='], ['A', '।'], ['-', '.'], ['&', '-'], ['Œ', '॰'], [']', ','], ['@', '/'],
  ].sort((a, b) => b[0].length - a[0].length);
  const MATRAS = 'ािीुूृेैोौंँः़्ॅॉ';
  const isCons = c => /[\u0915-\u0939\u0958-\u095F]/.test(c);
  function convert(input) {
    let s = String(input || '');
    // 1) map every Kruti key to Unicode (longest keys first), keeping English digits as they are
    let out = ''; let i = 0;
    while (i < s.length) {
      let hit = null; for (const [k, v] of PAIRS) if (s.startsWith(k, i)) { hit = [k, v]; break; }
      if (hit) { out += hit[1]; i += hit[0].length; } else { out += s[i]; i++; }
    }
    // 2) 'f' (short i) is typed before its consonant: move it after the consonant cluster
    let r = ''; const a = [...out];
    for (let j = 0; j < a.length; j++) {
      if (a[j] === 'f') {
        let k = j + 1; let cluster = '';
        while (k < a.length && isCons(a[k]) && a[k + 1] === '्') { cluster += a[k] + a[k + 1]; k += 2; }
        if (k < a.length && isCons(a[k])) { cluster += a[k]; k++; if (a[k] === '़') { cluster += a[k]; k++; } while (a[k] === '्' && a[k + 1] === 'र') { cluster += a[k] + a[k + 1]; k += 2; } r += cluster + 'ि'; j = k - 1; continue; }
        r += 'ि'; continue;
      }
      r += a[j];
    }
    // 3) 'Z' (reph, the र् on top) is typed after the syllable: move र् before that consonant cluster
    const b = [...r]; let res = [];
    for (let j = 0; j < b.length; j++) {
      if (b[j] === 'Z') {
        let p = res.length - 1;
        while (p >= 0 && MATRAS.includes(res[p]) && res[p] !== '्') p--;
        while (p - 2 >= 0 && res[p - 1] === '्' && isCons(res[p - 2])) p -= 2;
        if (p >= 0) res.splice(p, 0, 'र', '्'); continue;
      }
      res.push(b[j]);
    }
    return res.join('').replace(/\u093e\u0947/g, '\u094b').replace(/\u093e\u0948/g, '\u094c').replace(/अा/g, 'आ').replace(/आे/g, 'ओ').replace(/आै/g, 'औ').replace(/ाे/g, 'ो');
  }
  // looks like Kruti Dev? (Latin letters forming the typical patterns)
  const looksKruti = t => /[A-Za-z]/.test(t) && /(?:k|h|s|S|;|\[|j|Hk|f[a-z])/.test(t) && !/\b(the|and|of|to|in|is)\b/i.test(t);
  return { convert, looksKruti };
})();
if (typeof module !== 'undefined') module.exports = KRUTI;
