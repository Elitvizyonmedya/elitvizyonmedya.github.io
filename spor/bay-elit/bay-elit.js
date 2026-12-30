'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dateFmt=(v,opts)=>{const d=new Date(v);return Number.isFinite(d.getTime())?new Intl.DateTimeFormat('tr-TR',{timeZone:'Europe/Istanbul',...opts}).format(d):'—'};
const formatDay=v=>dateFmt(v+'T12:00:00+03:00',{dateStyle:'long'});
const localDay=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
function poisson(l){const p=[Math.exp(-l)];for(let k=1;k<=16;k++)p.push(p[k-1]*l/k);return p}
function validStats(s){return s&&[s.played,s.gf,s.ga,s.points].every(x=>Number.isFinite(x)&&x>=0)&&s.played>=3}
function probabilities(m){
 if(!validStats(m.homeStats)||!validStats(m.awayStats))return null;
 const h=m.homeStats,a=m.awayStats;
 const rate=(attack,defence,adv)=>Math.max(.15,Math.min(5.5,(.8*Math.sqrt((attack.gf/attack.played)*(defence.ga/defence.played))+.2*1.35)*adv));
 const strength=Math.max(-.45,Math.min(.45,.22*(h.points/h.played-a.points/a.played)));
 const ph=poisson(rate(h,a,1.12)*Math.exp(strength)),pa=poisson(rate(a,h,.94)*Math.exp(-strength));
 let q=[0,0,0],over=0,btts=0,total=0,score='0–0',best=-1;
 for(let i=0;i<ph.length;i++)for(let j=0;j<pa.length;j++){const v=ph[i]*pa[j];total+=v;q[i>j?0:i===j?1:2]+=v;if(i+j>=3)over+=v;if(i>0&&j>0)btts+=v;if(v>best){best=v;score=i+'–'+j}}
 const exact=q.map(v=>100*v/total),pct=exact.map(Math.floor);
 let left=100-pct.reduce((x,y)=>x+y,0);const order=exact.map((v,i)=>i).sort((i,j)=>(exact[j]-pct[j])-(exact[i]-pct[i]));
 for(let k=0;k<left;k++)pct[order[k]]++;
 const top=exact.indexOf(Math.max(...exact));
 return {pct,top,strength:exact[top],score,over:Math.round(100*over/total),btts:Math.round(100*btts/total)};
}
const initial=t=>String(t).split(/\s+/).filter(Boolean).map(x=>x[0]).slice(0,3).join('').toLocaleUpperCase('tr-TR');
let records=[],archive=[],state='today',data=null,visibleLimit=30;
let saved=new Set();try{saved=new Set(JSON.parse(localStorage.getItem('bay-elit-follow')||'[]'))}catch(e){}
function safeLink(s){try{let u=new URL(s);return u.protocol==='https:'?u.href:null}catch(e){return null}}
function validMatch(m){return m&&m.id&&typeof m.home==='string'&&typeof m.away==='string'&&typeof m.league==='string'&&Number.isFinite(Date.parse(m.kickoff))}
function finalScore(m){return m.status==='finished'&&Array.isArray(m.finalScore)&&m.finalScore.length===2&&m.finalScore.every(x=>Number.isInteger(x)&&x>=0)}
function correct(m,p){const [h,a]=m.finalScore;return (h>a?0:h===a?1:2)===p.top}
function card(m){
 const p=probabilities(m),started=Date.parse(m.kickoff)<=Date.now(),isDone=finalScore(m),isCancelled=m.status==='cancelled'||m.status==='postponed';
 const label=isCancelled?(m.status==='postponed'?'Ertelendi':'İptal'):(isDone?'Maç tamamlandı':started?'Maç saati geçti · sonuç bekleniyor':'Maç öncesi analiz');
 const names=[m.home,'Beraberlik',m.away],status=isDone&&p?'<span class="result '+(correct(m,p)?'':'miss')+'">'+esc(m.finalScore.join('–'))+' · '+(correct(m,p)?'Sonuç tahmini tuttu':'Sonuç tahmini tutmadı')+'</span>':esc(label);
 let body='';
 if(p){body='<div class="favorite">'+esc(p.top===1?'Modelde beraberlik öne çıkıyor':'Modelin favorisi: '+names[p.top])+' · %'+p.pct[p.top]+'</div><div class="probs">'+['Ev Sahibi Galibiyeti','Beraberlik','Deplasman Galibiyeti'].map((x,i)=>'<div class="prob '+(i===p.top?'high':'')+'"><strong>%'+p.pct[i]+'</strong><span>'+x+'</span></div>').join('')+'</div><div class="bar" aria-hidden="true">'+p.pct.map(n=>'<i style="width:'+n+'%"></i>').join('')+'</div><div class="extras"><div><span>Olası skor</span><b>'+p.score+'</b></div><div><span>3+ Gol Olasılığı</span><b>%'+p.over+'</b></div><div><span>İki Takım da Gol Atar</span><b>%'+p.btts+'</b></div></div>'}
 else body='<div class="favorite">Yeterli takım verisi yok; olasılık üretilmedi.</div>';
 return '<article class="card '+(p&&p.strength>=55?'focus':'')+'"><div class="meta"><span class="league">'+esc(m.league)+'</span><time datetime="'+esc(m.kickoff)+'">'+(m.timeValid===false?dateFmt(m.kickoff,{day:'numeric',month:'short'})+' · Saat henüz belli değil':dateFmt(m.kickoff,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})+' TSİ')+'</time><button class="bookmark" type="button" data-save="'+esc(String(m.id))+'" aria-label="'+esc(m.home+' - '+m.away+' takip listesi')+'" aria-pressed="'+saved.has(String(m.id))+'">'+(saved.has(String(m.id))?'★ Takipte':'☆ Takip et')+'</button></div><div class="teams"><div class="team"><span class="avatar">'+esc(initial(m.home))+'</span>'+esc(m.home)+'</div><span class="vs">VS</span><div class="team"><span class="avatar">'+esc(initial(m.away))+'</span>'+esc(m.away)+'</div></div>'+body+(m.note?'<p class="note"><strong>Bay Elit yorumu:</strong> '+esc(m.note)+'</p>':'')+'<div class="matchfoot"><span>'+status+'</span>'+(p?'<span>Puan ortalaması: '+(m.homeStats.points/m.homeStats.played).toFixed(2)+' / '+(m.awayStats.points/m.awayStats.played).toFixed(2)+'</span>':'')+'</div></article>';
}
function featuredInsight(p){
 const labels=['Ev Sahibi Galibiyeti','Beraberlik','Deplasman Galibiyeti'];
 const choices=[{type:'result',label:labels[p.top],value:p.pct[p.top]},{type:'goals',label:'3+ Gol Olasılığı',value:p.over},{type:'both',label:'İki Takım da Gol Atar',value:p.btts}];
 // Belirgin bir maç sonucu olasılığı varsa doğrudan sonucu öne çıkar; aksi halde en yüksek gol göstergesini seç.
 if(choices[0].value>=55)return choices[0];
 return choices.reduce((best,c)=>c.value>best.value?c:best,choices[0]);
}
const matchDay=v=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(v));
function favoriteMatches(list,now=Date.now(),limit=3){
 const seen=new Set(),candidates=[];
 for(const m of list){
  if(!validMatch(m)||m.status!=='scheduled'||m.timeValid===false||Date.parse(m.kickoff)<=now||seen.has(String(m.id)))continue;
  const p=probabilities(m);if(!p)continue;
  seen.add(String(m.id));
  const supplied=typeof m.confidence==='number'?m.confidence:typeof m.modelConfidence==='number'?m.modelConfidence:null;
  const explicit=supplied!==null&&Number.isFinite(supplied)&&supplied>=0&&supplied<=100;
  const strength=explicit?supplied:p.strength;
  const strong=(explicit?supplied:p.pct[p.top])>=55;
  candidates.push({m,p,strength,strong,insight:featuredInsight(p)});
 }
 candidates.sort((a,b)=>Number(b.strong)-Number(a.strong)||b.strength-a.strength||Date.parse(a.m.kickoff)-Date.parse(b.m.kickoff));
 return candidates.slice(0,limit);
}
function dailyFavorites(list,now=Date.now()){
 // Bugün varsa bugünün, yoksa en yakın maç günlerinin analizlerini öne çıkar.
 const candidates=favoriteMatches(list,now,Infinity);
 const today=matchDay(now);
 const todays=candidates.filter(c=>matchDay(c.m.kickoff)===today);
 if(todays.length>=3)return todays.slice(0,3);
 const rest=candidates.filter(c=>matchDay(c.m.kickoff)!==today);
 rest.sort((a,b)=>matchDay(a.m.kickoff).localeCompare(matchDay(b.m.kickoff))||candidates.indexOf(a)-candidates.indexOf(b));
 return [...todays,...rest].slice(0,3);
}
function featuredScore(m,p){
 for(const key of ['predictedScore','mostLikelyScore','likelyScore']){
  const s=m[key];
  if(Array.isArray(s)&&s.length===2&&s.every(x=>Number.isInteger(x)&&x>=0))return s.join('–');
  if(typeof s==='string'&&/^\d+\s*[-–:]\s*\d+$/.test(s.trim()))return s.trim();
 }
 return p.score;
}
function featuredReason(m,p,insight){
 const h=m.homeStats,a=m.awayStats,n=x=>x.toLocaleString('tr-TR',{minimumFractionDigits:2,maximumFractionDigits:2});
 if(insight.type==='goals')return 'Maç başına toplam gol ortalaması: '+n((h.gf+h.ga)/h.played)+' / '+n((a.gf+a.ga)/a.played)+'.';
 if(insight.type==='both')return 'Maç başına atılan gol: '+m.home+' '+n(h.gf/h.played)+', '+m.away+' '+n(a.gf/a.played)+'.';
 if(p.top===1)return 'Maç başına puan: '+m.home+' '+n(h.points/h.played)+', '+m.away+' '+n(a.points/a.played)+'.';
 const home=p.top===0,t=home?h:a,o=home?a:h,tn=home?m.home:m.away,on=home?m.away:m.home;
 return 'Maç başına puan: '+tn+' '+n(t.points/t.played)+', '+on+' '+n(o.points/o.played)+'.';
}
function featuredStats(p){
 const outcomes=['Ev Sahibi','Beraberlik','Deplasman'].map((label,i)=>'<div class="prob pick-prob'+(i===p.top?' pick-prob-high':'')+'"><strong>%'+p.pct[i]+'</strong><span>'+label+'</span>'+(i===p.top?'<span class="sr"> (en yüksek olasılık)</span>':'')+'</div>').join('');
 return '<div class="pick-stats"><div class="pick-stats-title">Maç Sonucu</div><div class="probs">'+outcomes+'</div><div class="bar pick-bar" aria-hidden="true">'+p.pct.map(n=>'<i style="width:'+n+'%"></i>').join('')+'</div><div class="pick-goals"><div class="pick-goal"><span>Karşılıklı Gol Var</span><b>%'+p.btts+'</b></div>'+(p.btts<50?'<div class="pick-goal"><span>Karşılıklı Gol Yok</span><b>%'+(100-p.btts)+'</b></div>':'')+'<div class="pick-goal"><span>3+ Gol Olasılığı</span><b>%'+p.over+'</b></div></div></div>';
}
function renderFavorites(){
 const picks=data?.date===localDay()?dailyFavorites(records):[];
 const msg=data?.date!==localDay()?'Bugünün bülteni henüz güncellenmedi.':'Şu anda analiz edilebilecek yaklaşan maç bulunmuyor.';
 const markup=picks.length?picks.map(({m,p,strength,insight},i)=>{
  const score=featuredScore(m,p),reason=featuredReason(m,p,insight);
  const dayOpts={year:'numeric',month:'2-digit',day:'2-digit'};
  const sameDay=dateFmt(m.kickoff,dayOpts)===dateFmt(Date.now(),dayOpts);
  const time=dateFmt(m.kickoff,sameDay?{hour:'2-digit',minute:'2-digit',hourCycle:'h23'}:{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  return '<article class="fav-pick"><div class="pick-top"><span class="pick-number" aria-label="'+(i+1)+'. seçim">'+(i+1)+'</span><span class="match-label"><b>'+esc(m.league)+'</b><time datetime="'+esc(m.kickoff)+'">'+time+' TSİ</time></span></div><h3 class="pick-teams"><span>'+esc(m.home)+'</span><small>VS</small><span>'+esc(m.away)+'</span></h3>'+featuredStats(p)+'<div class="pick-insight"><small>Öne Çıkan Analiz</small><strong>'+esc(insight.label)+' · %'+insight.value+'</strong></div><div class="pick-details">'+(score?'<span>Olası Skor <b>'+esc(score)+'</b></span>':'')+'<span>Model güveni <b>%'+Math.round(strength)+'</b></span></div><p class="pick-reason" title="'+esc(reason)+'">'+esc(reason)+'</p></article>';
 }).join(''):'<div class="fav-empty">'+esc(msg)+'</div>';
 const summary=$('favoriteSummary');
 if(summary){
  summary.hidden=!picks.length;
  const avg=picks.length?Math.round(picks.reduce((s,x)=>s+x.strength,0)/picks.length):0;
  const text=picks.length?'<small>'+(picks.length===3?'Günün 3’lü Analiz Özeti':'Günün Analiz Özeti')+'</small><span>Ortalama model güveni <b>%'+avg+'</b></span>':'';
  if(summary.innerHTML!==text)summary.innerHTML=text;
 }
 if($('favoriteBoard').innerHTML!==markup)$('favoriteBoard').innerHTML=markup;
}
function render(){
 renderFavorites();
 const lists=state==='archive'?archive:state==='saved'?[...records,...archive].filter(m=>saved.has(String(m.id))):records;
 let list=lists.slice();
 if(state==='top')list=dailyFavorites($('league').value?list.filter(m=>m.league===$('league').value):list).map(({m})=>m);
 if(state==='day')list=list.filter(m=>matchDay(m.kickoff)===localDay());
 if(state==='week'){const end=Date.parse(localDay()+'T00:00:00+03:00')+7*86400000;list=list.filter(m=>Date.parse(m.kickoff)<end);}
 if(state==='today'&&data?.date!==localDay())list=[];
 const query=$('search').value.trim().toLocaleLowerCase('tr-TR'),league=$('league').value;
 list=list.filter(m=>(!league||m.league===league)&&(!query||(m.home+' '+m.away+' '+m.league).toLocaleLowerCase('tr-TR').includes(query)));
 if($('sort').value==='favorite'||state==='top')list.sort((a,b)=>(probabilities(b)?.strength??-1)-(probabilities(a)?.strength??-1));
 else list.sort((a,b)=>state==='archive'?Date.parse(b.kickoff)-Date.parse(a.kickoff):Date.parse(a.kickoff)-Date.parse(b.kickoff));
 $('description').textContent=list.length+' maç gösteriliyor'+(state==='top'?' · Model güveni en yüksek en fazla üç yaklaşan karşılaşma.':' · Türkiye saati.');
 let msg=state==='saved'?'Henüz takip ettiğiniz maç yok.':state==='archive'?'Geçmiş tahmin kaydı henüz yok.':state==='top'?'Bu görünümde öne çıkan güncel maç bulunamadı.':data?.date!==localDay()?'Bugünün bülteni henüz güncellenmedi. Geçmiş analizlere arşivden ulaşabilirsiniz.':'Bu filtrelere uygun maç bulunamadı.';
 if(!list.length&&league&&['today','day','week','top'].includes(state)&&!records.some(m=>m.league===league))msg=league+' için şu anda yayımlanmış yaklaşan maç bulunmuyor. Yeni fikstürler otomatik olarak eklenecek.';
 $('cards').innerHTML=list.length?list.slice(0,visibleLimit).map(card).join('')+(list.length>visibleLimit?'<button type="button" class="more-matches" id="moreMatches">Daha fazla maç göster ('+(list.length-visibleLimit)+')</button>':''):'<div class="empty">'+esc(msg)+'</div>';
}
if(typeof document!=='undefined'){
document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>{state=b.dataset.tab;visibleLimit=30;document.querySelectorAll('[data-tab]').forEach(x=>x.setAttribute('aria-selected',String(x===b)));render()}));
for(const id of ['search','league','sort'])$(id).addEventListener(id==='search'?'input':'change',()=>{visibleLimit=30;render()});
$('cards').addEventListener('click',e=>{if(e.target.closest('#moreMatches')){visibleLimit+=30;render();return}const b=e.target.closest('[data-save]');if(!b)return;const id=b.dataset.save;saved.has(id)?saved.delete(id):saved.add(id);try{localStorage.setItem('bay-elit-follow',JSON.stringify([...saved]))}catch(e){}render()});
async function load(){
 try{const r=await fetch('./matches.json',{cache:'no-cache'});if(!r.ok)throw new Error();data=await r.json();if(data.schema!==1||!Array.isArray(data.matches))throw new Error();records=data.matches.filter(validMatch);archive=Array.isArray(data.archive)?data.archive.filter(validMatch):[];
 if(data.date!==localDay()){archive=[...records,...archive];records=[]}
 const unique=new Map(archive.map(m=>[String(m.id),m]));archive=[...unique.values()];
 $('day').textContent=formatDay(data.date);$('count').textContent=String(records.length);
 $('updated').textContent=dateFmt(data.updated,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 $('statsDate').textContent=data.statsDate?'İstatistik veri kesiti: '+formatDay(data.statsDate)+'.':'İstatistik kesiti için kaynakları kontrol edin.';
 $('sources').innerHTML=(Array.isArray(data.sources)?data.sources:[]).filter(s=>safeLink(s.url)).map(s=>'<li><a href="'+esc(safeLink(s.url))+'" rel="noopener noreferrer" target="_blank">'+esc(s.name)+'</a></li>').join('');
 const configured=Array.isArray(data.leagues)?data.leagues.filter(l=>l&&typeof l.name==='string').map(l=>l.name):[];
 const priority=configured.length?configured:['Trendyol Süper Lig','UEFA Şampiyonlar Ligi','UEFA Avrupa Ligi','Premier Lig','La Liga','Serie A','Bundesliga','Ligue 1','Eredivisie','Primeira Liga'];
 const leagues=[...new Set([...priority.filter((l,i)=>configured.length||[...records,...archive].some(m=>m.league===l)),...[...records,...archive].map(x=>x.league)])].sort((a,b)=>{const ai=priority.indexOf(a),bi=priority.indexOf(b);return (ai<0?999:ai)-(bi<0?999:bi)||a.localeCompare(b,'tr')});for(const l of leagues){const opt=document.createElement('option');opt.value=l;opt.textContent=l;$('league').append(opt)}
 const finished=[...records,...archive].filter(m=>finalScore(m)&&probabilities(m));
 if(finished.length){const hits=finished.filter(m=>correct(m,probabilities(m))).length;$('accuracy').textContent='Arşivde sonuçlanan '+finished.length+' maçın '+hits+' tanesinde en yüksek olasılıklı sonuç gerçekleşti. Bu sonuç gelecek maçlar için garanti değildir.';}
 render();
 }catch(e){$('day').textContent='Veri alınamadı';$('description').textContent='Bülten geçici olarak yüklenemedi.';$('favoriteBoard').innerHTML='<div class="fav-empty">Günün seçimleri alınamadı.</div>';$('cards').innerHTML='<div class="empty">Şu anda maç verisi alınamadı. Sayfayı daha sonra yenileyin.</div>';}
}
load();
setInterval(()=>{if(data)renderFavorites()},60000);
}
if(typeof module!=='undefined')module.exports={probabilities,validStats,favoriteMatches,featuredInsight,featuredScore,featuredReason};
