import './style.css';
import { supabase } from './supabase.js';

const $ = (s, root=document) => root.querySelector(s);
const money = n => new Intl.NumberFormat('en-KE',{style:'currency',currency:'KES',maximumFractionDigits:0}).format(Number(n)||0);
const today = () => new Date().toISOString().slice(0,10);
const uid = () => crypto.randomUUID();
async function requestMpesaPayment({ phone, amount, customer, service }) {
  const response = await fetch('/.netlify/functions/mpesa', {
    method: 'POST',
    headers: {'Content-Type':'application/json'},
    body: JSON.stringify({
      phone,
      amount,
      accountReference: data.business.name,
      transactionDescription: `${service} - ${customer || 'Walk-in'}`
    })
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'M-Pesa payment could not be started.');
  return result;
}
const seed = {
  business: {name:'Glow Studio', category:'Salon', phone:'+254 700 000 000'},
  customers: [
    {id:uid(),name:'Amina Wanjiku',phone:'+254 712 345 678',notes:'Prefers afternoon appointments'},
    {id:uid(),name:'Brian Otieno',phone:'+254 723 456 789',notes:''},
    {id:uid(),name:'Faith Njeri',phone:'+254 734 567 890',notes:'Regular customer'}
  ],
  services: [
    {id:uid(),name:'Wash & Blow Dry',price:1200,duration:45},
    {id:uid(),name:'Knotless Braids',price:4500,duration:180},
    {id:uid(),name:'Haircut',price:500,duration:30},
    {id:uid(),name:'Manicure',price:1000,duration:45}
  ],
  appointments: [],
  sales: [
    {id:uid(),customer:'Amina Wanjiku',service:'Wash & Blow Dry',total:1200,method:'mpesa',date:today()},
    {id:uid(),customer:'Brian Otieno',service:'Haircut',total:500,method:'cash',date:today()}
  ],
  expenses: [{id:uid(),description:'Hair products',amount:1800,date:today()}]
};
let activeBusinessId = localStorage.getItem('bizpilot-active-business');
let data = load();
let active = 'dashboard';
let supabaseUser = null;
let authReady = !supabase;
let businesses = [];
let activeSubscription = null;

function load(){
  const key = activeBusinessId ? `bizpilot-demo:${activeBusinessId}` : 'bizpilot-demo';
  try { return JSON.parse(localStorage.getItem(key)) || structuredClone(seed); }
  catch { return structuredClone(seed); }
}
function save(){
  const key = activeBusinessId ? `bizpilot-demo:${activeBusinessId}` : 'bizpilot-demo';
  localStorage.setItem(key,JSON.stringify(data));
}
function escapeHtml(s=''){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function trialLabel(){
  if(!supabaseUser) return supabase?'SUPABASE CONFIGURED':'DEMO MODE';
  if(!activeSubscription) return 'TRIAL STATUS UNAVAILABLE';
  if(activeSubscription.status==='trialing'){
    const days=Math.max(0,Math.ceil((Date.parse(activeSubscription.trial_ends_at)-Date.now())/86400000));
    return days?`${days} DAYS LEFT IN FREE TRIAL`:'FREE TRIAL ENDED';
  }
  return activeSubscription.status==='active'?'SUBSCRIPTION ACTIVE':activeSubscription.status.toUpperCase();
}
function trialDescription(){
  if(!supabaseUser) return 'Connect Supabase to enable accounts and activate 60-day business trials.';
  if(!activeSubscription) return 'Trial dates are unavailable. Apply the BizPilot trial migration to your Supabase project.';
  if(activeSubscription.status==='trialing'){
    const end=new Date(activeSubscription.trial_ends_at);
    const days=Math.max(0,Math.ceil((end.getTime()-Date.now())/86400000));
    return days
      ? `Your 60-day free trial has ${days} day${days===1?'':'s'} remaining and ends on ${end.toLocaleDateString()}.`
      : 'Your 60-day free trial has ended.';
  }
  return `Current plan: ${activeSubscription.plan}. Status: ${activeSubscription.status}.`;
}
function shell(){
  if(supabase && !authReady) {
    $('#app').innerHTML = '<div class="auth-loading"><div class="brand-mark">B</div><p>Loading BizPilot...</p></div>';
    return;
  }
  if(supabase && !supabaseUser) {
    renderAuth();
    return;
  }
  $('#app').innerHTML = `
  <div class="app-shell">
    <aside class="sidebar" id="sidebar">
      <div class="brand"><div class="brand-mark">B</div><div><b>bizpilot</b><small>BUSINESS, UNDER CONTROL</small></div></div>
      <button class="workspace" data-action="switch-business"><span class="avatar">${escapeHtml(data.business.name.slice(0,1).toUpperCase())}</span><div><b>${escapeHtml(data.business.name)}</b><small>${businesses.length ? 'Switch workspace' : 'Workspace'}</small></div><span class="chevron">⌄</span></button>
      <div class="nav-label">WORKSPACE</div>
      <nav>
        ${navItem('dashboard','▦','Overview')}
        ${navItem('appointments','▣','Appointments')}
        ${navItem('customers','♙','Customers')}
        ${navItem('services','✧','Services')}
        ${navItem('sales','↗','Sales')}
        ${navItem('expenses','⇩','Expenses')}
        ${navItem('reports','▥','Reports')}
      </nav>
      <div class="sidebar-bottom">
        <div class="help-card"><div class="help-icon">✦</div><b>Need a hand?</b><p>Make your business run smoother with BizPilot.</p><a href="mailto:hello@bizpilot.example">Contact support ↗</a></div>
        <button class="nav-button" data-action="settings"><span>⚙</span> Settings</button>
        <button class="profile" data-action="account"><div class="avatar profile-avatar">${escapeHtml((supabaseUser?.email||'Owner').slice(0,1).toUpperCase())}</div><div><b>${escapeHtml(supabaseUser?.email||'BizPilot Owner')}</b><small>${supabaseUser?'Account':'Demo workspace'}</small></div><span class="dots">•••</span></button>
      </div>
    </aside>
    <main class="main">
      <header class="topbar"><button class="mobile-menu" id="mobile-menu">☰</button><div class="crumb">Workspace <span>/</span> <b>${title(active)}</b></div><div class="top-actions"><span class="demo-pill">${trialLabel()}</span><button class="icon-btn" title="Notifications">♧</button><div class="avatar">${escapeHtml((supabaseUser?.email||'X').slice(0,1).toUpperCase())}</div></div></header>
      <section class="content" id="view"></section>
    </main>
  </div>`;
  document.querySelectorAll('[data-nav]').forEach(b=>b.addEventListener('click',()=>go(b.dataset.nav)));
  document.querySelectorAll('[data-action="settings"]').forEach(b=>b.addEventListener('click',()=>go('settings')));
  document.querySelectorAll('[data-action="switch-business"]').forEach(b=>b.addEventListener('click',()=>action('switch-business')));
  document.querySelectorAll('[data-action="account"]').forEach(b=>b.addEventListener('click',()=>action('account')));
  $('#mobile-menu').addEventListener('click',()=>$('#sidebar').classList.toggle('open'));
  render();
}
function navItem(id,icon,label){return `<button class="nav-button ${active===id?'active':''}" data-nav="${id}"><span class="nav-icon">${icon}</span>${label}${id==='appointments'?`<i>${data.appointments.filter(a=>a.date===today()&&a.status==='Booked').length}</i>`:''}</button>`}
function title(id){return ({dashboard:'Overview',appointments:'Appointments',customers:'Customers',services:'Services',sales:'Sales',expenses:'Expenses',reports:'Reports',settings:'Settings'})[id]||'Overview'}
function go(id){active=id;shell();}
function heading(kicker,h,desc,action=''){return `<div class="page-heading"><div><div class="eyebrow">${kicker}</div><h1>${h}</h1><p>${desc}</p></div>${action}</div>`}
function btn(label,action,primary=true){return `<button class="btn ${primary?'primary':'secondary'}" data-action="${action}">${label}</button>`}
function render(){
  const v=$('#view'); if(!v)return;
  if(active==='dashboard') v.innerHTML=dashboard();
  if(active==='customers') v.innerHTML=customers();
  if(active==='services') v.innerHTML=services();
  if(active==='appointments') v.innerHTML=appointments();
  if(active==='sales') v.innerHTML=sales();
  if(active==='expenses') v.innerHTML=expenses();
  if(active==='reports') v.innerHTML=reports();
  if(active==='settings') v.innerHTML=settings();
  bind();
}
function dashboard(){
 const daySales=data.sales.filter(x=>x.date===today()).reduce((s,x)=>s+Number(x.total),0);
 const monthSales=data.sales.filter(x=>x.date?.slice(0,7)===today().slice(0,7)).reduce((s,x)=>s+Number(x.total),0);
 const dayAppts=data.appointments.filter(x=>x.date===today());
 const expenses=data.expenses.filter(x=>x.date?.slice(0,7)===today().slice(0,7)).reduce((s,x)=>s+Number(x.amount),0);
 const max=Math.max(1,...Array.from({length:7},(_,i)=>data.sales.filter(x=>x.date===new Date(Date.now()-(6-i)*86400000).toISOString().slice(0,10)).reduce((s,x)=>s+Number(x.total),0)));
 const bars=Array.from({length:7},(_,i)=>{const d=new Date(Date.now()-(6-i)*86400000);const key=d.toISOString().slice(0,10);const val=data.sales.filter(x=>x.date===key).reduce((s,x)=>s+Number(x.total),0);return `<div class="bar-col"><div class="bar-value">${val?money(val):''}</div><div class="bar" style="height:${Math.max(5,val/max*125)}px"></div><small>${d.toLocaleDateString('en-KE',{weekday:'short'})}</small></div>`}).join('');
 const dateLabel=new Date().toLocaleDateString('en-KE',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).toUpperCase();
 return `${heading(dateLabel,'Good business starts here.','Here’s what’s happening at '+escapeHtml(data.business.name)+'.',btn('+ New sale','new-sale'))}
 <div class="stats-grid">
  ${stat('Today’s sales',money(daySales),'↗','From recorded transactions')}
  ${stat('Monthly revenue',money(monthSales),'▥','This calendar month')}
  ${stat('Customers',data.customers.length,'♙','In your customer list')}
  ${stat('Today’s bookings',dayAppts.length,'▣','Appointments scheduled')}
 </div>
 <div class="dashboard-grid"><div class="panel chart-panel"><div class="panel-head"><div><h3>Sales overview</h3><p>Your sales over the last 7 days</p></div><span class="tag">LAST 7 DAYS</span></div><div class="chart-total">${money(monthSales)} <small>this month</small></div><div class="chart">${bars}</div></div>
 <div class="panel"><div class="panel-head"><div><h3>Quick actions</h3><p>Keep things moving</p></div></div><div class="quick-actions"><button data-action="new-appointment"><span class="quick-icon purple">▣</span><span><b>Book appointment</b><small>Add a customer booking</small></span><strong>›</strong></button><button data-action="new-customer"><span class="quick-icon blue">♙</span><span><b>Add customer</b><small>Grow your customer list</small></span><strong>›</strong></button><button data-action="new-sale"><span class="quick-icon green">↗</span><span><b>Record a sale</b><small>Save a new transaction</small></span><strong>›</strong></button></div></div></div>
 <div class="dashboard-grid lower-grid"><div class="panel"><div class="panel-head"><div><h3>Recent transactions</h3><p>Your latest recorded sales</p></div><button class="text-btn" data-nav="sales">View all ↗</button></div>${data.sales.slice().reverse().slice(0,5).map(s=>`<div class="list-row"><div class="list-avatar">${escapeHtml((s.customer||'W').slice(0,1))}</div><div class="list-main"><b>${escapeHtml(s.customer||'Walk-in customer')}</b><small>${escapeHtml(s.service)} · ${s.method.toUpperCase()}</small></div><strong>${money(s.total)}</strong></div>`).join('')||empty('No transactions yet')}</div>
 <div class="panel"><div class="panel-head"><div><h3>Business snapshot</h3><p>This month so far</p></div></div><div class="snapshot-line"><span>Expenses</span><b>${money(expenses)}</b></div><div class="snapshot-line"><span>Recorded sales</span><b>${money(monthSales)}</b></div><div class="snapshot-line"><span>Net after recorded expenses</span><b class="positive">${money(monthSales-expenses)}</b></div><p class="fine-print">A simple estimate based on entries in BizPilot, not an accounting statement.</p></div></div>`;
}
function stat(label,value,icon,note){return `<div class="stat-card"><div class="stat-top"><span>${label}</span><span class="stat-icon">${icon}</span></div><div class="stat-value">${value}</div><div class="stat-note">${note}</div></div>`}
function empty(msg){return `<div class="empty">${msg}</div>`}
function table(headers,rows){return `<div class="table-wrap"><table><thead><tr>${headers.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${rows||`<tr><td colspan="${headers.length}">${empty('Nothing here yet. Add your first record to get started.')}</td></tr>`}</tbody></table></div>`}
function customers(){return `${heading('YOUR PEOPLE','Customers','Keep customer details and service history in one place.',btn('+ Add customer','new-customer'))}<div class="panel"><div class="toolbar"><input class="search" id="search" placeholder="⌕  Search customers by name or phone"><span class="muted">${data.customers.length} customers</span></div><div id="customer-table">${customerRows(data.customers)}</div></div>`}
function customerRows(list){return table(['CUSTOMER','PHONE','NOTES','ADDED',''],list.map(c=>`<tr><td><div class="person-cell"><span class="list-avatar">${escapeHtml(c.name[0])}</span><b>${escapeHtml(c.name)}</b></div></td><td>${escapeHtml(c.phone||'—')}</td><td>${escapeHtml(c.notes||'—')}</td><td>Recently</td><td><button class="row-action" data-delete="customer:${c.id}">Delete</button></td></tr>`).join(''))}
function services(){return `${heading('WHAT YOU OFFER','Services','Manage your menu and pricing.',btn('+ Add service','new-service'))}<div class="panel"><div class="toolbar"><span class="muted">${data.services.length} active services</span></div>${table(['SERVICE','DURATION','PRICE',''],data.services.map(s=>`<tr><td><b>${escapeHtml(s.name)}</b></td><td>${s.duration} min</td><td><b>${money(s.price)}</b></td><td><button class="row-action" data-delete="service:${s.id}">Delete</button></td></tr>`).join(''))}</div>`}
function appointments(){return `${heading('YOUR SCHEDULE','Appointments','Keep track of bookings and what’s coming up.',btn('+ Book appointment','new-appointment'))}<div class="panel"><div class="toolbar"><input class="search" id="search" placeholder="⌕  Search by customer"><span class="muted">${data.appointments.length} bookings</span></div><div id="appointment-table">${appointmentRows(data.appointments)}</div></div>`}
function appointmentRows(list){return table(['CUSTOMER','SERVICE','DATE','TIME','STATUS',''],list.slice().sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)).map(a=>`<tr><td><b>${escapeHtml(a.customer)}</b></td><td>${escapeHtml(a.service)}</td><td>${a.date}</td><td>${a.time}</td><td><span class="status ${a.status.toLowerCase()}">${a.status}</span></td><td><button class="row-action" data-complete="${a.id}">Complete</button></td></tr>`).join(''))}
function sales(){return `${heading('MONEY IN','Sales','A clear record of the money your business brings in.',btn('+ Record sale','new-sale'))}<div class="panel"><div class="toolbar"><span class="muted">${data.sales.length} transactions recorded</span><b>Total: ${money(data.sales.reduce((s,x)=>s+Number(x.total),0))}</b></div>${table(['CUSTOMER','SERVICE','DATE','PAYMENT','AMOUNT'],data.sales.slice().reverse().map(s=>`<tr><td>${escapeHtml(s.customer||'Walk-in')}</td><td>${escapeHtml(s.service)}</td><td>${s.date}</td><td><span class="tag">${s.method.toUpperCase()}</span></td><td><b>${money(s.total)}</b></td></tr>`).join(''))}</div>`}
function expenses(){return `${heading('MONEY OUT','Expenses','Track the costs of running your business.',btn('+ Add expense','new-expense'))}<div class="panel"><div class="toolbar"><span class="muted">${data.expenses.length} expenses recorded</span><b>Total: ${money(data.expenses.reduce((s,x)=>s+Number(x.amount),0))}</b></div>${table(['DESCRIPTION','DATE','AMOUNT',''],data.expenses.slice().reverse().map(e=>`<tr><td>${escapeHtml(e.description)}</td><td>${e.date}</td><td><b>${money(e.amount)}</b></td><td><button class="row-action" data-delete="expense:${e.id}">Delete</button></td></tr>`).join(''))}</div>`}
function reports(){const rev=data.sales.reduce((s,x)=>s+Number(x.total),0),cost=data.expenses.reduce((s,x)=>s+Number(x.amount),0);return `${heading('KNOW YOUR NUMBERS','Reports','A simple view of recorded business activity.',`<button class="btn secondary" data-action="export">↓ Export CSV</button>`)}<div class="stats-grid">${stat('Total sales',money(rev),'↗','All recorded transactions')}${stat('Total expenses',money(cost),'⇩','All recorded expenses')}${stat('Net after expenses',money(rev-cost),'◎','Sales minus recorded expenses')}${stat('Appointments',data.appointments.length,'▣','All bookings')}</div><div class="panel"><div class="panel-head"><div><h3>Service performance</h3><p>Sales grouped by service</p></div></div>${table(['SERVICE','TRANSACTIONS','REVENUE'],[...new Set(data.sales.map(x=>x.service))].map(n=>{const rows=data.sales.filter(x=>x.service===n);return `<tr><td>${escapeHtml(n)}</td><td>${rows.length}</td><td><b>${money(rows.reduce((s,x)=>s+Number(x.total),0))}</b></td></tr>`}).join(''))}</div><p class="fine-print">Reports include only information entered into BizPilot. This is not a substitute for formal accounting or tax records.</p>`}
function settings(){return `${heading('PREFERENCES','Settings','Manage your business workspace.')}<div class="panel settings-panel"><h3>Business profile</h3><form id="settings-form" class="form-grid"><label>Business name<input name="name" required value="${escapeHtml(data.business.name)}"></label><label>Business category<select name="category"><option ${data.business.category==='Salon'?'selected':''}>Salon</option><option ${data.business.category==='Barbershop'?'selected':''}>Barbershop</option><option ${data.business.category==='Beauty studio'?'selected':''}>Beauty studio</option><option ${data.business.category==='Other'?'selected':''}>Other</option></select></label><label>Phone number<input name="phone" value="${escapeHtml(data.business.phone||'')}"></label><div class="form-actions"><button class="btn primary">Save changes</button></div></form><hr><h3>Plan and trial</h3><p class="muted">${escapeHtml(trialDescription())}</p><p class="fine-print">The trial starts when this business workspace is created. Your account remains the business owner.</p><hr><h3>Workspace mode</h3><p class="muted">This starter currently saves sample and newly entered customer, service, appointment, sales, and expense records in this browser only. Configure tenant-scoped database storage before using it with real customer information.</p><button class="btn secondary" data-action="reset">Reset demo data</button></div>`}
function bind(){
 $('#view').querySelectorAll('[data-nav]').forEach(b=>b.addEventListener('click',()=>go(b.dataset.nav)));
 $('#view').querySelectorAll('[data-action]').forEach(b=>b.addEventListener('click',()=>action(b.dataset.action)));
 $('#view').querySelectorAll('[data-delete]').forEach(b=>b.addEventListener('click',()=>remove(b.dataset.delete)));
 $('#view').querySelectorAll('[data-complete]').forEach(b=>b.addEventListener('click',()=>{const a=data.appointments.find(x=>x.id===b.dataset.complete);if(a){a.status='Completed';save();render()}}));
 const search=$('#search');if(search)search.addEventListener('input',()=>{const q=search.value.toLowerCase();if(active==='customers')$('#customer-table').innerHTML=customerRows(data.customers.filter(c=>(c.name+c.phone).toLowerCase().includes(q)));if(active==='appointments')$('#appointment-table').innerHTML=appointmentRows(data.appointments.filter(a=>(a.customer+a.service).toLowerCase().includes(q)))});
 const sf=$('#settings-form');if(sf)sf.addEventListener('submit',async e=>{
  e.preventDefault();
  const f=new FormData(sf);
  data.business={...data.business,name:f.get('name'),category:f.get('category'),phone:f.get('phone')};
  save();
  if(supabase && activeBusinessId){
   const {error}=await supabase.from('businesses').update({name:data.business.name,category:data.business.category,phone:data.business.phone}).eq('id',activeBusinessId);
   if(error){toast(error.message||'Could not save business profile');return}
   const business=businesses.find(b=>b.id===activeBusinessId);if(business)Object.assign(business,{name:data.business.name,category:data.business.category,phone:data.business.phone});
  }
  toast('Business profile saved');shell();
 });
}
function action(a){
 if(a==='account'){
  modal('Your account',`<label>Email<input type="email" value="${escapeHtml(supabaseUser?.email||'')}" disabled></label><p class="muted">You are signed in to BizPilot.</p><button type="button" class="btn secondary" id="sign-out-button">Sign out</button>`,()=>{});
  setTimeout(()=>{const btn=$('#sign-out-button');if(btn)btn.onclick=async()=>{await supabase.auth.signOut();document.querySelector('.modal-backdrop')?.remove();}},0);
 }
 if(a==='switch-business'){
  if(!businesses.length){action('new-business');return}
  modal('Switch business',`<label>Business<select name="business">${businesses.map(b=>`<option value="${b.id}" ${b.id===activeBusinessId?'selected':''}>${escapeHtml(b.name)}</option>`).join('')}</select></label><button type="button" class="btn secondary" id="create-business-button">+ Create another business</button>`,async f=>{
   await switchBusiness(f.get('business'));
 });
  setTimeout(()=>{
   const btn=$('#create-business-button');
   if(btn)btn.onclick=()=>{document.querySelector('.modal-backdrop')?.remove();action('new-business')}
  },0);
 }
 if(a==='new-business'){
  modal('Create a business',`<label>Business name<input name="name" required placeholder="e.g. Glow Studio"></label><label>Category<select name="category"><option>Salon</option><option>Barbershop</option><option>Beauty studio</option><option>Other</option></select></label><label>Phone number<input name="phone" placeholder="+254..."></label>`,async f=>{
   if(!supabase) throw new Error('Configure Supabase to create cloud workspaces.');
   const {data:created,error}=await supabase.from('businesses').insert({name:f.get('name'),category:f.get('category'),phone:f.get('phone'),owner_id:supabaseUser.id}).select().single();
   if(error) throw error;
   await switchBusiness(created.id,created);
  });
 }
 if(a==='new-customer')modal('Add customer',`<label>Full name<input name="name" required placeholder="e.g. Mary Njeri"></label><label>Phone number<input name="phone" placeholder="+254..."></label><label>Notes<textarea name="notes" placeholder="Optional customer notes"></textarea></label>`,f=>{data.customers.push({id:uid(),name:f.get('name'),phone:f.get('phone'),notes:f.get('notes')});save();render()});
 if(a==='new-service')modal('Add service',`<label>Service name<input name="name" required placeholder="e.g. Haircut"></label><div class="form-grid"><label>Price (KSh)<input name="price" type="number" min="0" step="1" required></label><label>Duration (minutes)<input name="duration" type="number" min="5" value="30" required></label></div>`,f=>{data.services.push({id:uid(),name:f.get('name'),price:Number(f.get('price')),duration:Number(f.get('duration'))});save();render()});
 if(a==='new-appointment')modal('Book appointment',`<label>Customer<select name="customer" required>${data.customers.map(c=>`<option>${escapeHtml(c.name)}</option>`).join('')}</select></label><label>Service<select name="service" required>${data.services.map(s=>`<option>${escapeHtml(s.name)}</option>`).join('')}</select></label><div class="form-grid"><label>Date<input name="date" type="date" value="${today()}" required></label><label>Time<input name="time" type="time" value="10:00" required></label></div>`,f=>{data.appointments.push({id:uid(),customer:f.get('customer'),service:f.get('service'),date:f.get('date'),time:f.get('time'),status:'Booked'});save();render()});
 if(a==='new-sale')modal('Record a sale',`<label>Customer<select name="customer"><option value="">Walk-in customer</option>${data.customers.map(c=>`<option>${escapeHtml(c.name)}</option>`).join('')}</select></label><label>Service<select name="service" required>${data.services.map(s=>`<option value="${escapeHtml(s.name)}" data-price="${s.price}">${escapeHtml(s.name)} — ${money(s.price)}</option>`).join('')}</select></label><div class="form-grid"><label>Amount (KSh)<input name="total" id="sale-total" type="number" min="1" required value="${data.services[0]?.price||0}"></label><label>Payment method<select name="method"><option value="mpesa">M-Pesa</option><option value="cash">Cash</option><option value="card">Card</option><option value="other">Other</option></select></label></div><label id="mpesa-phone-row">Customer M-Pesa phone<input name="phone" id="mpesa-phone" type="tel" required placeholder="254712345678"></label>`,async f=>{
   const method=f.get('method');
   const sale={id:uid(),customer:f.get('customer'),service:f.get('service'),total:Number(f.get('total')),method,date:today(),paymentStatus:method==='mpesa'?'pending':'paid'};
   if(method==='mpesa'){
     try{
       await requestMpesaPayment({phone:f.get('phone'),amount:sale.total,customer:sale.customer,service:sale.service});
       data.sales.push(sale);save();render();toast('M-Pesa prompt sent. Ask the customer to enter their PIN.');
     }catch(error){toast(error.message);return false;}
   }else{
     data.sales.push(sale);save();render();
   }
 });
 if(a==='new-expense')modal('Add expense',`<label>Description<input name="description" required placeholder="e.g. Shampoo stock"></label><label>Amount (KSh)<input name="amount" type="number" min="0.01" step="0.01" required></label><label>Date<input name="date" type="date" value="${today()}" required></label>`,f=>{data.expenses.push({id:uid(),description:f.get('description'),amount:Number(f.get('amount')),date:f.get('date')});save();render()});
 if(a==='export'){const rows=[['type','date','name','service','amount','payment'],...data.sales.map(s=>['sale',s.date,s.customer,s.service,s.total,s.method]),...data.expenses.map(e=>['expense',e.date,e.description,'',e.amount,''])];const csv=rows.map(r=>r.map(x=>`"${String(x??'').replaceAll('"','""')}"`).join(',')).join('\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));const link=document.createElement('a');link.href=url;link.download='bizpilot-report.csv';link.click();URL.revokeObjectURL(url)}
 if(a==='reset'&&confirm('Reset all demo data for this workspace? This cannot be undone.')){const key=activeBusinessId?`bizpilot-demo:${activeBusinessId}`:'bizpilot-demo';localStorage.removeItem(key);data=load();shell()}
}
function modal(title,fields,onSave){
 const wrap=document.createElement('div');wrap.className='modal-backdrop';wrap.innerHTML=`<div class="modal"><div class="modal-head"><div><div class="eyebrow">BIZPILOT</div><h2>${title}</h2></div><button class="close" type="button">×</button></div><form id="modal-form" class="modal-form">${fields}<div class="modal-actions"><button type="button" class="btn secondary cancel">Cancel</button><button class="btn primary">Save</button></div></form></div>`;
 document.body.append(wrap);const close=()=>wrap.remove();$('.close',wrap).onclick=close;$('.cancel',wrap).onclick=close;wrap.addEventListener('click',e=>{if(e.target===wrap)close()});
 const method=$('select[name="method"]',wrap);const phoneRow=$('#mpesa-phone-row',wrap);if(method&&phoneRow){const toggle=()=>{phoneRow.style.display=method.value==='mpesa'?'block':'none';$('#mpesa-phone',wrap).required=method.value==='mpesa'};method.addEventListener('change',toggle);toggle()}
 $('#modal-form',wrap).onsubmit=async e=>{
  e.preventDefault();
  const submit=$('.modal-actions .primary',wrap);submit.disabled=true;submit.textContent='Please wait...';
  try{const keepOpen=await onSave(new FormData(e.currentTarget));if(keepOpen!==false)close()}
  catch(error){toast(error.message||'Could not save this entry')}
  finally{submit.disabled=false;submit.textContent='Save'}
 };
 const service=$('select[name="service"]',wrap);if(service&&$('#sale-total',wrap))service.addEventListener('change',()=>$('#sale-total',wrap).value=service.selectedOptions[0].dataset.price||0);
}
function remove(key){if(!confirm('Delete this record?'))return;const [type,id]=key.split(':');const prop={customer:'customers',service:'services',expense:'expenses'}[type];data[prop]=data[prop].filter(x=>x.id!==id);save();render()}
function toast(msg){const t=document.createElement('div');t.className='toast';t.textContent=msg;document.body.append(t);setTimeout(()=>t.remove(),2200)}

function renderAuth(){
  $('#app').innerHTML=`
  <div class="auth-page">
    <div class="auth-card">
      <div class="auth-brand"><div class="brand-mark">B</div><div><b>bizpilot</b><small>BUSINESS, UNDER CONTROL</small></div></div>
      <h1>Create your account</h1>
      <p class="muted">Sign in to manage one or more businesses.</p>
      <div class="auth-tabs"><button type="button" class="auth-tab active" data-auth-mode="signup">Create account</button><button type="button" class="auth-tab" data-auth-mode="login">Sign in</button></div>
      <form id="auth-form" class="auth-form">
        <label>Email<input name="email" type="email" autocomplete="email" required placeholder="you@business.com"></label>
        <label>Password<input name="password" type="password" autocomplete="current-password" minlength="6" required placeholder="At least 6 characters"></label>
        <button class="btn primary auth-submit">Create account</button>
      </form>
      <p id="auth-message" class="auth-message"></p>
    </div>
  </div>`;
  let mode='signup';
  document.querySelectorAll('[data-auth-mode]').forEach(button=>{
    button.onclick=()=>{
      mode=button.dataset.authMode;
      document.querySelectorAll('[data-auth-mode]').forEach(b=>b.classList.toggle('active',b===button));
      $('.auth-submit').textContent=mode==='signup'?'Create account':'Sign in';
      $('#auth-message').textContent='';
    }
  });
  $('#auth-form').onsubmit=async event=>{
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    const email=form.get('email');
    const password=form.get('password');
    const submit=$('.auth-submit');
    submit.disabled=true;
    submit.textContent=mode==='signup'?'Creating account...':'Signing in...';
    try{
      const result=mode==='signup'
        ? await supabase.auth.signUp({email,password})
        : await supabase.auth.signInWithPassword({email,password});
      if(result.error) throw result.error;
      if(mode==='signup' && result.data.user && !result.data.session){
        $('#auth-message').textContent='Check your email to confirm the account, then sign in.';
      }
    }catch(error){$('#auth-message').textContent=error.message||'Authentication failed.'}
    finally{submit.disabled=false;submit.textContent=mode==='signup'?'Create account':'Sign in'}
  };
}

async function switchBusiness(id,provided){
  if(!supabase) return;
  const selected=provided||businesses.find(b=>b.id===id);
  if(!selected) return;
  const {data:subscription,error}=await supabase.from('subscriptions')
    .select('plan,status,trial_started_at,trial_ends_at,current_period_end')
    .eq('business_id',id).maybeSingle();
  if(error) throw error;
  activeSubscription=subscription;
  if(!businesses.some(b=>b.id===id)) businesses.push(selected);
  selected.subscription=subscription;
  activeBusinessId=id;
  localStorage.setItem('bizpilot-active-business',id);
  data=load();
  data.business={name:selected.name,category:selected.category||'Salon',phone:selected.phone||''};
  save();
  shell();
  toast(`Switched to ${selected.name}`);
}

async function loadBusinesses(){
  const {data:rows,error}=await supabase.from('businesses').select('*').order('created_at',{ascending:true});
  if(error) throw error;
  businesses=rows||[];
  if(businesses.length){
    const {data:subscriptions,error:subscriptionError}=await supabase.from('subscriptions')
      .select('business_id,plan,status,trial_started_at,trial_ends_at,current_period_end')
      .in('business_id',businesses.map(b=>b.id));
    if(subscriptionError) throw subscriptionError;
    const byBusiness=new Map((subscriptions||[]).map(s=>[s.business_id,s]));
    businesses=businesses.map(b=>({...b,subscription:byBusiness.get(b.id)||null}));
    if(!businesses.some(b=>b.id===activeBusinessId)){
      activeBusinessId=businesses[0].id;
      localStorage.setItem('bizpilot-active-business',activeBusinessId);
    }
    const selected=businesses.find(b=>b.id===activeBusinessId);
    data=load();
    data.business={name:selected.name,category:selected.category||'Salon',phone:selected.phone||''};
    activeSubscription=selected.subscription;
    save();
  }else{
    activeBusinessId=null;
    activeSubscription=null;
    localStorage.removeItem('bizpilot-active-business');
  }
}

async function initializeAccount(){
  if(!supabase){
    authReady=true;
    shell();
    return;
  }
  const {data:{session}}=await supabase.auth.getSession();
  supabaseUser=session?.user||null;
  authReady=true;
  if(supabaseUser){
    try{await loadBusinesses()}
    catch(error){toast(error.message||'Could not load businesses')}
  }
  shell();
  if(supabaseUser && !businesses.length) action('new-business');
  supabase.auth.onAuthStateChange((event,user)=>{
    if(event==='INITIAL_SESSION') return;
    supabaseUser=user;
    setTimeout(async()=>{
      if(event==='SIGNED_IN' && user){
        try{await loadBusinesses()}catch(error){toast(error.message||'Could not load businesses')}
        shell();
        if(!businesses.length) action('new-business');
      }else if(event==='SIGNED_OUT'){
        businesses=[];
        activeBusinessId=null;
        activeSubscription=null;
        shell();
      }
    },0);
  });
}

initializeAccount();
