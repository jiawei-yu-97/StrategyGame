# RETIRED (D60): 本脚本已停用，不再生成 design.html。design.html 直接编辑，数据从 game-data.js 等来源文件读取。运行本脚本会覆盖 design.html。
from pathlib import Path
import json, re, ast
root = Path(__file__).absolute().parents[1]
data = {}
for file in sorted((root / 'docs').glob('*.md')):
    key = file.stem.split('-')[0]
    title, status, links, summary, *body = file.read_text(encoding='utf-8-sig').strip().split('\n\n')
    if key in data or body[-2] != '## 待决问题':
        raise ValueError(file)
    data[key] = dict(id=key, title=title[2:], status=status.split('：')[1],
                     links=links.split('：')[1].split(), summary=summary, body=body)
for item in data.values():
    for link in item['links']:
        if link not in data:
            raise ValueError(link)
template = (root/'tools/dashboard_template.html').read_text(encoding='utf-8-sig')
battle = (root/'battle.js').read_text(encoding='utf-8-sig')
rules = battle.split('const rules=',1)[1].split(';',1)[0]
roster = ast.literal_eval(battle.split('const roster=',1)[1].split(';',1)[0])
source = (root/'officers.js').read_text(encoding='utf-8')
officers = json.loads(source.split('const officers=',1)[1].split(';',1)[0])
skillBook = json.loads(source.split('const skillBook=',1)[1].strip().rstrip(';'))
extras = {line.split('增补：')[0]:line.split('增补：')[1].split('、')
          for line in data['03']['body'] if '增补：' in line}
names = {row[0] for row in roster}.union(*extras.values())
assert len(names)==31 and names <= officers.keys()
portraits = [name for name in officers if (root/'assets/portraits'/f'{name}.jpg').exists()]
for name, *row in roster:
    assert row[4:8] == [officers[name][key] for key in ('command','strength','intelligence','politics')], name
for name in officers:
    if not (root/'assets/portraits'/f'{name}.jpg').exists():
        raise ValueError(name)
payload = json.dumps(dict(officers=officers, skillBook=skillBook, extras=extras, portraits=portraits, roster=roster),
                     ensure_ascii=False).replace('<',r'\u003c')
# Embed the field engine up to the movement planner for offline comparisons.
map_path = re.search(r'<script id="scenario-map" src="([^"]+)"', (root/'battle.html').read_text(encoding='utf8'))[1]
field = (root/map_path.split('?')[0]).read_text(encoding='utf8').replace('<',r'\u003c') + battle[:battle.index('function moves(u)')]
# Extract configuration only, keeping the offline sheet independent of the game runtime.
def declaration(file, name):
    source = (root/file).read_text(encoding='utf8')
    return re.search(r'const '+name+r'\s*=.*?;',source,re.S)[0]
ai_config = '\n'.join([declaration('ai-plan.js','CONFIG'), declaration('ai-tactics.js','budgets'),
                        declaration('ai-tactics.js','weights'), declaration('battle.js','difficulties'), 'return {CONFIG,budgets,weights,levels:difficulties}'])
history = json.loads((root/'docs/ai/benchmark-history.json').read_text(encoding='utf8'))
lessons = (root/'docs/ai/guide.md').read_text(encoding='utf8')
sections = re.split(r'^## (\w+) · (.+)$', lessons, flags=re.M)
guide = {k:[title, text.strip().split('\n\n')] for k,title,text in zip(sections[1::3],sections[2::3],sections[3::3])}
template = template.replace('@@AI_GUIDE@@',json.dumps(guide,ensure_ascii=False).replace('<',r'\u003c'))
template = template.replace('@@AI_HISTORY@@',json.dumps(history,ensure_ascii=False).replace('<',r'\u003c'))
html = template.replace('@@AI_CONFIG@@',ai_config).replace('@@RULES@@',rules).replace('@@DATA@@',payload).replace('@@FIELD@@',field)
(root/'design.html').write_text(html,encoding='utf-8')
print(len(officers), 'generals')

