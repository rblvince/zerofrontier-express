// Season 1 launch content (SPEC §3). Written by hand: these are the real first projects,
// not fake data. Nicknames are placeholders until the real founders sign up.

export const CATEGORIES = ['Creativity', 'Games', 'Social', 'Tools'];

export const FOUNDERS = [
  { nickname: 'lighthouse', isCurator: true },
  { nickname: 'mara', isCurator: false },
  { nickname: 'tomas', isCurator: false },
  { nickname: 'ines', isCurator: false },
];

// Placeholder homes until the real repos and folders exist.
const HOME = 'https://example.org/zero-frontier';

const mission = (title, size, role, brief, status = 'OPEN') => ({ title, size, role, brief, status });

const atlas = {
  title: 'Atlas of Tomorrow',
  category: 'Creativity',
  captain: 'mara',
  pitch: 'Paint one region of a shared imaginary continent as a proposal for how we could live there.',
  description:
    'Each pioneer paints one region of the same imaginary continent: water, housing, learning, '
    + 'whatever their idea of tomorrow needs. Regions follow one grid and one legend, and are '
    + 'assembled into a zoomable atlas and a printed map for the Season 1 demo day.',
  license: 'CC_BY_SA_4',
  homeUrl: `${HOME}/atlas-of-tomorrow`,
  missions: [
    mission('Atlas grid and style guide', 'M', 'design',
      'A grid of squares for the whole continent and a one-page style guide: inks, line weights, lettering.', 'TAKEN'),
    mission('Legend symbol set', 'S', 'art',
      'Twelve map symbols (water, housing, learning, paths…) drawn to the style guide, as SVG.'),
    mission('Region tile template and rules', 'S', 'design',
      'A blank tile at the right size with the neatline, plus half a page of rules for painting one.'),
    mission('Zoomable atlas viewer', 'M', 'code',
      'A web page that shows all finished tiles on the grid, with zoom and pan. Static, no backend.'),
    mission('Region tile 001', 'S', 'art',
      'Paint the first region following the template and the legend.', 'DRAFT'),
    mission('Region tile 002', 'S', 'art',
      'Paint the second region, bordering tile 001.', 'DRAFT'),
    mission('Field note template', 'S', 'writing',
      'A short template where each painter explains the idea behind their region in under 150 words.'),
  ],
};

const footprints = {
  title: 'First Footprints',
  category: 'Games',
  captain: 'tomas',
  pitch: 'An original exploration game on the Atlas continent: the land stays dark until someone walks it.',
  description:
    'An original exploration game set on the Atlas continent. Every volunteer builds one '
    + 'expedition level; levels are plain JSON files, so contributions never collide. '
    + 'Code is MIT, art is CC BY-SA 4.0.',
  license: 'MIT',
  homeUrl: `${HOME}/first-footprints`,
  missions: [
    mission('Level file format', 'S', 'code',
      'Define the JSON format of a level (tiles, start, points of interest) with one example file.'),
    mission('Explorer movement', 'M', 'code',
      'The explorer walks on the tile grid with keyboard and touch, blocked by water and cliffs.', 'TAKEN'),
    mission('Fog of war and camera', 'M', 'code',
      'Unvisited tiles stay dark; the camera follows the explorer smoothly.'),
    mission('Tileset from the atlas legend', 'S', 'art',
      'A tileset that matches the Atlas legend, at 16×16 pixels.'),
    mission('Footstep and discovery sounds', 'S', 'audio',
      'Three footstep sounds and one discovery chime, original, as OGG.'),
    mission('Level 1 "The first coast"', 'S', 'design',
      'The first level, written in the level file format.', 'DRAFT'),
  ],
};

const salon = {
  title: 'Salon of the Uncharted',
  category: 'Social',
  captain: 'ines',
  pitch: 'A curated exhibition of ideas the world is not ready for yet, after the 1863 Salon des Refusés.',
  description:
    'Each exhibit is a one-page manifesto plus a prototype sketch, reviewed by two volunteers '
    + 'and hung by the curator.',
  license: 'CC_BY_4',
  homeUrl: `${HOME}/salon-of-the-uncharted`,
  handlesPersonalData: true,
  dataPolicy:
    'Exhibits are signed with the nickname only: no real names, faces or contact details of anyone, '
    + 'author included. Removal on request within 7 days.',
  missions: [
    mission('Curatorial rules and exhibit template', 'S', 'curation',
      'One page of rules for what gets hung, and the template every exhibit follows.'),
    mission('Salon gallery page', 'M', 'code',
      'A gallery page that lists the exhibits and opens each one full screen.', 'TAKEN'),
    mission('Opening manifesto EN/IT', 'S', 'writing',
      'The opening manifesto of the Salon in English and Italian, under 300 words each.'),
    mission('Exhibit #1, idea and prototype sketch', 'M', 'design',
      'The first exhibit: a one-page manifesto and a prototype sketch of the idea.'),
    mission('Translate exhibit #1', 'S', 'writing',
      'Translate exhibit #1 into Italian.', 'DRAFT'),
  ],
};

export const PROJECTS = [atlas, footprints, salon];
