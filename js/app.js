/* Manual PEC · CAPS AD — app (sem framework, sem etapa de build).
   O conteúdo fica em conteudo/ (JSON editado pelo painel /admin ou direto no repositório). */
(() => {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const app = $('#app');
  const estado = { indice: null, modulos: {}, novidades: null, versao: null, buscaIdx: null, eventoInstalar: null };

  // ---------- armazenamento local (progresso, salvos, último lugar) ----------
  const ler = (k, d) => { try { const v = localStorage.getItem('mpec:' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  const gravar = (k, v) => { try { localStorage.setItem('mpec:' + k, JSON.stringify(v)); } catch (e) { /* armazenamento indisponível */ } };
  const vistos = () => new Set(ler('vistos', []));
  const marcarVisto = (m, s) => { const v = vistos(); v.add(m + '/' + s); gravar('vistos', [...v]); gravar('ultimo', { m, s }); };
  const salvos = () => ler('salvos', []);
  const alternarSalvo = (m, s) => { let l = salvos(); const k = m + '/' + s; l = l.includes(k) ? l.filter((x) => x !== k) : [k, ...l]; gravar('salvos', l); return l.includes(k); };

  // ---------- utilidades ----------
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const md = (t) => (t ? marked.parse(String(t), { breaks: false }) : '');
  const mdIn = (t) => (t ? marked.parseInline(String(t)) : '');
  const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const semMd = (t) => String(t || '').replace(/<[^>]+>/g, ' ').replace(/[*_#`>|\\]/g, '').replace(/\s+/g, ' ').trim();
  const img = (p) => String(p || '').replace(/^\/+/, '');

  async function json(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(url + ' ' + r.status);
    return r.json();
  }

  async function carregar() {
    estado.indice = await json('conteudo/indice.json');
    await Promise.all(estado.indice.modulos.map(async (m) => { estado.modulos[m.id] = await json('conteudo/modulos/' + m.arquivo); }));
    try { estado.novidades = await json('conteudo/novidades.json'); } catch (e) { estado.novidades = { itens: [] }; }
    try { estado.versao = await json('versao.json'); } catch (e) { estado.versao = null; }
  }
  const modsOrdenados = () => estado.indice.modulos.map((m) => estado.modulos[m.id]).filter(Boolean);

  // ---------- índice de busca ----------
  function textoBloco(b) {
    switch (b.tipo) {
      case 'texto': return b.corpo;
      case 'figura': return [b.legenda, b.alt, ...(b.itens || []).map((i) => i.texto)].join(' ');
      case 'caixa': return b.titulo + ' ' + b.corpo;
      case 'cartoes': return (b.itens || []).map((i) => i.titulo + ' ' + i.texto).join(' ');
      case 'fluxo': return (b.etapas || []).map((e) => e.titulo + ' ' + e.texto).join(' ');
      case 'checklist': return (b.itens || []).join(' ');
      case 'tabela': return b.html;
      default: return '';
    }
  }
  function montarBusca() {
    const idx = [];
    for (const m of modsOrdenados()) for (const s of m.secoes || []) {
      idx.push({ m: m.id, s: s.id, b: -1, tit: s.titulo, mod: m.titulo, txt: semMd(s.titulo + ' ' + s.rotulo), titulo: true });
      (s.blocos || []).forEach((b, i) => idx.push({ m: m.id, s: s.id, b: i, tit: s.titulo, mod: m.titulo, txt: semMd(textoBloco(b)) }));
    }
    idx.forEach((e) => (e.n = norm(e.txt)));
    estado.buscaIdx = idx;
  }
  function buscar(q) {
    const termos = norm(q).split(/\s+/).filter((t) => t.length > 1);
    if (!termos.length) return [];
    const vistosSec = new Map();
    for (const e of estado.buscaIdx) {
      if (!termos.every((t) => e.n.includes(t))) continue;
      const k = e.m + '/' + e.s;
      const pontos = (e.titulo ? 10 : 1) + (norm(e.tit).includes(termos[0]) ? 5 : 0);
      const atual = vistosSec.get(k);
      if (!atual || pontos > atual.pontos) vistosSec.set(k, { ...e, pontos });
    }
    return [...vistosSec.values()].sort((a, b) => b.pontos - a.pontos).slice(0, 60);
  }
  function trecho(txt, q) {
    const termos = norm(q).split(/\s+/).filter((t) => t.length > 1);
    const n = norm(txt); let i = n.indexOf(termos[0] || ''); if (i < 0) i = 0;
    const ini = Math.max(0, i - 60), fim = Math.min(txt.length, i + 140);
    let t = esc((ini ? '…' : '') + txt.slice(ini, fim) + (fim < txt.length ? '…' : ''));
    for (const termo of termos) {
      // destaca ignorando acentos: procura no texto normalizado e marca a mesma posição
      const base = norm(t); let out = '', p = 0, j;
      while ((j = base.indexOf(termo, p)) >= 0) { out += t.slice(p, j) + '<mark>' + t.slice(j, j + termo.length) + '</mark>'; p = j + termo.length; }
      t = out + t.slice(p);
    }
    return t;
  }

  // ---------- render dos blocos ----------
  function rFigura(b, id) {
    const pinos = (b.pinos || []).map((p) => `<button class="pin" data-n="${p.n}" style="left:${p.x}%;top:${p.y}%" aria-label="Ponto ${p.n}">${p.n}</button>`).join('');
    const dq = (b.destaques || []).map((d) => `<span class="destq" style="left:${d.x}%;top:${d.y}%;width:${d.l}%;height:${d.a}%"></span>`).join('');
    const leg = (b.itens || []).length ? `<ol class="leg">${b.itens.map((i) => `<li data-n="${i.n}"><span class="k">${i.n}</span><div>${md(i.texto)}</div></li>`).join('')}</ol>` : '';
    return `<figure id="${id}"><div class="frame"><img src="${esc(img(b.imagem))}" alt="${esc(b.alt)}" loading="lazy">${dq}${pinos}</div>
      <figcaption>${esc(b.legenda)} <button class="ampliar" data-ampliar>Ampliar imagem</button></figcaption>${leg}</figure>`;
  }
  function rBloco(b, i, m, s) {
    const id = `b-${i}`;
    switch (b.tipo) {
      case 'texto': return `<div class="bloco texto" id="${id}">${md(b.corpo)}</div>`;
      case 'figura': return `<div class="bloco">${rFigura(b, id)}</div>`;
      case 'caixa': return `<div class="bloco caixa ${esc(b.estilo || 'exemplo')}" id="${id}">${b.titulo ? `<h3>${esc(b.titulo)}</h3>` : ''}${md(b.corpo)}</div>`;
      case 'cartoes': return `<div class="bloco cartoes" id="${id}">${(b.itens || []).map((c) => `<div class="c">${c.numero ? `<span class="n">${esc(c.numero)}</span>` : ''}${c.titulo ? `<h3>${esc(c.titulo)}</h3>` : ''}${md(c.texto)}</div>`).join('')}</div>`;
      case 'fluxo': return `<div class="bloco fluxo" id="${id}">${(b.etapas || []).map((e) => `<div class="e"><b>${esc(e.titulo)}</b><span>${esc(e.texto)}</span></div>`).join('')}</div>`;
      case 'checklist': {
        const k = `chk:${m}/${s}/${i}`; const marc = ler(k, []);
        return `<ul class="bloco check" id="${id}" data-chk="${k}">${(b.itens || []).map((t, j) => `<li><label><input type="checkbox" data-j="${j}" ${marc.includes(j) ? 'checked' : ''}> <span>${mdIn(t)}</span></label></li>`).join('')}</ul>`;
      }
      case 'tabela': return `<div class="bloco tabela" id="${id}">${b.html || ''}</div>`;
      default: return '';
    }
  }

  // ---------- telas ----------
  function progressoMod(m) {
    const v = vistos(); const tot = (m.secoes || []).length || 1;
    const n = (m.secoes || []).filter((s) => v.has(m.id + '/' + s.id)).length;
    return Math.round((n / tot) * 100);
  }
  function telaInicio() {
    const ult = ler('ultimo', null);
    let cont = '';
    if (ult && estado.modulos[ult.m]) {
      const m = estado.modulos[ult.m]; const s = (m.secoes || []).find((x) => x.id === ult.s);
      if (s) cont = `<a class="continuar" href="#/m/${m.id}/${s.id}"><small>Continuar de onde parei</small><b>${esc(s.titulo)}</b><small>${esc(m.titulo)}</small></a>`;
    }
    if (estado.novidades && ler('novidadesVistas', null) === null) gravar('novidadesVistas', String(estado.novidades.versao_conteudo));
    const novo = estado.novidades && ler('novidadesVistas', '') !== String(estado.novidades.versao_conteudo);
    app.innerHTML = `
      <h1>Olá! O que você quer fazer no PEC?</h1>
      <form class="busca-home" data-busca><input type="search" name="q" placeholder="Buscar: CIAP, registro tardio, SIGTAP…" aria-label="Buscar no manual"></form>
      ${cont}
      ${novo ? `<a class="card" href="#/novidades" style="display:block;text-decoration:none;color:inherit"><b>O manual foi atualizado</b><span class="ponto"></span><br><small>Veja o que mudou.</small></a>` : ''}
      <h2>Módulos</h2>
      <div class="mods">${modsOrdenados().map((m) => {
        const p = progressoMod(m);
        return `<a class="mod" href="#/m/${m.id}"><span class="num">${esc(m.numero || '★')}</span><span class="t"><b>${esc(m.titulo)}</b><small>${esc(m.subtitulo)}</small><span class="barra"><i style="width:${p}%"></i></span></span></a>`;
      }).join('')}</div>
      <p class="rodape">${estado.versao ? 'Versão ' + esc(estado.versao.versao) + ' · ' : ''}<a href="#/instalar">Como instalar o app</a></p>`;
  }
  function telaModulo(id) {
    const m = estado.modulos[id]; if (!m) return telaNaoAchei();
    const v = vistos();
    app.innerHTML = `
      <div class="cab-mod"><div class="k">${m.numero ? 'Módulo ' + esc(m.numero) : 'Introdução'}</div><h1>${esc(m.titulo)}</h1><p>${esc(m.subtitulo)}</p></div>
      <ol class="secs">${(m.secoes || []).map((s) => `<li><a href="#/m/${m.id}/${s.id}"><span class="n">${esc(s.numero || '•')}</span><span class="t">${s.rotulo ? `<small>${esc(s.rotulo)}</small>` : ''}${esc(s.titulo)}</span>${v.has(m.id + '/' + s.id) ? '<span class="ok" aria-label="Visto">✓</span>' : ''}</a></li>`).join('')}</ol>`;
  }
  function telaSecao(mid, sid, bloco) {
    const m = estado.modulos[mid]; if (!m) return telaNaoAchei();
    const lista = m.secoes || []; const i = lista.findIndex((x) => x.id === sid); if (i < 0) return telaModulo(mid);
    const s = lista[i]; const ant = lista[i - 1]; const prox = lista[i + 1];
    const proxMod = !prox ? modsOrdenados()[modsOrdenados().indexOf(m) + 1] : null;
    const salvo = salvos().includes(mid + '/' + sid);
    app.innerHTML = `
      <div class="sec-cab">${s.numero ? `<span class="n">${esc(s.numero)}</span>` : ''}<div><div class="k">${esc(s.rotulo || m.titulo)}</div><h1>${esc(s.titulo)}</h1></div>
        <button class="fav ${salvo ? 'on' : ''}" data-salvar aria-label="Salvar">★</button></div>
      ${(s.blocos || []).map((b, j) => rBloco(b, j, mid, sid)).join('')}
      <div class="nav-sec">
        ${ant ? `<a href="#/m/${mid}/${ant.id}"><b>‹ Anterior</b>${esc(ant.titulo)}</a>` : `<a href="#/m/${mid}"><b>‹ Módulo</b>${esc(m.titulo)}</a>`}
        ${prox ? `<a class="prox" href="#/m/${mid}/${prox.id}"><b>Próximo ›</b>${esc(prox.titulo)}</a>` : proxMod ? `<a class="prox" href="#/m/${proxMod.id}"><b>Próximo módulo ›</b>${esc(proxMod.titulo)}</a>` : `<a class="prox" href="#/"><b>Fim ›</b>Voltar ao início</a>`}
      </div>`;
    marcarVisto(mid, sid);
    $('[data-salvar]').onclick = (e) => e.currentTarget.classList.toggle('on', alternarSalvo(mid, sid));
    if (bloco != null && bloco >= 0) {
      const el = document.getElementById('b-' + bloco);
      if (el) { setTimeout(() => { el.scrollIntoView({ block: 'center' }); el.classList.add('destaque'); }, 60); return; }
    }
    window.scrollTo(0, 0);
  }
  function telaBusca(q) {
    app.innerHTML = `<h1>Buscar no manual</h1>
      <form class="busca-home" data-busca><input type="search" name="q" value="${esc(q)}" placeholder="Ex.: CIAP, cadastro, SIGTAP" aria-label="Buscar" autofocus></form>
      <div id="resultados"></div>`;
    const out = $('#resultados');
    const mostrar = (texto) => {
      if (!texto.trim()) { out.innerHTML = '<p class="vazio">Digite uma palavra. A busca procura em todos os módulos, legendas e quadros.</p>'; return; }
      const r = buscar(texto);
      out.innerHTML = r.length ? `<p><small>${r.length} resultado(s)</small></p>` + r.map((e) => `<a class="res" href="#/m/${e.m}/${e.s}${e.b >= 0 ? '?b=' + e.b : ''}"><small>${esc(e.mod)}</small><b>${esc(e.tit)}</b><span>${trecho(e.txt, texto)}</span></a>`).join('')
        : '<p class="vazio">Nada encontrado. Tente outra palavra.</p>';
    };
    mostrar(q);
    const inp = $('input[name=q]');
    inp.addEventListener('input', () => { mostrar(inp.value); history.replaceState(null, '', '#/busca?q=' + encodeURIComponent(inp.value)); });
    setTimeout(() => inp.focus(), 50);
  }
  function telaSalvos() {
    const l = salvos().map((k) => { const [m, s] = k.split('/'); const mod = estado.modulos[m]; const sec = mod && (mod.secoes || []).find((x) => x.id === s); return sec ? { m, s, mod, sec } : null; }).filter(Boolean);
    app.innerHTML = `<h1>Salvos</h1>${l.length ? l.map((e) => `<a class="res" href="#/m/${e.m}/${e.s}"><small>${esc(e.mod.titulo)}</small><b>${esc(e.sec.titulo)}</b></a>`).join('') : '<p class="vazio">Você ainda não salvou nenhum passo. Toque na ★ no alto de um passo para guardar aqui.</p>'}`;
  }
  function telaMais() {
    const novo = estado.novidades && ler('novidadesVistas', '') !== String(estado.novidades.versao_conteudo);
    app.innerHTML = `<h1>Mais</h1><div class="lista-mais">
      <a href="#/novidades">Novidades do manual${novo ? '<span class="ponto"></span>' : ''}<small>O que mudou nas últimas versões</small></a>
      <a href="#/instalar">Como instalar o app<small>Android e iPhone</small></a>
      <a href="#/progresso">Meu progresso<small>Passos vistos e como recomeçar</small></a>
      <a href="#/sobre">Sobre o manual<small>Versão, fontes e cuidados</small></a>
      <a href="#/mais" data-recomecar>Baixar o manual de novo<small>Use se algo parecer desatualizado ou travado</small></a>
      <a href="#/ferramentas/pinos">Ferramenta para quem edita<small>Achar a posição dos números nas imagens</small></a></div>`;
  }
  app.addEventListener('click', (e) => { if (e.target.closest('[data-recomecar]')) { e.preventDefault(); if (navigator.onLine) estado.recomecarApp ? estado.recomecarApp() : location.reload(); else alert('Conecte-se à internet para baixar o manual de novo.'); } });
  function telaNovidades() {
    const n = estado.novidades || { itens: [] };
    app.innerHTML = `<h1>Novidades</h1>${(n.itens || []).map((i) => `<div class="nov"><small>${esc(i.data)}</small><h3 style="margin:2px 0">${esc(i.titulo)}</h3>${md(i.texto)}</div>`).join('') || '<p class="vazio">Sem novidades.</p>'}`;
    gravar('novidadesVistas', String(n.versao_conteudo));
  }
  function telaProgresso() {
    const v = vistos();
    app.innerHTML = `<h1>Meu progresso</h1>${modsOrdenados().map((m) => `<div class="card"><b>${esc(m.titulo)}</b><div class="barra"><i style="width:${progressoMod(m)}%"></i></div><small>${(m.secoes || []).filter((s) => v.has(m.id + '/' + s.id)).length} de ${(m.secoes || []).length} passos vistos</small></div>`).join('')}
      <p><button class="botao" data-zerar>Recomeçar do zero</button></p><p><small>O progresso fica só neste aparelho. Ninguém mais vê.</small></p>`;
    $('[data-zerar]').onclick = () => { if (confirm('Apagar o progresso deste aparelho?')) { gravar('vistos', []); gravar('ultimo', null); telaProgresso(); } };
  }
  function ehIOS() { return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function instalado() { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; }
  function telaInstalar() {
    const ios = ehIOS();
    app.innerHTML = `<h1>Como instalar o app</h1>
      ${instalado() ? '<div class="caixa faca"><h3>O app já está instalado neste aparelho.</h3><p>Ele abre pelo ícone <b>Manual PEC</b> na tela inicial.</p></div>' : ''}
      ${estado.eventoInstalar ? '<p><button class="botao" data-instalar>Instalar agora</button></p>' : ''}
      <h2>${ios ? 'iPhone ou iPad' : 'Android'}</h2>
      ${ios ? `<ol class="passos-inst"><li>Abra este endereço no <b>Safari</b>. Em outro navegador a opção pode não aparecer.</li><li>Toque no botão <b>Compartilhar</b> (o quadrado com a seta para cima).</li><li>Role e toque em <b>Adicionar à Tela de Início</b>.</li><li>Toque em <b>Adicionar</b>. O ícone <b>Manual PEC</b> aparece na tela inicial.</li></ol>`
            : `<ol class="passos-inst"><li>Abra este endereço no <b>Chrome</b>.</li><li>Toque em <b>Instalar app</b>, se aparecer, ou no menu <b>⋮</b> e depois em <b>Instalar app</b> (ou <b>Adicionar à tela inicial</b>).</li><li>Confirme. O ícone <b>Manual PEC</b> aparece na tela inicial.</li></ol>`}
      <h2>${ios ? 'Android' : 'iPhone ou iPad'}</h2>
      ${!ios ? `<ol class="passos-inst"><li>Abra no <b>Safari</b>.</li><li>Toque em <b>Compartilhar</b>.</li><li>Toque em <b>Adicionar à Tela de Início</b>.</li></ol>`
             : `<ol class="passos-inst"><li>Abra no <b>Chrome</b>.</li><li>Toque no menu <b>⋮</b>.</li><li>Toque em <b>Instalar app</b>.</li></ol>`}
      <div class="caixa exemplo"><h3>Funciona sem internet</h3><p>Depois de aberto uma vez, o manual fica salvo no aparelho. Quando houver uma versão nova, o app mostra o aviso <b>Nova versão do manual disponível</b>. Toque em <b>Atualizar</b>.</p></div>`;
    const b = $('[data-instalar]'); if (b) b.onclick = async () => { estado.eventoInstalar.prompt(); await estado.eventoInstalar.userChoice; estado.eventoInstalar = null; telaInstalar(); };
  }
  function telaSobre() {
    app.innerHTML = `<h1>Sobre o manual</h1>
      <p>Manual do PEC e-SUS APS para a equipe do <b>CAPS AD II Dr. Clidenor</b> (Teresina). As telas foram tiradas no PEC com cadastros de teste; nomes, CPF e CNS foram cobertos.</p>
      <div class="caixa atencao"><h3>Dúvidas sobre o seu perfil</h3><p>O PEC mostra funções diferentes para cada profissional. Se um botão não aparecer para você, fale com a coordenação.</p></div>
      <p><small>${estado.versao ? 'Versão do app: ' + esc(estado.versao.versao) + ' · publicada em ' + esc(estado.versao.data) : ''}</small></p>`;
  }
  function telaPinos() {
    const imgs = [...new Set(modsOrdenados().flatMap((m) => (m.secoes || []).flatMap((s) => (s.blocos || []).filter((b) => b.tipo === 'figura').map((b) => img(b.imagem)))))].sort();
    app.innerHTML = `<h1>Posição dos números</h1>
      <p>Para quem edita o manual. Escolha a imagem e toque no ponto onde o número deve ficar. Copie os valores <b>x</b> e <b>y</b> para o campo <b>Pinos</b> da figura no painel de edição.</p>
      <p><select id="selImg" style="width:100%;font:inherit;padding:10px;border-radius:10px">${imgs.map((i) => `<option>${esc(i)}</option>`).join('')}</select></p>
      <p><input type="search" id="outraImg" placeholder="ou cole o caminho de uma imagem nova (conteudo/imagens/…)" style="width:100%"></p>
      <div class="ferr-img" id="ferrImg"><img id="ferrFoto" alt=""></div>
      <p class="ferr-saida" id="ferrSaida">Toque na imagem.</p>`;
    const sel = $('#selImg'), foto = $('#ferrFoto'), saida = $('#ferrSaida'), outra = $('#outraImg');
    const carregarImg = (p) => { foto.src = p; };
    sel.onchange = () => carregarImg(sel.value); outra.onchange = () => outra.value && carregarImg(outra.value.replace(/^\/+/, ''));
    carregarImg(sel.value);
    $('#ferrImg').onclick = (e) => {
      const r = foto.getBoundingClientRect(); const x = ((e.clientX - r.left) / r.width * 100).toFixed(1); const y = ((e.clientY - r.top) / r.height * 100).toFixed(1);
      saida.textContent = `x: ${x}   y: ${y}`;
      $('#ferrImg').querySelectorAll('.pin').forEach((p) => p.remove());
      $('#ferrImg').insertAdjacentHTML('beforeend', `<span class="pin" style="left:${x}%;top:${y}%">•</span>`);
      try { navigator.clipboard && navigator.clipboard.writeText(`x: ${x}, y: ${y}`); } catch (err) { /* sem área de transferência */ }
    };
  }
  function telaNaoAchei() { app.innerHTML = '<p class="vazio">Não encontrei esta página. <a href="#/">Voltar ao início</a></p>'; }

  // ---------- roteador ----------
  function rota() {
    const h = location.hash.replace(/^#/, '') || '/';
    const [caminho, qs] = h.split('?'); const p = new URLSearchParams(qs || '');
    const partes = caminho.split('/').filter(Boolean);
    let aba = 'inicio';
    if (partes[0] === 'm' && partes[2]) telaSecao(partes[1], partes[2], p.has('b') ? +p.get('b') : null);
    else if (partes[0] === 'm') telaModulo(partes[1]);
    else if (partes[0] === 'busca') { telaBusca(p.get('q') || ''); aba = 'busca'; }
    else if (partes[0] === 'favoritos') { telaSalvos(); aba = 'favoritos'; }
    else if (partes[0] === 'mais') { telaMais(); aba = 'mais'; }
    else if (partes[0] === 'novidades') { telaNovidades(); aba = 'mais'; }
    else if (partes[0] === 'instalar') { telaInstalar(); aba = 'mais'; }
    else if (partes[0] === 'progresso') { telaProgresso(); aba = 'mais'; }
    else if (partes[0] === 'sobre') { telaSobre(); aba = 'mais'; }
    else if (partes[0] === 'ferramentas') { telaPinos(); aba = 'mais'; }
    else telaInicio();
    document.querySelectorAll('.abas a').forEach((a) => a.classList.toggle('ativa', a.dataset.aba === aba));
    $('#btnVoltar').hidden = partes.length === 0;
    $('#btnVoltar').href = partes[0] === 'm' && partes[2] ? '#/m/' + partes[1] : '#/';
    if (!(partes[0] === 'm' && partes[2] && p.has('b'))) window.scrollTo(0, 0);
  }

  // ---------- interações globais ----------
  app.addEventListener('submit', (e) => {
    if (e.target.matches('[data-busca]')) { e.preventDefault(); const q = e.target.q.value; location.hash = '#/busca?q=' + encodeURIComponent(q); }
  });
  app.addEventListener('click', (e) => {
    const pin = e.target.closest('.pin[data-n]'); const li = e.target.closest('.leg li');
    const fig = e.target.closest('figure');
    if ((pin || li) && fig && !e.target.closest('a')) {
      const n = (pin || li).dataset.n; const zoomAberto = !!e.target.closest('#zoom');
      fig.querySelectorAll('.pin,.leg li').forEach((x) => x.classList.toggle('ativo', x.dataset.n === n));
      if (pin && !zoomAberto) { const item = fig.querySelector(`.leg li[data-n="${n}"]`); if (item) item.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
      if (li) { const p2 = fig.querySelector(`.pin[data-n="${n}"]`); if (p2) p2.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
      return;
    }
    if (e.target.matches('[data-ampliar]') || (e.target.tagName === 'IMG' && e.target.closest('figure .frame'))) {
      const frame = e.target.closest('figure').querySelector('.frame').cloneNode(true);
      const area = $('#zoomArea'); area.innerHTML = ''; const f = document.createElement('figure'); f.style.cssText = 'border:0;background:none;padding:0;margin:0';
      f.appendChild(frame); area.appendChild(f); $('#zoom').hidden = false; document.body.style.overflow = 'hidden';
    }
  });
  app.addEventListener('change', (e) => {
    const ul = e.target.closest('[data-chk]'); if (!ul) return;
    gravar(ul.dataset.chk, [...ul.querySelectorAll('input')].map((x, j) => (x.checked ? j : -1)).filter((j) => j >= 0));
  });
  $('#zoomFechar').onclick = () => { $('#zoom').hidden = true; document.body.style.overflow = ''; };
  $('#zoom').addEventListener('click', (e) => {
    const pin = e.target.closest('.pin[data-n]'); if (!pin) return;
    e.currentTarget.querySelectorAll('.pin').forEach((x) => x.classList.toggle('ativo', x === pin));
  });
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); estado.eventoInstalar = e; });
  const online = () => { $('#avisoOffline').hidden = navigator.onLine; };
  window.addEventListener('online', online); window.addEventListener('offline', online);

  // ---------- atualização (o app pergunta antes) ----------
  const versaoDe = (sw) => new Promise((ok) => {
    if (!sw) return ok(null);
    const canal = new MessageChannel(); const t = setTimeout(() => ok(null), 1500);
    canal.port1.onmessage = (e) => { clearTimeout(t); ok(e.data && e.data.versao); };
    try { sw.postMessage('VERSAO', [canal.port2]); } catch (err) { clearTimeout(t); ok(null); }
  });
  async function recomecarApp() {
    // último recurso: apaga o app salvo no aparelho e baixa tudo de novo
    try { const r = await navigator.serviceWorker.getRegistration(); if (r) await r.unregister(); } catch (e) { /* segue */ }
    try { for (const k of await caches.keys()) if (k.startsWith('manual-pec-')) await caches.delete(k); } catch (e) { /* segue */ }
    location.reload();
  }
  estado.recomecarApp = recomecarApp;
  async function talvezAvisar(reg) {
    const esperando = reg.waiting; if (!esperando) return;
    const [nova, atual] = await Promise.all([versaoDe(esperando), versaoDe(navigator.serviceWorker.controller)]);
    if (nova && atual && nova === atual) { esperando.postMessage('ATUALIZAR'); return; } // mesma versão: troca em silêncio
    const aviso = $('#avisoAtualizar'); aviso.hidden = false;
    esperando.addEventListener('statechange', () => { if (esperando.state === 'redundant') aviso.hidden = true; });
    $('#btnAtualizar').textContent = 'Atualizar';
    $('#btnAtualizar').onclick = () => {
      estado.pediuAtualizar = true; $('#btnAtualizar').textContent = 'Atualizando…';
      if (reg.waiting) reg.waiting.postMessage('ATUALIZAR');
      // se em 4 s o app não recarregou, recomeça do zero (garante que o botão sempre funciona)
      setTimeout(() => recomecarApp(), 4000);
    };
    $('#btnDepois').onclick = () => { aviso.hidden = true; };
  }
  async function registrarSW() {
    if (!('serviceWorker' in navigator)) return;
    // só pergunta se o app já estava instalado antes (na primeira visita não há o que atualizar)
    const jaTinha = !!navigator.serviceWorker.controller;
    const reg = await navigator.serviceWorker.register('sw.js');
    if (jaTinha) talvezAvisar(reg);
    reg.addEventListener('updatefound', () => {
      const novo = reg.installing;
      novo && novo.addEventListener('statechange', () => { if (novo.state === 'installed' && jaTinha) talvezAvisar(reg); });
    });
    let recarregou = false;
    // recarrega só quando a pessoa tocou em Atualizar (na primeira instalação não recarrega)
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (estado.pediuAtualizar && !recarregou) { recarregou = true; location.reload(); } });
    const verificar = () => reg.update().catch(() => {});
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') verificar(); });
    setInterval(verificar, 30 * 60 * 1000);
  }

  // ---------- início ----------
  (async () => {
    online();
    try { await carregar(); montarBusca(); }
    catch (e) { app.innerHTML = '<p class="vazio">Não consegui carregar o manual. Verifique a internet e abra de novo.</p>'; console.error(e); return; }
    window.addEventListener('hashchange', rota); rota();
    registrarSW().catch((e) => console.warn('SW', e));
  })();
})();
