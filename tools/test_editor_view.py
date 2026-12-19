"""Run at repo root with Playwright and Chrome. Exercises the displayed grid, not hit()."""
from pathlib import Path
from playwright.sync_api import sync_playwright


def check(browser, width, height, ratio):
    page = browser.new_page(viewport=dict(width=width, height=height), device_scale_factor=ratio,
                            has_touch=width < 600)
    page.on('pageerror', lambda error: print(error))
    page.goto(Path('editor.html').resolve().as_uri())
    page.wait_for_function('grid && grid.cells.length')
    page.click('[data-tab=create]')
    page.fill('#km', '5')
    page.click('#generate')
    page.select_option('#view', '地表覆盖')
    assert page.evaluate('grid.n===128 && grid.m===133')
    # Simulate loss of the Canvas transform after a full-width frame, then fit.
    page.evaluate('''() => {
      ctx.resetTransform();
      ctx.fillStyle='magenta';ctx.fillRect(0,0,canvas.width,canvas.height);
      fit(region);
    }''')
    residue = page.evaluate('ctx.getImageData(canvas.width-2,canvas.height-2,1,1).data[3]')
    print(width, ratio, 'corner alpha', residue, flush=True)
    for step in range(3):
        if step == 1:
            page.click('#plus')
        if step == 2:
            page.set_viewport_size(dict(width=width-50, height=height-80))
            page.wait_for_timeout(200)
            page.click('#fit')
        # Project grid centers using the actual raster transform and CSS bounds.
        for col, row in [(64, 66), (65, 66), (38, 48), (87, 78)]:
            x, y = page.evaluate('''([i,j])=>{
              const rect=canvas.getBoundingClientRect(), mat=ctx.getTransform();
              const pos=mat.transformPoint(new DOMPoint(X((i+.5)*grid.dx),Y((j+.5+(i&1)/2)*grid.dy)));
              return [rect.left+pos.x*rect.width/canvas.width,rect.top+pos.y*rect.height/canvas.height];
            }''', [col, row])
            if width < 600:
                page.touchscreen.tap(x,y)
            else:
                page.mouse.click(x,y)
            got = page.evaluate('[selection%grid.n,Math.floor(selection/grid.n)]')
            assert got == [col,row], (step, col, row, got)
        assert residue == 0
    page.click('#help')
    page.get_by_text('候选谷道', exact=True).click()
    assert '30%' in page.inner_text('dialog')
    page.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome')
    for args in [(3269,1210,1.05),(3433,1270,1),(1537,865,1.25),(390,844,3)]:
        check(browser,*args)
