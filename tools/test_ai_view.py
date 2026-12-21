"""Desktop/mobile smoke checks. Requires Playwright and Chrome."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import gzip
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def battle(browser, base, width, full):
    context = browser.new_context(viewport={"width": width, "height": 850}, has_touch=width < 600)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(8000)
    page.goto(base + "/battle.html" + ("?full" if full else ""))
    page.select_option("#difficulty", index=2)
    assert "1.2" in page.locator("#brief").inner_text()
    page.select_option("#aggression", index=0)
    page.locator("#launch").click()
    assert page.locator("#enemyPlan").is_visible()
    assert "轮初计划" in page.locator("#enemyPlan h2").inner_text()
    page.locator("#enemyPlan").evaluate("el => el.close()")
    assert page.evaluate("AIPlan.state.aggression===0 && AIPlan.state.difficulty===2 && caps[1]===115")

    assert page.locator("#map").is_visible()
    page.select_option("#layers", label="补给线")
    assert page.locator("#warning").count() == 1
    assert page.evaluate("typeof Grain !== 'undefined'")
    page.click("#menu")
    page.locator("#saveGame").click()
    assert "已保存" in page.locator("#saveStatus").inner_text()
    saved = page.evaluate("JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('strategy.ai03.'))))")
    assert saved["towns"] and saved["army"] and "ai" in saved
    with page.expect_download() as download:
        page.click("#traceGame")
    trace = json.loads(gzip.decompress(Path(download.value.path()).read_bytes()))
    with page.expect_download() as plain:
        page.click("#traceJson")
    assert json.loads(Path(plain.value.path()).read_text(encoding="utf-8")) == trace
    assert trace["metadata"] and trace["snapshots"] and isinstance(trace["events"], list)
    assert trace["metadata"]["player"] == saved["player"]
    # Exercise the long-game storage path without generating a huge artificial log.
    page.evaluate('''() => {
      const write=Storage.prototype.setItem;
      Storage.prototype.setItem=function(key,value){
        if(value.length>500)throw new DOMException('quota','QuotaExceededError');
        return write.call(this,key,value)
      };
      document.querySelector('#saveStatus').textContent=''
    }''')
    page.click('#saveGame')
    page.wait_for_function("document.querySelector('#saveStatus').textContent.includes('已保存')")
    assert page.evaluate("Object.keys(localStorage).some(k=>k.startsWith('strategy.ai03.') && localStorage.getItem(k)==='indexed')")
    page.reload()
    page.locator("#resumeGame").click()
    page.wait_for_function("!document.querySelector('#setup').open")
    assert page.locator("#map").is_visible()
    restored = page.evaluate("JSON.parse(JSON.stringify({towns:[...towns],army,ai:AIPlan.state}))")
    assert all(restored[k] == saved[k] for k in restored)
    assert not page.locator("#enemyPlan").is_visible()
    page.click("#menu")
    page.click("#reviewEnemyPlan")
    assert "轮初计划" in page.locator("#enemyPlan h2").inner_text()
    page.locator("#enemyPlan").evaluate("el => el.close()")
    page.click("#government")
    assert page.locator(".grainPanel").is_visible()
    assert page.get_by_role("button", name="购买粮草").is_visible()
    assert page.get_by_label("购粮数量").is_visible()
    page.get_by_label("购粮数量").fill("50")
    before = page.evaluate("[...towns.values()].reduce((n,c)=>n+c.grain,0)")
    page.get_by_role("button",name="购买粮草").click()
    assert page.evaluate("[...towns.values()].reduce((n,c)=>n+c.grain,0)") == before + 50
    page.locator('#court').evaluate('(el) => el.close()')
    page.evaluate("""() => {
      BattleLog.trace({type:'action',round:11,side:0,unit:0,description:'筛选甲'});
      BattleLog.trace({type:'action',round:12,side:1,unit:1,description:'筛选乙'});
      paintBattleLog();
    }""")
    page.click('#menu')
    officer = page.evaluate('''() => {
      const u=army.find(u=>u.s===player&&u.hp&&generals[u.id]);
      const name=generals[u.id];u.hp=0;releaseCommander(u);paintBattleLog();
      return name;
    }''')
    assert officer + ' · 归队于' in page.inner_text('#log')
    page.select_option('#logRound', '11')
    page.select_option('#logSide', '0')
    page.select_option('#logUnit', '0')
    assert '筛选甲' in page.locator('#log').inner_text()
    assert '筛选乙' not in page.locator('#log').inner_text()
    page.locator('#hideSheet').click()
    page.evaluate("finish(0, '测试结束')")
    with page.expect_download() as download:
        page.click('#downloadBattleLog')
    final = json.loads(gzip.decompress(Path(download.value.path()).read_bytes()))
    assert final['metadata'] and final['snapshots']
    assert any(e.get('type') == 'result' and e.get('reason') == '测试结束' for e in final['events'])
    assert not errors, errors
    context.close()


def observe(browser, base):
    page = browser.new_page(viewport={"width": 375, "height": 812}, reduced_motion="reduce")
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(base + "/battle.html")
    page.select_option("#faction", index=1)
    page.select_option("#difficulty", index=0)
    page.click("#launch")
    page.wait_for_selector("#enemyPlan[open]", timeout=60000)
    assert "已下达" in page.inner_text("#enemyPlan h2")
    assert page.evaluate("lastEnemyPlan.plan.revision === AIPlan.state.sides[0].revision")
    page.locator("#enemyPlan button").click()
    page.click("#menu")
    page.uncheck("#showEnemyPlan")
    page.click("#hideSheet")
    page.evaluate("showEnemyPlan(true)")
    assert not page.locator("#enemyPlan").is_visible()
    page.goto(base + "/battle.html?release")
    page.click("#launch")
    assert not page.locator("#enemyPlan").is_visible()
    page.click("#menu")
    assert not page.locator("#observerControls").is_visible()
    assert not errors, errors
    page.close()


def design(browser, base, width):
    page = browser.new_page(viewport={"width": width, "height": 850})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(base + "/design.html")
    for key, title in zip(
        ["combat", "domestic", "march", "talent", "ai", "scenario", "map"],
        ["战斗系统", "内政系统", "行军系统", "人才系统", "AI 系统", "剧本系统", "地图系统"],
    ):
        page.goto(base + "/design.html#" + key)
        assert page.locator("h1").inner_text() == title
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        missing = page.evaluate("""() => [
          ...[...document.querySelectorAll('[data-go]')].filter(e=>!document.getElementById(e.dataset.go)).map(e=>e.dataset.go),
          ...[...document.querySelectorAll('nav .sub a')].filter(a=>!document.getElementById(a.hash.split('/')[1])).map(a=>a.hash)
        ]""")
        assert not missing, (key, missing)
    page.goto(base + "/design.html#domestic/ledger")
    page.select_option("#blockade", index=1)
    assert "130000" in page.locator("#grainResult").inner_text().replace(",","")
    page.fill("#search", "战场认知")
    page.locator('#results a[href="#ai/awareness"]').click()
    page.wait_for_url("**#ai/awareness")
    page.goto(base + "/design.html#ai/strategy")
    assert page.locator("h1").inner_text() == "AI 系统"
    assert "战略规划" in page.locator("#strategy h3").inner_text()
    page.locator('#strategy a[href="#scenario/playable"]').click()
    page.wait_for_function("location.hash === '#scenario/playable'")
    assert page.locator("h1").inner_text() == "剧本系统"
    page.fill("#search", "归一化幂函数")
    result = page.locator('#results a[href^="#"]').first
    target = result.get_attribute("href")
    result.click()
    assert page.url.endswith(target)
    assert page.locator("h1").inner_text()
    page.goto(base + "/design.html#ai/evaluation")
    page.wait_for_selector("#evaluation table")
    assert "v0.3 对 v0.2" in page.inner_text("#evaluation")
    assert "v0.4 对 v0.3" in page.inner_text("#evaluation")
    page.locator("#evaluation details summary").filter(has_text="行动指标").first.click()
    assert "原路返回" in page.inner_text("#evaluation")
    assert "开发地图" in page.inner_text("#evaluation")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.goto(base + "/design.html#ai/position")
    assert "阵位规划" in page.locator("#position h3").inner_text()
    page.goto(base + "/design.html#ai/searchPlan")
    assert "搜索与模拟" in page.locator("#searchPlan h3").inner_text()
    page.fill("#search", "交叉熵")
    page.locator('#results a[href="#ai/learning"]').click()
    page.wait_for_selector("#learning details[open]")
    page.goto(base + "/design.html#ai/scoring")
    page.wait_for_selector("#scoring details[open]")
    assert "绕行领先 0.160" in page.inner_text("#scoring output")
    page.check("#urgentAI")
    assert "路口领先 0.450" in page.inner_text("#scoring output")
    page.locator("#progressAI").press("Home")
    assert "绕行领先" in page.inner_text("#scoring output")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=str(ROOT)))
    Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{server.server_port}"
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(channel="chrome")
            for width in (1366, 375):
                for full in (False, True):
                    battle(browser, base, width, full)
                design(browser, base, width)
                print(f"Passed {width}px", flush=True)
            observe(browser, base)
            browser.close()
    finally:
        server.shutdown()
        server.server_close()
