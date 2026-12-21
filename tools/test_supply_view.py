from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome')
    for width in (1366, 375):
        page = browser.new_page(viewport={'width': width, 'height': 850})
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(Path('battle.html').resolve().as_uri())
        page.locator('#launch').click()
        page.locator('#enemyPlan').evaluate('el => el.close()')
        page.select_option('#layers', label='补给线')
        assert '预计' in page.locator('#balance').inner_text()
        assert page.evaluate('''() => {
          const u=living(player)[0], saved=u.grainInfo;
          const f=Grain.forecast(player).units.get(u.id);
          paint();
          return !!f && u.grainInfo===saved && document.querySelector('#balance').textContent.includes('缺');
        }''')
        page.locator('#government').click()
        assert page.locator('.grainPanel').is_visible()
        page.get_by_label('购粮数量').fill('50')
        before = page.evaluate('[...towns.values()].reduce((n,c)=>n+c.grain,0)')
        page.get_by_role('button', name='购买粮草').click()
        assert page.evaluate('[...towns.values()].reduce((n,c)=>n+c.grain,0)') == before + 50
        assert not errors, errors
        page.close()
    browser.close()
