const assert = require('node:assert/strict');
const { chromium, webkit, devices } = require('playwright');
const base = 'https://bni-danjiri.jp/summit2027/';
const expectedImage = base + 'assets/ogp-invitation-20261224.jpg';
const cases = [
  { name: 'iPhone 13 / WebKit', browser: webkit, options: devices['iPhone 13'] },
  { name: 'Android / Chromium', browser: chromium, options: devices['Pixel 7'] },
  { name: 'Compact 320px / WebKit', browser: webkit, options: {...devices['iPhone 13'], viewport:{width:320,height:568}, screen:{width:320,height:568}} }
];
async function bounds(page, selector, aboveFold = false){
  const r = await page.locator(selector).first().evaluate(e=>{const b=e.getBoundingClientRect();return {x:b.x,right:b.right,y:b.y,bottom:b.bottom,h:b.height,w:b.width,iw:innerWidth,ih:innerHeight,scroll:document.documentElement.scrollWidth}});
  assert(r.w>0 && r.h>0 && r.x>=-1 && r.right<=r.iw+1 && r.scroll<=r.iw+1, selector+' overflowing '+JSON.stringify(r));
  if (aboveFold) assert(r.y>=-1 && r.bottom<=r.ih+1, selector+' outside viewport '+JSON.stringify(r));
  return r;
}
async function run(test) {
  const browser=await test.browser.launch({headless:true});
  let context;
  try {
    context=await browser.newContext({...test.options, serviceWorkers:'block'});
    let fakePost=null, resolvePost;
    const capturedPost=new Promise(resolve=>{resolvePost=resolve;});
    // NEVER transmit test form data. Intercept every non-GET/HEAD request,
    // recording the existing verified form endpoint locally and aborting the request.
    await context.route('**/*',async route=>{
      const req=route.request();
      // Stub the official LIFF SDK: never access real recipients or send a message during CI.
      if(req.method()==='GET' && req.url()==='https://static.line-scdn.net/liff/edge/2/sdk.js'){
        return route.fulfill({contentType:'application/javascript',body:`window.liff={init:async o=>{window.__liffInit=o},isLoggedIn:()=>true,isApiAvailable:name=>name==='shareTargetPicker',shareTargetPicker:async (messages,options)=>{window.__sharedCard={messages,options};window.__shareCount=(window.__shareCount||0)+1;return window.__shareCount===1?undefined:{status:'success'}}};`});
      }
      if(req.method()==='GET'||req.method()==='HEAD'){
        if(!req.url().startsWith(base)) return route.abort();
        return route.continue();
      }
      if(req.method()==='POST' && new URL(req.url()).hostname==='script.google.com' && req.url().includes('/macros/s/') && req.url().endsWith('/exec')){
        fakePost=new URLSearchParams(req.postData()||'');
        console.log('Intercepted test POST (no network): '+test.name);
        resolvePost(fakePost);
        return route.abort('blockedbyclient');
      }
      return route.abort();
    });
    const page=await context.newPage();
    const jsErrors=[];
    page.on('pageerror',e=>jsErrors.push(e.message));
    await page.goto(base+'invite.html?share=1',{waitUntil:'domcontentloaded'});
    await page.locator('#share-page').waitFor({state:'visible'});
    assert.equal(await page.locator('#gate').isVisible(),false);
    assert.equal(await page.locator('#letter-page').isVisible(),false);
    const send=page.locator('#send-line-card');
    await send.waitFor({state:'visible'});
    await page.waitForFunction(()=>!document.getElementById('send-line-card').disabled);
    await bounds(page,'.share-preview');
    await bounds(page,'#send-line-card');
    await page.locator('.share-preview img').waitFor({state:'visible'});
    await page.waitForFunction(()=>{const i=document.querySelector('.share-preview img');return i.complete&&i.naturalWidth>0});
    assert.match(await page.evaluate(()=>window.__liffInit.liffId),/^[0-9]+-[a-zA-Z0-9]+$/);
    await send.tap();
    await page.waitForFunction(()=>document.getElementById('share-status').textContent.includes('キャンセル'));
    await send.tap();
    await page.waitForFunction(()=>document.getElementById('share-status').textContent.includes('送信しました'));
    const shared=await page.evaluate(()=>window.__sharedCard);
    assert.equal(shared.messages.length,1);assert.equal(shared.messages[0].type,'flex');
    assert.equal(shared.messages[0].contents.hero.url,expectedImage);
    assert.equal(shared.messages[0].contents.hero.action.uri,base+'invite.html');
    assert.equal(shared.messages[0].contents.footer.contents[0].action.uri,base+'invite.html');
    assert.equal(shared.options.isMultiple,true);
    assert.equal(await page.locator('#share-fallback').getAttribute('href'),'https://line.me/R/share?text='+encodeURIComponent(base+'invite.html'));
    console.log('PASS '+test.name+': share screen, image, official picker mock success/cancel, both card links, fallback (NO LINE sends)');
    await page.goto(shared.messages[0].contents.hero.action.uri,{waitUntil:'domcontentloaded'});
    assert.equal(await page.locator('meta[property="og:image"]').getAttribute('content'),expectedImage);
    assert.equal(await page.locator('meta[name="twitter:image"]').getAttribute('content'),expectedImage);
    const image=await context.request.get(expectedImage); assert.equal(image.status(),200); assert.match(image.headers()['content-type'],/image\/jpeg/i);
    await bounds(page,'.open-cta',true);
    await page.getByRole('button',{name:'招待状を開封'}).tap();
    await page.locator('#letter-page').waitFor({state:'visible'});
    await page.waitForFunction(()=>document.getElementById('gate').hidden && getComputedStyle(document.getElementById('letter-page')).opacity==='1');
    await bounds(page,'.letter');
    await bounds(page,'.letter-banner');
    await bounds(page,'.event-date');
    assert.equal(await page.locator('.letter-banner img').evaluate(img=>img.complete && img.naturalWidth>0 && img.currentSrc.includes('hero-mobile.webp')),true);
    await bounds(page,'.letter-actions .action-primary');
    await bounds(page,'.letter-actions .action-secondary');
    await page.locator('.action-primary').tap();
    await page.waitForURL(base);
    await bounds(page,'#concept');
    await bounds(page,'#co-title');
    await bounds(page,'.co-steps');
    await bounds(page,'.timeline-feature');
    await bounds(page,'.arrival-notice');
    assert.match(await page.locator('#concept').innerText(),/今回の最大の目玉/);
    assert.match(await page.locator('#concept').innerText(),/11:30 START/);
    assert.match(await page.locator('#concept').innerText(),/ゲストの皆様/);
    assert.match(await page.locator('.arrival-notice').innerText(),/10:00までに会場へお越しください/);
    await page.locator('.menu-toggle').tap();
    await page.locator('#nav').getByRole('link',{name:'招待状',exact:true}).tap();
    await page.waitForURL(base+'invite.html');
    await page.getByRole('button',{name:'招待状を開封'}).tap();
    await page.locator('#letter-page').waitFor({state:'visible'});
    await page.locator('.action-secondary').tap();
    await page.waitForURL(base+'#apply');
    await page.locator('#application-form').waitFor({state:'visible'});
    await page.waitForFunction(()=>{const e=document.getElementById('apply'),r=e.getBoundingClientRect();return r.top>=-2&&r.top<innerHeight/2;});
    await bounds(page,'#application-form');
    const action=await page.locator('#application-form').getAttribute('action');
    assert.match(action,/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec$/);
    await page.locator('#name').fill('モバイル動作テスト');
    await page.locator('#email').fill('mobile-test@example.invalid');
    await page.locator('#phone').fill('00000000000');
    await page.locator('input[name="acknowledgement"]').check();
    await page.locator('#application-form button[type="submit"]').tap();
    await page.locator('#review').waitFor({state:'visible'});
    await bounds(page,'#review');
    assert.match(await page.locator('#review-list').innerText(),/モバイル動作テスト/);
    await page.locator('#edit').tap();
    assert.equal(await page.locator('#name').inputValue(),'モバイル動作テスト');
    await page.locator('#application-form button[type="submit"]').tap();
    await page.locator('#finish').tap({noWaitAfter:true}).catch(error=>{if(!fakePost) throw error;});
    let timer;
    try {await Promise.race([capturedPost,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('No intercepted form POST: '+test.name)),10000)})]);} finally{clearTimeout(timer);}
    assert.equal(fakePost.get('eventCode'),'bni-danjiri-summit2027');
    assert.equal(fakePost.get('email'),'mobile-test@example.invalid');
    assert.equal(fakePost.get('acknowledgement'),'yes');
    assert.deepEqual(jsErrors,[]);
    console.log('PASS '+test.name+': OGP, gate visible, open, mobile image, no horizontal overflow, LP navigation, direct form anchor, validation, review, edit, mock POST (no registration)');
  } finally { if(context) await context.close(); await browser.close(); }
}
(async()=>{const results=await Promise.allSettled(cases.map(run));let failed=0;results.forEach((r,i)=>{if(r.status==='rejected'){failed++;console.error('FAIL '+cases[i].name, r.reason)}});if(failed)process.exit(1)})().catch(error=>{console.error(error);process.exit(1)});
