const paths = {
  commit: 'M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6zM9 12l2 2 4-4',
  meet: 'M5 5h14v15H5zM5 10h14M9 3v4M15 3v4',
  deploy: 'M10 3h4v4h-4zM12 7v5M6 16v-4h12v4M4 16h4v4H4zM16 16h4v4h-4z',
  support: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 8a4 4 0 100 8 4 4 0 000-8zM5.6 5.6l3.6 3.6M14.8 14.8l3.6 3.6M18.4 5.6l-3.6 3.6M9.2 14.8l-3.6 3.6',
  redirect: 'M4 18v-5a4 4 0 014-4h11M15 5l4 4-4 4',
  prompt: 'M6 17v-6a6 6 0 0112 0v6l2 2H4zM10 21.5h4',
  template: 'M8 4h11v13H8zM5 8v12h11M11 8h5M11 12h5',
  today: 'M4 6h16M4 12h16M4 18h10',
  topics: 'M3 6h6l2 2h10v11H3z',
  people: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2 20c0-4 3-6 7-6s7 2 7 6M16 4.5a3.5 3.5 0 010 6.5M18 14.5c2.5.7 4 2.5 4 5.5',
  mentor: 'M12 3c2 3 3 4.500 3 6.500a3 3 0 01-6 0C9 7.500 10 6 12 3zM5 14h14c0 3-3 5-7 5s-7-2-7-5zM9 22h6',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12l5 5 9-10',
  back: 'M15 5l-7 7 7 7',
  gear: 'M12 8.500a3.500 3.500 0 100 7 3.500 3.500 0 000-7zM12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M18.700 5.300l-2.100 2.100M7.400 16.600l-2.100 2.100',
  agent: 'M5 9h14v10H5zM12 9V5M12 5a1 1 0 100-2 1 1 0 000 2zM9.500 13.500v1.500M14.500 13.500v1.500M2.500 13v3M21.500 13v3',
  bin: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13',
  home: 'M4 11l8-7 8 7M6 10v10h12V10M10 20v-6h4v6',
  sync: 'M4 11a8 8 0 0114-4.500L20 9M20 4v5h-5M20 13a8 8 0 01-14 4.500L4 15M4 20v-5h5',
  mic: 'M12 3a3 3 0 013 3v5a3 3 0 01-6 0V6a3 3 0 013-3zM5.500 11a6.500 6.500 0 0013 0M12 17.500V21',
  stop: 'M7 7h10v10H7z',
  down: 'M6 9l6 6 6-6',
} as const;
export type IconName = keyof typeof paths;
export const Icon = ({ name, size = 22 }: { name: IconName; size?: number }) => (
  <svg class="icon" aria-hidden="true" width={size} height={size} viewBox="0 0 24 24"><path d={paths[name]} /></svg>
);
