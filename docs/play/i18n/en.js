// English dictionary: interface, lessons, and the bow and arrow data.
import UI from './en-ui.js';
import LESSONS from './en-lessons.js';
import TOOLS from './en-tools.js';
import { BOWS, ARROWS } from '../physics.js';
import { BOWS_EN } from './bows-en.js';

const data = [];
for (const [id, b] of Object.entries(BOWS)) {
  data.push([b.name, b.en]);
  if (BOWS_EN[id]) { data.push([b.note, BOWS_EN[id].note]); data.push([b.era, BOWS_EN[id].era]); }
}
for (const a of Object.values(ARROWS)) data.push([a.name, a.en]);

export default [...UI, ...LESSONS, ...TOOLS, ...data];
