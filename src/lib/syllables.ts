/*
  Contador aproximado de sílabas en castellano, para medir las líneas de una letra.
  Cuenta grupos de vocales: dos vocales fuertes (a, e, o) van separadas; una débil con tilde (í, ú) también.
  No es perfecto (sinalefas, palabras en inglés), pero sirve para comparar líneas entre sí.
*/

const VOWELS = "aeiouáéíóúü";
const STRONG = "aeoáéó";
const ACCENTED_WEAK = "íú";

function wordSyllables(word: string) {
  const w = word.toLowerCase().replace(/[^a-záéíóúüñ]/g, "");
  if (!w) return 0;
  let count = 0;
  let prev = "";
  for (const ch of w) {
    if (!VOWELS.includes(ch)) {
      prev = "";
      continue;
    }
    if (!prev) count++;
    else if ((STRONG.includes(prev) && STRONG.includes(ch)) || ACCENTED_WEAK.includes(ch) || ACCENTED_WEAK.includes(prev)) count++;
    prev = ch;
  }
  // "y" al final suena como vocal (hoy, muy) pero ya va con la vocal de antes; "y" sola es una sílaba.
  if (w === "y") return 1;
  return Math.max(1, count);
}

export function lineSyllables(line: string) {
  return line
    .replace(/\[[^\]]*\]/g, " ") // las marcas de tiempo [1:23] no cuentan
    .split(/\s+/)
    .reduce((n, word) => n + wordSyllables(word), 0);
}
