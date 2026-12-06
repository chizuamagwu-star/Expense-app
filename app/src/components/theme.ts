export const colours = {
  bg: '#F6F5F2', card: '#FFFFFF', text: '#1B1B1F', muted: '#6B6B73', line: '#E6E4DF',
  accent: '#1F6F5C', accentSoft: '#E3F0EC', warn: '#B4561E', warnSoft: '#FBEDE3', danger: '#B3261E',
  amber: '#C98A00', amberSoft: '#FDF3DC', dangerSoft: '#FBE4E2',
};
export const categoryColours: Record<string, string> = {
  Groceries: '#2E8B57', 'Eating out': '#E07A2E', Transport: '#3A6EA5', Travel: '#5B8DB8', Bills: '#7A5C99',
  Shopping: '#C2477A', Entertainment: '#D4A017', Health: '#C0392B', 'Personal care': '#16A0A0', Other: '#8A8A8A',
};
export const categoryIcons: Record<string, string> = {
  Groceries: '🛒', 'Eating out': '🍽️', Transport: '🚇', Travel: '✈️', Bills: '🧾',
  Shopping: '🛍️', Entertainment: '🎬', Health: '💊', 'Personal care': '🧴', Other: '•',
};
export const colourFor = (c: string) => categoryColours[c] ?? categoryColours.Other;
