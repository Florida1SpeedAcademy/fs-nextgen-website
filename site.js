(()=>{'use strict';
const menuButton=document.querySelector('.menu-toggle');const menu=document.querySelector('.site-nav');
if (menu) {
  const coachLogin = document.createElement('a');
  coachLogin.href = '/drill-video.html?staff=1';
  coachLogin.textContent = 'Coach Login';
  if (location.pathname === '/drill-video.html' && new URLSearchParams(location.search).has('staff')) {
    coachLogin.setAttribute('aria-current', 'page');
    coachLogin.classList.add('is-active');
  }
  const primaryAction = menu.querySelector('.nav-donate');
  menu.insertBefore(coachLogin, primaryAction);
}
if(menuButton&&menu){menuButton.addEventListener('click',()=>{const expanded=menuButton.getAttribute('aria-expanded')==='true';menuButton.setAttribute('aria-expanded',String(!expanded));menuButton.setAttribute('aria-label',expanded?'Open menu':'Close menu');menu.classList.toggle('open',!expanded)});for(const link of menu.querySelectorAll('a'))link.addEventListener('click',()=>{menu.classList.remove('open');menuButton.setAttribute('aria-expanded','false')});window.addEventListener('keydown',e=>{if(e.key==='Escape'){menu.classList.remove('open');menuButton.setAttribute('aria-expanded','false')}});}
const year=document.getElementById('year');if(year)year.textContent=String(new Date().getFullYear());
const email='floridaspeedacademy@gmail.com';
function openEmail(subject,body,status){const url=`mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;if(status)status.textContent='Your email application should open. Press Send to deliver your message. Nothing has been submitted automatically.';window.location.href=url;}
for(const form of document.querySelectorAll('form[data-mailto-subject]')){
 form.addEventListener('submit',e=>{e.preventDefault();if(!form.reportValidity())return;const entries=Array.from(new FormData(form).entries()).filter(([key])=>key);const lines=entries.map(([key,val])=>`${key}: ${val}`);const status=form.querySelector('.form-message');openEmail(form.dataset.mailtoSubject,`Hello FS NextGen,\n\n${lines.join('\n')}\n\nPlease let me know the next steps.\n`,status)});
}
const params=new URLSearchParams(location.search);const program=document.getElementById('program-select');if(program){const match={'track':'Track & Field — $225 registration','full':'Track & Field — $225 registration','indoor':'Track & Field — $225 registration','outdoor':'Track & Field — $225 registration','7v7':'Underdog Mentality 7v7'}[params.get('program')];if(match)program.value=match;}
const uniformGroup=document.getElementById('uniform-group');if(uniformGroup&&params.get('group')==='girls')uniformGroup.selectedIndex=1;
// Fan gear: order inquiry only. No price or payment is collected.
const bag=[];const products=[...document.querySelectorAll('.shop-item')];const inquiryItems=document.getElementById('inquiry-items');const send=document.getElementById('submit-inquiry');
function refresh(){if(!inquiryItems)return;inquiryItems.replaceChildren();if(!bag.length)inquiryItems.textContent='No fan gear selected yet.';bag.forEach((it,i)=>{const line=document.createElement('div');line.className='inquiry-line';const detail=document.createElement('div');const b=document.createElement('b');b.textContent=it.name;const small=document.createElement('div');small.style.color='#9dafc5';small.textContent=`${it.color} · ${it.size} · Qty ${it.qty}`;detail.append(b,small);const remove=document.createElement('button');remove.type='button';remove.textContent='Remove';remove.addEventListener('click',()=>{bag.splice(i,1);refresh()});line.append(detail,remove);inquiryItems.append(line)});send.disabled=!bag.length;}
for(const card of products){
 const chooser=card.querySelector('.fan-color');const photo=card.querySelector('.shop-img img');const original=photo.getAttribute('src');
 const pref=(()=>{if(original.includes('run-fsn-run-'))return 'run-fsn-run-';if(original.includes('short-sleeve-hoodie-'))return 'short-sleeve-hoodie-';if(original.includes('pullover-hoodie-'))return 'pullover-hoodie-';return null})();
 chooser.addEventListener('change',()=>{if(pref){const color={'Royal Blue':'royal-blue','Yellow':'yellow','Graphite':'graphite'}[chooser.value];if(color)photo.src='assets/store/'+pref+color+'.jpg';}});
 card.querySelector('.add-inquiry').addEventListener('click',()=>{const size=card.querySelector('.fan-size').value;const qty=Number(card.querySelector('.fan-qty').value);if(!size){card.querySelector('.fan-size').focus();alert('Choose a size first.');return;}if(!Number.isInteger(qty)||qty<1||qty>20){alert('Choose a quantity from 1 to 20.');return;}bag.push({name:card.dataset.product,color:card.querySelector('.fan-color').value,size,qty});refresh();const i=document.querySelector('#inquiry');if(i)i.scrollIntoView({behavior:'smooth',block:'start'});});}
if(send){send.addEventListener('click',()=>{if(!bag.length)return;const name=document.getElementById('buyer-name').value.trim();const emailInput=document.getElementById('buyer-email');if(!name){document.getElementById('buyer-name').focus();return;}if(!emailInput.value||!emailInput.checkValidity()){emailInput.focus();return;}const body=`Hello FS NextGen,\n\nPlease confirm prices and availability for these fan gear items:\n\n${bag.map((it,i)=>`${i+1}. ${it.name}\nColor: ${it.color}\nSize: ${it.size}\nQuantity: ${it.qty}`).join('\n\n')}\n\nCustomer: ${name}\nEmail: ${emailInput.value}\n\nThis is an order inquiry, NOT a payment. Please confirm next steps.`;openEmail('FS NextGen Fan Gear Inquiry — '+name,body);});document.getElementById('clear-inquiry').addEventListener('click',()=>{bag.length=0;refresh()});refresh();}
})();

(()=>{const input=document.getElementById('athlete-search');const filter=document.getElementById('athlete-filter');if(!input||!filter)return;const cards=[...document.querySelectorAll('.athlete-card')];const label=document.getElementById('athlete-result-count');const empty=document.getElementById('athlete-no-matches');function update(){let n=0;const query=input.value.trim().toLowerCase();const group=filter.value;cards.forEach(card=>{let show=(!query||card.dataset.name.includes(query))&&(group==='all'||card.dataset.group===group);card.hidden=!show;if(show)n++});label.textContent=`Showing ${n} athlete${n===1?'':'s'}`;empty.hidden=n!==0;}input.addEventListener('input',update);filter.addEventListener('change',update);})();
