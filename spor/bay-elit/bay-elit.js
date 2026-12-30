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
let records=[],archive=[],state='today',data=null;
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
 return '<article class="card '+(p&&p.strength>=55?'focus':'')+'"><div class="meta"><span class="league">'+esc(m.league)+'</span><time datetime="'+esc(m.kickoff)+'">'+dateFmt(m.kickoff,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})+' TSİ</time><button class="bookmark" type="button" data-save="'+esc(String(m.id))+'" aria-label="'+esc(m.home+' - '+m.away+' takip listesi')+'" aria-pressed="'+saved.has(String(m.id))+'">'+(saved.has(String(m.id))?'★ Takipte':'☆ Takip et')+'</button></div><div class="teams"><div class="team"><span class="avatar">'+esc(initial(m.home))+'</span>'+esc(m.home)+'</div><span class="vs">VS</span><div class="team"><span class="avatar">'+esc(initial(m.away))+'</span>'+esc(m.away)+'</div></div>'+body+(m.note?'<p class="note"><strong>Bay Elit yorumu:</strong> '+esc(m.note)+'</p>':'')+'<div class="matchfoot"><span>'+status+'</span>'+(p?'<span>Puan ortalaması: '+(m.homeStats.points/m.homeStats.played).toFixed(2)+' / '+(m.awayStats.points/m.awayStats.played).toFixed(2)+'</span>':'')+'</div></article>';
}
function favoriteMatches(list,now=Date.now()){
 return list.map(m=>({m,p:probabilities(m)})).filter(({m,p})=>m.status==='scheduled'&&Date.parse(m.kickoff)>now&&p&&p.top!==1&&p.pct[p.top]>=55).sort((a,b)=>b.p.strength-a.p.strength).slice(0,3);
}
function renderFavorites(){
 const picks=data?.date===localDay()?favoriteMatches(records):[];
 const msg=data?.date!==localDay()?'Bugünün bülteni henüz güncellenmedi.':'Şu anda %55 ve üzeri galibiyet olasılığı olan yaklaşan maç bulunmuyor.';
 $('favoriteBoard').innerHTML=picks.length?picks.map(({m,p})=>'<article class="fav-pick"><span class="match-label">'+esc(m.league)+' · <time datetime="'+esc(m.kickoff)+'">'+dateFmt(m.kickoff,{hour:'2-digit',minute:'2-digit',hourCycle:'h23'})+' TSİ</time></span><h3>'+esc(m.home)+' – '+esc(m.away)+'</h3><div class="fav-pct"><span>Modelin favorisi<b>'+esc(p.top===0?m.home:m.away)+'</b></span><strong>%'+p.pct[p.top]+'</strong></div><div class="fav-meter" aria-hidden="true"><i style="width:'+p.pct[p.top]+'%"></i></div></article>').join(''):'<div class="fav-empty">'+esc(msg)+'</div>';
}
function render(){
 renderFavorites();
 const lists=state==='archive'?archive:state==='saved'?[...records,...archive].filter(m=>saved.has(String(m.id))):records;
 let list=lists.slice();
 if(state==='top')list=favoriteMatches(list).map(({m})=>m);
 if(state==='today'&&data?.date!==localDay())list=[];
 const query=$('search').value.trim().toLocaleLowerCase('tr-TR'),league=$('league').value;
 list=list.filter(m=>(!league||m.league===league)&&(!query||(m.home+' '+m.away+' '+m.league).toLocaleLowerCase('tr-TR').includes(query)));
 if($('sort').value==='favorite'||state==='top')list.sort((a,b)=>(probabilities(b)?.strength??-1)-(probabilities(a)?.strength??-1));
 else list.sort((a,b)=>state==='archive'?Date.parse(b.kickoff)-Date.parse(a.kickoff):Date.parse(a.kickoff)-Date.parse(b.kickoff));
 $('description').textContent=list.length+' maç gösteriliyor'+(state==='top'?' · Galibiyet olasılığı %55 ve üzerindeki en fazla üç yaklaşan karşılaşma.':' · Türkiye saati.');
 let msg=state==='saved'?'Henüz takip ettiğiniz maç yok.':state==='archive'?'Geçmiş tahmin kaydı henüz yok.':state==='top'?'Bu görünümde öne çıkan güncel maç bulunamadı.':data?.date!==localDay()?'Bugünün bülteni henüz güncellenmedi. Geçmiş analizlere arşivden ulaşabilirsiniz.':'Bu filtrelere uygun maç bulunamadı.';
 $('cards').innerHTML=list.length?list.map(card).join(''):'<div class="empty">'+esc(msg)+'</div>';
}
if(typeof document!=='undefined'){
document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>{state=b.dataset.tab;document.querySelectorAll('[data-tab]').forEach(x=>x.setAttribute('aria-selected',String(x===b)));render()}));
for(const id of ['search','league','sort'])$(id).addEventListener(id==='search'?'input':'change',render);
$('cards').addEventListener('click',e=>{const b=e.target.closest('[data-save]');if(!b)return;const id=b.dataset.save;saved.has(id)?saved.delete(id):saved.add(id);try{localStorage.setItem('bay-elit-follow',JSON.stringify([...saved]))}catch(e){}render()});
async function load(){
 try{const r=await fetch('./matches.json',{cache:'no-cache'});if(!r.ok)throw new Error();data=await r.json();if(data.schema!==1||!Array.isArray(data.matches))throw new Error();records=data.matches.filter(validMatch);archive=Array.isArray(data.archive)?data.archive.filter(validMatch):[];
 if(data.date!==localDay()){archive=[...records,...archive];records=[]}
 const unique=new Map(archive.map(m=>[String(m.id),m]));archive=[...unique.values()];
 $('day').textContent=formatDay(data.date);$('count').textContent=String(records.length);
 $('updated').textContent=dateFmt(data.updated,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 $('statsDate').textContent=data.statsDate?'İstatistik veri kesiti: '+formatDay(data.statsDate)+'.':'İstatistik kesiti için kaynakları kontrol edin.';
 $('sources').innerHTML=(Array.isArray(data.sources)?data.sources:[]).filter(s=>safeLink(s.url)).map(s=>'<li><a href="'+esc(safeLink(s.url))+'" rel="noopener noreferrer" target="_blank">'+esc(s.name)+'</a></li>').join('');
 const leagues=[...new Set([...records,...archive].map(x=>x.league))].sort((a,b)=>a.localeCompare(b,'tr'));for(const l of leagues){const opt=document.createElement('option');opt.value=l;opt.textContent=l;$('league').append(opt)}
 const finished=[...records,...archive].filter(m=>finalScore(m)&&probabilities(m));
 if(finished.length){const hits=finished.filter(m=>correct(m,probabilities(m))).length;$('accuracy').textContent='Arşivde sonuçlanan '+finished.length+' maçın '+hits+' tanesinde en yüksek olasılıklı sonuç gerçekleşti. Bu oran gelecek maçlar için garanti değildir.';}
 render();
 }catch(e){$('day').textContent='Veri alınamadı';$('description').textContent='Bülten geçici olarak yüklenemedi.';$('favoriteBoard').innerHTML='<div class="fav-empty">Favori maç verisi alınamadı.</div>';$('cards').innerHTML='<div class="empty">Şu anda maç verisi alınamadı. Sayfayı daha sonra yenileyin.</div>';}
}
load();
setInterval(()=>{if(data)renderFavorites()},60000);
}
if(typeof module!=='undefined')module.exports={probabilities,validStats,favoriteMatches};
