export const colours = {
  bg: '#F6F5F2', card: '#FFFFFF', text: '#1B1B1F', muted: '#6B6B73', line: '#E6E4DF',
  accent: '#1F6F5C', accentSoft: '#E3F0EC', warn: '#B4561E', warnSoft: '#FBEDE3', danger: '#B3261E',
  amber: '#C98A00', amberSoft: '#FDF3DC', dangerSoft: '#FBE4E2',
};
// Checked for colour-blind separation (dataviz palette check). Every chart also names each category beside its colour.
export const categoryColours: Record<string, string> = {
  Groceries: '#008a17', 'Eating out': '#f47230', Transport: '#257de0', Travel: '#0e3d7e', Bills: '#6a4ce2',
  Shopping: '#ee7fac', Entertainment: '#f2a600', Fitness: '#8a5a2b', Health: '#ec4647', 'Personal care': '#00b894', Other: '#8A8A8A',
};
export const categoryIcons: Record<string, string> = {
  Groceries: '🛒', 'Eating out': '🍽️', Transport: '🚇', Travel: '✈️', Bills: '🧾',
  Shopping: '🛍️', Entertainment: '🎬', Fitness: '🏋️', Health: '💊', 'Personal care': '🧴', Other: '•',
};
export const colourFor = (c: string) => categoryColours[c] ?? categoryColours.Other;
