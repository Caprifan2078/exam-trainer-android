"""Run the actual Android web assets as a local standalone browser application."""
from pathlib import Path
import tempfile,zipfile
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
url=(ROOT/"app/src/main/assets/index.html").as_uri()
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True)
    for kind in ("nmck","budget","financial"):
        context=browser.new_context(viewport={"width":390,"height":844},accept_downloads=True)
        page=context.new_page();errors=[];network=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        def route(r):
            if r.request.url.startswith(("http:","https:")):
                network.append(r.request.url);r.abort()
            else:r.continue_()
        page.route("**/*",route);page.goto(url)
        page.locator("#kind").select_option(kind);page.locator("#start").click()
        assert page.locator("#work").is_visible()
        cell=page.locator("td.excel-editable").first
        assert cell.count()==1
        addr=cell.get_attribute("data-addr");cell.click()
        page.locator(".excel-input").fill("=2+3")
        page.locator(".excel-commit").click()
        assert page.locator(f'td[data-addr="{addr}"]').inner_text()=="5"
        # Escape must discard the uncommitted formula, not save or grade it.
        page.locator(".excel-input").fill("=99")
        page.locator(".excel-input").press("Escape")
        assert page.locator(".excel-input").input_value()=="=2+3"
        assert page.locator(f'td[data-addr="{addr}"]').inner_text()=="5"
        page.reload()
        assert page.locator("#work").is_visible()
        assert page.locator(f'td[data-addr="{addr}"]').inner_text()=="5"
        with page.expect_download() as d:page.get_by_role("button",name="Скачать XLSX").click()
        with zipfile.ZipFile(d.value.path()) as z:
            assert z.testzip() is None and "xl/workbook.xml" in z.namelist()
        page.locator("#check").click()
        assert page.locator("#results").is_visible()
        for width in (390,1280):
            page.set_viewport_size({"width":width,"height":844})
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
            page.screenshot(path=f"exam-{kind}-{width}.png",full_page=True)
        page.evaluate("() => {Storage.prototype.setItem=function(){throw new DOMException('QA quota','QuotaExceededError')}}")
        page.locator(f'td[data-addr="{addr}"]').click()
        page.locator(".excel-input").fill("=4+3");page.locator(".excel-commit").click()
        assert page.locator(".excel-progress-label").inner_text().endswith("сохранение недоступно, скачайте XLSX")
        assert page.locator(f'td[data-addr="{addr}"]').inner_text()=="7"
        assert not errors,errors
        assert not network,network
        context.close()
    browser.close()
print("PASS: three offline browser modules, formula entry, draft reload, XLSX, grading, responsive layouts, storage quota failure")
