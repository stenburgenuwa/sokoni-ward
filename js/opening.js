// What each topic opens on: the picture that proves its headline. Anything left out falls back to the topic's first map,
// all its markers and the comparison of the five areas.
//   map       the map shown first
//   kinds     the kinds of place switched on at first; the others wait in the list of places
//   lead      which figure of the topic is set large
//   findings  print a short finding on each area instead of a number. true: the first item of each area,
//             or { area: n } to name the item
//   chart     show the topic's own chart beside the map. 'whole': its bars are parts of one total, so the track ends at that total
//   subject   the areas the headline names, shown in yellow
// Services opens without the county's water projects: beside its headline they would be read as public water points,
// and without findings on the areas, because the chart counts settlements, not areas.
export const OPENING = {
  home: { map: 'buildings', lead: 1, findings: true },
  econ: { map: 'buildings', kinds: ['bank', 'market'], lead: 1, findings: true },
  flood: { map: 'mapped' },
  safe: { map: 'crowd', kinds: [], lead: 0, findings: { mtaani: 0, kibaoni: 0, kiwandani: 0 } },
  green: { map: 'trees', kinds: [], subject: ['kibaoni', 'kwa-mwango'] },
  infra: { map: 'buildings', kinds: [], chart: true },
  climate: { map: 'heat' },
  proj: { map: 'works', chart: 'whole' },
  people: { map: 'people', subject: ['kibaoni', 'kiwandani'] },
  voice: { map: 'buildings', kinds: [], lead: 2, findings: true },
};
