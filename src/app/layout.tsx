import type { Metadata, Viewport } from 'next';
import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { MarketplaceProvider } from '@/components/MarketplaceProvider';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { MobileBottomNav } from '@/components/MobileBottomNav';
import { AuthModal } from '@/components/AuthModal';
import { OnboardingModal } from '@/components/OnboardingModal';
import { NotificationOnboardingModal } from '@/components/NotificationOnboardingModal';
import { PwaInstallProvider } from '@/components/PwaInstallProvider';
import { PwaRegister } from '@/components/PwaRegister';
import { ResumeBlankRecovery } from '@/components/ResumeBlankRecovery';
import { NativeAppUrlListener } from '@/components/NativeAppUrlListener';
import { AnalyticsScripts } from '@/components/AnalyticsScripts';
import { GA_ID, GOOGLE_ADS_ID, META_PIXEL_ID } from '@/lib/analytics';
import { AdLandingBeacon } from '@/components/AdLandingBeacon';
import { ReturnToTracker } from '@/components/ReturnToTracker';
import { CookieConsentBanner } from '@/components/CookieConsentBanner';
import { GooglePlayInstallPopup } from '@/components/GooglePlayInstallPopup';
import { ScrollToTop } from '@/components/ScrollToTop';
import { SplashScreen } from '@/components/SplashScreen';

const inter = Inter({
  subsets: ['latin', 'latin-ext'],
  variable: '--font-inter',
  display: 'swap',
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin', 'latin-ext'],
  variable: '--font-plus-jakarta',
  weight: ['500', '600', '700', '800'],
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://zoona.ro'),
  manifest: '/api/pwa-manifest',
  title: {
    default: 'Zoona — Anunțuri locale din România, publicare gratuită',
    template: '%s | Zoona.ro',
  },
  description:
    'Descoperă anunțuri locale aproape de tine pe Zoona.ro. Caută rapid fără diacritice, compară prețuri în lei și euro și vinde 100% gratuit cu predare personală.',
  icons: {
    icon: [
      { url: '/favicon.ico' },
      { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Zoona',
  },
  openGraph: {
    type: 'website',
    locale: 'ro_RO',
    url: 'https://zoona.ro',
    siteName: 'Zoona',
    title: 'Zoona — Marketplace local pentru România',
    description:
      'Publică anunțuri 100% gratuit și găsește produse aproape de tine, fără reclame intruzive.',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'Zoona — Anunțuri locale aproape de tine',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Zoona — Marketplace local pentru România',
    description:
      'Publică anunțuri 100% gratuit și găsește produse aproape de tine, fără reclame intruzive.',
    images: ['/og-image.png'],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#2563EB',
};

const THEME_INIT_SCRIPT = `(function(){try{var u=localStorage.getItem('zoona_ui_prefs');var r=u||localStorage.getItem('zoona_state_v2');var p=r?JSON.parse(r):null;var t=p&&p.theme?p.theme:(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');var d=document.documentElement;if(t==='dark'){d.classList.add('dark');d.setAttribute('data-theme','dark');d.style.backgroundColor='#0B1120';}else{d.classList.remove('dark');d.setAttribute('data-theme','light');d.style.backgroundColor='#F7F8FA';}if(p&&p.largeText){d.setAttribute('data-zoom','large');}else{d.removeAttribute('data-zoom');}}catch(e){}})();`;

const GOOGLE_INIT_SCRIPT = "(function(){try{var c=window.Capacitor;var _ua=(navigator&&navigator.userAgent)||'';if(_ua.indexOf('; wv)')>=0||_ua.indexOf('wv)')>=0)return;if(c&&c.isNativePlatform&&c.isNativePlatform()){var pl=c.getPlatform?c.getPlatform():'';if(!pl||pl==='android')return;}try{var googlePagehide=[];\nEventTarget.prototype.addEventListener=(function(original){\n return function(type,listener,options){\n  try{\n   if(this===window&&type==='pagehide'&&typeof listener==='function'){\n    var stack=(new Error()).stack||'';\n    var lines=stack.split('\\n').slice(1,4).join('\\n');\n    if(lines.indexOf('https://www.googletagmanager.com/')>=0)googlePagehide.push(listener);\n   }\n  }catch(e){}\n  return original.call(this,type,listener,options);\n };\n})(EventTarget.prototype.addEventListener);\nvar pendingPageViews=0;\nfunction pageViewSent(url,body){\n try{\n  if(typeof url!=='string'||url.indexOf('/g/collect')<0)return;\n  if(url.indexOf('en=page_view')>=0||(typeof body==='string'&&body.indexOf('en=page_view')>=0))pendingPageViews=0;\n }catch(e){}\n}\nfunction campaignNotify(url,body){try{if(window.__zoonaCampaignHit)window.__zoonaCampaignHit(url,body);}catch(e){}}\nif(typeof navigator.sendBeacon==='function'){\n var originalBeacon=navigator.sendBeacon;\n navigator.sendBeacon=function(url,data){var u=String(url);if(window.__zoonaTrackingBlocked&&window.__zoonaTrackingBlocked(u))return true;pageViewSent(u,data);if(window.__zoonaAttributionUrl)url=window.__zoonaAttributionUrl(u)===u?url:window.__zoonaAttributionUrl(u);if(window.__zoonaAttributionBody){var fixed=window.__zoonaAttributionBody(u,data,true);if(fixed&&typeof fixed.then==='function'){var self=this;fixed.then(function(d){if(window.__zoonaTrackingBlocked&&window.__zoonaTrackingBlocked(u))return;originalBeacon.call(self,url,d);});return true;}data=fixed;}return originalBeacon.call(this,url,data);};\n}\nif(typeof window.fetch==='function'){\n var originalFetch=window.fetch;\n window.fetch=function(input,init){\n  try{pageViewSent(typeof input==='string'?input:(input&&input.url),init&&init.body);}catch(e){}\n  var requestUrl=typeof input==='string'?input:(input&&(input.url||(typeof input.href==='string'?input.href:'')));\n  if(window.__zoonaTrackingBlocked&&window.__zoonaTrackingBlocked(requestUrl))return Promise.resolve(new Response(null,{status:204}));\n  if(window.__zoonaAttributionUrl){var fixedUrl=window.__zoonaAttributionUrl(requestUrl);var fixedBody=init&&init.body?window.__zoonaAttributionBody(requestUrl,init.body,true):(init&&init.body);if(fixedUrl!==requestUrl||(init&&fixedBody!==init.body)){var selfFetch=this;var sendFixed=function(bd){var options=init?Object.assign({},init):undefined;if(options&&init&&init.body)options.body=bd;if(typeof Request!=='undefined'&&input instanceof Request)return originalFetch.call(selfFetch,new Request(fixedUrl,input),options);return originalFetch.call(selfFetch,typeof input==='string'||fixedUrl!==requestUrl?fixedUrl:input,options);};if(fixedBody&&typeof fixedBody.then==='function')return fixedBody.then(sendFixed);return sendFixed(fixedBody);}}\n  return originalFetch.apply(this,arguments);\n };\n}\nvar flushTimer=null;\nwindow.__zoonaFlushPageView=function(){\n pendingPageViews=1;\n if(flushTimer)clearInterval(flushTimer);\n var elapsed=0;\n flushTimer=setInterval(function(){\n  elapsed+=150;\n  if(!pendingPageViews||elapsed>10000){clearInterval(flushTimer);flushTimer=null;return;}\n  if(elapsed<300)return;\n  flushGoogle();\n },150);\n};\nfunction flushGoogle(){\n if(!pendingPageViews)return;\n var c=null;try{c=JSON.parse(localStorage.getItem('zoona_cookie_consent_v1')||'null');}catch(e){}\n if(!c||!c.analytics){pendingPageViews=0;return;}\n for(var i=0;i<googlePagehide.length;i++){\n  var listener=googlePagehide[i];\n  try{\n   var source=String(listener);\n   // Target Google's lifecycle handler, without notifying Firebase or other page listeners.\n   if(source.indexOf('.persisted')>=0){\n    listener.call(window,new PageTransitionEvent('pagehide',{persisted:true}));\n   }\n  }catch(e){}\n }\n}\ndocument.addEventListener('visibilitychange',function(){if(document.visibilityState==='hidden')flushGoogle();});\nwindow.addEventListener('pagehide',function(){flushGoogle();});\n\n}catch(e){}\n\nvar ga=GA_PLACEHOLDER,aw=AW_PLACEHOLDER;\nvar isCampaignKey=function(k){k=String(k).toLowerCase();return k.indexOf('utm_')===0||k==='gclid'||k==='fbclid'||k==='ttclid';};\nvar keyOf=function(part){var raw=part.split('=')[0];try{return new URLSearchParams(raw+'=').keys().next().value||raw;}catch(e){return raw;}};\nwindow.__zoonaLandingHref=window.__zoonaLandingHref||window.location.href;\nvar landingUrl=new URL(window.__zoonaLandingHref);\nvar campaignParts=landingUrl.search.slice(1).split('&').filter(function(part){return part&&isCampaignKey(keyOf(part));});\nwindow.__zoonaCampaignHold=false;\nvar split=function(search){return search?search.replace(/^\\?/,'').split('&'):[];};\nwindow.__zoonaStripCampaignParams=function(){\n try{\n  var parts=split(window.location.search);\n  var kept=parts.filter(function(part){return !isCampaignKey(keyOf(part));});\n  if(kept.length!==parts.length)window.history.replaceState(window.history.state,'',window.location.pathname+(kept.length?'?'+kept.join('&'):'')+window.location.hash);\n }catch(e){}\n};\nvar attributed=function(value){\n try{\n  if(!campaignParts.length||window.__zoonaLeftLanding||typeof value!=='string')return value;\n  var u=new URL(value);\n  var same=u.origin===landingUrl.origin||(u.protocol===landingUrl.protocol&&u.hostname===landingUrl.hostname&&!u.port);\n  if(!same||u.pathname!==landingUrl.pathname)return value;\n  var parts=split(u.search);\n  if(parts.some(function(part){return isCampaignKey(keyOf(part));}))return value;\n  var original=split(landingUrl.search).filter(function(part){return !isCampaignKey(keyOf(part));});\n  if(parts.join('&')===original.join('&'))return u.protocol+'//'+u.host+u.pathname+landingUrl.search+u.hash;\n  return u.protocol+'//'+u.host+u.pathname+'?'+parts.concat(campaignParts).join('&')+u.hash;\n }catch(e){return value;}\n};\nwindow.__zoonaAttributionLocation=function(){return attributed(window.location.href);};\nvar kindOf=function(url){\n try{\n  if(typeof url!=='string'||!/^https?:\\/\\//.test(url))return '';\n  var u=new URL(url),h=u.hostname,path=u.pathname;\n  if(/(^|\\.)(google-analytics\\.com|analytics\\.google\\.com|doubleclick\\.net|googleadservices\\.com|google\\.[a-z.]+|googlesyndication\\.com)$/.test(h)&&/\\/(g\\/collect|ccm\\/|rmkt\\/collect|measurement\\/conversion|pagead\\/)/.test(path))return 'google';\n  if(/(^|\\.)facebook\\.com$/.test(h)&&path.indexOf('/tr')===0)return 'meta';\n  if(h==='analytics.tiktok.com'&&path.indexOf('/api/')===0)return 'tiktok';\n }catch(e){}\n return '';\n};\nwindow.__zoonaTrackingBlocked=function(url){\n try{\n  var kind=kindOf(url);\n  if(!kind){\n   // After revocation, block any further TikTok and Meta tracking requests,\n   // including automatic events and requests sent while unloading the page.\n   try{\n    var tu=new URL(url),th=tu.hostname;\n    var pixelHost=th==='analytics.tiktok.com'||th==='analytics-ipv6.tiktokw.us'||th==='analytics.tiktokv.com'||\n      ((th==='facebook.com'||th.endsWith('.facebook.com'))&&tu.pathname.indexOf('/tr')===0)||\n      (th==='connect.facebook.net'&&/\\/signals\\/config\\//.test(tu.pathname));\n    if(pixelHost){\n     var pc=null;try{pc=JSON.parse(localStorage.getItem('zoona_cookie_consent_v1')||'null');}catch(e){}\n     return !(pc&&pc.marketing);\n    }\n   }catch(e){}\n   return false;\n  }\n  var u=new URL(url),c=null;\n  try{c=JSON.parse(localStorage.getItem('zoona_cookie_consent_v1')||'null');}catch(e){}\n  if(kind==='meta'||kind==='tiktok')return !(c&&c.marketing);\n  if(u.pathname.indexOf('/g/collect')>=0)return !(c&&c.analytics);\n  var tid=u.searchParams.get('tid')||'';\n  if(tid.indexOf('G-')===0)return !(c&&c.analytics);\n  return !(c&&c.marketing);\n }catch(e){return false;}\n};\n// Google ignores the explicit page_location when the address bar was cleaned.\n// Restore the in-memory landing URL only in requests that consented trackers send.\nvar fixParams=function(text){\n try{\n  var q=new URLSearchParams(text),changed=false;\n  ['dl','url'].forEach(function(k){var v=q.get(k);if(v){var n=attributed(v);if(n!==v){q.set(k,n);changed=true;}}});\n  return changed?q.toString():text;\n }catch(e){return text;}\n};\nwindow.__zoonaAttributionUrl=function(url){\n try{\n  if(!campaignParts.length||window.__zoonaLeftLanding||!kindOf(url))return url;\n  var i=url.indexOf('?');if(i<0)return url;\n  return url.slice(0,i+1)+fixParams(url.slice(i+1));\n }catch(e){return url;}\n};\nvar fixJson=function(text){\n try{\n  var o=JSON.parse(text);\n  var visit=function(x){\n   if(!x||typeof x!=='object')return;\n   if(x.context&&x.context.page&&typeof x.context.page.url==='string')x.context.page.url=attributed(x.context.page.url);\n   if(Array.isArray(x))x.forEach(visit);\n   else if(Array.isArray(x.batch))x.batch.forEach(visit);\n  };\n  visit(o);return JSON.stringify(o);\n }catch(e){return text;}\n};\nvar fixText=function(kind,text){\n return kind==='tiktok'?fixJson(text):text.split('\\n').map(fixParams).join('\\n');\n};\nwindow.__zoonaAttributionBody=function(url,body,asyncFix){\n try{\n  var kind=kindOf(url);\n  if(!kind||!campaignParts.length||window.__zoonaLeftLanding||!body)return body;\n  if(typeof body==='string')return fixText(kind,body);\n  if(typeof URLSearchParams!=='undefined'&&body instanceof URLSearchParams)return new URLSearchParams(fixParams(body.toString()));\n  if(typeof FormData!=='undefined'&&body instanceof FormData){\n   ['dl','url'].forEach(function(k){var v=body.get(k);if(typeof v==='string'){var n=attributed(v);if(n!==v)body.set(k,n);}});\n   return body;\n  }\n  if(typeof Blob!=='undefined'&&body instanceof Blob&&asyncFix){\n   return body.text().then(function(t){var n=fixText(kind,t);return n===t?body:new Blob([n],{type:body.type});});\n  }\n }catch(e){}\n return body;\n};\ntry{\n ['HTMLImageElement','HTMLScriptElement'].forEach(function(name){\n  var proto=window[name]&&window[name].prototype;\n  var d=proto&&Object.getOwnPropertyDescriptor(proto,'src');\n  if(d&&d.set)Object.defineProperty(proto,'src',{configurable:true,enumerable:d.enumerable,get:d.get,set:function(v){\n   var url=String(v);\n   if(window.__zoonaTrackingBlocked(url))return;\n   var n=window.__zoonaAttributionUrl(url);\n   return d.set.call(this,n===url?v:n);\n  }});\n });\n var sa=Element.prototype.setAttribute;\n Element.prototype.setAttribute=function(name,value){\n  if(String(name).toLowerCase()==='src'&&(this instanceof HTMLImageElement||this instanceof HTMLScriptElement)){\n   var url=String(value);\n   if(window.__zoonaTrackingBlocked(url))return;\n   value=window.__zoonaAttributionUrl(url);\n  }\n  return sa.call(this,name,value);\n };\n var xo=XMLHttpRequest.prototype.open;\n XMLHttpRequest.prototype.open=function(method,url){\n  var args=Array.prototype.slice.call(arguments);\n  this.__zoonaUrl=String(url);\n  this.__zoonaBlocked=window.__zoonaTrackingBlocked(this.__zoonaUrl);\n  args[1]=window.__zoonaAttributionUrl(this.__zoonaUrl)===this.__zoonaUrl?url:window.__zoonaAttributionUrl(this.__zoonaUrl);\n  return xo.apply(this,args);\n };\n var xs=XMLHttpRequest.prototype.send;\n XMLHttpRequest.prototype.send=function(body){\n  if(this.__zoonaBlocked)return;\n  var args=Array.prototype.slice.call(arguments);\n  if(args.length)args[0]=window.__zoonaAttributionBody(this.__zoonaUrl,body,false);\n  return xs.apply(this,args);\n };\n}catch(e){}\nvar waiting={},holdTimer=null;\nwindow.__zoonaBeginCampaignHold=function(names){\n try{\n  if(!campaignParts.length||window.__zoonaLeftLanding||window.location.pathname!==landingUrl.pathname||!names.length)return;\n  var full=new URL(window.__zoonaAttributionLocation());\n  names.forEach(function(n){waiting[n]=true;});\n  window.__zoonaCampaignHold=true;\n  var rel=full.pathname+full.search+full.hash;\n  if(window.location.pathname+window.location.search+window.location.hash!==rel)window.history.replaceState(window.history.state,'',rel);\n  if(holdTimer)clearTimeout(holdTimer);\n  holdTimer=setTimeout(function(){window.__zoonaStripCampaignParams();},3000);\n }catch(e){}\n};\nvar stripNow=window.__zoonaStripCampaignParams;\nwindow.__zoonaStripCampaignParams=function(){\n if(holdTimer){clearTimeout(holdTimer);holdTimer=null;}\n waiting={};window.__zoonaCampaignHold=false;\n stripNow();\n};\nvar markDone=function(name){\n if(!window.__zoonaCampaignHold||!waiting[name])return;\n delete waiting[name];\n if(!Object.keys(waiting).length)setTimeout(function(){if(window.__zoonaCampaignHold&&!Object.keys(waiting).length)window.__zoonaStripCampaignParams();},150);\n};\nvar observeHit=function(url,body){\n try{\n  if(!window.__zoonaCampaignHold||typeof url!=='string')return;\n  var pv=url.indexOf('en=page_view')>=0||(typeof body==='string'&&body.indexOf('en=page_view')>=0);\n  if(url.indexOf('/g/collect')>=0&&pv)markDone('ga');\n  else if(url.indexOf('/ccm/collect')>=0&&pv)markDone('ads');\n  else if(/facebook\\.com\\/tr/.test(url))markDone('meta');\n }catch(e){}\n};\nif(campaignParts.length){\n var bf=window.fetch;\n window.fetch=function(input,init){try{observeHit(typeof input==='string'?input:(input&&(input.url||input.href)),init&&init.body);}catch(e){}return bf.apply(this,arguments);};\n if(navigator.sendBeacon){var bb=navigator.sendBeacon;navigator.sendBeacon=function(url,data){try{observeHit(String(url),data);}catch(e){}return bb.apply(this,arguments);};}\n var id=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');\n Object.defineProperty(HTMLImageElement.prototype,'src',{configurable:true,enumerable:id.enumerable,get:id.get,set:function(v){observeHit(String(v));return id.set.call(this,v);}});\n document.addEventListener('load',function(e){\n  var t=e.target;\n  if(t&&t.tagName==='SCRIPT'&&/connect\\.facebook\\.net\\/signals\\/config/.test(t.src||'')){\n   // Meta reads fbclid while initializing its configuration.\n   setTimeout(function(){markDone('meta');},700);\n  }\n },true);\n window.addEventListener('beforeunload',window.__zoonaStripCampaignParams);\n window.addEventListener('pagehide',window.__zoonaStripCampaignParams);\n}\nvar p=null;try{p=JSON.parse(localStorage.getItem('zoona_cookie_consent_v1')||'null');}catch(e){}\nvar a=!!(p&&p.analytics&&ga),m=!!(p&&p.marketing&&aw);\nvar initialNames=[];\nif(a)initialNames.push('ga');\nif(m)initialNames.push('ads');\nif(p&&p.marketing&&META_PLACEHOLDER)initialNames.push('meta');\nif(initialNames.length)window.__zoonaBeginCampaignHold(initialNames);\nif(a||m){\n window.dataLayer=window.dataLayer||[];\n window.gtag=window.gtag||function(){window.dataLayer.push(arguments);};\n window.gtag('consent','default',{ad_storage:p.marketing?'granted':'denied',analytics_storage:p.analytics?'granted':'denied',ad_user_data:p.marketing?'granted':'denied',ad_personalization:p.marketing?'granted':'denied'});\n window.gtag('js',new Date());\n var full=window.__zoonaAttributionLocation(),au=new URL(full);\n window.gtag('set',{page_location:full,page_referrer:document.referrer,page_path:au.pathname+au.search});\n if(a){window.gtag('config',ga,{anonymize_ip:true,send_page_view:true,page_location:full,transport_type:'beacon'});window.__zoonaGoogleGaConfigured=true;if(window.__zoonaFlushPageView)window.__zoonaFlushPageView();}\n if(m){window.gtag('config',aw,{page_location:full});window.__zoonaGoogleAdsConfigured=true;}\n window.__zoonaGoogleConfigured=true;\n var s=document.createElement('script');s.id='zoona-gtag-script';s.async=true;s.src='https://www.googletagmanager.com/gtag/js?id='+encodeURIComponent(a?ga:aw);document.head.appendChild(s);\n}\n}catch(e){}})();\n".replace('GA_PLACEHOLDER', JSON.stringify(GA_ID)).replace('AW_PLACEHOLDER', JSON.stringify(GOOGLE_ADS_ID)).replace(/META_PLACEHOLDER/g, JSON.stringify(Boolean(META_PIXEL_ID)))


const NATIVE_DIAG_SCRIPT = `(function(){try{
var ua=(navigator&&navigator.userAgent)||'';
var c=window.Capacitor;
var isCap=Boolean(c&&c.isNativePlatform&&c.isNativePlatform());
var isWv=(ua.indexOf('; wv)')>=0||ua.indexOf('wv)')>=0);
if(!isCap&&!isWv)return;
if(window.__zoonaDiagInstalled)return;
window.__zoonaDiagInstalled=true;
var sid=Math.random().toString(36).slice(2,10);
var t0=Date.now();
var seq=0;
var MAX=50;
function san(raw){
 try{
  var u=new URL(String(raw||''),location.origin);
  var ks=[];
  u.searchParams.forEach(function(_,k){if(ks.indexOf(k)<0&&ks.length<12)ks.push(k);});
  var orig=u.origin===location.origin?'':u.origin;
  return (orig+u.pathname+(ks.length?'?'+ks.join('&'):'')).slice(0,220);
 }catch(e){return String(raw||'').split(/[?#]/)[0].slice(0,160);}
}
function send(ev,extra){
 if(seq>=MAX)return;
 seq++;
 try{
  var p={sid:sid,seq:seq,t:Date.now()-t0,ev:ev,url:san(document.URL)};
  if(extra){for(var k in extra){if(extra[k]!==undefined)p[k]=extra[k];}}
  var body=JSON.stringify(p);
  if(navigator.sendBeacon){
   var ok=navigator.sendBeacon('/api/client-log',new Blob([body],{type:'application/json'}));
   if(ok)return;
  }
  fetch('/api/client-log',{method:'POST',headers:{'Content-Type':'application/json'},body:body,keepalive:true}).catch(function(){});
 }catch(e){}
}
var navType='';
try{var ne=performance.getEntriesByType&&performance.getEntriesByType('navigation');if(ne&&ne[0])navType=ne[0].type||'';}catch(e){}
send('boot',{
 nav:navType,
 mem:typeof navigator.deviceMemory==='number'?navigator.deviceMemory:undefined,
 dpr:window.devicePixelRatio||1,
 scr:(screen&&screen.width||0)+'x'+(screen&&screen.height||0),
 vw:(window.innerWidth||0)+'x'+(window.innerHeight||0),
 cap:isCap,
 wv:isWv,
 rs:document.readyState
});
window.__zoonaDiagSend=send;
try{
 var appP=c&&c.Plugins&&c.Plugins.App;
 if(appP&&typeof appP.getInfo==='function'){
  var infoRes=appP.getInfo();
  var emitInfo=function(i){if(i)send('app_info',{appVer:String(i.version||''),appBuild:String(i.build||'')});};
  if(infoRes&&typeof infoRes.then==='function'){infoRes.then(emitInfo).catch(function(){});}
  else{emitInfo(infoRes);}
 }
}catch(e){}
window.addEventListener('error',function(e){
 try{
  if(e&&e.target&&e.target!==window){
   var el=e.target;
   send('res_error',{msg:String(el.tagName||'EL'),src:san(el.src||el.href||'')});
   return;
  }
  send('onerror',{msg:String((e&&e.message)||'error').slice(0,200),src:san((e&&e.filename)||''),line:e&&e.lineno,col:e&&e.colno});
 }catch(x){}
},true);
window.addEventListener('unhandledrejection',function(e){
 try{
  var r=e&&e.reason;
  var msg=r&&r.message?r.message:String(r||'rejection');
  send('unhandledrejection',{msg:String(msg).slice(0,200)});
 }catch(x){}
});
try{
 var origPush=history.pushState;
 if(typeof origPush==='function'){
  history.pushState=function(s,t,u){
   try{send('pushState',{target:san(u)});}catch(x){}
   return origPush.apply(this,arguments);
  };
 }
 var origRep=history.replaceState;
 if(typeof origRep==='function'){
  history.replaceState=function(s,t,u){
   try{send('replaceState',{target:san(u)});}catch(x){}
   return origRep.apply(this,arguments);
  };
 }
}catch(e){}
try{
 var lp=window.Location&&window.Location.prototype;
 if(lp){
  ['assign','replace','reload'].forEach(function(fn){
   try{
    var d=Object.getOwnPropertyDescriptor(lp,fn);
    if(d&&d.configurable&&typeof d.value==='function'){
     var orig=d.value;
     Object.defineProperty(lp,fn,{configurable:true,writable:true,value:function(u){
      try{send('loc_'+fn,{target:fn==='reload'?san(document.URL):san(u)});}catch(x){}
      return orig.apply(this,arguments);
     }});
    }
   }catch(x){}
  });
  try{
   var hd=Object.getOwnPropertyDescriptor(lp,'href');
   if(hd&&hd.configurable&&typeof hd.set==='function'){
    Object.defineProperty(lp,'href',{configurable:true,get:hd.get,set:function(v){
     try{send('loc_href',{target:san(v)});}catch(x){}
     return hd.set.call(this,v);
    }});
   }
  }catch(x){}
 }
}catch(e){}
window.addEventListener('beforeunload',function(){send('beforeunload',{rs:document.readyState});});
window.addEventListener('pagehide',function(e){send('pagehide',{persisted:Boolean(e&&e.persisted),rs:document.readyState});});
document.addEventListener('visibilitychange',function(){send('visibilitychange',{vis:document.visibilityState});});
[500,1000,3000,10000].forEach(function(ms){
 setTimeout(function(){
  send('hb_'+ms,{
   rs:document.readyState,
   vis:document.visibilityState,
   bodyCh:document.body?document.body.childElementCount:-1,
   hasHeader:Boolean(document.querySelector('header')),
   hasMain:Boolean(document.querySelector('main'))
  });
 },ms);
});
}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ro" className={`${inter.variable} ${plusJakarta.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: NATIVE_DIAG_SCRIPT }} />
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var c=window.Capacitor;var u=(navigator&&navigator.userAgent)||'';var wv=(u.indexOf('; wv)')>=0||u.indexOf('wv)')>=0);if(wv||(c&&c.isNativePlatform&&c.isNativePlatform())){document.documentElement.classList.add('zoona-native');}}catch(e){}})();",
          }}
        />
        <script dangerouslySetInnerHTML={{ __html: GOOGLE_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-[var(--bg)] text-[var(--text)] antialiased">
        <AnalyticsScripts />
        <AdLandingBeacon />
        <PwaRegister />
        <ResumeBlankRecovery />
        <NativeAppUrlListener />
        <PwaInstallProvider>
          <MarketplaceProvider>
            <ReturnToTracker />
            <SplashScreen />
            <ScrollToTop />
            <div className="flex min-h-screen flex-col">
              <Header />
              <main className="pb-safe-nav flex-1 md:pb-24">{children}</main>
              <Footer />
              <MobileBottomNav />
            </div>
            <AuthModal />
            <OnboardingModal />
            <NotificationOnboardingModal />
            <CookieConsentBanner />
            <GooglePlayInstallPopup />
          </MarketplaceProvider>
        </PwaInstallProvider>
      </body>
    </html>
  );
}
