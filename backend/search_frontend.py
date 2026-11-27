import os

frontend_src = r'C:/Users/schos/Downloads/APPLINEX/APPLINEX-3/APPLINEX-3/frontend/src'
matches = []

for root, dirs, files in os.walk(frontend_src):
    for f in files:
        if f.endswith(('.js', '.jsx', '.ts', '.tsx', '.json')):
            p = os.path.join(root, f)
            try:
                with open(p, 'r', encoding='utf-8') as fh:
                    content = fh.read()
                    if 'washing' in content.lower() or 'front_load_washer' in content.lower() or 'APX-WM' in content:
                        matches.append((p, f))
            except Exception as e:
                pass

print(f"Found {len(matches)} files with washing references:")
for p, f in matches:
    print(f"  {f} -> {p}")
