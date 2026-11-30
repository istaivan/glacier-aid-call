from pathlib import Path
p = Path("live/js/game.js")
s = p.read_text(encoding="utf-8")
a = s.count("dest: 'HARBORVIEW'")
b = s.count("dest: 'ST JOSEPH'")
s = s.replace("dest: 'HARBORVIEW'", "dest: 'HARBORVIEW MEDICAL CENTER'")
s = s.replace("dest: 'ST JOSEPH'", "dest: 'PEACEHEALTH ST JOSEPH'")
p.write_text(s, encoding="utf-8")
print(f"replaced harbor={a} stjoe={b}")
