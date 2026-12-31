# -*- coding: utf-8 -*-
"""Muhabir fotoğrafı doğrulanmadığında açıkça temsili, başlığa özel kapak üretir."""
import os
import re

# Önceden editoryal olarak hazırlanmış özgün görseller otomatik işte ezilmez.
KEEP = {'e7a12183261231ab', '115be1859acb3162'}  # IPA III: bilgi grafiği yerine sabit diplomasi kütüphanesi görseli
PINNED = {
    '6151b861f6c8dffe': ('spor', 'TRANSFER GÜNDEMİ', 'Beşiktaş • Amir Rrahmani'),
    'af7cd9edc2b71344': ('spor', 'FUTBOLA VEFA', 'Serhat ve Emircan’ın kulüp ziyareti'),
    'b96c069aeb90777b': ('dunya', 'GAZZE', 'Canlı kalkan kullanımı iddiası'),
    'eb6c2b3d1f1a61df': ('savunma', 'SAVUNMA GÜNDEMİ', 'Türkiye • savunma politikası'),
    '3afa3f0b3c64285d': ('adli', 'ADLİ İNCELEME', 'DNA testi • Kemer / Antalya'),
    '03e0436f04feb30a': ('ticaret', 'DIŞ TİCARET', 'İhracat • ithalat • kasım verileri'),
}

def plan(key, title, summary='', category='', topic_module=None, portrait=False):
    if key in PINNED:
        return PINNED[key]
    t = str(title or '').replace('İ', 'i').replace('I', 'ı').lower()
    if re.search(r'\bdna\b|faili meçhul|adli tıp|kimliği belirlene', t):
        return ('adli', 'ADLİ İNCELEME', title)
    if re.search(r'dış ticaret|ihracat açığı|ithalat açığı|cari açık', t):
        return ('ticaret', 'DIŞ TİCARET', title)
    if re.search(r'\bf[- ]?\d{2}\b|\bs[- ]?\d{3}\b|savaş uçağı|hava savunma', t):
        return ('savunma', 'SAVUNMA GÜNDEMİ', title)
    if 'canlı kalkan' in t:
        return ('dunya', 'DÜNYA GÜNDEMİ', title)
    if portrait:
        return None
    if topic_module:
        if topic_module.sports_context(title, summary, category):
            return ('spor', 'SPOR GÜNDEMİ', title)
        # Özet içindeki tesadüfi sözcükler başlığa uymayan fotoğraf seçmemeli.
        if not topic_module.scores(title, ''):
            return ('genel', 'HABER GRAFİĞİ', title)
    return None

def render(dst, spec):
    from PIL import Image, ImageDraw, ImageFont
    kind, label, subtitle = spec
    w, h = 1200, 675
    im = Image.new('RGB', (w,h), '#f9f7f7')
    d = ImageDraw.Draw(im)
    for y in range(h):
        d.line((0,y,w,y), fill=(255-y*16//h, 255-y*20//h, 255-y*20//h))
    def font(sz, bold=False):
        fname='DejaVuSans-Bold.ttf' if bold else 'DejaVuSans.ttf'
        return ImageFont.truetype(fname,sz)
    white='#252124'; red='#d31025'; muted='#6f4c52'; accent='#d31025'
    d.rectangle((0,0,w,9),fill=red)
    d.text((46,35),'ELİTVİZYON',font=font(28,True),fill=white)
    d.text((46,75),'TEMSİLİ HABER GRAFİĞİ',font=font(17,True),fill=muted)
    d.line((46,111,1154,111), fill='#e2c6ca', width=2)
    # Başlık ve çizim üst kısımda; alttaki manşet metnine alan bırakılır.
    d.text((46,149),label,font=font(26,True),fill='#c30b20')
    f=font(38,True)
    lines=[]; current=''
    for word in str(subtitle).split():
        cand=(current+' '+word).strip()
        if current and d.textlength(cand,font=f)>690:
            lines.append(current); current=word
        else:
            current=cand
    if current: lines.append(current)
    if len(lines)>3:
        lines=lines[:3]; lines[-1]=lines[-1].rstrip('.,:')+'…'
    for i,line in enumerate(lines):
        while len(line)>1 and d.textlength(line,font=f)>690: line=line[:-2]+'…'
        d.text((46,201+i*52),line,font=f,fill=white)
    # Basit editoryal çizimler; gerçek olay fotoğrafı izlenimi verilmez.
    x,y=940,270
    d.ellipse((x-157,y-157,x+157,y+157),outline='#e4b8bf',width=3)
    if kind=='spor':
        d.rounded_rectangle((x-105,y-66,x+105,y+66),radius=8,outline=accent,width=5)
        d.line((x,y-66,x,y+66),fill=accent,width=4)
        d.ellipse((x-24,y-24,x+24,y+24),outline=accent,width=4)
        d.rectangle((x-105,y-36,x-70,y+36),outline=accent,width=4)
        d.rectangle((x+70,y-36,x+105,y+36),outline=accent,width=4)
    elif kind=='adli':
        import math
        for i in range(25):
            yy=y-112+i*9; a=55*math.sin(i*.43)
            d.line((x+a,yy,x-a,yy),fill='#eeb7bd',width=2)
            d.ellipse((x+a-4,yy-4,x+a+4,yy+4),fill=accent)
            d.ellipse((x-a-4,yy-4,x-a+4,yy+4),fill='#7f1824')
    elif kind=='ticaret':
        for i in range(3):
            xx=x-100+i*69
            d.rectangle((xx,y-22,xx+58,y+49),outline=accent,width=4)
            d.line((xx+29,y-22,xx+29,y+49),fill=accent,width=2)
        d.line((x-100,y-65,x+95,y-65),fill=accent,width=5)
        d.line((x+75,y-82,x+95,y-65,x+75,y-48),fill=accent,width=5)
        d.line((x+100,y+85,x-95,y+85),fill='#7f1824',width=5)
        d.line((x-75,y+68,x-95,y+85,x-75,y+102),fill='#7f1824',width=5)
    elif kind=='savunma':
        points=[(x,y-106),(x+91,y-68),(x+82,y+28),(x,y+102),(x-82,y+28),(x-91,y-68),(x,y-106)]
        d.line(points,fill=accent,width=6,joint='curve')
        d.line((x-34,y,x-7,y+34,x+42,y-35),fill=accent,width=6)
    elif kind=='dunya':
        d.ellipse((x-100,y-100,x+100,y+100),outline=accent,width=5)
        d.ellipse((x-42,y-100,x+42,y+100),outline=accent,width=3)
        d.line((x-100,y,x+100,y),fill=accent,width=3)
        d.arc((x-100,y-48,x+100,y+48),0,360,fill=accent,width=3)
    else:
        d.rounded_rectangle((x-75,y-100,x+75,y+100),radius=12,outline=accent,width=5)
        for yy in range(y-62,y+72,30): d.line((x-48,yy,x+48,yy),fill=accent,width=4)
    d.line((46,477,1154,477),fill='#e2c6ca',width=2)
    d.text((46,493),'Olay fotoğrafı değildir.',font=font(16),fill=muted)
    os.makedirs(os.path.dirname(dst),exist_ok=True)
    tmp=dst+'.editorial.tmp'
    im.save(tmp,'WEBP',quality=84,method=4)
    # Sabit çıktıyı yeniden yazma.
    if os.path.exists(dst) and open(dst,'rb').read()==open(tmp,'rb').read():
        os.unlink(tmp)
        return False
    os.replace(tmp,dst)
    return True
