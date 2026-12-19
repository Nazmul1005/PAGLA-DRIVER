// Build the source-code gallery from the real project files.
//
// Every snippet is cut out of a file that ships in the game, so the page can
// never drift from the code that actually runs. Each entry names the file it
// came from and the lines it spans.
import { readFile } from 'node:fs/promises'

const root = new URL('../', import.meta.url)

// id, file, first line, last line, category, title
const ENTRIES = [
  ['physics-step', 'src/vehicles/Physics.js', 44, 68, 'Vehicle physics', 'Reading the controls'],
  ['physics-force', 'src/vehicles/Physics.js', 75, 119, 'Vehicle physics', 'Traction and slip'],
  ['physics-drive', 'src/vehicles/Physics.js', 120, 135, 'Vehicle physics', 'Moving the car'],
  ['contacts', 'src/vehicles/Contacts.js', 113, 165, 'Vehicle physics', 'Contact solver'],
  ['damage', 'src/vehicles/Contacts.js', 167, 181, 'Vehicle physics', 'Panel damage'],
  ['driver', 'src/vehicles/Driver.js', 424, 470, 'Vehicle controller', 'Driver and hands'],
  ['wheels', 'src/vehicles/Wheels.js', 84, 120, 'Vehicle controller', 'Wheel and tyre'],
  ['models', 'src/vehicles/Models.js', 556, 585, 'Vehicle controller', 'Assembling the car'],
  ['camera', 'src/core/Camera.js', 36, 90, 'Camera controller', 'The chase rig'],
  ['camera-pose', 'src/core/Camera.js', 24, 35, 'Camera controller', 'Placing the camera'],
  ['layout-zones', 'src/world/Layout.js', 3, 33, 'World generation', 'Districts and scenery zones'],
  ['layout-lanes', 'src/world/Layout.js', 39, 80, 'World generation', 'Country lanes'],
  ['layout-height', 'src/world/Layout.js', 85, 106, 'World generation', 'Road elevation'],
  ['layout-surface', 'src/world/Layout.js', 109, 127, 'World generation', 'Grip by surface'],
  ['roads-streets', 'src/world/Roads.js', 566, 605, 'Road generation', 'Street ribbon and grades'],
  ['roads-rails', 'src/world/Roads.js', 634, 668, 'Road generation', 'Guardrails'],
  ['roads-viaduct', 'src/world/Roads.js', 606, 633, 'Road generation', 'Viaduct and ramps'],
  ['roads-materials', 'src/world/Roads.js', 288, 330, 'Road generation', 'Wet asphalt shader'],
  ['roads-culling', 'src/world/Roads.js', 778, 797, 'Performance', 'Distance culling'],
  ['village-house', 'src/world/VillageBuilder.js', 21, 66, 'Village environment', 'A house with a tin roof'],
  ['village-boundary', 'src/world/VillageBuilder.js', 115, 146, 'Village environment', 'Boundary walls and gates'],
  ['village-land', 'src/world/VillageBuilder.js', 148, 189, 'Village environment', 'Paddies, ponds and livestock'],
  ['village-layout', 'src/world/VillageBuilder.js', 191, 261, 'Village environment', 'Laying out a village'],
  ['village-walls', 'src/world/Village.js', 32, 87, 'Village environment', 'Painted brick and tin'],
  ['village-palm', 'src/world/Village.js', 205, 269, 'Village environment', 'Painting a palm tree'],
  ['city-apartment', 'src/world/City.js', 414, 470, 'City environment', 'Apartments and shopfronts'],
  ['city-village', 'src/world/City.js', 662, 672, 'City environment', 'Village clusters'],
  ['life-pedestrian', 'src/world/Life.js', 146, 186, 'Pedestrian system', 'A walking villager'],
  ['life-traffic', 'src/world/Life.js', 187, 283, 'Traffic system', 'Traffic on the road'],
  ['life-update', 'src/world/Life.js', 395, 428, 'Traffic system', 'Updating the streets'],
  ['sky-daynight', 'src/world/Sky.js', 142, 217, 'Weather and sky', 'Day and night cycle'],
  ['sky-rain', 'src/world/Sky.js', 218, 250, 'Weather and sky', 'Rain and splashes'],
  ['effects-lights', 'src/core/Effects.js', 46, 82, 'Lighting and rendering', 'Scene lighting'],
  ['effects-post', 'src/core/Effects.js', 83, 127, 'Lighting and rendering', 'Post-processing'],
  ['renderer', 'src/core/Renderer.js', 1, 18, 'Lighting and rendering', 'Renderer setup'],
  ['input-keys', 'src/core/Input.js', 47, 88, 'Input', 'Keyboard and mouse'],
  ['input-pad', 'src/core/Input.js', 89, 113, 'Input', 'Gamepad'],
  ['save-settings', 'src/gameplay/Save.js', 7, 36, 'Save system', 'Reading the settings'],
  ['save-preferences', 'src/gameplay/Save.js', 37, 64, 'Save system', 'Repairing a save'],
  ['race-events', 'src/gameplay/Race.js', 1, 60, 'Race system', 'Race events'],
  ['map-roads', 'src/ui/Map.js', 19, 70, 'User interface', 'Drawing the map'],
  ['map-routing', 'src/ui/Map.js', 91, 112, 'User interface', 'Routing along streets'],
  ['atlas-facade', 'src/world/Atlas.js', 20, 56, 'Performance', 'Painting the atlas'],
  ['atlas-tiles', 'src/world/Tiles.js', 1, 54, 'Performance', 'Atlas tile addresses'],
]

const CATEGORY_ORDER = []
const snippets = []
for (const [id, file, start, end, category, title] of ENTRIES) {
  const source = await readFile(new URL(file, root), 'utf8')
  const lines = source.split('\n')
  if (start < 1 || end > lines.length || end < start)
    throw Error(`Snippet ${id} is outside ${file} (${lines.length} lines)`)
  const code = lines
    .slice(start - 1, end)
    .join('\n')
    .replace(/\s+$/, '')
  if (!CATEGORY_ORDER.includes(category)) CATEGORY_ORDER.push(category)
  snippets.push({
    id,
    file,
    start,
    end,
    category,
    title,
    code,
    language: 'javascript',
    lines: code.split('\n').length,
  })
}

export { snippets, CATEGORY_ORDER }
export default snippets
