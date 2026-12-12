"""Run in the GIS scratch directory with the original source files. Local X east, Z south."""
from pathlib import Path
import json
import rasterio
import numpy as np
from scipy.ndimage import map_coordinates, distance_transform_edt, gaussian_filter
from PIL import Image
import shapefile
from shapely.geometry import LineString, Polygon

out = Path(__file__).resolve().parents[1] / 'data'
def local(x, y):
    return [round(x - 50200, 1), round(899900 - y, 1)]

def raster(name, width, step):
    with rasterio.open(name) as src:
        z,x=np.mgrid[-width:width+1:step,-width:width+1:step]
        col,row=(~src.transform)*(x+50200,899900-z)
        window=src.window(50200-width-8,899900-width-8,50200+width+8,899900+width+8).round_offsets()
        if 'Inland' in name:
            data=src.read(1,window=window)
            return map_coordinates(data,(row-window.row_off-.5,col-window.col_off-.5),order=0)
        return map_coordinates(src.read(1),(row-.5,col-.5),order=1,mode='nearest')-277.97

depth=raster('InlandBathymetry.tif',1500,2)
land=depth>60
dem=raster('1800b.tif',1500,2)
dist=distance_transform_edt(land)*2
# Fade discrepant shore elevations to meet the mapped waterline.
h=np.where(land,np.maximum(.08,np.minimum(.14*dist+.05,dem)+np.maximum(0,dem-.14*dist-.05)*np.minimum(dist/15,1)), -np.maximum(.09,depth*.3048))
h=np.where(land,np.maximum(h,np.minimum(.65,dist*.048)),h)
print('Acres, mean ft, max ft', (~land).sum()*4/4046.856,depth[~land].mean(),depth[~land].max())
np.rint(h*100).astype('<i2').tofile(out/'bowl.bin')
np.rint(raster('8000.tif',8000,32)*10).astype('<i2').tofile(out/'hills.bin')
# Local variance in NAIP luminance separates woodland from open fields.
im=np.array(Image.open('naip.jpg').convert('L'),dtype=float)
blur=lambda a: gaussian_filter(a,5)
woods=np.sqrt(np.maximum(0,blur(im**2)-blur(im)**2))
cover=np.clip((woods-8)*11,0,225)*np.clip((145-blur(im))/33,0,1)
np.array(Image.fromarray(cover.astype('uint8')).resize((400,400))).tofile(out/'cover.bin')
def paths(name,key):
    for feat in json.load(open(name+'.json'))['features']:
        for ring in feat['geometry'][key]:
            yield [local(*p) for p in ring]
houses=[]
for ring in paths('homes','rings'):
    poly=Polygon(ring)
    if poly.area<14:continue
    rect=poly.minimum_rotated_rectangle
    a,b,c,*_=np.array(rect.exterior.coords)
    houses.append([*rect.centroid.coords[0],np.linalg.norm(b-a),np.linalg.norm(c-b),np.arctan2(*(b-a)[::-1])])
s=shapefile.Reader('DFWBATHY_ARC')
lines=[]
for item in s.iterShapeRecords():
    if item.record.PALIS_ID==21105:
        coords=LineString(item.shape.points).simplify(.9).coords
        lines.append([item.record.DEPTH,[local(*p) for p in coords]])
print(len(houses),len(lines))
(out/'gis.json').write_text(json.dumps(dict(houses=np.round(houses,3).tolist(),roads=list(paths('roads','paths')),lines=lines),separators=(',',':')))

# Green-band brightness for distant terrain, from Copernicus Sentinel-2 L2A.
from rasterio.transform import from_bounds
from rasterio.warp import reproject, Resampling

source = Path("TCI.tif")
url = ("https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/"
       "18/T/XM/2025/7/S2C_18TXM_20250730_1_L2A/TCI.tif")
green = np.zeros((1000, 1000), dtype=np.uint8)
with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR"):
    with rasterio.open(source if source.exists() else url) as src:
        reproject(rasterio.band(src, 2), green, dst_crs="EPSG:26986",
                  dst_transform=from_bounds(42200, 891900, 58200, 907900, 1000, 1000),
                  resampling=Resampling.bilinear)
np.array(Image.fromarray(green).resize((500, 500))).tofile(out / "sentinel.bin")
