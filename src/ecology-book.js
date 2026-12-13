import { species } from './ecology.js'
import { lakeState } from './water.js'
import { basinChart, bowlSection, encounter, runoff, seasonFigure } from './ecology-figures.js'

const link = (id, text) => `<button class="bookLink" data-page="${id}">${text}</button>`
const section = (title, text) => `<h3>${title}</h3><p>${text}</p>`
const observe = text => `<p class="bookWatch"><strong>On the lake</strong> ${text}</p>`

// The order follows the specimen and ecology IDs. Each account describes
// behaviour in the game, including its simplifications.
const accounts = [
  {
    locations: ['Central basin', 'Deep basin', 'Open water', 'South basin'],
    id: 'trout', group: 'Small roaming groups', mark: 'A pink wash along the side and dark spots on the back.',
    lead: 'A trout needs two things in the same place. The water has to be cool enough, and the fish has to be able to breathe there.',
    home: `Trout can travel over very deep water without going near the bottom. In summer the game looks for a ${link('layers', 'cool, oxygenated layer')}. A cool inflow can also create a shallow pocket near a creek. Heavy silt reduces its appeal.`,
    year: 'In cold months the fish can range high in the water. As the surface heats up, some groups travel along a depth contour by day and rise a little in low light. Autumn cooling opens shallower routes again. The game increases the trout population in spring and fall to represent stocking, without scheduling real stocking days.',
    method: 'A silver spoon flashes as it moves. Count it down, then start a slow reel. Releasing the reel lets the spoon keep sinking. Over a low-oxygen bottom, a long pause can carry it right through the layer where trout feed.',
    watch: 'Compare the depth at the gold dot with the temperature and oxygen readings on the cast profile. Try crossing the same layer from two different banks.',
  },
  {
    locations: ['Eastern flats', 'East shelf', 'Eastern flats', 'Deeper flats'],
    id: 'perch', group: 'Daytime schools', mark: 'Dark vertical bars across a yellow flank and two separate dorsal fins.',
    lead: 'A whole school can move off a flat together. That is why a productive stretch can suddenly go quiet.',
    home: `Perch favor gentle slopes where a group can feed just above the bed. The fish in a school are usually close in size. The ${link('groups', 'school')} spreads out in fading light and feeds less in the dark. A snowy winter day can dim the water while daylight still holds the school together.`,
    year: 'In spring some mature groups gather near shallow vegetation to spawn. Other schools stay on deeper flats. Summer oxygen loss can lift fish off the bottom. As the lake cools, the search range extends deeper again.',
    method: 'Short lifts of a marabou jig give perch a small target that falls back toward the bed. A fish feeding near bottom is less likely to chase a high lure. The game relaxes that preference when the school itself has moved up.',
    watch: 'Follow a wide space between contours. If the arches sit above the bed, aim for their depth instead of dragging the jig on the bottom.',
  },
  {
    locations: ['South shallows', 'Weed beds', 'South shallows', 'Deeper edges'],
    id: 'pickerel', group: 'Usually solitary', mark: 'An elongated snout and dark chains along a slender olive body.',
    lead: 'The very plants that make a good hiding place can also get in the way of a strike.',
    home: `Pickerel wait near stems and make short attacks. The game gives them a small patrol area. A thick ${link('cover', 'weed bed')} can hold an ambush fish, yet a lure on the other side of that bed may be hard to reach. A gap offers a clearer lane.`,
    year: 'Small groups of two or three can form in the shallow spring spawning period. As exposed shallows get hot, the deeper edge or a shaded patch becomes more attractive. In cold water, a change in slope and nearby food matter more as plant growth thins.',
    method: 'A twitching minnow jerkbait can imitate a short burst of movement. A pause holds it at depth. A spoon keeps falling during that same pause and can reach deeper water. Even in the cold, pickerel tolerate a quicker chase than many of the other fish here.',
    watch: 'Pick a gap between green marks. Cast along the outside edge, then try the next opening. One pickerel may cover very little of the bank.',
  },
  {
    locations: ['Shelf edges', 'Shore cover', 'Weed edges', 'Steeper drops'],
    id: 'bass', group: 'Usually solitary', mark: 'A broad mouth and a broken dark stripe down the side.',
    lead: 'A bass can wait beside a drop where a shallow feeding shelf meets deeper water. A short change in depth gives it several routes to food.',
    home: 'The model favors weed edges, local food, dock shade and changes of slope. Strong summer light can push the target depth lower in exposed water. Near dawn or dusk the same fish may hunt higher. Adults can gather around good cover even though the game places them individually.',
    year: `Some mature spring fish guard shallow nests. In ${link('year', 'early fall')}, remaining plants and breaks can concentrate food. Later, a cooling week pushes the preferred depth down and shortens pursuit. A sheltered shelf that warms on a mild afternoon can become worth another look.`,
    method: 'Work a crankbait along a drop or twitch a minnow near cover. A popper only reaches fish willing to come close to the surface. In cold water a slowly worked worm or a long pause with a suspending jerkbait can let a bass inspect the lure without a long chase.',
    watch: 'On a fall afternoon, compare a protected shelf with the deeper edge. Look at the week’s temperature trend in the Field Guide before deciding which to try first.',
  },
  {
    locations: ['East shelf', 'East shelf', 'Shelf breaks', 'Basin edges'],
    id: 'crappie', group: 'Suspended schools', mark: 'An upturned mouth, deep body and scattered dark mottling.',
    lead: 'A crappie can be close to a jig and still miss it. In this lake, which side of the fish the jig passes matters.',
    home: `Schools often suspend off cover, over a break or out above deep water. “Suspended” means the fish hold between the surface and the bed. A 30 ft bottom tells you little about the depth of the school. See ${link('strike', 'how a strike works')}.`,
    year: 'Spring warming draws some groups into shallows, where some fish guard nests. Later in the year the schools can hang farther out. They often rise at twilight and remain relatively active in low light. In winter a shallow, silty corner is a less attractive holding place.',
    method: 'Use a small marabou jig. Crappie are much more likely to take it just overhead. In the game a lure more than about 10 inches beneath a crappie fails the height check, even when the fish is very close horizontally.',
    watch: 'Start above the arches. Let the jig sink a little farther on each pass. Watch how easily it can slip under the school during a pause.',
  },
  {
    locations: ['East weeds', 'Island shallows', 'East weeds', 'Deeper slopes'],
    id: 'bluegill', group: 'Loose groups and nesting colonies', mark: 'A rounded profile with a dark flap behind the gill cover.',
    lead: 'Size changes the way a bluegill uses a weed bed. A small fish gains shelter inside it. A larger fish can venture farther out.',
    home: `Small bluegill favor ${link('cover', 'plants and shade')}. Larger individuals also use the outside edge and can suspend over deeper water, especially in warm, bright conditions. In the same cove, two groups of different sizes can hold at quite different depths.`,
    year: 'Late spring and early summer warming can bring several breeding fish together. Each guards its own small patch. Daylight supports feeding, and in summer the evening can be productive. Cold water and darkness both reduce activity. Deeper slopes can hold winter groups away from the silty shallows.',
    method: 'Their small mouths limit what they can take. A moving lure may attract attention even when it is too large. A tiny marabou jig and gentle jiggles give the fish a better chance to take it before it passes.',
    watch: 'Search near plants, then just outside them. If you see small fish tucked into the green marks, try a second pass farther out for larger fish.',
  },
]

export function chapters(w, survey) {
  const lake = lakeState(w)
  return [
    {
      id: 'bowl', group: 'The lake', title: 'Life below the surface',
      lead: 'Why can a cast over 50 feet of water catch a trout only 20 feet down? The answer starts with the shape of Stockbridge Bowl and the layers of water above it.',
      body: bowlSection() +
        section('One lake, many places to live', `Follow the green band across the drawing. Close to the west bank, a cast can already reach deep water. At the eastern shelf, the bottom rises right through the band. Two anglers using the same lure and countdown can end up fishing completely different habitats.`) +
        section('How the lake comes to life', `The game starts with a depth survey. The calendar, sun, moon and recent weather shape the ${link('layers', 'water column')}. Slope, plants, shade and food make some places more attractive. Each species weighs those conditions differently when it settles into a ${link('groups', 'holding area')}.`) +
        section('Fish are already there', `Casting never summons a fish. The swimmers you see in contour view, the marks in the cast profile and the fish that can bite all come from the same local population. A good cast can pass through empty water. Even a nearby fish can ${link('strike', 'let a lure go by')}.`) +
        observe('Press B after closing the book. Follow a solid contour from a steep bank toward a flat. Notice how the neighboring lines spread apart.'),
    },
    {
      id: 'layers', group: 'The lake', title: 'Temperature & oxygen',
      lead: 'Cold water can be a refuge for trout. It can also be a place where they run out of oxygen.',
      body: basinChart(lake, w.time) +
        section('Two tests at once', `Dissolved oxygen is the oxygen a fish can take in through its gills. The game checks each foot of depth down to 52 ft, the rounded depth of the basin. It looks for water below about 70°F with at least 5 milligrams of oxygen per liter. That gives a first estimate of trout habitat. The fish still have preferences within that range.`) +
        section('A real summer profile', 'On August 24, 2005, Massachusetts surveyors measured 74.7°F at about 16 ft in the Bowl. At 25 ft the water was 55.6°F with 9.8 mg/L of oxygen. At 30 ft it was colder still, but oxygen had fallen below 0.2 mg/L. Over those last five feet, the trout lost almost all their oxygen supply.') +
        section('From basin to bank', `The chart uses the game’s basin estimate when you opened the book. A shallow bay can warm in the sun, and an inlet can bring in water of a different temperature. Check the local readings at the lure. ${link('trout', 'Rainbow trout')} are especially sensitive to that difference.`),
    },
    {
      id: 'year', group: 'The lake', title: 'A year in the Bowl',
      lead: 'Water holds heat. One sunny morning can warm a sheltered bank while the middle of the lake still carries the cold of spring.',
      body: section('Spring mixing', 'When the temperature is similar from top to bottom, wind can stir water through much of the basin. Shallows warm first. Groups of perch and pickerel can move toward spawning areas while other fish keep feeding farther out.') +
        section('Summer layers', `Wind stirs a warm upper layer. Below it is a band where temperature falls quickly with depth, called the thermocline. Deep water has little contact with the air. As oxygen is used up there, the coolest water can become difficult to live in. See ${link('layers', 'temperature and oxygen')}.`) +
        section('Fall turnover', 'Cooling and wind deepen the mixed layer. When the upper and lower water become more alike, they can mix again and oxygen can return to depth. A cold, windy spell can bring this transition forward. An early October lake can still have a poorly oxygenated bottom.') +
        section('Winter light', 'Water near the surface can be colder than water below it. The model estimates the dimming and sheltering effects of ice and snow from the season and recent conditions. The game keeps the surface open year-round. It cannot tell you whether the real lake is frozen.') +
        section('Between seasons', 'The simulation blends seasonal estimates from one date to the next. Recent air temperatures adjust the upper water, while the seasonal pattern carries the longer history. Plant growth changes in monthly steps.'),
    },
    {
      id: 'weather', group: 'The lake', title: 'Sun, wind & rain',
      lead: 'A shower changes the light immediately. It can take much longer for rain in the watershed to change the water at a creek mouth.',
      body: runoff() +
        section('What the rain leaves behind', 'Recent liquid precipitation matters most. Older wet days still contribute a little less each day. The model spreads a cloud of silt around Lily Brook and a smaller one at the north inlet. Sediment cuts visibility. At the clearer margin, food can gather while fish can still see a lure. Inflow also changes temperature, independently of clarity.') +
        section('A sunny bank at four o’clock', 'The sun follows the real sky over the Bowl. Afternoon warmth can linger in a shallow pocket. Nearby land, plants and docks suggest where shade will fall. Wind blowing across a long stretch of open water can mix away that local warmth. A sheltered bank can stay warmer.') +
        section('After sunset', `The moon adds a little light when it is above the horizon. Its phase and cloud cover matter. It adds no solar heat. ${link('perch', 'Perch')} schools spread out as daylight fades, while ${link('crappie', 'crappie')} can keep feeding in dim conditions.`) +
        observe('Compare the inlet and a distant cove after a wet week. B shows “Silty” when the local estimate at the lure is high enough.'),
    },
    {
      id: 'cover', group: 'The lake', title: 'Slopes, plants & food',
      lead: 'Look at the spaces between the contour lines. They tell you how much room there is for plants, shelter and a clear approach to prey.',
      body: section('A drop or a flat?', 'Solid lines mark 10-foot intervals and dashed lines fill in the 5-foot steps. Closely spaced lines mean a steep bank. A fish can change depth there without traveling far. Widely spaced lines mark gentle slopes that can support feeding schools.') +
        section('Where the plants grow', 'The lake uses approximate milfoil patches from a local survey, with extra growth in sheltered water near the outlet. Depth limits the light reaching the bed. Steeper banks support fewer plants. Growth fades in winter. The green strokes in a cast section show estimated cover.') +
        section('Both shelter and obstacle', `A small ${link('bluegill', 'bluegill')} gains protection among stems. A ${link('pickerel', 'pickerel')} can hide there too. The game checks the plants along the attack path, so an opening between clumps can matter more than the total amount of cover.`) +
        section('How food enters the picture', 'The game estimates where food may gather from plant cover, slope, local warmth, runoff and patchiness. Several species can favor the same spot. There is no running count of insects or baitfish eaten by predators.'),
    },
    {
      id: 'groups', group: 'The lake', title: 'Schools & spawning',
      lead: 'A group of perch follows a shared route. A cluster of nesting bluegill can look like a school, yet each fish is guarding a different patch.',
      body: section('Giving fish a home', 'Imagine a grid of 12-meter squares. Each square has a repeatable starting point. The game considers a fish’s size, species, season, depth preferences and local habitat there. Every third square in each direction helps estimate how much suitable water is available across the lake.') +
        section('When habitat shrinks', 'The game adjusts how often groups form to keep approximate population sizes steady. For example, the simulation aims for about 5,500 yellow perch but only 360 chain pickerel across the lake. These are design estimates. A smaller area of suitable water can concentrate fish. Spring and fall bring extra trout. A change in weather can move the distribution, so returning to a familiar point does not guarantee the same group will be there.') +
        section('Moving together', 'The game works out the positions of nearby groups as you move. It uses the simulation clock to keep their routes going even when you leave. Individuals move around a shared path, with limits on how far they can travel into shallow or unsuitable water. A trout group can cover much more ground than a waiting pickerel. Nearby movement continues as the lure sinks.') +
        section('A different job in spring', 'Size and temperature stagger the breeding season. Perch can stay in groups and pickerel can gather in pairs or trios. Some bass, crappie and bluegill guard nests. A close pass can trigger defense even when feeding is slow. The model changes behavior without adding offspring.'),
    },
    ...accounts.map(({ id, locations, group, mark, lead, home, year, method, watch }, index) => {
      const { name, min, max } = species[index]
      return { id, group: 'Fish of the Bowl', title: name, lead, fish: index,
        body: `<figure class="specimenPlate"><div><canvas width="840" height="460" hidden
            role="img" aria-label="${name} in side view"></canvas></div>
          <figcaption>${mark}</figcaption></figure>
          <p class="bookFacts"><strong>${min}–${max} inches in game</strong> · ${group}</p>` +
          section('Where it holds', home) +
          '<h3>Through the year</h3>' + seasonFigure(survey.maps[index], locations) + `<p>${year}</p>` +
          section('A lure passes by', method) + observe(watch) }
    }),
    {
      id: 'strike', group: 'At the end of the line', title: 'How a strike works',
      lead: 'A lure can be near a fish, visible to the fish and still come back untouched. Each of those steps has its own test.',
      body: encounter() +
        section('Crossing paths', 'The profile shows fish within two meters of either side of the cast line. A mark is a glimpse of a moving fish. By the time the lure reaches that distance, the fish may have turned. Each species also has a limit on how far above or below it a lure can pass.') +
        section('Detecting the lure', 'The light at the fish, the silt in the water, the lure and its movement affect detection range. A rod lift can draw attention. The bottom can block the approach, and a curtain of plants can shorten a fish’s reach.') +
        section('Taking or refusing', 'The game considers lure size, action, depth and the effort of pursuit. Cold fish can be reluctant to chase a fast retrieve. A worm can stay interesting at rest longer than a spoon. The game checks whether the fish can tolerate the water at the lure, too. Even when every check passes, the final decision includes a random draw.') +
        section('Why the next cast can differ', 'A fish usually loses interest after about six seconds of inspection. A suspending jerkbait can hold a cold bass’s attention for up to eighteen. Changing the lure or leaving the fish alone for twelve seconds gives it a fresh look. After a missed strike, lost fight or release, that fish sits out for 45 seconds of play.') +
        observe('A fast reel lifts a sinking jig but drives a diving plug deeper. Compare both in B and watch the gold dot.'),
    },
    {
      id: 'notes', group: 'At the end of the line', title: 'Reading Fishing Notes',
      lead: 'A book on the water marks a place to study. It stays there when the last fish has left.',
      body: section('Choosing a lesson', 'Each of the five sites has a short list of species suited to its lesson. When you open a note, the game tries four fish sizes and five depth preferences for each species. It asks where those example fish might hold under the current conditions.') +
        section('Choosing a presentation', 'The game tries suitable lure and retrieve combinations at depths they can reach. It gives more weight to good holding places and shows up to two promising choices. The ranking does not count nearby residents, trace your entire retrieve or predict a catch percentage.') +
        section('Reading the gold dot', 'The little drawing cuts across the local slope. The dot shows a target depth below the surface. The live profile follows the direction you actually cast. A countdown estimates the initial fall of a sinking lure. Once you start reeling, your choice of action changes the path.') +
        section('What a blank cast can teach', `Try a different height, then a neighboring lane. A ${link('crappie', 'crappie')} school may be several feet above the suggested depth. At a flat, a whole ${link('perch', 'perch')} school may have moved beyond the reach of your cast. Changing one thing at a time helps you tell the difference.`),
    },
    {
      id: 'evidence', group: 'At the end of the line', title: 'Evidence & limits',
      lead: 'The lake has a surveyed shape, a real clock and simulated residents. Knowing where the measurements end helps explain what the game can tell you.',
      body: section('Mapped features', 'MassGIS and MassWildlife supply the shoreline and interpolated depth survey. The game samples it every two meters. The modeled lake reaches about 51.5 ft deep. Dock positions and individual plants are approximations. The game keeps water level fixed.') +
        section('The sky and weather', 'The sun and moon follow the lake’s location and Eastern time. Open-Meteo supplies weather and seven completed days of history. If a refresh fails, the game can use a labeled cached reading less than a day old. Without weather it falls back to the season and clock.') +
        section('What remains uncertain', 'The water column is estimated from seasonal patterns and weather. Silt, light under ice, food, fish numbers, movement and the chance of a take are approximations. The game has no live fish, water or ice measurements. It cannot establish safe navigation, ice conditions or shoreline access.') +
        section('Local records behind the model', 'MassWildlife’s Stockbridge Bowl profile documents fish and depth. Lycott’s 1991 diagnostic study includes the 1988–89 water profiles and trout habitat estimates. The August 2005 measurements come from the MassDEP lake survey, pages 40–41. The Stockbridge Bowl Association’s 2026 report includes GEI’s June plant survey.') +
        section('What simulation tests can show', 'Repeating casts with the same fish and weather lets us compare techniques inside the game. Historical measurements helped shape the model. Comparing it with independent observations from the real Bowl is a separate test.'),
    },
  ]
}
