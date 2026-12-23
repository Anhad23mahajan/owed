"""Optional local Chromium acceptance suite. Start npm run dev first."""
import os
from pathlib import Path
from datetime import timedelta, timezone, datetime
from threading import Thread
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1]
screens = root / 'screenshots'
desk, one, two = 'http://127.0.0.1:8080/', 'http://localhost:8081/', 'http://[::1]:8083/'
today = datetime.now(timezone(timedelta(hours=5,minutes=30))).date()
def ago(days):
    return (today - timedelta(days=days)).isoformat()

def run(p):
    screens.mkdir(exist_ok=True)
    browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN') or None)
    context = browser.new_context(viewport={'width':1366,'height':920}, reduced_motion='reduce')
    page = context.new_page()
    page.set_default_timeout(30000)
    expect.set_options(timeout=30000)
    errors, requests = [], []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.on('request', lambda req: requests.append(req.url))
    page.on('requestfailed', lambda req: print('Failed request',req.url,req.failure))
    page.on('console', lambda msg: print('Page error',msg.text[:120]) if msg.type=='error' else None)
    q, click = page.locator, page.click
    def go(name):
        q('[data-go="'+name+'"]:visible').first.click()
    def capture(name,full=True):
        page.evaluate('document.fonts.ready')
        page.screenshot(path=str(screens / (name+'.png')), full_page=full,animations='disabled')
    def checkWidth():
        assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), page.url
    def read(which, allow=True):
        expect(q('#dialog-title')).to_contain_text('Demo Bank '+which)
        go('allow' if allow else 'decline')
    def scenario(which):
        go('scenario')
        page.select_option('#scenarioForm select',which)
        click('#scenarioForm .primary')
    def done(total):
        expect(q('.total')).to_have_text(total)
        expect(q('[data-go=check]')).to_be_enabled()
    try:
        page.goto(desk)
        expect(q('.total')).to_have_text('Check bank delays')
        checkWidth()
        capture('01-Desk')
        assert all(url.startswith(desk) for url in requests)
        go('check')
        expect(q('#dialog-title')).to_contain_text('One')
        assert all(url.startswith(desk) for url in requests)
        capture('02-Permission',full=False)
        read('One')
        expect(q('#dialog-title')).to_contain_text('Two')
        assert any(url.startswith(one) for url in requests)
        assert not any(url.startswith(two) for url in requests)
        read('Two')
        done('₹50,400')
        capture('03-Results')
        go('detail')
        expect(q('#dialog')).to_contain_text('₹400')
        go('draft')
        assert '₹400' in q('#draft').input_value()
        go('close')
        print('PASS separate origins, consent, ₹50,400, breakdown, complaint')
        click('#guide-button')
        click('[data-tour-start=demo]')
        for n in range(1,10):
            expect(q('#tour-step')).to_have_text('Step '+str(n)+' of 9')
            if n==2: capture('04-Tour',full=False)
            click('[data-tour=next]')
        done('₹50,400')
        print('PASS 9 tour steps and restoring previous results')
        requests.clear()
        go('check')
        read('One',False)
        read('Two')
        done('₹50,000')
        assert not any(url.startswith(one) for url in requests)
        go('check')
        read('One')
        read('Two',False)
        done('₹400')
        go('check')
        read('One',False)
        read('Two',False)
        done('No records')
        scenario('unknown')
        read('Two')
        done('Needs review')
        go('detail')
        go('responsibility')
        page.select_option('[name=fault]','bank')
        click('#faultForm .primary')
        go('close')
        done('₹50,000')
        go('scenario')
        page.select_option('#scenarioForm select','all')
        page.check('#scenarioForm [name=draft]')
        click('#scenarioForm .primary')
        read('One')
        read('Two')
        expect(q('.card .money')).to_have_count(4)
        expect(q('.grid')).to_contain_text('₹1,500')
        expect(q('#main')).to_contain_text('Your drafts are ready')
        capture('05-All-cases')
        go('detail')
        expect(q('#inside')).to_contain_text('Review draft')
        go('draft')
        assert '₹400' in q('#draft').input_value()
        go('close')
        print('PASS partial and full decline, missing evidence review, all four cases')
        go('scenario')
        page.fill('[name=payment_ref]','PAY-9999')
        click('#scenarioForm .primary')
        read('One')
        read('Two')
        expect(q('.grid')).to_contain_text('No match')
        requests.clear()
        go('personal')
        go('add')
        page.select_option('[name=type]','merchant')
        for key in ['eligible','domestic']:
            page.select_option('[name='+key+']','yes')
        page.fill('[name=date]',ago(9))
        page.select_option('[name=resolution]','pending')
        page.select_option('[name=payment]','none')
        click('#caseForm .primary')
        expect(q('.total')).to_have_text('₹400')
        go('detail')
        go('edit')
        page.select_option('[name=resolution]','unknown')
        click('#caseForm .primary')
        expect(q('.total')).to_have_text('Needs review')
        go('detail')
        go('remove')
        go('delete')
        expect(q('.total')).to_have_text('₹0')
        assert not any(url.startswith((one,two)) for url in requests)
        click('nav [href="#rules"]')
        go('escalate')
        page.fill('[name=received]',ago(10))
        click('#ombForm .primary')
        expect(q('#timing')).to_contain_text('File from')
        expect(q('#timing')).to_contain_text('Ordinary filing deadline')
        go('close')
        print('PASS unknown ID, local case create, edit, remove, isolation, dates')
        for number,url in enumerate([one,two],1):
            page.goto(url)
            click('#run')
            expect(q('#result')).to_contain_text('Verified both records')
            page.evaluate('window.scrollTo(0,0)')
            capture('0'+str(5+number)+'-Bank-'+str(number))
            for width in [320,390,768]:
                page.set_viewport_size({'width':width,'height':844})
                checkWidth()
                if width==390: capture('Mobile-bank-'+str(number))
            page.set_viewport_size({'width':1366,'height':920})
        print('PASS both bank agents, 320/390/768/1366 px layouts')
        page.goto(desk)
        page.set_viewport_size({'width':390,'height':844})
        go('check')
        read('One')
        read('Two')
        done('₹50,400')
        capture('Mobile-results')
        for width in [320,390,768,900,1120]:
            page.set_viewport_size({'width':width,'height':844})
            checkWidth()
        print('PASS mobile sample and desk widths')
        handler=partial(SimpleHTTPRequestHandler, directory=str(root / 'plain'))
        with ThreadingHTTPServer(('127.0.0.1',0),handler) as server:
            thread=Thread(target=server.serve_forever,daemon=True)
            thread.start()
            try:
                base='http://127.0.0.1:'+str(server.server_port)+'/'
                page.goto(base+'owed/')
                click('#sample')
                expect(q('#total')).to_have_text('₹50,400')
                click('#clear')
                expect(q('#total')).to_have_text('—')
                for site,reference in [('bank-one','PAY-1001'), ('bank-two','LOAN-3001')]:
                    page.goto(base+site+'/')
                    expect(q('main')).to_contain_text(reference)
            finally:
                server.shutdown()
                thread.join()
        print('PASS non-agent calculator and both plain statements')
        assert not errors, errors
    except Exception:
        print('Page errors',errors)
        print(q('body').inner_text()[:1450])
        raise
    finally:
        browser.close()
with sync_playwright() as p:
    run(p)
