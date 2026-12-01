"""Build the single-file page: src.html + mod/m1..m8 (injected at /*@@INCLUDE@@*/) + base64 fonts -> index.html.
Run from anywhere:  python3 build.py      (no dependencies, Python 3)"""
import os
ROOT = os.path.dirname(os.path.abspath(__file__))
rd = lambda *p: open(os.path.join(ROOT, *p), encoding='utf-8').read()
MODULES = ['m1_util', 'm2_city', 'm3_nav', 'm4_people', 'm5_crowd', 'm6_render', 'm7_struct', 'm8_cut']   # ORDER MATTERS (later modules use earlier ones)
s = rd('src.html')
s = s.replace('/*@@INCLUDE@@*/', ''.join(rd('mod', n + '.js') + '\n' for n in MODULES))
for k in ['archivo', 'anton', 'poppins', 'serif', 'mono']:
    s = s.replace('__F_%s__' % k.upper(), rd('fonts', k + '.b64').strip())
open(os.path.join(ROOT, 'index.html'), 'w', encoding='utf-8').write(s)
print('index.html written,', len(s), 'chars')
