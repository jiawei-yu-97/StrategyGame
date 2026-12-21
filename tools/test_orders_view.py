from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome')
    for kind in ('city', 'gate', 'field'):
        page = browser.new_page(reduced_motion='reduce')
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(Path('battle.html').resolve().as_uri() + '?full')
        page.locator('#launch').click()
        page.locator('#enemyPlan').evaluate('el => el.close()')
        info = page.evaluate('''kind => {
          const u=army.find(a=>a.s===player && a.hp && isGate(a.home)===(kind==='gate'));
          if(kind==='field') {
            u.p=exits.get(u.home).find(p=>!at(p)); u.home=null;
          }
          u.used=false;u.moved=false;refresh();
          const preview=sortiePreview(u);
          const target=land.findIndex((_,p)=>pass(p)&&p!==u.p&&
            (exits.get(u.p)??[u.p]).some(i=>marchDistances(preview,p)[i]!=null) &&
            Math.min(...(exits.get(u.p)??[u.p]).map(i=>marchDistances(preview,p)[i]??Infinity))>12 &&
            (()=>{u.delegation={target:p};const a=delegatedMove(u);delete u.delegation;return !!a})());
          if(target<0)throw Error('No reachable long-distance target for '+kind);
          selected=preview;offerDelegation(target);
          return {id:u.id,start:u.p,target};
        }''', kind)
        page.locator('#yes').click()
        page.wait_for_function('!busy')
        state = page.evaluate('''id=>{const u=army[id];return {p:u.p,home:u.home,used:u.used,moved:u.moved,target:u.delegation?.target}}''', info['id'])
        assert state['p'] != info['start'], (kind, info, state)
        assert state['used'] and state['moved'] and state['target'] == info['target'], (kind, state)
        # Intercept turn advancement to observe the same turn after end-turn processing.
        page.evaluate('advance=()=>{}')
        page.evaluate('endPlayerTurn()')
        after = page.evaluate('''id=>{const u=army[id];return {p:u.p,target:u.delegation?.target}}''', info['id'])
        assert after == {'p': state['p'], 'target': info['target']}, (kind, after)
        assert not errors, errors
        print(kind, 'passed')
        page.close()
    browser.close()
