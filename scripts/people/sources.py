"""Copy the small subset of CC0 mesh helpers used by the offline sculptor."""
from pathlib import Path
import hashlib
import zipfile
import sys

pack = Path(sys.argv[1] if len(sys.argv)>1 else 'output/playwright/v4/research/system.zip')
dest = Path('art/mh')
names = ['eyes/high-poly', 'eyes/materials/brown_eye.png',
         'hair/short01/', 'hair/short03/', 'hair/ponytail01/', 'hair/braid01/',
         'eyebrows/eyebrow001/', 'eyelashes/eyelashes01/',
         'skins/young_asian_male/', 'skins/young_asian_female/',
         'skins/middleage_asian_male/', 'skins/middleage_asian_female/']
with zipfile.ZipFile(pack) as file:
    for item in file.infolist():
        name=item.filename
        if any(name.startswith(p) for p in names) and name.endswith(('.obj','.mhclo','.png','.mhmat')):
            local=dest/Path(name).name
            local.write_bytes(file.read(name))
print('System archives, SHA-256', hashlib.file_digest(pack.open('rb'),'sha256').hexdigest())
