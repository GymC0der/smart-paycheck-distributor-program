'use strict';
const $ = id => document.getElementById(id);
const SEPOLIA = '0xaa36a7';
const DAY = 86400, MONTH = 30 * DAY, UNIT = 10n ** 18n;
const ORIGINAL = '0x78e15ff661c3e081406d95c977905445e36329d8';
const SELECTOR = {owner:'8da5cb5b',workers:'4048a257',workerAddresses:'0a318da0',setWorker:'ea6790cf',removeWorker:'c4f987a5',deposit:'d0e30db0',payWorkers:'05a40f2e',getBalance:'12065fe0',getWorkerCount:'4d7599f1'};
const STORE = 'smartpay-demo-v1', HISTORY = 'smartpay-sepolia-activity-v1', CONFIG = 'smartpay-contract-v1';
const addressOK = value => /^0x[0-9a-f]{40}$/i.test(value) && !/^0x0{40}$/i.test(value);
const short = value => value && value.length > 14 ? value.slice(0,8)+'…'+value.slice(-5) : value;
const escape = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const now = () => Math.floor(Date.now()/1000);
const parseEth = value => {
  const match = String(value).trim().match(/^(\d+)(?:\.(\d{1,18}))?$/);
  if (!match) throw Error('Enter a positive ETH amount with up to 18 decimal places.');
  const wei = BigInt(match[1])*UNIT + BigInt((match[2]||'').padEnd(18,'0'));
  if (wei<=0n || wei>=2n**256n) throw Error('Amount is outside the valid range.');
  return wei;
};
const formatEth = (amount,places=6) => {
  const n = BigInt(amount); const whole = n/UNIT;
  const decimals = (n%UNIT).toString().padStart(18,'0').slice(0,places).replace(/0+$/,'');
  if (n>0n && whole===0n && !decimals) return '<0.'+'0'.repeat(places-1)+'1 ETH';
  return whole.toString()+(decimals?'.'+decimals:'')+' ETH';
};
const exactEth = n => formatEth(n,18).replace(' ETH','');
const word = n => {const x=BigInt(n);if(x<0n||x>=2n**256n)throw Error('Invalid ABI value');return x.toString(16).padStart(64,'0');};
const addrWord = a => {if(!addressOK(a))throw Error('Enter a valid non-zero Ethereum wallet address.');return a.slice(2).toLowerCase().padStart(64,'0');};
const callData = (method,...args) => '0x'+SELECTOR[method]+args.join('');
const readWord = (input,index=0) => {
  if(typeof input!=='string'||!/^0x[0-9a-f]+$/i.test(input)||input.length<2+(index+1)*64) throw Error('Unexpected contract response. Verify the address and ABI.');
  return BigInt('0x'+input.slice(2+index*64,2+(index+1)*64));
};
const decodeAddress = result => '0x'+readWord(result).toString(16).padStart(40,'0');
const quantity = n => '0x'+BigInt(n).toString(16);
const date = sec => Number.isFinite(sec)?new Date(sec*1000).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}):'—';
const time = sec => new Date(sec*1000).toLocaleString(undefined,{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'});
function load(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}}
function store(key,value){try{localStorage.setItem(key,JSON.stringify(value));}catch{/* Private browsing may disable persistence. */}}
function seed(){
  const t=now();
  return {clockOffset:0,balance:'5000000000000000000',workers:[
    {address:'0x1111111111111111111111111111111111111111',name:'Demo worker 01',salary:'300000000000000000',lastPaid:t-31*DAY},
    {address:'0x2222222222222222222222222222222222222222',name:'Demo worker 02',salary:'400000000000000000',lastPaid:t-31*DAY},
    {address:'0x3333333333333333333333333333333333333333',name:'Demo worker 03',salary:'250000000000000000',lastPaid:t-23*DAY}],
    activity:[{type:'Deposit',detail:'Initial simulated funding',amount:'5000000000000000000',at:t,hash:null}]};
}
let demo=load(STORE,null)||seed(), config=load(CONFIG,{address:'',cycle:MONTH});
let state={mode:'demo',balance:0n,workers:[],activity:[],interval:MONTH,clock:now(),owner:null,account:null,address:null};
let provider=null, busy=false, action=null, toastTimer, connectionGeneration=0, liveReady=false;
function toast(message,error=false){
  const el=$('toast');el.textContent=message;el.className=error?'error-toast':'';el.hidden=false;
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,6500);
}
function demoState(){
  state={mode:'demo',balance:BigInt(demo.balance),workers:demo.workers.map(w=>({...w,salary:BigInt(w.salary)})),activity:demo.activity,interval:MONTH,clock:now()+demo.clockOffset,owner:null,account:null,address:null};
}
function saveDemo(){store(STORE,demo);demoState();render();}
function dueWorkers(){return state.workers.filter(w=>w.salary>0n&&state.clock>=w.lastPaid+state.interval);}
function sum(workers){return workers.reduce((n,w)=>n+w.salary,0n);}
function canManage(){return state.mode==='demo'||(liveReady&&state.account&&state.owner&&state.account.toLowerCase()===state.owner.toLowerCase());}
function updateControlAvailability(){
  document.querySelectorAll('[data-action="add"],[data-action="deposit"],[data-action="edit"],[data-action="remove"]').forEach(b=>b.disabled=busy||!canManage());
  document.querySelectorAll('[data-action="pay"]').forEach(b=>b.disabled=busy||(state.mode==='live'&&!liveReady)||!dueWorkers().length);
  ['connectWallet','activateLive','activateDemo','resetDemo','demoAdvance','refresh'].forEach(id=>$(id).disabled=busy);
}
function render(){
  const isDemo=state.mode==='demo';const total=sum(state.workers), eligible=dueWorkers(), owed=sum(eligible);
  const coverage=total?Number(state.balance*10000n/total)/100:null;
  $('balance').textContent=formatEth(state.balance);$('workerCount').textContent=state.workers.length;
  $('monthly').textContent=formatEth(total);$('due').textContent=formatEth(owed);$('dueFoot').textContent=eligible.length+' eligible worker'+(eligible.length===1?'':'s');
  $('coverageValue').textContent=coverage===null?'—':Math.min(coverage,999999).toFixed(coverage>=100?0:1)+(coverage>999999?'+':'')+'%';
  $('coverageBar').style.width=Math.min(100,Math.max(0,coverage||0))+'%';
  $('coverageBadge').textContent=total===0n?'No workers':state.balance>=total?'Fully funded':'Funding needed';
  $('coverageBadge').className='tag '+(total===0n?'':state.balance>=total?'ready':'warning');
  $('nextDate').textContent=eligible.length?'Ready now':state.workers.length?date(Math.min(...state.workers.map(w=>w.lastPaid+state.interval))):'No workers';
  $('nextDescription').textContent=eligible.length?eligible.length+' worker'+(eligible.length===1?' is':'s are')+' eligible for payment.':state.workers.length?'Eligibility is based on the last recorded payment.':'Add a worker to start a payment cycle.';
  $('intervalLabel').textContent=state.interval===60?'60 seconds':'30 days';
  $('chainLabel').textContent=isDemo?'Demo workspace':'Ethereum Sepolia';$('chainNote').textContent=isDemo?'No real transactions':'Testnet • wallet approval';
  $('modePill').innerHTML='<span class="dot"></span> '+(isDemo?'Demo mode':'Sepolia testnet');
  $('connectWallet').textContent=isDemo?'▣ Connect wallet':short(state.account);
  $('networkDetail').textContent=isDemo?'Local simulation':'Sepolia (11155111)';
  $('ownerDetail').textContent=isDemo?'Demo employer':state.owner||'Unknown';
  $('walletDetail').textContent=state.account||'Not connected';
  $('contractDetail').textContent=state.address||'No deployment';
  $('modeBanner').querySelector('strong').textContent=isDemo?'Explore with demo data':canManage()?'Connected as contract owner':'Connected in read-only employer mode';
  $('modeBanner').querySelector('p').textContent=isDemo?'Try adding workers, depositing funds and running payroll. Demo balances are simulated.':'Test ETH only. '+(canManage()?'Every change requires your wallet approval.':'This wallet cannot change worker records or fund the contract. Eligible payroll can still be triggered.');
  $('demoAdvance').hidden=!isDemo;
  $('activityNote').textContent=isDemo?'Recent actions in this demo workspace.':'Transactions submitted through this browser for this contract. This is not complete blockchain history.';
  $('resetDemo').hidden=!isDemo;
  renderWorkers();renderActivity();updateControlAvailability();
}
function renderWorkers(){
  const query=$('searchWorkers').value.trim().toLowerCase();
  const workers=state.workers.filter(w=>w.address.toLowerCase().includes(query)||(w.name||'').toLowerCase().includes(query));
  $('workerSummary').textContent=workers.length+' of '+state.workers.length+' workers';
  $('workerRows').innerHTML=workers.length?workers.map((w,i)=>{
    const eligible=state.clock>=w.lastPaid+state.interval;
    return '<tr><td><div class="worker"><span class="avatar">'+escape(w.name?w.name.split(' ').slice(-1)[0]:String(i+1).padStart(2,'0'))+'</span><div><strong>'+escape(w.name||short(w.address))+'</strong><small title="'+escape(w.address)+'">'+escape(short(w.address))+'</small></div></div></td><td class="salary">'+escape(formatEth(w.salary))+'</td><td>'+escape(eligible?'Now':state.interval===60?time(w.lastPaid+state.interval):date(w.lastPaid+state.interval))+'</td><td><span class="tag '+(eligible?'ready':'wait')+'">'+(eligible?'Eligible':'Scheduled')+'</span></td><td><div class="row-actions"><button class="icon-btn" data-action="edit" data-address="'+escape(w.address)+'" aria-label="Edit worker" title="Edit worker">✎</button><button class="icon-btn delete" data-action="remove" data-address="'+escape(w.address)+'" aria-label="Remove worker" title="Remove worker">×</button></div></td></tr>';
  }).join(''):'<tr><td colspan="5" class="empty">'+(state.workers.length?'No matching workers.':'No workers registered yet.')+'</td></tr>';
  updateControlAvailability();
}
function renderActivity(){
  $('activityRows').innerHTML=state.activity.length?state.activity.slice(0,50).map(a=>'<div class="activity-row"><span class="avatar">'+(a.type==='Deposit'?'↓':a.type==='Payroll'?'↗':'◇')+'</span><div><strong>'+escape(a.type)+'</strong><small>'+escape(a.detail)+' · '+escape(time(a.at))+'</small></div><div class="activity-amount"><strong>'+escape(a.amount!=null?formatEth(BigInt(a.amount)):'')+'</strong>'+(a.hash&&/^0x[0-9a-f]{64}$/i.test(a.hash)?'<a href="https://sepolia.etherscan.io/tx/'+a.hash+'" target="_blank" rel="noopener noreferrer">'+escape(a.status||'Confirmed')+' ↗</a>':'<small>Simulated</small>')+'</div></div>').join(''):'<div class="empty">No activity has been recorded in this browser.</div>';
}
function showDemo(){
  connectionGeneration++;liveReady=false;demoState();render();
}
function addDemoActivity(type,detail,amount){demo.activity.unshift({type,detail,amount:amount==null?null:amount.toString(),at:now()+demo.clockOffset,hash:null});demo.activity=demo.activity.slice(0,200);}
function recordLive(context,type,detail,amount,hash,status){
  const all=load(HISTORY,[]);const record={contract:context.address,account:context.account,type,detail,amount:amount==null?null:amount.toString(),at:now(),hash,status};
  store(HISTORY,[record,...all.filter(r=>r.hash!==hash)].slice(0,300));
}
function getLiveActivity(address){return load(HISTORY,[]).filter(r=>r.contract.toLowerCase()===address.toLowerCase());}
function selectProvider(){
  const injected=window.ethereum;
  if(!injected)throw Error('No injected Ethereum wallet detected. Open this website in the MetaMask browser or install its browser extension.');
  const p=injected.providers?.find(p=>p.isMetaMask)||injected;
  if(provider!==p){provider=p;p.on?.('accountsChanged',()=>walletChanged('Wallet account changed. Reconnect to continue.'));p.on?.('chainChanged',()=>walletChanged('Wallet network changed. Reconnect on Sepolia to continue.'));}
  return p;
}
function walletChanged(message){
  if(state.mode==='live'){connectionGeneration++;liveReady=false;showDemo();toast(message,true);}
}
const request=(method,params=[])=>provider.request({method,params});
const errText=err=>err?.code===4001?'Request was declined in your wallet.':String(err?.data?.message||err?.shortMessage||err?.message||err).slice(0,350);
async function read(method,args,address,block){return request('eth_call',[{to:address,data:callData(method,...args)},block]);}
async function readContract(address,account,interval){
  const latest=await request('eth_getBlockByNumber',['latest',false]);
  if(!latest?.number||!latest?.timestamp)throw Error('Could not read the latest Sepolia block.');
  const block=latest.number, clock=Number(BigInt(latest.timestamp));
  const code=await request('eth_getCode',[address,block]);
  if(!code||code==='0x')throw Error('There is no contract at this address on Sepolia. Deploy the contract in Remix first.');
  const [ownerPayload,balancePayload,countPayload]=await Promise.all([read('owner',[],address,block),read('getBalance',[],address,block),read('getWorkerCount',[],address,block)]);
  const owner=decodeAddress(ownerPayload);const balance=readWord(balancePayload),count=readWord(countPayload);
  if(count>250n)throw Error('This dashboard supports up to 250 workers. A large contract needs pagination and a different payroll design.');
  const workers=[];
  for(let start=0;start<Number(count);start+=8){
    const addresses=await Promise.all(Array.from({length:Math.min(8,Number(count)-start)},(_,i)=>read('workerAddresses',[word(start+i)],address,block).then(decodeAddress)));
    const results=await Promise.all(addresses.map(async a=>{const w=await read('workers',[addrWord(a)],address,block);return {address:a,name:'',salary:readWord(w),lastPaid:Number(readWord(w,1))};}));
    workers.push(...results);
  }
  return {mode:'live',address,account,owner,balance,workers,interval,clock,activity:getLiveActivity(address)};
}
async function connect(){
  if(busy)return;
  const address=$('contractAddress').value.trim().toLowerCase(),interval=Number($('contractCycle').value);
  if(!addressOK(address)){toast('Enter your deployed contract address in Contract settings first.',true);$('settings').scrollIntoView({behavior:'smooth'});$('contractAddress').focus({preventScroll:true});return;}
  busy=true;updateControlAvailability();const gen=++connectionGeneration;
  try{
    selectProvider();
    let accounts=await request('eth_requestAccounts');
    if(!accounts?.length)throw Error('No wallet account was selected.');
    if(String(await request('eth_chainId')).toLowerCase()!==SEPOLIA){
      await request('wallet_switchEthereumChain',[{chainId:SEPOLIA}]);
    }
    if(String(await request('eth_chainId')).toLowerCase()!==SEPOLIA)throw Error('Select Sepolia in your wallet and try again.');
    accounts=await request('eth_accounts');
    const account=accounts?.[0]?.toLowerCase();
    if(!addressOK(account))throw Error('No connected wallet.');
    const snapshot=await readContract(address,account,interval);
    if(gen!==connectionGeneration)throw Error('Connection changed. Please reconnect.');
    if(String(await request('eth_chainId')).toLowerCase()!==SEPOLIA)throw Error('Network changed before connection completed.');
    const current=(await request('eth_accounts'))?.[0]?.toLowerCase();
    if(current!==account)throw Error('Wallet changed before connection completed.');
    config={address,cycle:interval};store(CONFIG,config);state=snapshot;liveReady=true;render();toast('Connected to Sepolia. Contract data loaded.');
  }catch(e){showDemo();toast(errText(e),true);}
  finally{busy=false;updateControlAvailability();}
}
async function refreshLive(){
  if(state.mode==='demo'){demoState();render();return;}
  const ctx={...state},gen=connectionGeneration;
  if(String(await request('eth_chainId')).toLowerCase()!==SEPOLIA)throw Error('Wrong network. Reconnect on Sepolia.');
  const account=(await request('eth_accounts'))?.[0]?.toLowerCase();
  if(account!==ctx.account)throw Error('Wallet changed. Reconnect.');
  const snapshot=await readContract(ctx.address,ctx.account,ctx.interval);
  if(gen===connectionGeneration&&state.mode==='live') {state=snapshot;render();}
}
async function send(method,args,value,meta){
  if(!liveReady||state.mode!=='live')throw Error('Reconnect to Sepolia before sending.');
  const ctx={...state},gen=connectionGeneration;
  if(String(await request('eth_chainId')).toLowerCase()!==SEPOLIA)throw Error('Wrong network. Payments are allowed only on Sepolia.');
  if((await request('eth_accounts'))?.[0]?.toLowerCase()!==ctx.account)throw Error('Your account changed.');
  if(method!=='payWorkers'&&!canManage())throw Error('Only the contract owner can perform this action.');
  if(gen!==connectionGeneration)throw Error('Wallet connection changed.');
  const tx={from:ctx.account,to:ctx.address,data:callData(method,...args)};
  if(value!=null)tx.value=quantity(value);
  await request('eth_estimateGas',[tx]);
  if(gen!==connectionGeneration||String(await request('eth_chainId')).toLowerCase()!==SEPOLIA||(await request('eth_accounts'))?.[0]?.toLowerCase()!==ctx.account)throw Error('Wallet state changed before sending.');
  const hash=await request('eth_sendTransaction',[tx]);
  if(!/^0x[0-9a-f]{64}$/i.test(hash))throw Error('Wallet did not return a valid transaction hash.');
  recordLive(ctx,meta.type,meta.detail,meta.amount,hash,'Pending');
  if(state.mode==='live'&&state.address===ctx.address){state.activity=getLiveActivity(ctx.address);renderActivity();}
  toast('Transaction submitted. Waiting for a Sepolia confirmation…');
  for(let i=0;i<40;i++){
    if(gen!==connectionGeneration)throw Error('Transaction submitted. Wallet connection changed; check the transaction in your wallet.');
    let receipt;
    try { receipt=await request('eth_getTransactionReceipt',[hash]); } catch { break; }
    if(receipt){
      const success=receipt.status==='0x1';
      recordLive(ctx,meta.type,meta.detail,meta.amount,hash,success?'Confirmed':'Failed');
      await refreshLive().catch(()=>{if(state.mode==='live'){state.activity=getLiveActivity(ctx.address);renderActivity();}});
      if(!success)throw Error('Transaction reverted. No successful payroll change was made.');
      return {confirmed:true};
    }
    await new Promise(resolve=>setTimeout(resolve,2500));
  }
  toast('Transaction is pending. Check the transaction link in Activity.');
  return {confirmed:false};
}
function openAction(type,address){
  if(busy)return;
  const worker=address?state.workers.find(w=>w.address===address):null;
  if(type!=='pay'&&!canManage()){toast('Only the contract owner can perform this action.',true);return;}
  action={type,worker,mode:state.mode,address:state.address,account:state.account};
  const fields=$('dialogFields'),title=$('dialogTitle');$('dialogError').hidden=true;
  $('dialogKicker').textContent=state.mode==='demo'?'DEMO WORKSPACE':'SEPOLIA TESTNET';
  const info=state.mode==='demo'?'This change is simulated.':'Your wallet will show the transaction for approval. Test ETH only.';
  if(type==='add'||type==='edit'){
    if(type==='edit'&&!worker)return;
    title.textContent=type==='add'?'Add a worker':'Update worker';
    fields.innerHTML='<div class="dialog-fields">'+(state.mode==='demo'?'<div><label for="workerName">Display name (optional)</label><input id="workerName" class="field" maxlength="60" value="'+escape(worker?.name||'')+'" placeholder="Demo worker"></div>':'')+'<div><label for="workerAddress">Ethereum wallet address</label><input id="workerAddress" class="field" value="'+escape(worker?.address||'')+'" placeholder="0x…" required autocomplete="off" spellcheck="false" '+(worker?'readonly':'')+'></div><div><label for="salaryInput">Monthly salary (ETH)</label><input id="salaryInput" class="field" value="'+(worker?escape(exactEth(worker.salary)):'')+'" placeholder="0.25" inputmode="decimal" required></div></div><p class="notice">'+(worker?'Updating salary resets the last-paid timestamp and restarts the payment interval. ':'The first payment becomes eligible after the configured interval. ')+info+'</p>';
    $('confirmAction').textContent=worker?'Update worker':'Register worker';
  } else if(type==='deposit'){
    title.textContent='Deposit funds';fields.innerHTML='<label for="depositInput">Amount (ETH)</label><input id="depositInput" class="field" placeholder="0.5" inputmode="decimal" required><p class="notice">'+info+' The original contract does not provide a withdrawal function.</p>';$('confirmAction').textContent='Deposit';
  } else if(type==='remove'){
    if(!worker)return;title.textContent='Remove worker';fields.innerHTML='<div class="dialog-summary">Remove <strong>'+escape(worker.name||worker.address)+'</strong> from payroll? This deletes its scheduled salary from the contract.</div><p class="notice">'+info+'</p>';$('confirmAction').textContent='Remove worker';
  } else if(type==='pay'){
    const due=dueWorkers(),total=sum(due);title.textContent='Run payroll';fields.innerHTML='<div class="dialog-summary"><strong>'+due.length+' eligible worker'+(due.length===1?'':'s')+'</strong><p>Total to distribute: <strong>'+escape(formatEth(total))+'</strong></p><p>Available balance: '+escape(formatEth(state.balance))+'</p></div><p class="notice">'+info+' The contract pays all workers who meet the interval. If any transfer fails, the entire transaction reverts.</p>';$('confirmAction').textContent='Distribute salaries';
  }
  $('actionDialog').showModal();
}
async function perform(e){
  e.preventDefault();if(busy||!action)return;
  $('dialogError').hidden=true;
  const {type,worker}=action;
  if(action.mode!==state.mode||action.address!==state.address||action.account!==state.account){$('dialogError').textContent='Workspace changed. Close this dialog and try again.';$('dialogError').hidden=false;return;}
  busy=true;$('confirmAction').disabled=true;$('cancelDialog').disabled=true;$('closeDialog').disabled=true;updateControlAvailability();
  try{
    if(state.mode==='demo')demoState();
    let result={confirmed:true};
    if(type==='add'||type==='edit'){
      const address=$('workerAddress').value.trim().toLowerCase(),salary=parseEth($('salaryInput').value);
      if(!addressOK(address))throw Error('Enter a valid non-zero Ethereum wallet address.');
      if(type==='add'&&state.workers.some(w=>w.address.toLowerCase()===address))throw Error('Worker is already registered. Use Edit instead.');
      if(state.mode==='demo'){
        const name=$('workerName').value.trim();
        const entry={address,name,salary:salary.toString(),lastPaid:state.clock};
        if(type==='edit')demo.workers=demo.workers.map(w=>w.address===address?entry:w);
        else demo.workers.push(entry);
        addDemoActivity(type==='edit'?'Worker updated':'Worker registered',name||short(address),salary);saveDemo();
      } else result=await send('setWorker',[addrWord(address),word(salary)],null,{type:type==='edit'?'Worker updated':'Worker registered',detail:short(address),amount:salary});
    } else if(type==='deposit'){
      const amount=parseEth($('depositInput').value);
      if(state.mode==='demo'){demo.balance=(state.balance+amount).toString();addDemoActivity('Deposit','Simulated contract funding',amount);saveDemo();}
      else result=await send('deposit',[],amount,{type:'Deposit',detail:'Contract funding',amount});
    } else if(type==='remove'){
      if(state.mode==='demo'){demo.workers=demo.workers.filter(w=>w.address!==worker.address);addDemoActivity('Worker removed',worker.name||short(worker.address),null);saveDemo();}
      else result=await send('removeWorker',[addrWord(worker.address)],null,{type:'Worker removed',detail:short(worker.address),amount:null});
    } else if(type==='pay'){
      if(state.mode==='live')await refreshLive();
      const due=dueWorkers(),total=sum(due);
      if(!due.length)throw Error('No workers are eligible for payment yet.');
      if(state.balance<total)throw Error('Insufficient contract balance. Deposit more funds first.');
      if(state.mode==='demo'){
        demo.balance=(state.balance-total).toString();
        const paid=new Set(due.map(w=>w.address));
        demo.workers=demo.workers.map(w=>paid.has(w.address)?{...w,lastPaid:state.clock}:w);
        addDemoActivity('Payroll',due.length+' workers paid',total);saveDemo();
      } else result=await send('payWorkers',[],null,{type:'Payroll',detail:'Triggered eligible worker payments',amount:null});
    }
    $('actionDialog').close();action=null;
    if(result.confirmed)toast(state.mode==='demo'?'Demo action completed.':'Transaction confirmed on Sepolia.');
  }catch(err){$('dialogError').textContent=errText(err);$('dialogError').hidden=false;}
  finally{busy=false;$('confirmAction').disabled=false;$('cancelDialog').disabled=false;$('closeDialog').disabled=false;updateControlAvailability();}
}
function downloadActivity(){
  const cell=v=>'"'+String(v??'').replace(/"/g,'""').replace(/^[=+\-@]/,"'$&")+'"';
  const rows=[['Time','Action','Details','Amount ETH','Transaction','Status'],...state.activity.map(a=>[new Date(a.at*1000).toISOString(),a.type,a.detail,a.amount==null?'':exactEth(BigInt(a.amount)),a.hash||'',a.status||'Simulated'])];
  const blob=new Blob([rows.map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='smartpay-'+state.mode+'-activity.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
document.addEventListener('click',e=>{const button=e.target.closest('[data-action]');if(button&&!button.disabled)openAction(button.dataset.action,button.dataset.address);});
$('actionForm').addEventListener('submit',perform);
$('actionDialog').addEventListener('cancel',e=>{if(busy)e.preventDefault();});
function close(){if(!busy){$('actionDialog').close();action=null;}}
$('closeDialog').addEventListener('click',close);$('cancelDialog').addEventListener('click',close);
$('searchWorkers').addEventListener('input',renderWorkers);
$('demoAdvance').addEventListener('click',()=>{if(state.mode==='demo'&&!busy){demo.clockOffset+=MONTH;saveDemo();toast('Demo clock advanced by 30 days.');}});
$('resetDemo').addEventListener('click',()=>{if(state.mode==='demo'&&!busy&&confirm('Reset demo workers, balance and activity?')){demo=seed();saveDemo();toast('Demo reset.');}});
$('connectWallet').addEventListener('click',()=>{if(state.mode==='live'){$('settings').scrollIntoView({behavior:'smooth'});}else connect();});
$('activateLive').addEventListener('click',connect);
$('activateDemo').addEventListener('click',()=>{if(!busy){showDemo();toast('Switched to demo.');}});
$('useOriginal').addEventListener('click',()=>{$('contractAddress').value=ORIGINAL;});
$('refresh').addEventListener('click',async()=>{if(busy)return;busy=true;updateControlAvailability();try{await refreshLive();toast('Payroll data refreshed.');}catch(e){if(state.mode==='live'){liveReady=false;}toast(errText(e),true);}finally{busy=false;updateControlAvailability();}});
$('exportActivity').addEventListener('click',downloadActivity);
document.querySelectorAll('[data-nav]').forEach(a=>a.addEventListener('click',()=>{document.querySelectorAll('[data-nav]').forEach(x=>x.classList.toggle('active',x===a));}));
$('contractAddress').value=config.address||'';$('contractCycle').value=String(config.cycle===60?60:MONTH);
demoState();render();
setInterval(()=>{if(!busy&&state.mode==='demo'){demoState();render();}},15000);
