import characterData from '../public/dmo-character-appearance.json' with { type: 'json' };

function normalizeCharacterName(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase('en-GB')
    .replace(/\b(?:atp|wta|v\d+)\b/gu, ' ')
    .match(/[\p{L}\p{N}]+/gu)
    ?.join(' ') ?? '';
}

// `aliases` holds other spellings of a character, such as the name the game
// itself stores (Davidovich Fokina is "Davidovic Fokina" in the mod's files).
const profilesByKey = new Map(
  characterData.profiles.flatMap((profile) => [
    [profile.key, profile],
    ...(profile.aliases ?? []).map((alias) => [normalizeCharacterName(alias), profile]),
  ]),
);

function findCharacterProfile(value) {
  const key = normalizeCharacterName(value);
  if (!key) return null;
  const exact = profilesByKey.get(key);
  if (exact) return exact;

  const parts = key.split(' ');
  if (parts.length < 2 || parts[0].length !== 1) return null;
  const surname = parts.slice(1).join(' ');
  const matches = characterData.profiles.filter((profile) => {
    const profileParts = normalizeCharacterName(profile.name).split(' ');
    return profileParts.length === parts.length
      && profileParts[0].startsWith(parts[0])
      && profileParts.slice(1).join(' ') === surname;
  });
  return matches.length === 1 ? matches[0] : null;
}

const complexionColorsByKey = new Map([
  ['naomi osaka', 0x805440],
  ['daniil medvedev', 0xd8ad92],
  ['sumit nagal', 0xa87658],
]);

export function dmoCharacterNameKey(value) {
  return findCharacterProfile(value)?.key ?? normalizeCharacterName(value);
}

export function getDmoCharacterAppearance(name) {
  const profile = findCharacterProfile(name);
  return profile
    ? { ...profile, complexionColor: complexionColorsByKey.get(profile.key) ?? null }
    : null;
}

export function getDmoCharacterComplexionColor(name) {
  const key = dmoCharacterNameKey(name);
  return key ? complexionColorsByKey.get(key) ?? null : null;
}

export function getDmoCharacterGruntUrls(name) {
  const profile = getDmoCharacterAppearance(name);
  if (!profile?.gruntGroup) return [];
  return getDmoGruntGroupUrls(profile.gruntGroup);
}

export function getDmoGruntGroupUrls(groupId) {
  if (typeof groupId !== 'string' || !groupId) return [];
  return characterData.grunts[groupId] ?? [];
}

export function getDmoCharacterGruntSetting(name) {
  const profile = getDmoCharacterAppearance(name);
  const groupId = profile?.gruntGroup ?? null;
  return { groupId, useGenericFallback: !groupId };
}

export function getDmoCharacterGruntGroups() {
  return Object.keys(characterData.grunts).sort().map((id) => {
    const [gender, ...tail] = id.split('-');
    const words = tail.join(' ').replace(/^(\d+)\s+/, '$1 · ');
    return {
      id,
      label: `${gender === 'female' ? 'Female' : 'Male'} · ${words.replace(/\b[a-z]/g, (letter) => letter.toUpperCase())}`,
    };
  });
}

export function isDmoCharacterGruntGroup(groupId) {
  return typeof groupId === 'string'
    && Object.prototype.hasOwnProperty.call(characterData.grunts, groupId);
}

export function getDmoCharacterProfiles() {
  return characterData.profiles;
}

export function dmoCharacterBodyScale(heightCm, weightKg, isWta = false) {
  if (!Number.isFinite(heightCm) || !Number.isFinite(weightKg)
    || heightCm <= 0 || weightKg <= 0) {
    return { width: 1, height: 1 };
  }
  const referenceHeight = isWta ? 168 : 183;
  const referenceWeight = isWta ? 60 : 80;
  const height = Math.max(0.88, Math.min(1.12, heightCm / referenceHeight));
  const bmi = weightKg / ((heightCm / 100) ** 2);
  const referenceBmi = referenceWeight / ((referenceHeight / 100) ** 2);
  const width = Math.max(0.9, Math.min(1.1, Math.sqrt(bmi / referenceBmi)));
  return { width, height };
}
