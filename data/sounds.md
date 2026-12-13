# Stockbridge Bowl sound bank

The game carries short excerpts from these [CC0](https://creativecommons.org/publicdomain/zero/1.0/) Freesound recordings. The names in the first column are local input filenames. The links identify the authors and original works. The wind, lure bubble, two-stroke exhaust and electric motor are synthesized.

| Input | Recording | Use |
| --- | --- | --- |
| boards.mp3 | [Fission9 · Hiking Boot Footsteps on Wooden Planks](https://freesound.org/people/Fission9/sounds/521589/) | Dock |
| ground.mp3 | [SecureSubset · Footsteps on dirt and grass](https://freesound.org/people/SecureSubset/sounds/813621/) | Land and sand |
| windup.mp3 | [fennelliott · Fishing reel](https://freesound.org/people/fennelliott/sounds/347840/) | Ratchet |
| reel.mp3 | [Harrisando · FishingReel](https://freesound.org/people/Harrisando/sounds/466205/) | Winding |
| spin.mp3 | [craigsmith · Fishing Reel Spins](https://freesound.org/people/craigsmith/sounds/482762/) | Payout and click |
| line.mp3 | [paulprit · Fly Rod Casting](https://freesound.org/people/paulprit/sounds/529665/) | Rod flick |
| paddle.mp3 | [egeexyz · Water Paddle Splashing](https://freesound.org/people/egeexyz/sounds/702386/) | Strokes, droplets and wake |
| splashes.mp3 | [AlanCat · Splashes1v](https://freesound.org/people/AlanCat/sounds/376198/) | Water entries and fish |
| hull.mp3 | [craigsmith · Water Against Wooden Boat](https://freesound.org/people/craigsmith/sounds/480838/) | Hull wash |
| motor.mp3 | [nomadas · River boat at a constant speed](https://freesound.org/people/nomadas/sounds/690161/) | Pontoon and visiting angler |
| outboard.mp3 | [kyles · Speed boat outboard](https://freesound.org/people/kyles/sounds/454198/) | Fish/ski, visiting cruiser and motor rowboat mechanical noise |
| geese.mp3 | [AlanCat · CanadaGeese1](https://freesound.org/people/AlanCat/sounds/389302/) | Passing flock |
| bird.mp3 | [nfrae · Black Capped Chickadee bird call](https://freesound.org/people/nfrae/sounds/703254/) | Woodland calls |
| robin.mp3 | [TRP · American Robin, Toronto](https://freesound.org/people/TRP/sounds/616955/) | Woodland song |

## Recutting the bank

An ordinary build uses [sounds.mp3](sounds.mp3) and [sounds.json](sounds.json) directly. To change a cut, put the source MP3s under the names above in a private scratch directory. The cut times in [sounds.py](../tools/sounds.py) refer to the public high-quality MP3 previews, except for the robin which uses the low-quality preview. Keep full recordings outside Git and the game.

From that directory, run the script by path with Python 3.12, NumPy and FFmpeg with MP3 encoding available. It filters, trims, levels and crossfades the excerpts and writes both files together. Cue pairs are start and end times in seconds in the mono 32 kHz bank. The handles outside loop boundaries prevent a silent gap at each wrap. Rebuild the HTML, check for clicks across several loop boundaries and check that the quietest strokes are still audible over the breeze.
