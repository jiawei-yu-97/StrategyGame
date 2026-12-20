from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome")
    for width in (1366, 375):
        page = browser.new_page(viewport=dict(width=width, height=850))
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.set_default_timeout(4500)
        page.goto(Path("design.html").resolve().as_uri())
        print(width, errors)
        assert not errors
        assert page.locator("#opening tr").count() == 17
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert page.evaluate("""[...document.querySelectorAll('.combat a[href^="#combat/"],nav .sub a')].every(a=>document.getElementById(a.hash.split('/')[1]))""")
        page.click('#flow a[href="#combat/order"]')
        page.wait_for_url("**#combat/order")
        if width < 900:
            page.click("#menu")
        page.click('nav a[href="#combat/lab"]')
        page.wait_for_url("**#combat/lab")
        page.select_option("#redOrg", "0")
        assert "无法发动" in page.inner_text("#outcome")
        page.select_option("#redOrg", "100")
        page.select_option("#alpha", "1")
        assert page.locator("#outcome tr").count() == 3
        page.select_option("#blueHp", "100")
        assert page.locator("#outcome tr").last.locator("td").nth(3).inner_text() == "0"
        page.select_option("#distance", "2")
        assert "超出" in page.inner_text("#outcome")
        page.locator("#examples summary").first.click()
        assert "800" in page.inner_text("#examples details[open]")
        page.fill("#search","归一化幂函数")
        page.click('#results a[href="#combat/troops"]')
        page.wait_for_url("**#combat/troops")
        page.click('#order a[href="#march/food"]')
        page.wait_for_url("**#march/food")
        assert page.locator("#food").count() and not errors
        page.close()
    browser.close()
