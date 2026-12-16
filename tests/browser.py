"""Optional integration test. Run with the local server already open."""
import os
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

with tempfile.TemporaryDirectory() as tmp, sync_playwright() as api:
    args = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream',
            '--enable-unsafe-swiftshader']
    # Give Chromium a looping YUV source even on machines without a camera.
    fixture = Path(tmp) / 'test.y4m'
    with fixture.open('wb') as stream:
        stream.write(b'YUV4MPEG2 W640 H480 F30:1 Ip A1:1 C420jpeg\n')
        for value in range(80, 90):
            stream.write(b'FRAME\n' + bytes([value]) * (640 * 480) + bytes([128]) * (640 * 240))
    source = Path(os.getenv('TEST_VIDEO', fixture)).resolve()
    args.append('--use-file-for-fake-video-capture=' + str(source))
    browser = api.chromium.launch(executable_path=os.getenv('TEST_BROWSER'), args=args)
    page = browser.new_page(viewport={'width': 1280, 'height': 850})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto('http://127.0.0.1:8765/')
    page.click('#demo')
    page.wait_for_function("document.querySelector('#status').textContent==='SIMULATED'")
    with page.expect_popup() as window:
        page.click('#debug')
    window.value.wait_for_selector('#feed')
    for key in ['2','3','4','5','1','F2','v','p','p','Escape']:
        page.keyboard.press(key)
    # Simulate the ML worker boundary, retaining real browser capture, timers and storage.
    page.evaluate("""async () => {
      const {demo}=await import('/demo.mjs')
      window.Worker=class {
        terminate(){}
        postMessage({init,hand,t,frame}){
          if(init){this.hand=hand;setTimeout(()=>this.onmessage({data:{ready:true}}),5);return}
          if(this.hand){this.onmessage({data:{h:[],t}});return}
          frame.close()
          const d=demo(2356);d.t=t
          const step=parseInt(document.querySelector('#guide').textContent)
          if(step===2){d.p[15].x=.84;d.p[16].x=.16}
          if(step===3)d.p[15].y=d.p[16].y=.02
          if(step===5||step===6)d.w[step+10].z=-.6
          if(step===7||step===8)d.p.forEach(v=>v.x+=step===7?.06:-.06)
          this.onmessage({data:window.lost?{t}:d})
        }
      }
    }""")
    page.click('#live')
    for i in range(12):
        page.wait_for_timeout(1000)
        print(page.locator('#guide').inner_text(),errors[:1],flush=True)
    page.wait_for_function("Object.keys(localStorage).some(k=>k.startsWith('profile3/'))",timeout=45000)
    page.evaluate('window.lost=true')
    page.wait_for_function("document.querySelector('#state').textContent==='Tracking lost'")
    page.evaluate('window.lost=false')
    page.wait_for_function("document.querySelector('#status').textContent.startsWith('LIVE')")
    page.keyboard.press('Escape')
    assert page.evaluate('document.querySelector("video").srcObject===null')
    assert not errors, errors
    print('PASS: popup, controls, 9 simulated steps, storage, loss, reacquisition and stop')
    browser.close()
