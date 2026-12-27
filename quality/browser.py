"""Run in an ephemeral offline browser context. No credentials or production data."""
import json
import os
import threading
import http.server
import functools
from pathlib import Path
from playwright.sync_api import sync_playwright

quality = Path(__file__).resolve().parent
root = quality.parent
class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass

def exercise(page, origin):
    errors=[]
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.route('**/*',lambda route:route.continue_() if route.request.url.startswith(origin+'/') else route.abort())
    page.clock.set_fixed_time("2026-12-15T05:00:00Z")
    page.set_default_timeout(8000)
    page.goto(origin+'/')
    # Poll from the driver so restrictive CSP need not allow string evaluation.
    for _ in range(160):
        if page.evaluate('typeof AccountingPro !== "undefined" && typeof SmartScanAccounting !== "undefined" && typeof window.closeHeaderUserMenuSafe === "function" && !!APP.db'):
            break
        page.wait_for_timeout(50)
    else:
        raise RuntimeError(f'Khởi tạo chưa xong. {errors}')
    page.add_style_tag(content='#cloudAuthGate{display:none!important}')
    return errors

def compare(page):
    results=page.evaluate((quality/'cases.js').read_text(encoding='utf8'))
    assert len(results)==80 and len({r['name'] for r in results})==80, 'Thiếu hoặc trùng ca kiểm thử'
    for r in results:
        print('PASS' if r['pass'] else 'FAIL',json.dumps(r,ensure_ascii=False))
    assert all(r['pass'] for r in results), 'Sai kết quả trên trình duyệt'
    print('Browser regression 80/80')

def interact(p):
    def click(sel): p.locator(sel).first.click()
    js=p.evaluate
    def wait(): p.wait_for_timeout(250)
    def burst(sel):
        p.locator(sel).evaluate('el=>{for(let i=0;i<12;i++)el.click()}')
    js("""()=>{
      const menu=document.querySelector('#headerUserDropdown'),pill=document.querySelector('#headerUserPill');
      menu.classList.add('open');menu.style.display='block';pill.setAttribute('aria-expanded','true');
      window.closeHeaderUserMenuSafe();
      if(menu.classList.contains('open')||menu.style.display!=='none'||pill.getAttribute('aria-expanded')!=='false')throw Error('menu');
    }""")
    def ev(n):click('[data-evid=e%d]'%n)
    js("switchTab('scan')");wait()
    ev(33);ev(87);ev(88);wait()
    print('sample',js('APP.analyticsRows.length'));assert js('APP.analyticsRows.length')>2
    csv='ref,date,vendor,amount,approver\nA,2026-12-01,"An\nPhát",11000000,N\nB,2026-12-02,"An\nPhát",12000000,N'
    p.fill('#anaCsvInput',csv)
    for day in ['1','7']:
     p.select_option('#anaWindowDays',day);ev(88);burst('[data-evid=e88]');wait()
     n=js("APP.analyticsAnomalies.filter(a=>a.type.startsWith('Chia nhỏ')).length")
     print('window',day,n);assert n==int(day=='7')
    p.fill('#anaCsvInput','');ev(88);assert not js('APP.analyticsRows.length')
    js("""APP.documents=[{id:'m',doc_type:'Hóa đơn',vendor:'An',doc_date:'2026-12-01',doc_number:'M',total:10000},{id:'b',doc_type:'Phiếu chi',vendor:'An',doc_date:'2026-12-01',doc_number:'B',total:10000}]""")
    ev(32)
    for tab in [83,84,85]:
     ev(tab);wait();print(tab,p.inner_text('#auditIntelBody')[:104]);assert p.inner_text('#auditIntelBody')
     if tab==84:assert 'Tổng phiếu chi: 10.000' in p.inner_text('#auditIntelBody')
     if tab==85:assert '100%' in p.inner_text('#auditIntelBody')
     ev(266)
    js("openSamplingModal('Demo')")
    p.fill('#smpItemsText','A | Mua | 200\nB | Mua | 1800');p.fill('#smpSize','1');ev(273)
    p.fill('#projSampleValue','200');p.fill('#projSampleError','-100');p.fill('#projPmInput','500');ev(277)
    msg=p.inner_text('#projResultBox');print(msg);assert '≥ PM' in msg and 'VƯỢT' in msg
    p.fill('#projSampleValue','3000');ev(277);assert 'không vượt' in p.inner_text('#projResultBox')
    ev(278)
    print("UI OK")

def main():
    if not __debug__: raise RuntimeError("Không dùng Python -O")
    with http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(root))) as srv, sync_playwright() as pw:
        origin=f'http://127.0.0.1:{srv.server_port}'
        threading.Thread(target=srv.serve_forever,daemon=True).start()
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or None)
        try:
            for test,width in [(compare,1280),(interact,390)]:
                page=browser.new_page(service_workers='block',viewport={'width':width,'height':800})
                errors=exercise(page,origin)
                test(page)
                assert not errors,errors
                page.close()
        finally:
            browser.close()
            srv.shutdown()

if __name__=='__main__':
    main()
