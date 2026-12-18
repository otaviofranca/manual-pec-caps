#!/usr/bin/env python3
"""Prepara o site para publicar. Roda sozinho no GitHub (Actions) a cada alteração.
Gera: conteudo/indice.json, precache.json, versao.json e sw.js (a partir de sw.template.js).
Uso local: python3 ferramentas/build.py"""
import hashlib, json, os, datetime, sys
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(RAIZ)

# 1) índice dos módulos (ordenado pelo campo "ordem")
mods = []
for nome in sorted(os.listdir('conteudo/modulos')):
    if not nome.endswith('.json'):
        continue
    with open('conteudo/modulos/' + nome, encoding='utf-8') as f:
        m = json.load(f)
    erros = [s.get('id') for s in m.get('secoes', []) if not s.get('id')]
    if erros:
        sys.exit(f'Erro: em {nome} há seção sem "id".')
    mods.append({'id': m['id'], 'ordem': m.get('ordem', 99), 'numero': m.get('numero', ''), 'titulo': m.get('titulo', ''),
                 'subtitulo': m.get('subtitulo', ''), 'arquivo': nome, 'secoes': len(m.get('secoes', []))})
ids = [m['id'] for m in mods]
if len(ids) != len(set(ids)):
    sys.exit('Erro: dois módulos com o mesmo "id".')
mods.sort(key=lambda m: (m['ordem'], m['id']))
with open('conteudo/indice.json', 'w', encoding='utf-8') as f:
    json.dump({'modulos': mods}, f, ensure_ascii=False, indent=1)

# 2) lista de arquivos para funcionar sem internet
app = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css', 'js/app.js', 'js/marked.js', 'versao.json',
       'icones/favicon.png', 'icones/apple-touch-icon.png', 'icones/icone-192.png', 'icones/icone-512.png', 'icones/icone-maskable-512.png']
conteudo = ['conteudo/indice.json', 'conteudo/novidades.json'] + ['conteudo/modulos/' + m['arquivo'] for m in mods]
imagens = sorted('conteudo/imagens/' + n for n in os.listdir('conteudo/imagens') if not n.startswith('.'))
lista = app + conteudo + imagens

# 3) versão = data + resumo (hash) de tudo que o app usa
h = hashlib.sha256()
for p in lista:
    if p in ('./', 'versao.json'):
        continue
    with open(p, 'rb') as f:
        h.update(p.encode() + f.read())
with open('sw.template.js', 'rb') as f:
    h.update(f.read())
hoje = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=-3)))
versao = hoje.strftime('%Y.%m.%d') + '-' + h.hexdigest()[:7]
with open('versao.json', 'w', encoding='utf-8') as f:
    json.dump({'versao': versao, 'data': hoje.strftime('%d/%m/%Y %H:%M')}, f, ensure_ascii=False)
with open('precache.json', 'w', encoding='utf-8') as f:
    json.dump(lista, f, ensure_ascii=False, indent=0)
with open('sw.template.js', encoding='utf-8') as f:
    sw = f.read().replace('__VERSAO__', versao)
with open('sw.js', 'w', encoding='utf-8') as f:
    f.write(sw)
tam = sum(os.path.getsize(p) for p in lista if p != './') / 1e6
print(f'Versão {versao} · {len(mods)} módulos · {len(imagens)} imagens · {tam:.1f} MB para uso sem internet')
