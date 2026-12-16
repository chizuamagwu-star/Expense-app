/** One category's spread for students in a city, from the server (only sent when 20+ people shared). */
export type CityAverage = { category: string; people: number; lowPounds: number; medianPounds: number; highPounds: number };

export type Comparison = CityAverage & {
  youPence: number;
  /** above: more than most; below: less than most; within: in the usual range; soFar: month not over yet and still within. */
  standing: 'above' | 'within' | 'below' | 'soFar';
};

/** Compares the user's category totals with the city's usual range. The month may still be running. */
export function compareWithCity(yours: { name: string; pence: number }[], city: CityAverage[], monthIsOver: boolean): Comparison[] {
  return city
    .map((c) => {
      const youPence = yours.find((y) => y.name === c.category)?.pence ?? 0;
      const standing: Comparison['standing'] = youPence > c.highPounds * 100 ? 'above'
        : !monthIsOver ? 'soFar'
        : youPence < c.lowPounds * 100 ? 'below' : 'within';
      return { ...c, youPence, standing };
    })
    .sort((a, b) => b.medianPounds - a.medianPounds);
}

/** Turns the server's rows into checked numbers; drops anything malformed or below the 20-people rule. */
export function cityAveragesFromServer(json: unknown): CityAverage[] {
  if (!Array.isArray(json)) return [];
  return json.flatMap((r: Record<string, unknown>) => {
    const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
    const people = n(r?.people), low = n(r?.low_pounds), median = n(r?.median_pounds), high = n(r?.high_pounds);
    if (typeof r?.category !== 'string' || people === null || people < 20 || low === null || median === null || high === null) return [];
    return [{ category: r.category, people, lowPounds: low, medianPounds: median, highPounds: high }];
  });
}
