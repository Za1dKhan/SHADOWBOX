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
    # Simulate a GPU reset and verify continued output and restoration.
    can_reset = page.evaluate("""() => {
        const gl=document.querySelector('#ring').getContext('webgl2')
        window.resetGL=gl?.getExtension('WEBGL_lose_context')
        return !!window.resetGL
    }""")
    if can_reset:
        page.evaluate("resetGL.loseContext()")
        page.wait_for_function("""() => {
            const backup=document.querySelector('#ring').nextElementSibling
            return !backup.hidden && backup.getContext('2d').getImageData(5,400,1,1).data[2]>50
        }""")
        page.wait_for_timeout(350)
        page.evaluate("resetGL.restoreContext()")
        page.wait_for_function("document.querySelector('#ring').nextElementSibling.hidden")
        print('PASS: GPU loss and recovery', flush=True)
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
          if(init){if(!hand)window.starts=(window.starts||0)+1;this.hand=hand;setTimeout(()=>this.onmessage({data:{ready:true}}),5);return}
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
    page.click('#trial')

    page.wait_for_timeout(1300)
    if can_reset:
        page.evaluate("""() => {
          window.beforeReset=window.starts
          window.secondLoss=document.querySelector('#ring').getContext('webgl2').getExtension('WEBGL_lose_context')
          secondLoss.loseContext()
        }""")
        page.wait_for_function("window.starts>window.beforeReset")
        page.wait_for_timeout(450)
        page.evaluate("secondLoss.restoreContext()")
        page.wait_for_function("document.querySelector('#ring').nextElementSibling.hidden")
        print("PASS: restarted tracking inside trial",flush=True)
    page.evaluate('window.lost=true')
    page.wait_for_function("document.querySelector('#state').textContent==='Tracking lost'")
    page.evaluate('window.lost=false')
    page.wait_for_function("document.querySelector('#status').textContent.startsWith('LIVE')")
    page.wait_for_timeout(700)
    page.click('#trial')

    page.wait_for_selector('#saveTrial')
    page.wait_for_function("document.querySelector('#review').readyState>=1")
    with page.expect_download() as download:
        page.click('#saveTrial')
    import zipfile, json
    with zipfile.ZipFile(download.value.path()) as trial:
        assert trial.testzip() is None
        assert trial.read('comparison.webm').startswith(bytes.fromhex('1a45dfa3'))
        data=json.loads(trial.read('motion.json'))
        print(data['summary'])
        assert data['summary']['lost'] and data['summary']['paired']
        assert data['version']==4 and data['stopReason']=='Finished early'
        assert data['firstStep']==1 and any(r['renderer']=='3D' for r in data['rows'])
        assert data['stageMs']==5000 and len(data['prompts'])==36
        assert data['mode']=='guided' and data['stages'][0]['lost']
        assert all('guard' in r and 'dodge' in r and 'strike' in r for r in data['rows'] if r['status']!='Lost')
        assert all(len(row['q'])==33 for row in data['rows'] if row['status']!='Lost')
    page.click('#discard')
    assert page.locator('#saveTrial').is_hidden()
    page.select_option('#startAt','22')
    assert page.locator('#trial').inner_text()=='Record 75s trial'
    page.click('#trial')
    assert page.locator('#startAt').is_disabled()
    page.wait_for_function("document.querySelector('#phase').textContent.includes('Head turns')")
    page.click('#trial')
    with page.expect_download() as resumed:
        page.click('#saveTrial')
    with zipfile.ZipFile(resumed.value.path()) as trial:
        data=json.loads(trial.read('motion.json'))
        assert data['firstStep']==23 and data['stages'][1]['step']==23
        assert data['duration']==75000 and data['stages'][0]['complete']
    page.click('#discard')
    page.select_option('#trialMode','quick')
    assert page.locator('#trial').inner_text()=='Record 40s trial'
    page.click('#trial')
    assert page.locator('#trialMode').is_disabled()
    assert 'QUICK 1' in page.locator('#phase').inner_text().upper()
    page.wait_for_timeout(800)
    page.click('#trial')
    page.wait_for_selector('#saveTrial')
    assert page.locator('#saveTrial').get_attribute('download')=='Shadowbox-Combos.zip'
    page.keyboard.press('Escape')
    assert page.evaluate('document.querySelector("#camera").srcObject===null')
    assert not errors, errors
    print('PASS: popup, controls, 9 simulated steps, storage, loss, reacquisition and stop')
    browser.close()
