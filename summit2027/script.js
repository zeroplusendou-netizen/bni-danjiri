'use strict';
const toggle=document.querySelector('.menu-toggle'),nav=document.querySelector('#nav');
toggle.addEventListener('click',()=>{const open=toggle.getAttribute('aria-expanded')==='true';toggle.setAttribute('aria-expanded',String(!open));nav.classList.toggle('open',!open);});
nav.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{toggle.setAttribute('aria-expanded','false');nav.classList.remove('open');}));
document.addEventListener('keydown',e=>{if(e.key==='Escape'){toggle.setAttribute('aria-expanded','false');nav.classList.remove('open');}});
const form=document.querySelector('#application-form'),review=document.querySelector('#review'),complete=document.querySelector('#complete'),list=document.querySelector('#review-list'),phone=document.querySelector('#phone');
const labels={name:'お名前',company:'貴社名・屋号',business:'仕事内容',email:'メールアドレス',phone:'電話番号',referrer:'ご紹介者',interest:'参加を通じて期待すること',challenge:'現在の課題・つながりたい業種',note:'備考・ご質問'};
phone.addEventListener('input',()=>phone.setCustomValidity(''));
form.addEventListener('submit',event=>{
  event.preventDefault();
  const digits=phone.value.normalize('NFKC').replace(/[^0-9]/g,'');
  if(digits.length<10||digits.length>15){phone.setCustomValidity('電話番号を10〜15桁で入力してください。');phone.reportValidity();return;}
  phone.setCustomValidity('');
  if(!form.reportValidity())return;
  const data=new FormData(form);
  list.replaceChildren();
  for(const field of Object.keys(labels)){
    const term=document.createElement('dt'),description=document.createElement('dd');
    term.textContent=labels[field];description.textContent=String(data.get(field)||'').trim()||'未入力';
    list.append(term,description);
  }
  form.hidden=true;review.hidden=false;review.focus({preventScroll:true});review.scrollIntoView({block:'start',behavior:'smooth'});
});
document.querySelector('#edit').addEventListener('click',()=>{review.hidden=true;form.hidden=false;document.querySelector('#name').focus({preventScroll:true});form.scrollIntoView({block:'start',behavior:'smooth'});});
const finish=document.querySelector('#finish');
let submitting=false;
finish.addEventListener('click',()=>{
  if(submitting)return;
  form.hidden=false;
  if(!form.reportValidity()){review.hidden=true;return;}
  submitting=true;finish.disabled=true;document.querySelector('#edit').disabled=true;
  form.hidden=true;review.hidden=true;complete.hidden=false;
  complete.focus({preventScroll:true});complete.scrollIntoView({block:'center',behavior:'smooth'});
  HTMLFormElement.prototype.submit.call(form);
});
window.addEventListener('pageshow',()=>{
  if(submitting){submitting=false;finish.disabled=false;document.querySelector('#edit').disabled=false;complete.hidden=true;review.hidden=false;}
});
const floating=document.querySelector('.mobile-cta'),apply=document.querySelector('#apply');
const heroSection=document.querySelector('.hero');
function updateFloating(){
  const viewportHeight=window.innerHeight;
  const visible=element=>{const rect=element.getBoundingClientRect();return rect.bottom>1&&rect.top<viewportHeight-1;};
  floating.classList.toggle('hide',visible(heroSection)||visible(apply));
}
if('IntersectionObserver' in window){
  const observer=new IntersectionObserver(updateFloating,{threshold:0});
  observer.observe(heroSection);observer.observe(apply);
}else{window.addEventListener('scroll',updateFloating,{passive:true});}
window.addEventListener('resize',updateFloating,{passive:true});
updateFloating();

form.querySelector('button[type="submit"]').disabled=false;

// Only animate when motion is welcome and the browser supports viewport observation.
const motionQuery=window.matchMedia('(prefers-reduced-motion: reduce)');
const revealNodes=[...document.querySelectorAll('[data-reveal]')];
let revealObserver;
function initReveal(){
  if(revealObserver)revealObserver.disconnect();
  revealNodes.forEach(el=>el.classList.remove('reveal-ready'));
  if(motionQuery.matches||!('IntersectionObserver' in window)) return;
  revealObserver=new IntersectionObserver(entries=>{
    for(const entry of entries){
      if(entry.isIntersecting){
        entry.target.classList.add('in-view');
        revealObserver.unobserve(entry.target);
      }
    }
  },{rootMargin:'0px 0px 32px 0px',threshold:0.035});
  revealNodes.forEach(el=>{
    if(el.classList.contains('in-view'))return;
    // Above-the-fold content is immediately visible.
    if(el.getBoundingClientRect().top < window.innerHeight * .95){el.classList.add('in-view');return;}
    el.classList.add('reveal-ready');
    revealObserver.observe(el);
  });
}
initReveal();
if(motionQuery.addEventListener)motionQuery.addEventListener('change',initReveal);
const progress=document.querySelector('.scroll-progress i');
let ticking=false;
function updateProgress(){
  const total=document.documentElement.scrollHeight-window.innerHeight;
  const fraction=total>0?Math.min(1,Math.max(0,window.scrollY/total)):0;
  progress.style.transform='scaleX('+fraction+')';
  ticking=false;
}
function queueProgress(){if(!ticking){ticking=true;requestAnimationFrame(updateProgress);}}
window.addEventListener('scroll',queueProgress,{passive:true});
window.addEventListener('resize',queueProgress,{passive:true});
updateProgress();
if('ResizeObserver' in window)new ResizeObserver(queueProgress).observe(document.body);

// A visitor chooses their own business purpose and can explicitly transfer it to the form.
const themes={
  customers:{title:'あなたの強みを、必要とする人に届ける。',copy:'自社のサービスを紹介したい相手や、顧客層が重なる異業種の事業者との対話から、紹介・仕事の可能性を探しましょう。',examples:'新規顧客・相互紹介・販路開拓',interest:'新規顧客・仕事につながる出会い',challenge:'新規顧客・相互紹介・販路開拓について、つながりを見つけたい。'},
  partners:{title:'強みを掛け合わせ、新たな価値をつくる。',copy:'自社だけでは対応できなかった依頼や、これから始めたい企画を共有して、一緒に提案できるパートナーを探しましょう。',examples:'相互補完・共同提案・協業企画',interest:'協業・ビジネスパートナー',challenge:'相互補完・共同提案・協業企画について相談したい。'},
  growth:{title:'今の課題を、成長のきっかけに変える。',copy:'売上、集客、コスト、経営体制などの悩みを言葉にして、各分野の専門性や異なる視点から新しい解決策を探しましょう。',examples:'経営戦略・集客・経費削減',interest:'事業の課題解決・新しいアイデア',challenge:'経営戦略・集客・経費削減など、事業成長につながる相談をしたい。'},
  network:{title:'多様な経営者の視点から、可能性を広げる。',copy:'異業種の経営者が重ねてきた経験や考え方に触れ、これからの事業や自分自身の次の挑戦を考える機会にしましょう。',examples:'異業種交流・経営のヒント・新しい視点',interest:'経営者同士の交流',challenge:'異業種の経営者と交流し、新しい視点を得たい。'}
};
let selectedTheme='customers';
let autoChallenge='';
const matchOptions=[...document.querySelectorAll('.match-option')];
const resultPanel=document.querySelector('.match-result');
matchOptions.forEach(button=>button.addEventListener('click',()=>{
  selectedTheme=button.dataset.match;
  const theme=themes[selectedTheme];
  matchOptions.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
  document.querySelector('#match-result-title').textContent=theme.title;
  document.querySelector('#match-result-copy').textContent=theme.copy;
  document.querySelector('#match-result-examples').textContent=theme.examples;
  resultPanel.classList.remove('changed');
  requestAnimationFrame(()=>resultPanel.classList.add('changed'));
}));
const matchApply=document.querySelector('#match-apply');
matchApply.addEventListener('click',()=>{
  const theme=themes[selectedTheme];
  const interest=document.querySelector('#interest'),challenge=document.querySelector('#challenge');
  if(review.hidden===false){review.hidden=true;form.hidden=false;}
  if(submitting)return;
  interest.value=theme.interest;
  if(!challenge.value.trim()||challenge.value===autoChallenge){challenge.value=theme.challenge;autoChallenge=theme.challenge;}
  apply.scrollIntoView({block:'start',behavior:motionQuery.matches?'auto':'smooth'});
});
