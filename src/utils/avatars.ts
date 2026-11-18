/** Free anime avatars for everyone. Files live in /public/avatars. VIP members can also upload their own photo. */
export interface PresetAvatar { id: string; name: string; url: string }

export const PRESET_AVATARS: PresetAvatar[] = [
  { id: 'anime1', name: 'Blue Ninja', url: '/avatars/anime1.svg' },
  { id: 'anime2', name: 'Sakura', url: '/avatars/anime2.svg' },
  { id: 'anime3', name: 'Silver Blade', url: '/avatars/anime3.svg' },
  { id: 'anime4', name: 'Neko', url: '/avatars/anime4.svg' },
  { id: 'anime5', name: 'Gold Hero', url: '/avatars/anime5.svg' },
  { id: 'anime6', name: 'Gamer', url: '/avatars/anime6.svg' },
];
