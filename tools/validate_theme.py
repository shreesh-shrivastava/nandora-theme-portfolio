#!/usr/bin/env python3
"""Structural validator for a Shopify OS 2.0 theme (stand-in for Theme Check)."""
import json, os, re, sys

ROOT = sys.argv[1]
errors, warnings = [], []

def err(f, m): errors.append(f"{os.path.relpath(f, ROOT)}: {m}")
def warn(f, m): warnings.append(f"{os.path.relpath(f, ROOT)}: {m}")

def read(p):
    with open(p, encoding='utf-8') as fh:
        return fh.read()

def files(sub, ext):
    d = os.path.join(ROOT, sub)
    return sorted(os.path.join(d, f) for f in os.listdir(d) if f.endswith(ext)) if os.path.isdir(d) else []

REQUIRED = ['layout/theme.liquid', 'config/settings_schema.json', 'config/settings_data.json',
            'locales/en.default.json', 'templates/index.json', 'templates/product.json',
            'templates/collection.json', 'templates/cart.json', 'templates/page.json',
            'templates/search.json', 'templates/404.json']
for r in REQUIRED:
    if not os.path.exists(os.path.join(ROOT, r)):
        err(os.path.join(ROOT, r), 'required file missing')

# ---- JSON parse
def load_json(p):
    try:
        return json.loads(read(p))
    except Exception as e:
        err(p, f'invalid JSON: {e}')
        return None

settings_schema = load_json(os.path.join(ROOT, 'config/settings_schema.json')) or []
settings_data = load_json(os.path.join(ROOT, 'config/settings_data.json')) or {}
locale = load_json(os.path.join(ROOT, 'locales/en.default.json')) or {}

VALID_TYPES = {'text','textarea','richtext','inline_richtext','html','url','checkbox','number','range','select',
    'radio','color','color_background','color_scheme','color_scheme_group','font_picker','image_picker','video',
    'video_url','collection','collection_list','product','product_list','page','blog','article','link_list',
    'liquid','header','paragraph','text_alignment','metaobject','metaobject_list'}
NON_INPUT = {'header','paragraph'}

def check_settings(path, settings, ctx):
    ids = set()
    for s in settings:
        t = s.get('type')
        if t not in VALID_TYPES:
            err(path, f'{ctx}: unknown setting type {t!r}')
        if t in NON_INPUT:
            if 'content' not in s: err(path, f'{ctx}: {t} needs content')
            continue
        sid = s.get('id')
        if not sid: err(path, f'{ctx}: setting missing id'); continue
        if sid in ids: err(path, f'{ctx}: duplicate setting id {sid}')
        ids.add(sid)
        if 'label' not in s: err(path, f'{ctx}.{sid}: missing label')
        if t == 'range':
            for k in ('min','max','step','default'):
                if k not in s: err(path, f'{ctx}.{sid}: range missing {k}')
            if all(k in s for k in ('min','max','step','default')):
                if not (s['min'] <= s['default'] <= s['max']): err(path, f'{ctx}.{sid}: default out of range')
                if (s['max']-s['min'])/s['step'] > 101: err(path, f'{ctx}.{sid}: range has >101 steps')
                if (s['default']-s['min']) % s['step'] != 0: err(path, f'{ctx}.{sid}: default not on a step')
        if t in ('select','radio'):
            vals = [o.get('value') for o in s.get('options', [])]
            if not vals: err(path, f'{ctx}.{sid}: no options')
            if 'default' in s and s['default'] not in vals: err(path, f'{ctx}.{sid}: default not in options')
        if t == 'richtext' and 'default' in s and not re.match(r'^\s*<(p|ul|ol|h[1-6])', s['default']):
            err(path, f'{ctx}.{sid}: richtext default must start with <p>/<ul>/<h*>')
        if t == 'url' and 'default' in s and s['default'] not in ('/collections','/collections/all'):
            err(path, f'{ctx}.{sid}: url default only allows /collections or /collections/all')
        if t == 'link_list' and 'default' in s and s['default'] not in ('main-menu','footer'):
            err(path, f'{ctx}.{sid}: link_list default must be main-menu or footer')
    return ids

global_setting_ids = set()
for group in settings_schema:
    if group.get('name') == 'theme_info': continue
    global_setting_ids |= check_settings('config/settings_schema.json', group.get('settings', []), group.get('name'))
for k in settings_data.get('presets', {}).get('Default', {}):
    if k not in global_setting_ids:
        err(os.path.join(ROOT, 'config/settings_data.json'), f'preset key {k} not in settings_schema')

# ---- Liquid tag balance
BLOCK_TAGS = {'if':'endif','unless':'endunless','for':'endfor','case':'endcase','form':'endform',
              'paginate':'endpaginate','capture':'endcapture','comment':'endcomment','style':'endstyle',
              'schema':'endschema','javascript':'endjavascript','stylesheet':'endstylesheet','tablerow':'endtablerow',
              'raw':'endraw'}
END_TAGS = {v: k for k, v in BLOCK_TAGS.items()}
MID_TAGS = {'else':{'if','unless','for','case'},'elsif':{'if','unless'},'when':{'case'}}
TAG_RE = re.compile(r'\{%-?\s*(.*?)\s*-?%\}', re.S)

def tag_stream(src):
    for m in TAG_RE.finditer(src):
        body = m.group(1)
        line = src.count('\n', 0, m.start()) + 1
        name = body.split(None, 1)[0] if body.split() else ''
        if name == 'liquid':
            inner = body[len('liquid'):]
            for i, l in enumerate(inner.split('\n')):
                l = l.strip()
                if l:
                    yield l.split(None, 1)[0], l, line + i
        else:
            yield name, body, line

def check_balance(path, src):
    stack = []
    in_comment = False
    for name, body, line in tag_stream(src):
        if in_comment:
            if name in ('endcomment','endraw'): in_comment = False; stack.pop()
            continue
        if name in BLOCK_TAGS:
            stack.append((name, line))
            if name in ('comment','raw'): in_comment = True
        elif name in END_TAGS:
            if not stack or stack[-1][0] != END_TAGS[name]:
                err(path, f'line {line}: unexpected {name} (open: {stack[-1] if stack else None})')
                return
            stack.pop()
        elif name in MID_TAGS:
            if not stack or stack[-1][0] not in MID_TAGS[name]:
                err(path, f'line {line}: {name} outside matching block')
    for name, line in stack:
        err(path, f'line {line}: unclosed {name}')

# Detect filters used inside named filter arguments, which Liquid does not support
def check_filter_args(path, src):
    for m in re.finditer(r'\{\{-?(.*?)-?\}\}', src, re.S):
        expr = m.group(1)
        parts = re.split(r'\|(?=(?:[^\'"]|\'[^\']*\'|"[^"]*")*$)', expr)
        for p in parts[1:]:
            if ':' in p and re.search(r":\s*[^,]*\s\|\s", p):
                line = src.count('\n', 0, m.start()) + 1
                err(path, f'line {line}: possible filter inside filter argument')

liquid_files = []
for sub in ('layout','sections','snippets','templates'):
    liquid_files += files(sub, '.liquid')

# ---- Collect references
snippets = {os.path.basename(p)[:-7] for p in files('snippets', '.liquid')}
assets = set(os.listdir(os.path.join(ROOT, 'assets')))
section_schemas = {}

def flatten(d, prefix=''):
    out = set()
    for k, v in d.items():
        key = f'{prefix}.{k}' if prefix else k
        if isinstance(v, dict):
            if set(v) <= {'zero','one','two','few','many','other'}: out.add(key)
            else: out |= flatten(v, key)
        else: out.add(key)
    return out
locale_keys = flatten(locale)
used_keys = set()

for p in liquid_files:
    src = read(p)
    check_balance(p, src)
    check_filter_args(p, src)
    for k in re.findall(r"'([a-z0-9_.]+)'\s*\|\s*t\b", src):
        used_keys.add(k)
        if k not in locale_keys: err(p, f'missing translation key {k}')
    for s in re.findall(r"\{%-?\s*render\s+'([^']+)'", src) + re.findall(r"^\s*render\s+'([^']+)'", src, re.M):
        if s not in snippets: err(p, f'render of missing snippet {s}')
    for a in re.findall(r"'([^']+)'\s*\|\s*asset_url", src):
        if a not in assets: err(p, f'missing asset {a}')
    for sid in set(re.findall(r'\bsettings\.([a-z0-9_]+)', src)):
        # skip section.settings / block.settings
        pass
    for m in re.finditer(r'(?<![\w.])settings\.([a-z0-9_]+)', src):
        if m.group(1) not in global_setting_ids:
            err(p, f'unknown theme setting settings.{m.group(1)}')
    if '/sections/' in p:
        schemas = re.findall(r'\{%-?\s*schema\s*-?%\}(.*?)\{%-?\s*endschema\s*-?%\}', src, re.S)
        if len(schemas) != 1: err(p, f'expected 1 schema, found {len(schemas)}'); continue
        try:
            sch = json.loads(schemas[0])
        except Exception as e:
            err(p, f'schema JSON invalid: {e}'); continue
        name = os.path.basename(p)[:-7]
        section_schemas[name] = sch
        if len(sch.get('name','')) > 25: err(p, 'schema name over 25 chars')
        sec_ids = check_settings(p, sch.get('settings', []), 'section')
        for m in re.finditer(r'section\.settings\.([a-z0-9_]+)', src):
            if m.group(1) not in sec_ids: err(p, f'unknown section setting {m.group(1)}')
        blocks = {}
        for b in sch.get('blocks', []):
            bt = b.get('type')
            if bt in blocks: err(p, f'duplicate block type {bt}')
            if bt != '@app' and 'name' not in b: err(p, f'block {bt} missing name')
            blocks[bt] = check_settings(p, b.get('settings', []), f'block {bt}')
        sch['_blocks'] = blocks
        sch['_ids'] = sec_ids
        all_block_ids = set().union(*blocks.values()) if blocks else set()
        for m in re.finditer(r'block\.settings\.([a-z0-9_]+)', src):
            if m.group(1) not in all_block_ids: err(p, f'unknown block setting {m.group(1)}')
        for pr in sch.get('presets', []):
            for b in pr.get('blocks', []):
                if b['type'] not in blocks: err(p, f'preset uses unknown block {b["type"]}')

# ---- Templates & section groups
def check_section_instances(path, data):
    secs = data.get('sections', {})
    for key in data.get('order', []):
        if key not in secs: err(path, f'order references missing section {key}')
    for key, inst in secs.items():
        t = inst.get('type')
        if t not in section_schemas: err(path, f'{key}: section type {t} not found'); continue
        sch = section_schemas[t]
        for sk in inst.get('settings', {}):
            if sk not in sch['_ids']: err(path, f'{key}: unknown setting {sk}')
        for bk, b in inst.get('blocks', {}).items():
            if b['type'] not in sch['_blocks']: err(path, f'{key}.{bk}: unknown block type {b["type"]}'); continue
            for sk in b.get('settings', {}):
                if sk not in sch['_blocks'][b['type']]: err(path, f'{key}.{bk}: unknown block setting {sk}')
        for bk in inst.get('block_order', []):
            if bk not in inst.get('blocks', {}): err(path, f'{key}: block_order references missing {bk}')
        if inst.get('blocks') and 'block_order' not in inst: err(path, f'{key}: blocks without block_order')

for p in files('templates', '.json'):
    d = load_json(p)
    if d: check_section_instances(p, d)
    if d and 'layout' in d and not os.path.exists(os.path.join(ROOT, 'layout', d['layout'] + '.liquid')):
        err(p, f'layout {d["layout"]} not found')
for p in files('sections', '.json'):
    d = load_json(p)
    if d: check_section_instances(p, d)

unused = locale_keys - used_keys
# keys referenced from JS via theme.strings or in JSON are fine; just report
for k in sorted(unused):
    warn('locales/en.default.json', f'unused translation key {k}')

for p in files('assets', '.json'): load_json(p)

print(f'Checked {len(liquid_files)} Liquid files, {len(section_schemas)} sections, {len(snippets)} snippets')
for w in warnings: print('WARN ', w)
for e in errors: print('ERROR', e)
print(f'\n{len(errors)} errors, {len(warnings)} warnings')
sys.exit(1 if errors else 0)
