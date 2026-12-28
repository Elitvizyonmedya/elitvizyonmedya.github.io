'use strict';
const bind=(id,fn)=>{const form=document.getElementById(id);form.addEventListener('submit',e=>{e.preventDefault();form.querySelector('output').textContent=fn(new FormData(form));});};
bind('quiz',d=>d.get('q')==='1923'?'Doğru! Cumhuriyet 29 Ekim 1923 tarihinde ilan edildi.':'Doğru cevap: 1923.');
bind('law',d=>d.get('q')==='6698'?'Doğru! 6698 sayılı Kişisel Verilerin Korunması Kanunu.':'Doğru cevap: 6698.');
bind('budget',d=>{const n=(Math.round(Number(d.get('income'))*100)-Math.round(Number(d.get('expense'))*100))/100;return 'Aylık bakiye: '+new Intl.NumberFormat('tr-TR',{style:'currency',currency:'TRY'}).format(n);});
const day=Math.floor((Date.now()+3*3600000)/86400000),start=2+day%9,step=2+day%5;
document.getElementById('sequence').textContent=Array.from({length:4},(_,i)=>start+i*step).join(', ')+', ?';
bind('puzzle',d=>Number(d.get('answer'))===start+4*step?'Doğru!':'Tekrar dene. Sayılar arasındaki farkı incele.');