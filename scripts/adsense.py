#!/usr/bin/env python3
"""Herkese açık sayfaların <head> bölümüne Google AdSense kodunu bir kez ekler.

Kullanım (site kökünde): python3 scripts/adsense.py
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
META = '<meta name="google-adsense-account" content="ca-pub-4451171331582882">'
SCRIPT = '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-4451171331582882" crossorigin="anonymous"></script>'

EXCLUDED_PAGES = {
    '404', '404.html', '500.html', 'offline', 'admin', 'yonetim', 'panel',
    'test', 'tests', 'preview', 'onizleme', 'private', 'ozel',
    'login', 'logout', 'giris', 'giris-yap', 'kayit', 'kayit-ol', 'signup',
    'register', 'uye', 'uyelik', 'hesap', 'hesabim', 'profil', 'auth',
    'reset', 'reset-password', 'sifre', 'sifre-sifirla', 'sifremi-unuttum',
    'yeni-sifre', 'scripts', 'vendor',
}
SKIP_DIRS = {'.git', '.github', '__pycache__', 'node_modules', 'ekran-goruntuleri'}


def excluded(path):
    p = os.fspath(path).replace('\\', '/')
    root = ROOT.replace('\\', '/').rstrip('/') + '/'
    absolute = os.path.abspath(p).replace('\\', '/')
    if absolute.startswith(root):
        p = absolute[len(root):]
    parts = [x.lower() for x in p.split('/') if x]
    return bool(parts and (parts[0] in EXCLUDED_PAGES or parts[-1] == '404.html' or parts[-1] == '500.html'))


def add_adsense(path, content):
    """Sayfaya uygunsa yalnızca eksik AdSense etiketlerini ekler."""
    if not os.fspath(path).lower().endswith(('.html', '.htm')) or not isinstance(content, str):
        return content
    if excluded(path):
        return content

    head = re.search(r'<head\b[^>]*>', content, re.I)
    end = re.search(r'</head\s*>', content, re.I)
    implicit = False
    if head and end and end.start() >= head.end():
        section = content[head.end():end.start()]
    else:
        html = re.search(r'<html\b[^>]*>', content[:1000], re.I)
        body = re.search(r'<(?:body|main)\b', content, re.I)
        if head or not html or not body:
            return content
        section = content[html.end():body.start()]
        implicit = True

    # Yönlendirme sayfalarına reklam kodu ekleme.
    for meta in re.findall(r'<meta\b[^>]*>', section, re.I):
        if re.search(r'''http-equiv\s*=\s*["']?\s*refresh\b''', meta, re.I):
            return content

    tags = []
    if not re.search(r'''<meta\b[^>]*\bname\s*=\s*["']google-adsense-account["']''', content, re.I):
        tags.append(META)
    if not re.search(r'<script\b[^>]*pagead2\.googlesyndication\.com/pagead/js/adsbygoogle\.js', content, re.I):
        tags.append(SCRIPT)
    if not tags:
        return content

    snippet = '\n'.join(tags)
    if implicit:
        # KOD SIFIR gibi açık <head> etiketi olmayan sayfalar.
        h = re.search(r'<html\b[^>]*>', content, re.I)
        b = re.search(r'<(?:body|main)\b', content, re.I)
        inner = content[h.end():b.start()]
        return content[:h.end()] + '<head>' + inner + snippet + '\n</head>\n' + content[b.start():]
    # Başlangıçtaki meta verileri mevcut okuma sınırları içinde kalsın.
    return content[:end.start()] + snippet + '\n' + content[end.start():]


def apply_site(root=None):
    root = os.path.abspath(root or ROOT)
    changed = 0
    for dirpath, dirs, files in os.walk(root):
        rel_dir = os.path.relpath(dirpath, root)
        dirs[:] = [
            d for d in dirs
            if d not in SKIP_DIRS and not (rel_dir == '.' and d.lower() in EXCLUDED_PAGES)
        ]
        for name in files:
            if not name.lower().endswith(('.html', '.htm')):
                continue
            path = os.path.join(dirpath, name)
            if os.path.islink(path):
                continue
            with open(path, encoding='utf-8', newline='') as f:
                old = f.read()
            new = add_adsense(os.path.relpath(path, root), old)
            if new != old:
                with open(path, 'w', encoding='utf-8', newline='') as f:
                    f.write(new)
                changed += 1
    print(f'AdSense: {changed} sayfa güncellendi.')
    return changed


if __name__ == '__main__':
    apply_site(sys.argv[1] if len(sys.argv) > 1 else ROOT)
