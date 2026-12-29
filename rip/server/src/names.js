import { englishDataset, englishRecommendedTransformers, RegExpMatcher } from 'obscenity';
const matcher = new RegExpMatcher({ ...englishDataset.build(), ...englishRecommendedTransformers });
const EXTRA = /hitler|nazi|admin|moderator|riproom|misterpickle|kanker|tering|hoer|kut\b|neger|klootzak|mongool/i;
// The name to keep, or null when it is not allowed
export function checkName(input, max = 16) {
  if (typeof input !== 'string') return null;
  const name = input.normalize('NFC').replace(/\s+/g, ' ').trim(), plain = name.replace(/[\s_.'-]/g, '');
  if (!/^[\p{L}\p{N}][\p{L}\p{N} _.'-]*$/u.test(name) || [...name].length < 2 || [...name].length > max) return null;
  return matcher.hasMatch(name) || matcher.hasMatch(plain) || EXTRA.test(plain) ? null : name;
}
