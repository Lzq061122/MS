"""Measure the share of the actual game view occupied by the panorama using the R04 pixel threshold."""
import argparse
import json
from pathlib import Path
from PIL import Image
import numpy as np

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("directory", type=Path)
output = parser.parse_args().directory
result = {}
for path in sorted(output.glob("*-mask.png")):
    cabin, label = path.stem.rsplit("-", 2)[:2]
    pixels = np.asarray(Image.open(path).convert("RGB"))
    mask = (pixels[:, :, 0] > 175) & (pixels[:, :, 1] < 100) & (pixels[:, :, 2] > 175)
    result.setdefault(cabin, {})[label] = round(float(mask.mean()) * 100, 2)
(output / "aperture.json").write_text(json.dumps(result, indent=2), encoding="utf8")
print(json.dumps(result))
