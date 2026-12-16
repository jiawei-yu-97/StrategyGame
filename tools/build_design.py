from pathlib import Path
import json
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
payload = json.dumps(list(data.values()),ensure_ascii=False).replace('<',r'\u003c')
(root/'design.html').write_text(template.replace('@@DATA@@',payload),encoding='utf-8')
print(len(data), 'documents')

