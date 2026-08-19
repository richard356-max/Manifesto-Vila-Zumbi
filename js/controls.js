// js/controls.js (corrigido: move #controls de forma robusta e mantém classes)
export function attachControls(readerInstance){
  // ----- handlers básicos (navegação/zoom/teclas) -----
  const elBtnNext = document.getElementById('btn-next');
  const elBtnPrev = document.getElementById('btn-prev');
  const elZoomIn = document.getElementById('zoom-in');
  const elZoomOut = document.getElementById('zoom-out');
  const elZoomReset = document.getElementById('zoom-reset');
  const elFull = document.getElementById('btn-full');
  const elThumbsBtn = document.getElementById('btn-thumbs');
  const elSearchBtn = document.getElementById('btn-search');
  const elThemeBtn = document.getElementById('btn-theme');
  const elSearchNext = document.getElementById('search-next');
  const elSearchInput = document.getElementById('search-input');

  function safeAdd(el, ev, fn){ if(el) el.addEventListener(ev, fn); }

  // handlers (usam showTemporary definido abaixo)
  safeAdd(elBtnNext, 'click', ()=>{ readerInstance.next(); showTemporary(); });
  safeAdd(elBtnPrev, 'click', ()=>{ readerInstance.prev(); showTemporary(); });
  safeAdd(elZoomIn, 'click', ()=>{ readerInstance.zoomIn(); showTemporary(); });
  safeAdd(elZoomOut, 'click', ()=>{ readerInstance.zoomOut(); showTemporary(); });
  safeAdd(elZoomReset, 'click', ()=>{ readerInstance.zoomReset(); showTemporary(); });
  safeAdd(elFull, 'click', ()=>{ readerInstance.toggleFullscreen(); showTemporary(); });
  safeAdd(elThemeBtn, 'click', ()=>{ readerInstance.toggleTheme(); showTemporary(); });

  safeAdd(elThumbsBtn, 'click', ()=> {
    const thumbs = document.getElementById('thumbs');
    if (!thumbs) return;
    thumbs.style.display = (thumbs.style.display === 'none') ? 'flex' : 'none';
    if (thumbs.style.display === 'none') thumbs.setAttribute('aria-hidden','true');
    else thumbs.removeAttribute('aria-hidden');
    showTemporary();
  });

  safeAdd(elSearchBtn, 'click', ()=>{ readerInstance.toggleSearch(); showTemporary(); });
  safeAdd(elSearchNext, 'click', ()=> readerInstance.searchNext());
  safeAdd(elSearchInput, 'keydown', (e)=> { if(e.key==='Enter') readerInstance.searchNext(); });

  window.addEventListener('keydown', (e)=>{
    if (e.key === 'ArrowRight') { readerInstance.next(); showTemporary(); }
    if (e.key === 'ArrowLeft') { readerInstance.prev(); showTemporary(); }
    if (e.key === 'Escape') { readerInstance.exitFullscreen(); showTemporary(); }
  });

  const canvas = document.getElementById('canvas');
  let swipe = {startX:null, startY:null, startTime:null};
  if (canvas){
    canvas.addEventListener('pointerdown', (e)=> {
      swipe.startX = e.clientX; swipe.startY = e.clientY; swipe.startTime = Date.now();
      if (typeof readerInstance.onCanvasPointerDown === 'function') readerInstance.onCanvasPointerDown(e);
    });
    canvas.addEventListener('pointerup', (e)=> {
      const dx = e.clientX - swipe.startX;
      const dt = Date.now() - swipe.startTime;
      const ax = Math.abs(dx);
      if (dt < 500 && ax > 60){
        if (dx < 0) readerInstance.next(); else readerInstance.prev();
      }
    });
  }

  let hideTimer = null;
  const controlsEl = document.getElementById('controls');
  function resetHideTimer(){
    if(!controlsEl) return;
    controlsEl.classList.remove('hidden');
    const topbar = document.getElementById('topbar');
    if (topbar) topbar.style.opacity = '1';
    if(hideTimer) clearTimeout(hideTimer);
    hideTimer = setTimeout(()=>{ controlsEl.classList.add('hidden'); if (topbar) topbar.style.opacity = '0.95'; }, 4200);
  }
  document.addEventListener('mousemove', resetHideTimer);
  document.addEventListener('touchstart', resetHideTimer);
  resetHideTimer();

  window.addEventListener('resize', () => {
    clearTimeout(window.__dr_resize);
    window.__dr_resize = setTimeout(()=> {
      readerInstance.goTo(readerInstance.state.currentIndex);
      readerInstance.applyZoom();
    }, 150);
  });

  if (elBtnNext) elBtnNext.setAttribute('tabindex','0');

  function showTemporary(){
    if(!controlsEl) return;
    controlsEl.classList.remove('hidden');
    controlsEl.style.transition = 'none';
    setTimeout(()=>controlsEl.style.transition = '', 20);
  }

  // ----- PREFERÊNCIAS E PAINEL (TRÊS PONTINHOS) + MODO LIMPO -----
  const KEY_PREFIX = 'dr.';
  const keys = {
    controls: KEY_PREFIX + 'showControls',
    thumbs: KEY_PREFIX + 'showThumbs',
    search: KEY_PREFIX + 'showSearch',
    persist: KEY_PREFIX + 'persistSettings',
    clean: KEY_PREFIX + 'cleanMode'
  };
  const defaults = { controls: true, thumbs: true, search: true, persist: true, clean: false };

  function readPref(key, def){
    try {
      const v = localStorage.getItem(key);
      if (v === null) return def;
      return v === '1';
    } catch(e){ return def; }
  }
  function writePref(key, val){
    try { localStorage.setItem(key, val ? '1' : '0'); } catch(e){}
  }

  function applyPrefAll(){
    const showControls = readPref(keys.controls, defaults.controls);
    const showThumbs = readPref(keys.thumbs, defaults.thumbs);
    const showSearch = readPref(keys.search, defaults.search);
    const cleanMode = readPref(keys.clean, defaults.clean);

    const controls = document.getElementById('controls');
    if (controls) controls.style.display = showControls ? '' : 'none';

    const thumbs = document.getElementById('thumbs');
    if (thumbs) thumbs.style.display = showThumbs ? '' : 'none';

    const search = document.getElementById('search');
    if (search) search.style.display = showSearch ? '' : 'none';

    if (cleanMode) document.documentElement.classList.add('dr-clean');
    else document.documentElement.classList.remove('dr-clean');
  }

  // Create settings UI only once
  const settingsRootId = 'dr-settings-root';
  if (!document.getElementById(settingsRootId)){
    const root = document.createElement('div');
    root.id = settingsRootId;
    root.className = 'dr-settings-root';

    const toggle = document.createElement('button');
    toggle.id = 'dr-settings-toggle';
    toggle.className = 'dr-settings-toggle';
    toggle.type = 'button';
    toggle.setAttribute('aria-label','Opções');
    toggle.setAttribute('aria-expanded','false');
    toggle.title = 'Opções';
    toggle.textContent = '⋯';
    root.appendChild(toggle);

    const panel = document.createElement('div');
    panel.id = 'dr-settings-panel';
    panel.className = 'dr-settings-panel';
    panel.setAttribute('role','dialog');
    panel.setAttribute('aria-hidden','true');

    panel.innerHTML = ''
      + '<div class="dr-settings-header">Opções</div>'
      + '<div class="dr-settings-body">'
      +   '<label><input type="checkbox" id="dr-opt-controls"> Mostrar controles</label>'
      +   '<label><input type="checkbox" id="dr-opt-thumbs"> Mostrar miniaturas</label>'
      +   '<label><input type="checkbox" id="dr-opt-search"> Mostrar busca</label>'
      +   '<label><input type="checkbox" id="dr-opt-persist"> Salvar configurações</label>'
      +   '<label><input type="checkbox" id="dr-opt-clean"> Modo limpo (esconder UI)</label>'
      + '</div>'
      + '<div class="dr-settings-footer"><button id="dr-settings-close" class="dr-btn">Fechar</button></div>';

    root.appendChild(panel);
    document.body.appendChild(root);

    const panelEl = document.getElementById('dr-settings-panel');
    const btnClose = document.getElementById('dr-settings-close');
    const cbControls = document.getElementById('dr-opt-controls');
    const cbThumbs = document.getElementById('dr-opt-thumbs');
    const cbSearch = document.getElementById('dr-opt-search');
    const cbPersist = document.getElementById('dr-opt-persist');
    const cbClean = document.getElementById('dr-opt-clean');

    cbControls.checked = readPref(keys.controls, defaults.controls);
    cbThumbs.checked = readPref(keys.thumbs, defaults.thumbs);
    cbSearch.checked = readPref(keys.search, defaults.search);
    cbPersist.checked = readPref(keys.persist, defaults.persist);
    cbClean.checked = readPref(keys.clean, defaults.clean);

    applyPrefAll();

    function openPanel(){
      panelEl.setAttribute('aria-hidden','false');
      toggle.setAttribute('aria-expanded','true');
      panelEl.classList.add('open');
      panelEl.focus();
    }
    function closePanel(){
      panelEl.setAttribute('aria-hidden','true');
      toggle.setAttribute('aria-expanded','false');
      panelEl.classList.remove('open');
      toggle.focus();
    }

    toggle.addEventListener('click', ()=>{
      const isOpen = panelEl.classList.contains('open');
      if (isOpen) closePanel(); else openPanel();
    });
    btnClose.addEventListener('click', ()=> closePanel());
    panelEl.addEventListener('keydown', (e)=> { if (e.key === 'Escape') closePanel(); });

    cbControls.addEventListener('change', (e)=>{
      const v = e.target.checked;
      const c = document.getElementById('controls');
      if (c) c.style.display = v ? '' : 'none';
      if (cbPersist.checked) writePref(keys.controls, v);
    });
    cbThumbs.addEventListener('change', (e)=>{
      const v = e.target.checked;
      const t = document.getElementById('thumbs');
      if (t) t.style.display = v ? '' : 'none';
      if (cbPersist.checked) writePref(keys.thumbs, v);
    });
    cbSearch.addEventListener('change', (e)=>{
      const v = e.target.checked;
      const s = document.getElementById('search');
      if (s) s.style.display = v ? '' : 'none';
      if (cbPersist.checked) writePref(keys.search, v);
    });
    cbPersist.addEventListener('change', (e)=>{
      const v = e.target.checked;
      writePref(keys.persist, v);
      if (v){
        writePref(keys.controls, cbControls.checked);
        writePref(keys.thumbs, cbThumbs.checked);
        writePref(keys.search, cbSearch.checked);
        writePref(keys.clean, cbClean.checked);
      }
    });

    cbClean.addEventListener('change', (e)=>{
      const v = e.target.checked;
      if (v) document.documentElement.classList.add('dr-clean');
      else document.documentElement.classList.remove('dr-clean');
      if (cbPersist.checked) writePref(keys.clean, v);
      else writePref(keys.clean, v);
    });

    document.addEventListener('click', (ev)=>{
      const target = ev.target;
      if (!panelEl.classList.contains('open')) return;
      if (target === panelEl || panelEl.contains(target) || target === toggle) return;
      closePanel();
    });
  }

  // === painel lateral acionado por botão no canto (cria e move #controls robusto) ===
  (function createCornerControlsPanel(){
    if (document.getElementById('dr-corner-toggle')) return;

    const toggle = document.createElement('button');
    toggle.id = 'dr-corner-toggle';
    toggle.className = 'dr-corner-toggle';
    toggle.type = 'button';
    toggle.title = 'Mostrar opções';
    toggle.setAttribute('aria-expanded','false');
    toggle.innerText = '⋯';
    document.body.appendChild(toggle);

    const panel = document.createElement('aside');
    panel.id = 'dr-side-panel';
    panel.className = 'dr-side-panel';
    panel.setAttribute('role','dialog');
    panel.setAttribute('aria-hidden','true');

    const header = document.createElement('div');
    header.className = 'dr-side-header';
    header.innerHTML = '<strong>Opções</strong>';
    const closeBtn = document.createElement('button');
    closeBtn.className = 'dr-side-close';
    closeBtn.type = 'button';
    closeBtn.title = 'Fechar';
    closeBtn.innerText = '✕';
    header.appendChild(closeBtn);
    panel.appendChild(header);

    const content = document.createElement('div');
    content.className = 'dr-side-content';
    panel.appendChild(content);
    document.body.appendChild(panel);

    // função robusta para mover #controls assim que existir (retries + observer)
    function normalizeAndMoveControls(node){
      if (!node) return false;
      try {
        node.classList.add('dr-moved-controls');
        // limpar inline styles problemáticos
        ['position','left','right','bottom','transform','margin','width','boxShadow','zIndex'].forEach(p => { node.style[p] = ''; });
        node.style.width = '100%';
        node.style.margin = '0';
        // se o node for uma barra horizontal, deixar os botões em coluna dentro do painel
        node.style.display = 'flex';
        node.style.flexDirection = 'column';
        // append (move) para o painel
        content.appendChild(node);
        return true;
      } catch(e){ return false; }
    }

    // tentativa imediata
    const existing = document.getElementById('controls');
    if (existing && normalizeAndMoveControls(existing)){
      // ok
    } else {
      // retry por curtos intervalos (até 20 tentativas)
      let tries = 0;
      const intr = setInterval(()=>{
        const c = document.getElementById('controls');
        if (c && normalizeAndMoveControls(c)){ clearInterval(intr); }
        tries++; if (tries > 20) clearInterval(intr);
      }, 120);
      // fallback: observar o body por adições (mais robusto)
      const mo = new MutationObserver((mutations)=>{
        for (const m of mutations){
          if (m.addedNodes && m.addedNodes.length){
            for (const n of m.addedNodes){
              if (n && n.id === 'controls'){
                if (normalizeAndMoveControls(n)) { mo.disconnect(); return; }
              } else if (n && n.querySelector){
                const found = n.querySelector('#controls');
                if (found && normalizeAndMoveControls(found)){ mo.disconnect(); return; }
              }
            }
          }
        }
      });
      mo.observe(document.body, { childList: true, subtree: true });
    }

    function openPanel(){
      panel.setAttribute('aria-hidden','false');
      toggle.setAttribute('aria-expanded','true');
      panel.classList.add('open');
      const first = panel.querySelector('button, [tabindex]');
      if (first) first.focus();
    }
    function closePanel(){
      panel.setAttribute('aria-hidden','true');
      toggle.setAttribute('aria-expanded','false');
      panel.classList.remove('open');
      toggle.focus();
    }

    toggle.addEventListener('click', ()=>{
      const isOpen = panel.classList.contains('open');
      if (isOpen) closePanel(); else openPanel();
    });
    closeBtn.addEventListener('click', closePanel);

    // fechar quando clicar fora do painel
    document.addEventListener('click', (ev)=>{
      if (!panel.classList.contains('open')) return;
      const tgt = ev.target;
      if (tgt === panel || panel.contains(tgt) || tgt === toggle) return;
      closePanel();
    });

    document.addEventListener('fullscreenchange', ()=> {});
  })();

  // Expose a small API
  window.__dr_settings = {
    apply: applyPrefAll,
    toggleClean: (on) => {
      if (on) document.documentElement.classList.add('dr-clean');
      else document.documentElement.classList.remove('dr-clean');
      writePref(keys.clean, !!on);
    }
  };

  // initial application
  applyPrefAll();
}
