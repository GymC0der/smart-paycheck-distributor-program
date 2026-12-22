"""Browser checks with isolated demo and mocked Sepolia wallet. No blockchain transactions."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
BASE=Path(__file__).resolve().parent.parent
URL=BASE.joinpath('index.html').as_uri()
with sync_playwright() as p:
    browser=p.chromium.launch(**({'executable_path': os.environ['CHROMIUM_PATH']} if os.environ.get('CHROMIUM_PATH') else {}), args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1440,'height':1000})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(URL)
    assert page.locator('#balance').inner_text()=='5 ETH'
    assert page.locator('#workerCount').inner_text()=='3'
    assert page.locator('#due').inner_text()=='0.7 ETH'
    page.screenshot(path=str(BASE.parent/'smartpay-preview.png'))
    page.locator('[data-action="pay"]').click()
    page.locator('#confirmAction').click()
    assert page.locator('#balance').inner_text()=='4.3 ETH'
    assert page.locator('#due').inner_text()=='0 ETH'
    page.locator('#demoAdvance').click()
    assert page.locator('#due').inner_text()=='0.95 ETH'
    page.locator('[data-action="deposit"]').click()
    page.locator('#depositInput').fill('0.2')
    page.locator('#confirmAction').click()
    assert page.locator('#balance').inner_text()=='4.5 ETH'
    page.locator('[data-action="add"]').first.click()
    page.locator('#workerName').fill('Test Worker')
    page.locator('#workerAddress').fill('0x'+'4'*40)
    page.locator('#salaryInput').fill('0.05')
    page.locator('#confirmAction').click()
    assert page.locator('#workerCount').inner_text()=='4'
    page.locator('#searchWorkers').fill('Test Worker')
    assert page.locator('#workerRows tr').count()==1
    page.locator('[data-action="edit"]').click()
    page.locator('#salaryInput').fill('0.1')
    page.locator('#confirmAction').click()
    assert '0.1 ETH' in page.locator('#workerRows').inner_text()
    page.locator('[data-action="remove"]').click()
    page.locator('#confirmAction').click()
    assert page.locator('#workerCount').inner_text()=='3'
    page.reload()
    assert page.locator('#balance').inner_text()=='4.5 ETH'
    page.set_viewport_size({'width':390,'height':844})
    page.screenshot(path=str(BASE.parent/'smartpay-mobile.png'))
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    assert not errors,errors
    page.close()
    # Mock a wallet RPC: read calls, owner check, transaction data and receipt.
    page=browser.new_page()
    page.add_init_script("""
    (() => {
      const account='0x'+'a'.repeat(40);
      let chain='0x1', balance=5000000000000000000n, sent=[];
      const workers=[{address:'0x'+'1'.repeat(40),salary:300000000000000000n,lastPaid:100n}];
      const w=n=>BigInt(n).toString(16).padStart(64,'0');
      window.mockSent=sent;
      window.ethereum={isMetaMask:true,on(){},async request({method,params=[]}){
        if(method==='eth_requestAccounts'||method==='eth_accounts')return [account];
        if(method==='eth_chainId')return chain;
        if(method==='wallet_switchEthereumChain'){chain=params[0].chainId;return null;}
        if(method==='eth_getBlockByNumber')return {number:'0x100',timestamp:'0x300000'};
        if(method==='eth_getCode')return '0x1234';
        if(method==='eth_call'){
          const d=params[0].data;
          if(d==='0x8da5cb5b')return '0x'+w(BigInt(account));
          if(d==='0x12065fe0')return '0x'+w(balance);
          if(d==='0x4d7599f1')return '0x'+w(workers.length);
          if(d.startsWith('0x0a318da0'))return '0x'+w(BigInt(workers[Number(BigInt('0x'+d.slice(10)))].address));
          if(d.startsWith('0x4048a257')){const r=workers.find(x=>x.address==='0x'+d.slice(-40));return '0x'+w(r.salary)+w(r.lastPaid);}
          throw Error('Unexpected eth_call '+d);
        }
        if(method==='eth_estimateGas')return '0x5300';
        if(method==='eth_sendTransaction'){
          const t=params[0];if(chain!=='0xaa36a7')throw Error('wrong chain');
          sent.push(t);
          if(t.data==='0xd0e30db0')balance+=BigInt(t.value);
          if(t.data==='0x05a40f2e'){balance-=workers[0].salary;workers[0].lastPaid=0x300000n;}
          return '0x'+sent.length.toString(16).padStart(64,'0');
        }
        if(method==='eth_getTransactionReceipt')return {status:'0x1'};
        throw Error('Unexpected RPC '+method);
      }};
    })();
    """)
    page.goto(URL)
    page.locator('#contractAddress').fill('0x'+'b'*40)
    page.locator('#activateLive').click()
    page.wait_for_function("document.getElementById('modePill').textContent.includes('Sepolia')")
    assert page.locator('#balance').inner_text()=='5 ETH'
    assert page.locator('#workerCount').inner_text()=='1'
    page.locator('[data-action="deposit"]').click()
    page.locator('#depositInput').fill('0.1')
    page.locator('#confirmAction').click()
    page.wait_for_function("document.getElementById('balance').textContent==='5.1 ETH'")
    assert page.evaluate("mockSent[0].data")== '0xd0e30db0'
    assert int(page.evaluate("mockSent[0].value"),16)==10**17
    page.locator('[data-action="pay"]').click()
    page.locator('#confirmAction').click()
    page.wait_for_function("document.getElementById('balance').textContent==='4.8 ETH'")
    assert page.evaluate("mockSent[1].data")=='0x05a40f2e'
    assert 'Confirmed' in page.locator('#activityRows').inner_text()
    page.locator('#activateDemo').click()
    assert 'Demo mode' in page.locator('#modePill').inner_text()
    browser.close()
print('Passed: demo registration/edit/removal, payment, funding, persistence, mobile width, mocked wallet reads, deposits, payroll and receipts.')
