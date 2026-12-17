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
skills = [line.split('|')[1:-1] for line in '\n'.join(data['03']['body']).splitlines()
          if re.match(r'^\|[^|]+\|(首轮|扩展)\|', line)]
names = {row[0] for row in roster + skills}
for name in names:
    if not (root/'assets/portraits'/f'{name}.jpg').exists():
        raise ValueError(name)
domestic = (root/'domestic_system_v1.md').read_text(encoding='utf-8-sig')
sections = re.split(r'^## ', domestic, flags=re.M)[2:12]
payload = json.dumps(dict(scenario=data["07"]["body"], roster=roster, skills=skills, sections=sections),
                     ensure_ascii=False).replace('<',r'\u003c')
html = template.replace('@@RULES@@',rules).replace('@@DATA@@',payload)
(root/'design.html').write_text(html,encoding='utf-8')
print(len(names), 'generals,', len(sections), 'domestic sections')

