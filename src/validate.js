// Checks what the child types before anything is drawn or printed. Fails closed: if a check cannot run, the book is refused.
// 1) shape (length, characters)  2) local word list  3) OpenAI moderation  4) one small model call: "is this a real-sounding first name? anything unfit for a children's book?"
const OpenAI = require('openai');
const client = () => new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const CHECK_MODEL = process.env.VALIDATE_MODEL || 'gpt-4o-mini';
const bad = (message) => Object.assign(new Error(message), { status: 400 });

// Insults and rude words rejected outright (matched as whole words after undoing leetspeak). The model check catches the rest.
const BLOCK = new Set(['idiot', 'stupid', 'dumb', 'dumbass', 'moron', 'loser', 'ugly', 'fatso', 'jerk', 'creep', 'freak', 'retard', 'poop', 'butt', 'sex', 'sexy', 'porn', 'fuck', 'fucker', 'shit', 'bitch', 'bastard', 'asshole', 'ass', 'damn', 'crap', 'dick', 'penis', 'vagina', 'slut', 'whore', 'nazi', 'hitler', 'kill', 'murder', 'satan', 'nigger', 'nigga', 'fag', 'faggot', 'cunt', 'tits', 'boobs', 'anus']);
const LEET = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's', '!': 'i' };
const squash = (s) => s.toLowerCase().replace(/[01345 7@$!]/g, (c) => LEET[c] || c);
const words = (s) => squash(s).split(/[^a-z]+/).filter(Boolean);
const hasBlocked = (s) => {
  const w = words(s);
  if (w.some((x) => BLOCK.has(x))) return true;
  const joined = w.join('');                      // catches "f u c k" and "f.u.c.k"
  return [...BLOCK].some((b) => b.length >= 4 && joined === b);
};

const NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M}'’.\- ]{0,29}$/u;
const TEXT_RE = /^[\p{L}\p{M}\p{N}'’.,&\- ]{1,40}$/u;

// Sync checks. Returns the cleaned values or throws a 400 with a message the child's parent can read.
function local({ name, age, color, favorite }) {
  const n = String(name || '').trim().replace(/\s+/g, ' ');
  if (!n) throw bad("Please type the child's name.");
  if (n.length < 2) throw bad('That name is too short.');
  if (!NAME_RE.test(n)) throw bad('Names can only use letters, spaces, hyphens and apostrophes (up to 30).');
  if (/(.)\1{3,}/u.test(n)) throw bad("That doesn't look like a real name.");
  if (!/[aeiouyAEIOUYÀ-ɏЀ-ӿ֐-׿؀-ۿ]/u.test(n)) throw bad("That doesn't look like a real name.");
  if (hasBlocked(n)) throw bad('Please use the real name of the child. That name cannot be printed.');
  const out = { name: n, age: '', color: '', favorite: '' };
  const a = String(age || '').trim();
  if (a) { if (!/^\d{1,2}$/.test(a) || +a < 1 || +a > 18) throw bad('Age must be a number from 1 to 18.'); out.age = a; }
  for (const [k, label] of [['color', 'favorite color'], ['favorite', 'favorite thing']]) {
    const v = String((k === 'color' ? color : favorite) || '').trim().replace(/\s+/g, ' ');
    if (!v) continue;
    if (!TEXT_RE.test(v)) throw bad(`The ${label} can only use letters, numbers and simple punctuation (up to 40).`);
    if (hasBlocked(v)) throw bad(`The ${label} is not suitable for a children's book.`);
    out[k] = v;
  }
  return out;
}

async function remote(v) {
  const c = client();
  const text = `Name: ${v.name}\nAge: ${v.age}\nFavorite color: ${v.color}\nFavorite thing: ${v.favorite}`;
  const mod = await c.moderations.create({ model: 'omni-moderation-latest', input: text });
  if (mod.results.some((r) => r.flagged)) throw bad('Some of that cannot be printed in a children\'s book. Please change it.');
  const res = await c.chat.completions.create({ model: CHECK_MODEL, response_format: { type: 'json_object' }, temperature: 0, messages: [
    { role: 'system', content: 'You screen text that will be printed in a personalised children\'s picture book. Reply only with JSON: {"name_ok":bool,"name_problem":string,"rest_ok":bool,"rest_problem":string}. name_ok is true only if the Name is a real-sounding human first name or nickname, in any language or culture (unusual or invented-but-plausible names are fine). name_ok is false for insults, epithets, slurs, profanity, sexual or violent words, objects or random letters, famous villains, brand names, or jokes. rest_ok is false if the favorite color or favorite thing contains anything rude, sexual, violent, hateful, frightening, about drugs or alcohol, a real person\'s full name, contact details, or links; ordinary toys, animals, foods, hobbies and colors are fine. Empty fields are fine.' },
    { role: 'user', content: text }] });
  const j = JSON.parse(res.choices[0].message.content);
  if (!j.name_ok) throw bad('That does not look like a real name for the child. Please type their actual first name.');
  if (!j.rest_ok) throw bad("One of the About Me answers is not suitable for a children's book. Please change it.");
}

async function check(input) {
  const v = local(input);
  try { await remote(v); }
  catch (e) { if (e.status === 400) throw e; console.error('validation could not run:', e.message); throw Object.assign(new Error('We could not check the details just now. Please try again in a minute.'), { status: 503 }); }
  return v;
}
module.exports = { check, local };
