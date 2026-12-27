from playwright.sync_api import sync_playwright
import pathlib
pw=sync_playwright().start()
browser=pw.chromium.launch(channel='chrome',headless=True)
url='https://appassets.androidplatform.net/'
p=browser.new_page(viewport={'width':1366,'height':860})
p.set_default_timeout(6000)
p.on('pageerror',lambda e:print('error',e))
p.on('console',lambda e:print(e.text) if e.type=='error' else None)
import urllib.parse as urlparse
def local(route):
 path=urlparse.urlsplit(route.request.url).path.strip('/') or 'index.html'
 f=pathlib.Path('docs')/path
 route.fulfill(path=f)
p.set_viewport_size({'width':390,'height':844})
p.route(url+'**',local)
p.route('**/lessons.json*',lambda route:route.fulfill(path='docs/starter.json'))
p.goto(url+'#quiz/2026-12-27-math')
p.click('[data-pick="0"]')
p.set_viewport_size({'width':844,'height':390})
assert p.locator('[data-pick="0"]').get_attribute('aria-pressed')=='true'
def reopen():
 p.goto("about:blank")
 p.goto(url)
 p.wait_for_selector('form .action')
 assert p.url.endswith('#quiz/2026-12-27-math')
reopen()
assert p.locator('[data-pick="0"]').get_attribute('aria-pressed')=='true'
p.click('form .action')
p.wait_for_selector('.feedback')
reopen()
p.wait_for_selector('.feedback')
p.click('form .action')
p.fill('#number','-0,25')
p.set_viewport_size({'width':390,'height':844})
reopen()
assert p.input_value('#number')=='-0,25'
assert p.is_enabled('form .action')
print('Rotation and cold start preserve checked answers, draft zero, decimal and quiz position')
p.evaluate("""()=>{
 let ch = new MessageChannel()
 window.nativeEvents=[]
 ch.port1.onmessage=e=>window.nativeEvents.push(e.data)
 window.dispatchEvent(new MessageEvent('message',{data:'nmt-native',ports:[ch.port2]}))
 ch.port1.postMessage('30,true,')
 ch.port1.postMessage('progress:'+JSON.stringify({version:1,results:{'2026-12-27-history':{score:4,total:5,at:0}},visits:{'2026-12-27':true}}))
}""")
p.wait_for_timeout(300)
assert p.input_value('#number')=='-0,25'
assert p.evaluate('window.nativeEvents.includes("done")')
p.click('nav a[href="#home"]')
p.wait_for_selector('.hero progress[value="1"]')
print('Synced desktop result and silenced reminders in simulated phone bridge')
p.click('nav a[href="#stats"]')
p.click('.resultlink')
p.wait_for_selector('.summary')
print(p.inner_text('.summary h1'))
assert p.inner_text('.summary h1').startswith('4 з 5')
browser.close()
