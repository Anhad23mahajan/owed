"""Local interaction checks and screenshots for the redesigned desk. Start npm run dev first."""
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

DESK = 'http://127.0.0.1:8080/'
OUT = Path(__file__).resolve().parents[1]/'screenshots'/'studio'
WIDTHS = [320, 360, 375, 380, 390, 430, 560, 561, 768, 940, 941, 980, 1024, 1120, 1180, 1280, 1366, 1440]


def run(browser):
    OUT.mkdir(parents=True, exist_ok=True)
    context = browser.new_context(viewport={'width':1366,'height':920}, reduced_motion='reduce')
    context.grant_permissions(['clipboard-read','clipboard-write'],origin=DESK.rstrip('/'))
    errors = []
    page = context.new_page()
    page.set_default_timeout(30000)
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.route('**/*', lambda route:route.continue_() if urlparse(route.request.url).hostname in
               ('127.0.0.1','localhost','::1') else route.abort())
    q = page.locator

    def go(action):
        q('[data-go="'+action+'"]:visible').first.click()

    def nav(tab):
        q('nav [href="#'+tab+'"]').click()
        current=q('nav [href="#'+tab+'"]')
        expect(current).to_have_attribute('aria-current','page')
        q('.skip').press('Enter')
        expect(q('#main')).to_be_focused()
        assert page.url.endswith('#'+tab),page.url
        expect(current).to_have_attribute('aria-current','page')

    def shot(name, w=1366, h=920):
        page.set_viewport_size({'width':w,'height':h})
        page.evaluate("document.fonts.ready")
        page.evaluate("window.scrollTo(0,0)")
        page.screenshot(path=OUT/(name+'.png'), animations='disabled')

    def layout(state):
        failures = []
        for w in WIDTHS:
            page.set_viewport_size({'width':w,'height':844 if w<=940 else 720})
            issues = page.evaluate("""() => {
              const problems = [];
              const el = document.documentElement;
              if (el.scrollWidth > innerWidth) problems.push('horizontal scroll');
              const bounds = s=> document.querySelector(s)?.getBoundingClientRect();
              const bar = bounds('.bill-controls');
              const slot = bounds('.casing');
              if (bar && slot && bar.bottom>slot.top) problems.push('controls cover slot');
              if (bar && innerWidth <= 560 && bar.bottom>innerHeight) problems.push('letter below fold');
              const stamp = bounds('.bill-stamp');
              if (stamp && stamp.height>46) problems.push('stamp wraps');
              for(const el of document.querySelectorAll('.bill-paper,nav,.toggle,.bill-controls,.log-group,.picker,.ref-ledger')) {
                if (el.scrollWidth-el.clientWidth>2) problems.push('overflow on '+el.className);
              }
              return problems;
            }""")
            if issues:
                failures.append((w,issues))
        assert not failures, (state,failures)
        print('PASS', state, 'at',len(WIDTHS),'widths')

    page.goto(DESK)
    expect(q('[data-go=check]')).to_be_enabled()
    shot('Desk',1280,720)
    layout('Desk')
    q('.theme').click()
    expect(q('.theme')).to_have_attribute('aria-pressed','true')
    shot('Night')
    q('#guide-button').click()
    expect(q('#guide-menu')).to_be_visible()
    page.keyboard.press('Escape')
    expect(q('#guide-menu')).to_be_hidden()
    expect(q('#guide-button')).to_be_focused()
    nav('rules')
    expect(q('details.ref-row')).to_have_count(7)
    q('.ref-find input').fill('ATM')
    expect(q('.ref-row:visible')).to_have_count(1)
    q('.ref-row:visible summary').press('Enter')
    expect(q('.ref-row:visible .ref-detail')).to_be_visible()
    q('.ref-find input').fill('xyz123')
    expect(q('.ref-zero')).to_be_visible()
    q('[data-clear-search]').click()
    expect(q('.ref-find input')).to_be_focused()
    expect(q('.ref-row:visible')).to_have_count(7)
    q('.theme').click()
    expect(q('.theme')).to_have_attribute('aria-pressed','false')
    shot('Rules')
    layout('Rules')
    nav('overview')
    go('personal')
    expect(q('.pick')).to_have_count(7)
    shot('My-cases')
    layout('My cases')
    q('.pick[data-type=atm]').press('Enter')
    expect(q('#caseForm select[name=type]')).to_have_value('atm')
    go('close')
    go('demo')
    go('check')
    expect(q('#dialog')).to_contain_text('Bank 1 of 2')
    go('allow')
    expect(q('#dialog')).to_contain_text('Bank 2 of 2')
    go('allow')
    expect(q('.total')).to_have_text('₹50,400')
    expect(q('.bill-total')).to_have_text('₹50,400')
    expect(q('.due-mark')).to_have_count(2)
    expect(q('.check-tools .primary')).to_have_text('See breakdowns')
    expect(q('[data-go=flip]')).to_have_text('View sample letters')
    layout('Results')
    shot('Results-phone',390,844)
    q('[data-line=LOAN-3001] [data-go=inspect]').press('Enter')
    expect(q('#dialog-title')).to_have_text('Property documents')
    expect(q('#dialog')).to_contain_text('₹50,000')
    page.keyboard.press('Escape')
    expect(q('[data-line=LOAN-3001] [data-go=inspect]')).to_be_focused()
    go('flip')
    expect(q('.bill-letter')).to_be_visible()
    shot('Letter-phone',390,844)
    shot('Letter')
    layout('Letter')
    expect(q('[data-go=billcopy]')).to_have_text('Copy letters')
    go('billcopy')
    expect(q('[data-go=billcopy]')).to_have_text('Copied')
    # Windows puts carriage returns into the clipboard, so compare without them.
    assert page.evaluate('navigator.clipboard.readText()').replace('\r','')==q('.bill-letter').text_content().replace('\r','')
    go('flip')
    expect(q('.bill-letter')).to_be_hidden()
    nav('activity')
    expect(q('#event-log')).to_contain_text('http://localhost:8081')
    expect(q('#event-log')).to_contain_text('http://[::1]:8083')
    q('[data-filter=permission]').click()
    expect(q('[data-kind=permission]:visible').first).to_be_visible()
    expect(q('[data-kind=agent]:visible')).to_have_count(0)
    q('[data-filter=agent]').click()
    expect(q('[data-kind=agent]:visible').first).to_be_visible()
    expect(q('[data-kind=permission]:visible')).to_have_count(0)
    q('[data-filter=all]').click()
    shot('Activity')
    layout('Activity')
    nav('overview')
    go('scenario')
    page.select_option('#scenarioForm select','payment')
    page.click('#scenarioForm .primary')
    expect(q('#dialog')).to_contain_text('Bank 1 of 1')
    go('allow')
    expect(q('.total')).to_have_text('₹400')
    expect(q('[data-go=flip]')).to_have_text('View sample letter')
    # The standard animations and the reduced-motion path must agree.
    page.emulate_media(reduced_motion='no-preference')
    go('scenario')
    page.select_option('#scenarioForm select','all')
    page.click('#scenarioForm .primary')
    go('allow')
    go('allow')
    expect(q('[data-go=check]')).to_be_enabled()
    expect(q('.bill-line [data-go=inspect]')).to_have_count(4)
    for ref in ['PAY-1001','LOAN-3001','CR-4001','CARD-2001']:
        q('[data-line='+ref+'] [data-go=inspect]').click()
        expect(q('#dialog')).to_contain_text(ref)
        go('close')
    go('check')
    go('allow')
    go('decline')
    expect(q('[data-go=check]')).to_be_enabled()
    expect(q('.check-tools .primary')).to_have_text('Check again')
    assert not errors,errors
    print('PASS skip links, local bank origins, theme, help, keyboard, search, case selection, consent counts, activity, clipboard and four receipt detail links')
    context.close()


if __name__=='__main__':
    with sync_playwright() as pw:
        expect.set_options(timeout=30000)
        b = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN') or None)
        try:
            run(b)
        finally:
            b.close()
