'use strict';
/* Bay Elit · Canlı skorlar ve günün maçlarına ücretsiz tahmin.
   Veriler doğrudan herkese açık, anahtarsız kaynaklardan tarayıcıda alınır:
   ESPN (futbol: tüm ligler, basketbol: NBA / NBL / WNBA) ve EuroLeague/EuroCup resmi veri akışı.
   Kaynakların döndürdüğü üçüncü taraf sağlayıcı alanları hiç okunmaz ve gösterilmez. */
(function(){
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const TR='Europe/Istanbul';
const fmt=(v,opts)=>{const d=new Date(v);return Number.isFinite(d.getTime())?new Intl.DateTimeFormat('tr-TR',{timeZone:TR,...opts}).format(d):'—'};
const dayKey=v=>new Intl.DateTimeFormat('en-CA',{timeZone:TR,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(v));
const hm=v=>fmt(v,{hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const dm=v=>fmt(v,{day:'numeric',month:'short'});
const ymd=d=>d.toISOString().slice(0,10).replace(/-/g,'');
const DAY=86400000;

const ESPN='https://site.web.api.espn.com/apis/site/v2/sports/';
const EL='https://feeds.incrowdsports.com/provider/euroleague-feeds/v2/competitions/';

// Lig kimliği (ESPN uid içindeki l:NNN) -> Türkçe ad ve önem sırası.
const FOOT_LEAGUES={
 '3946':['Trendyol Süper Lig',1],'775':['UEFA Şampiyonlar Ligi',1],'776':['UEFA Avrupa Ligi',2],'20296':['UEFA Konferans Ligi',3],
 '700':['Premier Lig',2],'740':['La Liga',2],'730':['Serie A',2],'720':['Bundesliga',2],'710':['Ligue 1',2],
 '725':['Eredivisie',3],'715':['Primeira Liga',3],'21231':['Suudi Arabistan Pro Lig',3],'770':['MLS',3],'760':['Meksika Ligi',4],
 '630':['Brezilya Serie A',3],'745':['Arjantin Ligi',4],'3914':['İngiltere Championship',4],'3915':['İngiltere League One',5],
 '3916':['İngiltere League Two',6],'3917':['İngiltere National League',6],'735':['İskoçya Premiership',4],'3940':['İskoçya Championship',6],
 '3921':['La Liga 2',5],'3931':['İtalya Serie B',5],'3926':['Fransa Ligue 2',5],'3901':['Belçika Pro Lig',4],
 '3906':['Avustralya A-League',5],'18992':['Avustralya A-League Kadınlar',7],'3955':['Yunanistan Süper Lig',5],
 '606':['FIFA Dünya Kupası',1],'5501':['FIFA Kulüpler Dünya Kupası',2],'2395':['UEFA Uluslar Ligi',2],'3922':['Millî Maç (Hazırlık)',4],
 '786':['Dünya Kupası Elemeleri (UEFA)',2],'783':['Copa Libertadores',3],'5699':['Concacaf Şampiyonlar Kupası',4],
 '3908':['Afrika Uluslar Kupası',2],'3902':['AFC Şampiyonlar Ligi Elit',3],'3918':['İngiltere FA Cup',3],'3951':['İspanya Kral Kupası',4],
 '3956':['İtalya Kupası',4],'3954':['Almanya Kupası',4],'3952':['Fransa Kupası',4],'20922':['Portekiz Kupası',5],
 '4005':['Kosta Rika Ligi',6],'8316':['Hindistan Süper Ligi',6],'18505':['Hindistan Futbol Ligi',7],'10872':['Brezilya Mineiro',7]
};
const EXCLUDE_LEAGUES=new Set(['19834']); // kulüp hazırlık maçları
const EN_LEAGUE_TR={'English Premier League':'Premier Lig','LALIGA':'La Liga','Liga Portugal':'Primeira Liga','SPFL Premiership':'İskoçya Premiership','Saudi Pro League':'Suudi Arabistan Pro Lig','Club Friendly':'Kulüp Hazırlık Maçı'};

const BASKET_FEEDS=[
 {path:'basketball/nba',league:'NBA',rank:1},
 {path:'basketball/nbl',league:'Avustralya NBL',rank:5},
 {path:'basketball/wnba',league:'WNBA',rank:4}
];
const EL_FEEDS=[
 {code:'E',league:'EuroLeague',rank:1},
 {code:'U',league:'EuroCup',rank:3}
];

const TR_TEAM={'Fenerbahce':'Fenerbahçe','Besiktas':'Beşiktaş','Bahcesehir':'Bahçeşehir Koleji','Tofas Bursa':'Tofaş','Turk Telekom':'Türk Telekom'};

function readStore(key,fallback){try{const v=JSON.parse(localStorage.getItem(key)||'null');return v??fallback}catch(e){return fallback}}
function writeStore(key,val){try{localStorage.setItem(key,JSON.stringify(val))}catch(e){}}

let follow=new Set(readStore('bay-elit-canli-takip',[]).map(String));
let preds=readStore('bay-elit-tahminler',{});
if(!preds||typeof preds!=='object'||Array.isArray(preds))preds={};

const S={sport:'futbol',filter:'all',day:'today',data:{futbol:[],basketbol:[]},ok:{futbol:false,basketbol:false},errors:[],lastOk:null,loading:true,limit:40,featured:null,featuredDay:null};

function leagueId(uid){const m=/~l:(\d+)~/.exec(String(uid||''));return m?m[1]:''}
function intScore(v){if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isInteger(n)&&n>=0?n:null}

function espnStatus(comp,event){
 const st=comp.status||event.status||{},t=st.type||{},name=String(t.name||'');
 if(/POSTPONED/.test(name))return 'postponed';
 if(/CANCEL|ABANDON/.test(name))return 'cancelled';
 if(/SUSPEND|DELAY/.test(name)&&t.state!=='post')return 'suspended';
 if(t.completed===true||t.state==='post')return 'finished';
 if(t.state==='in')return 'live';
 if(t.state==='pre')return 'scheduled';
 return 'scheduled';
}
function liveClock(sport,comp,event){
 const st=comp.status||event.status||{},t=st.type||{},name=String(t.name||''),clock=String(st.displayClock||'').trim();
 if(sport==='futbol'){
  if(/HALFTIME/.test(name))return 'Devre arası';
  if(/END_PERIOD/.test(name))return 'Devre arası';
  if(/SHOOTOUT|PENALT/.test(name))return 'Penaltılar';
  if(/EXTRA|OVERTIME/.test(name))return 'Uzatma '+clock;
  return clock||'Canlı';
 }
 const p=Number(st.period)||0;
 if(/HALFTIME/.test(name))return 'Devre arası';
 if(/END_PERIOD/.test(name))return p?p+'. çeyrek sonu':'Ara';
 const label=p>4?'Uzatma'+(p>5?' '+(p-4):''):(p?p+'. çeyrek':'Canlı');
 return label+(clock&&clock!=='0.0'?' · '+clock:'');
}
function finishedLabel(comp,event){
 const name=String(((comp.status||event.status||{}).type||{}).name||'');
 if(/AET|EXTRA/.test(name))return 'Uzatmalar sonunda';
 if(/PEN/.test(name))return 'Penaltılar sonunda';
 return 'Bitti';
}

function parseEspn(d,sport,leagueName,rank){
 const out=[];
 for(const e of (Array.isArray(d&&d.events)?d.events:[])){
  const c=(e.competitions||[])[0];if(!c)continue;
  const lid=leagueId(e.uid||c.uid);
  if(sport==='futbol'&&EXCLUDE_LEAGUES.has(lid))continue;
  const comps=Array.isArray(c.competitors)?c.competitors:[];
  const h=comps.find(x=>x.homeAway==='home'),a=comps.find(x=>x.homeAway==='away');
  if(!h||!a||!h.team||!a.team)continue;
  const kickoff=Date.parse(c.date||e.date);if(!Number.isFinite(kickoff))continue;
  let league=leagueName,lr=rank;
  if(sport==='futbol'){
   const known=FOOT_LEAGUES[lid];
   const note=String(c.altGameNote||'').split(',')[0].trim();
   league=known?known[0]:(EN_LEAGUE_TR[note]||note||'Diğer');
   lr=known?known[1]:6;
  }
  const status=espnStatus(c,e);
  const hs=intScore(h.score&&typeof h.score==='object'?h.score.value:h.score),as=intScore(a.score&&typeof a.score==='object'?a.score.value:a.score);
  out.push({id:(sport==='futbol'?'f':'b')+'-espn-'+e.id,sport,league,rank:lr,kickoff,timeValid:c.timeValid!==false,
   home:String(h.team.displayName||h.team.name||''),away:String(a.team.displayName||a.team.name||''),
   hs:status==='scheduled'?null:hs,as:status==='scheduled'?null:as,status,
   clock:status==='live'?liveClock(sport,c,e):status==='finished'?finishedLabel(c,e):''});
 }
 return out;
}

function elSeason(code,now){const d=new Date(now);const y=d.getUTCMonth()>=6?d.getUTCFullYear():d.getUTCFullYear()-1;return code+y}
function parseEuro(d,feed){
 const out=[];
 for(const g of (Array.isArray(d&&d.data)?d.data:[])){
  if(!g||!g.home||!g.away)continue;
  const kickoff=Date.parse(g.date);if(!Number.isFinite(kickoff))continue;
  const st=String(g.status||'').toLowerCase();
  let status='scheduled';
  if(st==='result'||st==='finished'||st==='ended')status='finished';
  else if(/live|playing|progress|quarter|half/.test(st))status='live';
  else if(/postpon/.test(st))status='postponed';
  else if(/cancel/.test(st))status='cancelled';
  const nm=t=>{const raw=String(t.abbreviatedName||t.editorialName||t.name||'').trim();return TR_TEAM[raw]||raw};
  let clock='';
  if(status==='live'){
   const q=Number(g.quarter)||0;
   clock=(q>4?'Uzatma':q?q+'. çeyrek':'Canlı')+(g.remainingTime?' · '+g.remainingTime:'');
  }else if(status==='finished')clock='Bitti';
  out.push({id:'b-el-'+String(g.identifier||g.id),sport:'basketbol',league:feed.league,rank:feed.rank,kickoff,timeValid:true,
   home:nm(g.home),away:nm(g.away),hs:status==='scheduled'?null:intScore(g.home.score),as:status==='scheduled'?null:intScore(g.away.score),status,clock});
 }
 return out;
}

async function getJson(url){
 const ctl=typeof AbortController!=='undefined'?new AbortController():null;
 const timer=ctl?setTimeout(()=>ctl.abort(),15000):null;
 try{
  const r=await fetch(url,{cache:'no-store',signal:ctl?ctl.signal:undefined});
  if(!r.ok)throw new Error('HTTP '+r.status);
  return await r.json();
 }finally{if(timer)clearTimeout(timer)}
}

function queryDays(now){
 // ESPN gün sorgusu ABD saatine göredir; Türkiye günlerini kapsamak için bir gün öncesinden başlanır.
 const base=Date.parse(dayKey(now)+'T12:00:00Z');
 const days=[];for(let i=-2;i<=1;i++)days.push(ymd(new Date(base+i*DAY)));
 return days;
}

const feedCache=new Map();
let lastAttempt=0;
function needsFastRefresh(list,now){
 return list.some(m=>m.status==='live'||(m.status==='scheduled'&&now>=m.kickoff-10*60000&&now<=m.kickoff+4*3600000));
}
async function loadFeed(url,sport,name,parse,now){
 const c=feedCache.get(url);
 if(c){
  const active=needsFastRefresh(c.list,now);
  const ttl=active?30000:(S.sport===sport?10*60000:15*60000);
  // Seçili olmayan sporlarda da takip edilen veya tahmin yapılan maçlar canlıysa hızlı yenilenir.
  if(now-c.at<ttl)return c.list;
 }
 return getJson(url).then(j=>{
  if(sport&&url.startsWith(ESPN)&&!Array.isArray(j.events))throw new Error('Unexpected response');
  if(url.startsWith(EL)&&!Array.isArray(j.data))throw new Error('Unexpected response');
  return parse(j);
 });
}

async function refresh(){
 const now=Date.now(),days=queryDays(now);
 lastAttempt=now;
 const jobs=[];
 const add=(url,sport,name,parse)=>jobs.push({url,sport,name,p:loadFeed(url,sport,name,parse,now)});
 for(const d of days)add(ESPN+'soccer/all/scoreboard?dates='+d+'&limit=1000','futbol','Futbol',j=>parseEspn(j,'futbol'));
 for(const f of BASKET_FEEDS)for(const d of days)add(ESPN+f.path+'/scoreboard?dates='+d+'&limit=500','basketbol',f.league,j=>parseEspn(j,'basketbol',f.league,f.rank));
 for(const f of EL_FEEDS)add(EL+f.code+'/seasons/'+elSeason(f.code,now)+'/games?limit=500','basketbol',f.league,j=>{
  const lo=now-4*DAY,hi=now+3*DAY;
  return parseEuro(j,f).filter(m=>m.kickoff>=lo&&m.kickoff<=hi);
 });
 const res=await Promise.allSettled(jobs.map(j=>j.p));
 const next={futbol:[],basketbol:[]},seen={futbol:new Set(),basketbol:new Set()},failed=new Set();
 let successes=0;
 const current=new Set(jobs.map(j=>j.url));
 for(const k of feedCache.keys())if(!current.has(k))feedCache.delete(k);
 res.forEach((r,i)=>{
  const j=jobs[i];
  let list=[];
  if(r.status==='fulfilled'){
   successes++;
   list=r.value;
   const c=feedCache.get(j.url);
   if(!c||c.list!==list)feedCache.set(j.url,{list,at:Date.now()});
  }else{
   failed.add(j.name);
   const c=feedCache.get(j.url);
   if(c)list=c.list;
  }
  for(const m of list){
   const prevIndex=seen[j.sport].has(m.id)?next[j.sport].findIndex(x=>x.id===m.id):-1;
   if(prevIndex>=0){
    const prev=next[j.sport][prevIndex];
    if(prev.status==='scheduled'&&m.status!=='scheduled')next[j.sport][prevIndex]=m;
    continue;
   }
   seen[j.sport].add(m.id);next[j.sport].push(m);
  }
 });
 for(const sport of ['futbol','basketbol']){
  const ok=res.some((r,i)=>jobs[i].sport===sport&&r.status==='fulfilled');
  if(ok){
   // Sayfa yeniden açıldığında yedek veriden gelen maçları kısmi hatada da koru.
   if(res.some((r,i)=>jobs[i].sport===sport&&r.status!=='fulfilled'&&!feedCache.has(jobs[i].url))){
    for(const old of S.data[sport]){
     const missing=sport==='futbol'||failed.has(old.league);
     if(missing&&!seen[sport].has(old.id)&&old.kickoff>now-3*DAY){next[sport].push(old);seen[sport].add(old.id)}
    }
   }
   S.data[sport]=next[sport];S.ok[sport]=true;
  }
 }
 S.errors=[...failed];
 if(successes>0){
  S.lastOk=Date.now();
  writeStore('bay-elit-canli-yedek',{at:S.lastOk,data:S.data});
 }
 S.loading=false;
 updateFeatured();
 renderLive();
 renderPredict();
 schedule();
}

// ---------- Canlı skor görünümü ----------
const STATUS_ORDER={live:0,scheduled:1,suspended:1,finished:2,postponed:3,cancelled:3};
function dayOffset(key){const t=dayKey(Date.now());if(key==='yesterday')return dayKey(Date.now()-DAY);if(key==='tomorrow')return dayKey(Date.now()+DAY);return t}
function statusBadge(m){
 if(m.status==='live')return '<span class="cs-badge cs-live"><i></i>CANLI'+(m.clock?' · '+esc(m.clock):'')+'</span>';
 if(m.status==='finished')return '<span class="cs-badge cs-done">'+esc(m.clock||'Bitti')+'</span>';
 if(m.status==='postponed')return '<span class="cs-badge cs-off">Ertelendi</span>';
 if(m.status==='cancelled')return '<span class="cs-badge cs-off">İptal</span>';
 if(m.status==='suspended')return '<span class="cs-badge cs-off">Durduruldu</span>';
 return '<span class="cs-badge cs-soon">'+(m.timeValid?hm(m.kickoff):'Saat belli değil')+'</span>';
}
function scoreBox(m){
 if(m.status==='scheduled'||m.status==='postponed'||m.status==='cancelled'||m.hs===null||m.as===null)return '<span class="cs-score cs-vs">-</span>';
 return '<span class="cs-score'+(m.status==='live'?' cs-score-live':'')+'">'+m.hs+'<em>:</em>'+m.as+'</span>';
}
function starBtn(m){
 const on=follow.has(m.id);
 return '<button type="button" class="cs-star" data-follow="'+esc(m.id)+'" aria-pressed="'+on+'" aria-label="'+esc(m.home+' - '+m.away+(on?' takipten çıkar':' takip et'))+'">'+(on?'★':'☆')+'</button>';
}
function row(m){
 const showDay=S.day!=='today'||dayKey(m.kickoff)!==dayKey(Date.now());
 const scored=!(m.status==='scheduled'||m.status==='postponed'||m.status==='cancelled'||m.hs===null||m.as===null);
 const team=(name,sc,cls)=>'<span class="cs-team '+cls+'"><span>'+esc(name)+'</span>'+(scored?'<b class="cs-team-score">'+sc+'</b>':'')+'</span>';
 return '<div class="cs-row'+(m.status==='live'?' is-live':'')+'"><div class="cs-when">'+statusBadge(m)+(showDay&&m.status!=='live'?'<small>'+esc(dm(m.kickoff))+'</small>':'')+'</div>'+
  '<div class="cs-teams">'+team(m.home,m.hs,'')+scoreBox(m)+team(m.away,m.as,'cs-away')+'</div>'+starBtn(m)+'</div>';
}
function currentList(){
 let list;
 if(S.filter==='follow')list=[...S.data.futbol.map(m=>m),...S.data.basketbol].filter(m=>follow.has(m.id));
 else list=S.data[S.sport].slice();
 if(S.filter!=='follow'){
  const dk=dayOffset(S.day);
  list=list.filter(m=>dayKey(m.kickoff)===dk||(S.day==='today'&&m.status==='live'));
 }
 if(S.filter==='live')list=list.filter(m=>m.status==='live');
 if(S.filter==='soon')list=list.filter(m=>m.status==='scheduled');
 if(S.filter==='done')list=list.filter(m=>m.status==='finished');
 const grp=m=>(STATUS_ORDER[m.status]??9);
 list.sort((a,b)=>grp(a)-grp(b)||(S.filter==='follow'?(a.sport<b.sport?-1:a.sport>b.sport?1:0):0)||a.rank-b.rank||a.league.localeCompare(b.league,'tr')||(a.status==='finished'?b.kickoff-a.kickoff:a.kickoff-b.kickoff));
 return list;
}
function renderLive(){
 const box=$('csList');if(!box)return;
 document.querySelectorAll('[data-sport]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.sport===S.sport)));
 document.querySelectorAll('[data-csfilter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.csfilter===S.filter)));
 document.querySelectorAll('[data-csday]').forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.csday===S.day));b.disabled=S.filter==='follow'});
 const liveCount=s=>S.data[s].filter(m=>m.status==='live').length;
 $('csLiveF').textContent=liveCount('futbol')?' ('+liveCount('futbol')+')':'';
 $('csLiveB').textContent=liveCount('basketbol')?' ('+liveCount('basketbol')+')':'';
 const list=currentList();
 let html='';
 if(S.loading)html='<div class="cs-empty">Canlı skorlar yükleniyor…</div>';
 else if(!list.length){
  const sportOk=S.filter==='follow'?(S.ok.futbol||S.ok.basketbol):S.ok[S.sport];
  let msg=!sportOk?'Skor verisi şu anda alınamıyor. Birazdan otomatik olarak yeniden denenecek.'
   :S.filter==='follow'?'Henüz takip ettiğiniz maç yok. Maçların yanındaki ☆ simgesine dokunarak takip listesine ekleyebilirsiniz.'
   :S.filter==='live'?'Şu anda canlı oynanan maç yok.'
   :'Bu görünümde maç bulunmuyor.';
  html='<div class="cs-empty">'+esc(msg)+'</div>';
 }else{
  let group=null;
  for(const m of list.slice(0,S.limit)){
   const g=(S.filter==='follow'?(m.sport==='futbol'?'Futbol · ':'Basketbol · '):'')+m.league;
   if(g!==group){group=g;html+='<div class="cs-league">'+esc(g)+'</div>'}
   html+=row(m);
  }
  if(list.length>S.limit)html+='<button type="button" class="cs-more" id="csMore">Daha fazla maç göster ('+(list.length-S.limit)+')</button>';
 }
 if(box.innerHTML!==html)box.innerHTML=html;
 const info=$('csInfo');
 let txt='';
 if(S.lastOk)txt='Son güncelleme '+hm(S.lastOk)+' TSİ · Canlı maç varken 45 saniyede bir yenilenir.';
 if(S.errors.length&&S.lastOk)txt+=' Bazı kaynaklara şu an ulaşılamıyor: '+S.errors.join(', ')+'. Varsa son alınan skorlar gösteriliyor.';
 if(!S.lastOk&&!S.loading)txt='Skor kaynaklarına şu anda ulaşılamıyor.';
 info.textContent=txt;
}

// ---------- Günün tahminleri ----------
function updateFeatured(){
 const today=dayKey(Date.now());
 if(S.featured&&S.featuredDay===today){
  // Seçilen maçların güncel skor/durumunu tazele.
  const all=new Map([...S.data.futbol,...S.data.basketbol].map(m=>[m.id,m]));
  S.featured=S.featured.map(f=>{const m=all.get(f.id);return m?{...f,...m}:f});
  writeStore('bay-elit-gunun-maclari',{day:today,list:S.featured});
  return;
 }
 const saved=readStore('bay-elit-gunun-maclari',null);
 if(saved&&saved.day===today&&Array.isArray(saved.list)&&saved.list.length){
  const all=new Map([...S.data.futbol,...S.data.basketbol].map(m=>[m.id,m]));
  S.featured=saved.list.map(f=>{const m=all.get(f.id);return m?{...f,...m}:f});
  S.featuredDay=today;return;
 }
 if(!S.ok.futbol&&!S.ok.basketbol)return;
 const priority=m=>!locked(m)?0:m.status==='live'?1:2;
 const pool=sport=>S.data[sport].filter(m=>dayKey(m.kickoff)===today&&!['postponed','cancelled'].includes(m.status)).sort((a,b)=>priority(a)-priority(b)||a.rank-b.rank||a.kickoff-b.kickoff);
 const f=pool('futbol'),b=pool('basketbol');
 const pick=[];
 const take=(arr,n)=>{for(const m of arr){if(n<=0)break;if(!pick.includes(m)){pick.push(m);n--}}};
 take(f,3);take(b,3);
 if(pick.length<6)take(f.filter(m=>!pick.includes(m)),6-pick.length);
 if(pick.length<6)take(b.filter(m=>!pick.includes(m)),6-pick.length);
 // Gün içinde seçim sabit kalsın diye yalnızca veri geldiyse kaydet.
 if(!pick.length){S.featured=[];S.featuredDay=null;return}
 pick.sort((a,b)=>a.kickoff-b.kickoff);
 S.featured=pick;
 // Bir kaynak geçici olarak alınamazsa eksik seçimi gün boyunca sabitleme.
 if(!S.errors.length){S.featuredDay=today;writeStore('bay-elit-gunun-maclari',{day:today,list:pick});}
 else S.featuredDay=null;
}
function outcome(m){
 if(m.status!=='finished'||m.hs===null||m.as===null)return null;
 if(m.hs>m.as)return 'home';
 if(m.hs<m.as)return 'away';
 return m.sport==='futbol'?'draw':null;
}
function locked(m){return m.status!=='scheduled'||Date.now()>=m.kickoff}
function renderPredict(){
 const box=$('tpList');if(!box)return;
 const list=S.featured||[];
 let html='';
 if(S.loading&&!list.length)html='<div class="cs-empty">Günün maçları yükleniyor…</div>';
 else if(!list.length)html='<div class="cs-empty">'+esc(S.ok.futbol||S.ok.basketbol?'Bugün tahmin yapılabilecek öne çıkan maç bulunmuyor.':'Maç verisi şu anda alınamıyor. Birazdan yeniden denenecek.')+'</div>';
 for(const m of list){
  const p=preds[m.id],isLocked=locked(m),res=outcome(m);
  const opts=m.sport==='futbol'?[['home','Ev sahibi'],['draw','Beraberlik'],['away','Deplasman']]:[['home','Ev sahibi'],['away','Deplasman']];
  const btns=opts.map(([k,l])=>'<button type="button" class="tp-opt'+(p&&p.pick===k?' sel':'')+(res&&res===k?' won':'')+'" data-pred="'+esc(m.id)+'" data-pick="'+k+'" aria-pressed="'+(!!p&&p.pick===k)+'"'+(isLocked?' disabled':'')+'>'+l+'</button>').join('');
  let note;
  if(res){
   const label={home:m.home,away:m.away,draw:'Beraberlik'}[res];
   note=p?(p.pick===res?'<b class="tp-ok">Tahminin doğru ✓</b>':'<b class="tp-no">Tahminin tutmadı</b>'):'Tahmin yapmadınız.';
   note+=' Sonuç: '+esc(m.home)+' '+m.hs+'–'+m.as+' '+esc(m.away)+' · '+esc(label)+'.';
  }else if(m.status==='finished')note='Sonuç değerlendirilemedi.';
  else if(m.status==='postponed'||m.status==='cancelled')note=m.status==='postponed'?'Maç ertelendi.':'Maç iptal edildi.';
  else if(isLocked)note=(p?'Tahmininiz kaydedildi: <b>'+esc({home:m.home,away:m.away,draw:'Beraberlik'}[p.pick])+'</b>. ':'')+'Maç başladı, tahminler kapandı.'+(m.status==='live'?' Şu an: '+m.hs+'–'+m.as+(m.clock?' ('+esc(m.clock)+')':''):'');
  else note=p?'Tahmininiz: <b>'+esc({home:m.home,away:m.away,draw:'Beraberlik'}[p.pick])+'</b>. Maç başlayana kadar değiştirebilirsiniz.':'Maç başlamadan önce tahmininizi seçin.';
  html+='<article class="tp-card"><div class="tp-meta"><span>'+(m.sport==='futbol'?'⚽ ':'🏀 ')+esc(m.league)+'</span><time datetime="'+new Date(m.kickoff).toISOString()+'">'+esc(dm(m.kickoff))+' · '+hm(m.kickoff)+' TSİ</time></div>'+
   '<div class="tp-teams"><span>'+esc(m.home)+'</span><b>'+(m.status==='scheduled'||m.hs===null?'VS':m.hs+' – '+m.as)+'</b><span>'+esc(m.away)+'</span></div>'+
   '<div class="tp-opts" role="group" aria-label="'+esc(m.home+' - '+m.away+' tahmini')+'">'+btns+'</div><p class="tp-note">'+note+'</p></article>';
 }
 if(box.innerHTML!==html)box.innerHTML=html;
 renderTally();
}
function renderTally(){
 const vals=Object.values(preds).filter(p=>p&&p.pick);
 const done=vals.filter(p=>p.result);
 const ok=done.filter(p=>p.result===p.pick).length;
 const pending=vals.length-done.length;
 $('tpTally').innerHTML='<div><b>'+vals.length+'</b><span>Toplam tahmin</span></div><div><b>'+done.length+'</b><span>Sonuçlanan</span></div><div><b>'+ok+'</b><span>Doğru</span></div><div><b>'+pending+'</b><span>Bekleyen</span></div>';
}
function settlePredictions(){
 const all=new Map([...S.data.futbol,...S.data.basketbol].map(m=>[m.id,m]));
 let changed=false;
 for(const [id,p] of Object.entries(preds)){
  const m=all.get(id);if(!m||!p)continue;
  const r=outcome(m);
  if(r&&p.result!==r){p.result=r;changed=true}
  if(m.status==='finished'){p.hs=m.hs;p.as=m.as}
 }
 if(changed)writeStore('bay-elit-tahminler',preds);
}

// ---------- Olaylar ve zamanlama ----------
let timer=null;
function schedule(){
 clearTimeout(timer);
 if(document.hidden)return;
 const live=[...S.data.futbol,...S.data.basketbol].some(m=>m.status==='live');
 const soon=[...S.data.futbol,...S.data.basketbol].some(m=>m.status==='scheduled'&&m.kickoff-Date.now()<10*60000&&m.kickoff-Date.now()>-3*3600000);
 timer=setTimeout(tick,live||soon?45000:60000);
}
let inflight=null;
function tick(){
 if(inflight)return inflight;
 clearTimeout(timer);
 inflight=(async()=>{try{await refresh()}catch(e){S.loading=false;schedule()}settlePredictions();renderPredict();})().finally(()=>{inflight=null});
 return inflight;
}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden)clearTimeout(timer);
 else if(Date.now()-lastAttempt>=45000)tick();
 else{clearTimeout(timer);timer=setTimeout(tick,Math.max(1000,45000-(Date.now()-lastAttempt)));}
});

document.addEventListener('click',e=>{
 const sp=e.target.closest('[data-sport]');
 if(sp){S.sport=sp.dataset.sport;S.limit=40;renderLive();return}
 const fl=e.target.closest('[data-csfilter]');
 if(fl){S.filter=fl.dataset.csfilter;S.limit=40;renderLive();return}
 const dy=e.target.closest('[data-csday]');
 if(dy){S.day=dy.dataset.csday;S.limit=40;renderLive();return}
 if(e.target.closest('#csMore')){S.limit+=40;renderLive();return}
 const st=e.target.closest('[data-follow]');
 if(st){const id=st.dataset.follow;follow.has(id)?follow.delete(id):follow.add(id);writeStore('bay-elit-canli-takip',[...follow]);renderLive();return}
 const pb=e.target.closest('[data-pred]');
 if(pb&&!pb.disabled){
  const id=pb.dataset.pred,m=(S.featured||[]).find(x=>x.id===id);
  if(!m||locked(m)){renderPredict();return}
  const prev=preds[id];
  if(prev&&prev.pick===pb.dataset.pick)delete preds[id];
  else preds[id]={pick:pb.dataset.pick,sport:m.sport,league:m.league,home:m.home,away:m.away,kickoff:m.kickoff,at:Date.now()};
  writeStore('bay-elit-tahminler',preds);
  renderPredict();
 }
});

if($('csList')){
 const backup=readStore('bay-elit-canli-yedek',null);
 if(backup&&backup.data&&Array.isArray(backup.data.futbol)&&Array.isArray(backup.data.basketbol)&&Date.now()-backup.at<2*DAY){
  for(const sport of ['futbol','basketbol']){S.data[sport]=backup.data[sport];S.ok[sport]=backup.data[sport].length>0;}
  S.lastOk=backup.at;
 }
 renderTally();tick();setInterval(()=>{if(!document.hidden){renderPredict()}},30000);
}
})();
