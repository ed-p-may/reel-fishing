"""Write an offline, uncropped comparison next to a study's original frames."""

import argparse
from filecmp import cmp
from pathlib import Path
import re

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('study', type=Path)
parser.add_argument('--goal', action='store_true', help='Show only the fixed target and newest game pass')
args = parser.parse_args()
targets = [p for p in args.study.glob('target.*')
           if p.is_file() and p.stem == 'target' and p.suffix.lower() in ('.png', '.jpg', '.jpeg', '.webp')]
if len(targets) != 1:
    parser.error('Keep exactly one target image (target.png, .jpg, .jpeg or .webp)')
passes = sorted(p.name for p in args.study.iterdir() if p.is_file() and re.fullmatch(r'after-[0-9]{2}\.png', p.name))
if args.goal:
    if not passes:
        parser.error('Capture an in-game frame as after-01.png before comparing with the goal')
    if cmp(targets[0], args.study / passes[-1], shallow=False):
        parser.error('The game frame is identical to the goal. Use a capture from the exported app')
    frames = [(targets[0].name, 'Goal'), (passes[-1], 'In game')]
    out = args.study / f'goal-{passes[-1][6:8]}.html'
else:
    if not (args.study / 'before.png').is_file():
        parser.error('Capture before.png or use --goal to compare only the goal and latest pass')
    frames = [('before.png', 'Game before')]
    frames.extend((name, 'Game after ' + name[6:8]) for name in passes)
    frames.append((targets[0].name, 'Reference'))
    out = args.study / f'compare-{passes[-1][6:8] if passes else "reference"}.html'
options = ''.join(f'<option value="{name}">{label}</option>' for name, label in frames)
html = """<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Reel Fishing · Asset review</title>
<style>
*{box-sizing:border-box}body{margin:2vw;background:#101a19;color:#f7f2e8;font:15px/1.5 system-ui}
header,nav{display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:space-between}
h1{font:30px Georgia;margin:.4em 0}main{display:grid;grid-template-columns:1fr 1fr;gap:10px}
figure{margin:0;position:relative}figcaption{position:absolute;top:8px;left:8px;padding:4px 10px;background:#101a19e6}
img{width:100%;display:block}select,button{font:inherit;padding:6px;background:#e8ca91;color:#101a19;border:0}
a{color:#e8ca91}input{display:none}.wipe{display:block;position:relative;max-width:116vh;margin:auto}
.wipe figure+figure{position:absolute;inset:0;clip-path:inset(0 0 0 var(--split,50%))}
.wipe figcaption:nth-child(2){pointer-events:none}figure+figure figcaption{left:auto;right:8px}
.wipe:after{content:'';position:absolute;inset:0 auto 0 var(--split,50%);width:2px;background:white;pointer-events:none}
.wipe input{position:absolute;display:block;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:ew-resize}
.wipe:focus-within{outline:2px solid #e8ca91}@media(max-width:800px){main{grid-template-columns:1fr}}
</style>
<header><h1>Reel Fishing · Asset review</h1><nav>
<select aria-label="Left">OPTIONS</select><select aria-label="Right">OPTIONS</select>
<button disabled>Wipe</button>
</nav></header>
<main>
<figure><img alt=""><figcaption></figcaption></figure>
<figure><img alt=""><figcaption></figcaption></figure>
<input type="range" aria-label="Reveal left image" value="50">
</main>
<p>Choose a pair to compare. Wipe requires matching aspect ratios. Drag across the image or use the arrow keys.</p>
<script>
const view=document.querySelector('main'),button=document.querySelector('button'),slider=document.querySelector('input')
const images=[...document.images],menus=document.querySelectorAll('select')
function refresh(){
  const [a,b]=images
  button.disabled=!(a.naturalWidth && b.naturalWidth && a.naturalWidth*b.naturalHeight===b.naturalWidth*a.naturalHeight)
  if(button.disabled)view.classList.remove('wipe')
  button.textContent=view.classList.contains('wipe')?'Side by side':'Wipe'
}
menus.forEach((menu,i)=>{
  const image=images[i]
  menu.selectedIndex=i?Math.max(1,menu.length-2):0
  image.onload=image.onerror=refresh
  menu.onchange=()=>{
    image.src=menu.value
    image.alt=image.nextElementSibling.textContent=menu.selectedOptions[0].text
    refresh()
  }
  menu.onchange()
})
button.onclick=()=>{view.classList.toggle('wipe');refresh();if(view.classList.contains('wipe'))slider.focus()}
slider.oninput=()=>view.style.setProperty('--split',slider.value+'%')
</script></html>
"""
with out.open('x', encoding='utf-8') as stream:
    stream.write(html.replace('OPTIONS', options))
print(out)
