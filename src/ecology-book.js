import { species } from './ecology.js'
import { lakeState } from './water.js'
import { basinChart, bowlSection, encounter, runoff, seasonFigure } from './ecology-figures.js'

const link = (id, text) => `<button class="bookLink" data-page="${id}">${text}</button>`
const section = (title, text) => `<h3>${title}</h3><p>${text}</p>`
const observe = text => `<p class="bookWatch"><strong>On the lake</strong> ${text}</p>`

// Order matches the specimen and ecology IDs.
const accounts = [
  {
    locations: ['Central basin', 'Deep basin', 'Open water', 'South basin'],
    id: 'trout', group: 'Small roaming groups', mark: 'A pink stripe along the flank and dark spots on the back.',
    lead: 'Summer heat and low oxygen squeeze rainbow trout into a narrow band of open water.',
    home: `Rainbow trout cruise over deep water without hugging the bottom. In summer they seek out a ${link('layers', 'cool, well-oxygenated layer')} well off the mud. A cool inflow can open a shallow pocket, but Lily Brook can be as warm as the lake in summer.`,
    year: 'Trout still chase a spoon in cold water when bass slow down. Once the top warms up, some groups cruise along a depth contour by day and rise toward dusk. Fall cooling reopens shallow water. Spring and fall bring fresh waves of stocked fish, though real stocking dates are not tracked.',
    method: 'Count down a silver spoon into the trout band, then start a slow retrieve. Pausing lets the spoon sink again. Over oxygen-poor deep water, a long pause can drop your lure right past feeding fish.',
    watch: 'Compare the gold dot depth on the cast profile with the temperature and oxygen readout. Try crossing the same depth band from two different banks.',
  },
  {
    locations: ['Eastern flats', 'East shelf', 'Eastern flats', 'Deeper flats'],
    id: 'perch', group: 'Daytime schools', mark: 'Dark vertical bars on yellow flanks and two separate dorsal fins.',
    lead: 'Yellow perch travel in tight daytime schools that can leave a productive flat empty in minutes.',
    home: `Perch work gentle slopes and flats just above the bottom, grouped with fish of similar size. The ${link('groups', 'school')} scatters as light fades and slows down after dark. Heavy winter snow dims the water without breaking up daytime schools.`,
    year: 'After pickerel start spawning, perch drape eggs over weeds and brush, often in 2 to 10 feet. Other schools keep feeding on deeper flats. Summer oxygen loss along the bottom pushes schools higher in the water column. Cool fall mixing lets them return to deep flats.',
    method: 'Use a marabou jig with short lifts so it settles back toward the bottom. Bottom-feeding perch ignore high lures, though a school suspended above stale deep water will chase higher up.',
    watch: 'Look for wide spaces between contour lines. When fish arches hover off the bottom on your cast profile, fish at their depth instead of dragging the bed.',
  },
  {
    locations: ['South shallows', 'Weed beds', 'South shallows', 'Deeper edges'],
    id: 'pickerel', group: 'Usually solitary', mark: 'A long duckbill snout and dark chain markings down olive sides.',
    lead: 'Chain pickerel wait along weed stems and dart out in short bursts.',
    home: `Pickerel hold near thick stems inside a small home patch. Dense ${link('cover', 'weed beds')} shelter them well, but heavy weeds also block a fish from reaching lures on the far side. Open pockets and outside edges give them a clean lane.`,
    year: 'Around ice-out, pairs and trios spawn among weeds in just 1 to 3 feet of water. Hot summer sun drives them toward shaded pockets or the cooler outer weed line. When winter thins the weeds, pickerel shift along nearby drop-offs where prey gather.',
    method: 'Twitch a minnow jerkbait past weed gaps and let it hang on the pause. A silver spoon sinks on the pause to reach deeper winter edges. Pickerel will chase a faster lure in cold water than most warmwater fish here.',
    watch: 'Aim for gaps between the green plant marks. Work the outer weed edge first, then check the next opening down the bank.',
  },
  {
    locations: ['Shelf edges', 'Shore cover', 'Weed edges', 'Steeper drops'],
    id: 'bass', group: 'Usually solitary', mark: 'A wide jaw extending past the eye and a dark broken stripe down the flank.',
    lead: 'Largemouth bass hunt where shallow feeding flats drop into deeper water.',
    home: 'Look for bass near weed edges, dock shade, and steep breaks with baitfish nearby. Bright midday sun pushes them deeper in open water, while dawn and dusk bring them higher along the bank. Good cover can draw several adult bass to the same stretch even though they hunt alone.',
    year: `Males guard shallow nests in spring, often a little later than crappie. In ${link('year', 'early fall')}, green weeds and sharp breaks hold baitfish close. Later cold snaps push bass deeper and cut their chase short, though a sunny afternoon on a sheltered shelf can bring them back up.`,
    method: 'Run a crankbait along a drop-off or twitch a jerkbait past dock shade. Use a popper at dusk or over shallow pads. In cold water, switch to a slow soft worm or pause a suspending jerkbait for several seconds.',
    watch: 'On a crisp fall afternoon, test a sun-warmed shelf before moving to the drop-off. Check the seven-day temperature trend in the Field Guide first.',
  },
  {
    locations: ['East shelf', 'East shelf', 'Shelf breaks', 'Basin edges'],
    id: 'crappie', group: 'Suspended schools', mark: 'An upturned mouth, deep flat body, and dark speckled sides.',
    lead: 'Black crappie hang mid-water and look upward for prey.',
    home: `Crappie schools suspend off weed edges, along breaks, and over open water between the surface and the bed. A 30-foot bottom reading tells you little about where the fish actually sit. See ${link('strike', 'how a strike works')}.`,
    year: 'Warming spring bays draw crappie shallow, where males briefly guard nests. Later they move off cover and often rise at twilight, staying active in dim light. In winter they pull away from shallow water toward deeper holding areas.',
    method: 'Keep a small marabou jig just above the school. A crappie may dip for a close jig, but strikes fall off quickly below eye level. A slim minnow is a better bet than the chunky perch plug.',
    watch: 'Start high above the fish marks on your cast profile and count down slightly farther on each cast. Watch that your jig does not sink under the school during a pause.',
  },
  {
    locations: ['East weeds', 'Island shallows', 'East weeds', 'Deeper slopes'],
    id: 'bluegill', group: 'Loose groups and nesting colonies', mark: 'A round, slab-sided body with a dark flap behind the gill cover.',
    lead: 'Small bluegill stick close to weeds for safety, while big ones roam farther out.',
    home: `Young bluegill hug ${link('cover', 'weeds and shade')} away from predators. Larger adults work the outer weed edge and sometimes suspend over open water on bright, warm days. You can find two different sizes holding at completely different depths in the same cove.`,
    year: 'In warm shallows, males fan and guard nests side by side. New waves of nesting can run through August. Bluegill feed best in daylight and warm summer evenings. Winter cold sends groups out to deeper slopes.',
    method: 'Bluegill can inspect a big popper or nip a worm without taking the hook. Use a tiny marabou jig with light jiggles and short pauses right inside the school.',
    watch: 'Probe the pockets inside the green plant marks first, then cast just beyond the outer weed line for bigger fish.',
  },
]

export function chapters(w, survey) {
  const lake = lakeState(w)
  return [
    {
      id: 'bowl', group: 'The lake', title: 'Life below the surface',
      lead: 'A cast over 50 feet of water can hook a trout only 20 feet down because the bowl shape and water layers split the lake into different zones.',
      body: bowlSection() +
        section('One lake, many habitats', `Follow the green trout band across the cross-section. Close to the steep west bank, your cast drops straight into deep water. Across on the east shelf, the bottom climbs right up through that band. Two anglers counting down the same spoon for the same ten seconds end up fishing entirely different water.`) +
        section('What shapes a spot', `The lakebed follows a real depth survey. Calendar date, sun angle, moon phase, and recent weather set the ${link('layers', 'water column')}. Bottom slope, weeds, shade, and baitfish pull each species to its preferred ${link('groups', 'holding area')}.`) +
        section('Fish are already out there', `Casting never spawns a fish in front of your lure. The swimmers you see in contour view, the arches on your cast profile, and the fish that strike all belong to the same local groups. Good casts pass through empty water, and a nearby fish can still ${link('strike', 'let your lure go by')}.`) +
        observe('Press B after closing this book. Follow a solid contour line from a steep bank out onto a flat and watch the neighboring lines spread apart.'),
    },
    {
      id: 'layers', group: 'The lake', title: 'Temperature & oxygen',
      lead: 'Trout need cold water and dissolved oxygen in the same place, and midsummer splits those two things apart.',
      body: basinChart(lake, w.time) +
        section('Two tests at once', `Fish breathe dissolved oxygen through their gills. Each foot of water down to the 52-foot basin is checked for water below about 70°F with at least 5 mg/L of oxygen. That overlap marks the rough trout band, though fish still pick their favorite depth inside it.`) +
        section('A real summer profile', 'On August 24, 2005, state surveyors measured 74.7°F at 16 ft in Stockbridge Bowl. At 25 ft the water cooled to 55.6°F with 9.8 mg/L of oxygen. Five feet deeper at 30 ft, oxygen crashed below 0.2 mg/L, cutting trout off from the coldest water on the bottom.') +
        section('From basin to bank', `The table shows the deep basin when you opened this book. Sunny coves warm up faster, and creek mouths bring in water of their own temperature. Check the readout at your lure in contour view, especially when chasing ${link('trout', 'rainbow trout')}.`),
    },
    {
      id: 'year', group: 'The lake', title: 'A year in the Bowl',
      lead: 'Water warms and cools slowly, so a sunny spring morning heats a sheltered cove long before it changes the main basin.',
      body: section('Spring mixing', 'Right after ice-out, water holds nearly the same temperature top to bottom, letting wind mix oxygen all the way down. Shallow bays warm first, drawing perch and pickerel toward spawning weeds while other fish stay deeper.') +
        section('Summer layers', `Summer wind stirs a warm top layer above a sharp temperature drop called the thermocline. Deep water below that barrier gets no fresh air, and decaying organic matter burns up its oxygen. Cold-water fish get pushed up off the bed. See ${link('layers', 'temperature and oxygen')}.`) +
        section('Fall turnover', 'Cool nights and autumn winds thicken the upper layer until top and bottom match and mix again, bringing oxygen back to deep water. A cold, windy week moves turnover earlier, though early October can still leave the deep basin stale.') +
        section('Winter light', 'Surface water under ice sits colder than the 39°F water at the bottom. Snow and ice dim the water column and block wind mixing. In the game, the surface stays open so you can boat and cast year-round, and it never indicates whether real ice is safe.') +
        section('Day by day', 'Water conditions blend smoothly from date to date. Recent air temperatures nudge the surface layer up or down, while seasonal trends hold the deeper memory. Weed beds grow and die back month by month.'),
    },
    {
      id: 'weather', group: 'The lake', title: 'Sun, wind & rain',
      lead: 'A passing shower dims the water right away. Runoff can cloud an inlet today and keep it murky for days.',
      body: runoff() +
        section('What runoff brings', 'Today\'s rain and the past few wet days drive creek flow and silt plumes at Lily Brook and the north inlet. Muddy water cuts visibility short. Baitfish often gather right along the clearer outer rim where predators can still see them. Lily Brook passes through a holding pond. Even after rain, its water can be too warm for trout.') +
        section('Late afternoon sun', 'Sun and shade follow real time over Stockbridge Bowl. Afternoon sun lingers in calm, shallow pockets out of the wind. Land, weeds, and docks cast local shade. A steady breeze across open water mixes away surface warmth on exposed banks.') +
        section('After dark', `Moonlight adds faint underwater glow based on phase and cloud cover, without adding heat. ${link('perch', 'Yellow perch')} schools scatter once daylight fades, while ${link('crappie', 'black crappie')} keep hunting in low light.`) +
        observe('Check Lily Brook and a distant cove after a rainy week. Contour view flags "Silty" at the lure when runoff clouds the water.'),
    },
    {
      id: 'cover', group: 'The lake', title: 'Slopes, plants & food',
      lead: 'The spacing between contour lines shows where sharp drop-offs, broad feeding flats, and weed beds meet.',
      body: section('Drops and flats', 'Solid lines mark 10-foot depth steps, and dashed lines mark the 5-foot steps between them. Tight lines show a steep bank where fish can shift depth in a few fin beats. Wide gaps mark gentle flats where schools roam and feed.') +
        section('Where weeds grow', 'Milfoil patches follow a recent lake survey, with thicker growth in the sheltered southern outlet. Steep banks and deep, dim water hold fewer weeds, and growth dies back through winter. Green strokes on your cast profile mark estimated plant height.') +
        section('Shelter and ambush', `Small ${link('bluegill', 'bluegill')} tuck into dense stems for safety, and ${link('pickerel', 'chain pickerel')} ambush from the stalks. Heavy weeds can block a fish from spotting or reaching your lure, so clean lanes beside a bed often beat casting straight into the middle.`) +
        section('Where baitfish gather', 'Food concentrates along weed edges, sharp slope changes, warm pockets, and the outer edge of creek plumes. Predators follow those spots, though the simulation tracks habitat quality rather than counting individual minnows eaten.'),
    },
    {
      id: 'groups', group: 'The lake', title: 'Schools & spawning',
      lead: 'A school of perch cruises along a shared route, while nesting bluegill defend separate patches side by side.',
      body: section('How fish pick a home', 'The lake sits on a 12-meter grid where each cell tests water depth, bottom slope, weeds, shade, and food against a fish\'s species, size, and season. Sampling across the whole basin measures how much good habitat exists on that day.') +
        section('Crowding when water shrinks', 'The game uses more perch than pickerel to set how often you meet each kind of fish. The numbers are estimates for play. When summer heat or low oxygen squeezes usable water, fish pack tighter into the remaining band. Weather shifts also move groups around, so yesterday\'s spot can go quiet.') +
        section('Moving along contours', 'Nearby groups swim along timed loops even while your lure is sinking, turning back when they meet shallow water or low oxygen. Roaming trout cover wide stretches of water, while an ambush pickerel barely leaves its patch.') +
        section('Spawning seasons', 'Pickerel pair up in shallow weeds before most perch spawn. Crappie usually start guarding nests before bass, with some overlap. Bluegill nest in waves through summer. Nesting fish often hit a close lure out of defense even when they are not hungry.'),
    },
    ...accounts.map(({ id, locations, group, mark, lead, home, year, method, watch }, index) => {
      const { name, min, max } = species[index]
      return { id, group: 'Fish of the Bowl', title: name, lead, fish: index,
        body: `<figure class="specimenPlate"><div><canvas width="840" height="460" hidden
            role="img" aria-label="${name} in side view"></canvas></div>
          <figcaption>${mark}</figcaption></figure>
          <p class="bookFacts"><strong>${min} to ${max} inches</strong> · ${group}</p>` +
          section('Where it holds', home) +
          '<h3>Through the year</h3>' + seasonFigure(survey.maps[index], locations) + `<p>${year}</p>` +
          section('Fishing for it', method) + observe(watch) }
    }),
    {
      id: 'strike', group: 'At the end of the line', title: 'How a strike works',
      lead: 'Getting a lure near a fish is only the first hurdle. Visibility, water quality, lure motion, and timing all filter whether it bites.',
      body: encounter() +
        section('Crossing paths', 'Your cast profile shows fish within two meters on either side of the line. Because fish keep swimming, a mark can move before your lure arrives. Each species also checks vertical distance, and crappie rarely strike below eye level.') +
        section('Spotting the lure', 'Light level, silt, lure size, retrieve speed, and rod lifts all set how far away a fish can spot your bait. The bottom can hide a lure behind a rise, and dense weeds cut down a predator\'s reach.') +
        section('Commit or refuse', 'Fish weigh lure type, size, retrieve speed, and water conditions at the lure. Chilly water slows a bass more than a rainbow trout, and a soft worm stays tempting longer at rest than a spoon. Even when every check lines up, each pass still rolls the dice.') +
        section('Giving a fish a second look', 'A fish loses interest after watching the same lure for about six seconds, though a cold bass may stare at a paused jerkbait for up to eighteen. Switching lures or waiting twelve seconds resets its interest. Any fish you miss, lose, or release stays off limits for 45 seconds.') +
        observe('Reeling fast pulls a sinking jig up toward the surface, while a fast crankbait dives deeper. Compare both on the gold dot in contour view.'),
    },
    {
      id: 'notes', group: 'At the end of the line', title: 'Reading Fishing Notes',
      lead: 'The five floating books mark teaching spots around the lake, and they stay put even when fish move elsewhere.',
      body: section('How a note picks fish', 'Each book focuses on a few species suited to that structure. When you open a note, it tests four fish sizes and five depth preferences against current water and weather conditions to find likely holding depths.') +
        section('How it picks tackle', 'It checks lures and retrieves that can reach those depths and lists up to two top combinations. Notes never peek at live fish locations, trace your whole retrieve, or guarantee a bite.') +
        section('Using the gold dot', 'The small diagram slices straight across the slope at the book, showing target depth in gold. In play, your live profile follows your actual cast direction. Count down sinking lures from splashdown, then watch how reeling changes the lure path.') +
        section('When a spot is quiet', `Adjust your depth a few feet up or down, then fan casts left and right. ${link('crappie', 'Crappie')} can hang several feet higher than suggested, and a ${link('perch', 'perch')} school can slide just out of casting reach. Change one variable at a time so you know what worked.`),
    },
    {
      id: 'evidence', group: 'At the end of the line', title: 'Real data and game limits',
      lead: 'The shoreline, bottom contours, sun, moon, and local weather come from real data, while underwater temperatures, fish numbers, and bites are simulated.',
      body: section('Mapped shoreline and bottom', 'MassGIS and MassWildlife supply the shoreline and interpolated bathymetry, sampled on a two-meter grid down to 51.5 ft. Docks and individual weed beds are approximations, and the lake stays at one fixed summer level year-round.') +
        section('Sky and weather', 'Sun and moon positions follow Stockbridge coordinates in Eastern time. Open-Meteo supplies current weather and seven days of history. Offline or on a failed fetch, the game falls back to a cached reading up to 24 hours old, or uses seasonal averages.') +
        section('What is simulated', 'The lake has more than six species. Brown trout have been stocked here too. Only rainbows represent trout in the game. Historical measurements shaped the water estimates. Fish numbers, routes and strike odds are tuned for play.') +
        section('Sources behind the lake', 'MassWildlife\'s Stockbridge Bowl profile documents fish species and bathymetry. Lycott\'s 1991 diagnostic study supplies the 1988 and 1989 water profiles and trout habitat estimates. August 2005 temperature and oxygen data come from MassDEP\'s lake survey (pages 40 and 41). Weed beds draw on GEI\'s June 2026 survey in the Stockbridge Bowl Association report.') +
        section('Safety notice', 'The weather feed provides estimates. The game has no live water or ice measurements. Never use it for boating navigation, shoreline access, or ice safety decisions.'),
    },
  ]
}
