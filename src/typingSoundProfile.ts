const TYPING_SOUND_PROFILES = ['default', 'linear', 'tactile', 'clicky'] as const;

export type TypingSoundProfile = (typeof TYPING_SOUND_PROFILES)[number];

export function normalizeTypingSoundProfile(value: unknown): TypingSoundProfile {
  return TYPING_SOUND_PROFILES.find((profile) => profile === value) ?? 'default';
}
