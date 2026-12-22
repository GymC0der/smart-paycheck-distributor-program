// Run: node tests/test_logic.cjs
// Isolated DOM stub and simulated EIP-1193 provider; never sends real transactions.
const vm=require('node:vm');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const elems=new Map(),saved=new Map();
class Element {
  constructor(){this.textContent='';this.innerHTML='';this.value='';this.style={};this.disabled=false;this.hidden=false;this.dataset={};this.classList={toggle(){}};}
  addEventListener(){ } querySelector(q){return get(q);} scrollIntoView(){} focus(){} showModal(){this.open=true;} close(){this.open=false;}
}
function get(key){if(!elems.has(key))elems.set(key,new Element());return elems.get(key);}
const doc={getElementById:get,querySelectorAll:()=>[],addEventListener(){},createElement:()=>new Element()};
const context=vm.createContext({document:doc,localStorage:{getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v)},window:{},console,assert,setTimeout:()=>0,clearTimeout(){},setInterval(){},confirm:()=>true});
const app=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
(async()=>{
await vm.runInContext(app+`
(async()=>{
  assert.equal(parseEth('1.234567890123456789'),1234567890123456789n);
  for(const invalid of ['0','1e3','-2','1.1234567890123456789','1.2.3'])assert.throws(()=>parseEth(invalid));
  assert.equal(exactEth(1n),'0.000000000000000001');
  assert.equal(word(5n).length,64);
  assert.equal(state.balance,5n*UNIT);
  assert.equal(sum(dueWorkers()),700000000000000000n);
  openAction('pay');await perform({preventDefault(){}});
  assert.equal(state.balance,4300000000000000000n);
  assert.equal(dueWorkers().length,0);
  demo.clockOffset+=MONTH;saveDemo();
  assert.equal(sum(dueWorkers()),950000000000000000n);
  openAction('deposit');$('depositInput').value='0.2';await perform({preventDefault(){}});
  assert.equal(state.balance,4500000000000000000n);
  let employee='0x'+'4'.repeat(40);
  openAction('add');$('workerAddress').value=employee;$('workerName').value='Test';$('salaryInput').value='0.05';await perform({preventDefault(){}});
  assert.equal(state.workers.length,4);
  openAction('edit',employee);$('salaryInput').value='0.1';await perform({preventDefault(){}});
  assert.equal(state.workers.find(w=>w.address===employee).salary,100000000000000000n);
  openAction('remove',employee);await perform({preventDefault(){}});
  assert.equal(state.workers.length,3);
  assert.equal(load(STORE,{}).balance,'4500000000000000000');
  const savedAccount='0x'+'a'.repeat(40), contract='0x'+'b'.repeat(40);
  let chain='0x1',balance=5n*UNIT,sent=[],mockWorkers=[{address:'0x'+'1'.repeat(40),salary:300000000000000000n,lastPaid:100}];
  window.ethereum={on(){},isMetaMask:true,async request({method,params=[]}){
    if(method==='eth_requestAccounts'||method==='eth_accounts')return [savedAccount];
    if(method==='eth_chainId')return chain;
    if(method==='wallet_switchEthereumChain'){chain=params[0].chainId;return null;}
    if(method==='eth_getBlockByNumber')return {number:'0x100',timestamp:'0x300000'};
    if(method==='eth_getCode')return '0x1234';
    if(method==='eth_call'){
      const d=params[0].data;
      if(d==='0x8da5cb5b')return '0x'+addrWord(savedAccount);
      if(d==='0x12065fe0')return '0x'+word(balance);
      if(d==='0x4d7599f1')return '0x'+word(mockWorkers.length);
      if(d.startsWith('0x0a318da0'))return '0x'+addrWord(mockWorkers[Number(BigInt('0x'+d.slice(10)))].address);
      if(d.startsWith('0x4048a257')){const r=mockWorkers.find(x=>x.address==='0x'+d.slice(-40));return '0x'+word(r.salary)+word(r.lastPaid);}
    }
    if(method==='eth_estimateGas')return '0x5300';
    if(method==='eth_sendTransaction'){
      const t=params[0];assert.equal(chain,SEPOLIA);assert.equal(t.from,savedAccount);assert.equal(t.to,contract);sent.push(t);
      if(t.data==='0xd0e30db0')balance+=BigInt(t.value);
      if(t.data==='0x05a40f2e'){balance-=mockWorkers[0].salary;mockWorkers[0].lastPaid=0x300000;}
      if(t.data.startsWith('0xea6790cf')){
        const address='0x'+t.data.slice(10+24,10+64),salary=BigInt('0x'+t.data.slice(74));
        mockWorkers.push({address,salary,lastPaid:0x300000});
      }
      if(t.data.startsWith('0xc4f987a5'))mockWorkers=mockWorkers.filter(x=>x.address!=='0x'+t.data.slice(-40));
      return '0x'+sent.length.toString(16).padStart(64,'0');
    }
    if(method==='eth_getTransactionReceipt')return {status:'0x1'};
    throw Error('Unexpected RPC '+method);
  }};
  $('contractAddress').value=contract;$('contractCycle').value=String(MONTH);await connect();
  assert.equal(state.mode,'live');assert.equal(state.balance,5n*UNIT);assert.equal(state.workers.length,1);assert.equal(canManage(),true);
  openAction('deposit');$('depositInput').value='0.1';await perform({preventDefault(){}});
  assert.equal(state.balance,5100000000000000000n);assert.equal(sent[0].data,'0xd0e30db0');assert.equal(BigInt(sent[0].value),100000000000000000n);
  openAction('pay');await perform({preventDefault(){}});
  assert.equal(state.balance,4800000000000000000n);assert.equal(sent[1].data,'0x05a40f2e');assert.equal(state.activity[0].status,'Confirmed');
  openAction('add');$('workerAddress').value=employee;$('salaryInput').value='0.2';await perform({preventDefault(){}});
  assert.equal(state.workers.length,2);assert.equal(sent[2].data,'0xea6790cf'+addrWord(employee)+word(200000000000000000n));
  openAction('remove',employee);await perform({preventDefault(){}});
  assert.equal(state.workers.length,1);assert.equal(sent[3].data,'0xc4f987a5'+addrWord(employee));
  chain='0x1'; await assert.rejects(send('payWorkers',[],null,{type:'Payroll',detail:'test',amount:null}),/Wrong network/);
  assert.equal(sent.length,4);
  showDemo();assert.equal(state.mode,'demo');assert.equal(state.balance,4500000000000000000n);
  console.log('PASS: demo workflows, ETH precision, ABI encoding, mocked Sepolia calls and receipts, wrong-network guard.');
})()`,context);
})().catch(e=>{console.error(e);process.exitCode=1;});
