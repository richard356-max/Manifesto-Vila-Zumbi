// js/reader.js
export const reader = (function(){
  const pageCount = 5;
  const documentData = {
    title: "Minha Publicação",
    author: "Autor Demo",
    pages: Array.from({length: pageCount}, (_, i) => {
      const n = i+1;
      return {
        number: n,
        image: `pages/page-${String(n).padStart(2,'0')}.svg`,
        text: `Conteúdo da página ${n}.`
      };
    })
  };

  const state = {
    currentIndex: 0, // left page index in two-page mode
    zoom: 1,
    minZoom: 0.5,
    maxZoom: 3,
    isFullscreen: false,
    uiVisible: true,
    isDraggingFlip: false,
    flipInProgress: false,
    modeTwoPage: window.innerWidth > 900
  };

  let readerEl, spread, loading, loadingBar, loadingMsg, controlsEl, pageIndicator, thumbStrip, thumbsWrapper, canvasEl, coverBadge, searchBox, searchInput, topbar;
  let pan = {x:0,y:0,dragging:false,start:null};
  let dragState = null;

  async function init(){
    readerEl = document.getElementById('reader');
    spread = document.getElementById('spread');
    loading = document.getElementById('loading');
    loadingBar = document.getElementById('loading-bar');
    loadingMsg = document.getElementById('loading-msg');
    controlsEl = document.getElementById('controls');
    pageIndicator = document.getElementById('page-indicator');
    thumbStrip = document.getElementById('thumb-strip');
    thumbsWrapper = document.getElementById('thumbs');
    canvasEl = document.getElementById('canvas');
    coverBadge = document.getElementById('cover-badge');
    searchBox = document.getElementById('search');
    searchInput = document.getElementById('search-input');
    topbar = document.getElementById('topbar');

    let progress = 0;
    if (loadingMsg) loadingMsg.textContent = 'Carregando imagens...';
    for (let i=0;i<documentData.pages.length;i++){
      const img = new Image();
      img.src = documentData.pages[i].image;
      await new Promise(r => setTimeout(r, 60));
      progress = Math.round(((i+1) / documentData.pages.length) * 100);
      if (loadingBar) loadingBar.style.width = progress + '%';
      if (loadingMsg) loadingMsg.textContent = `Carregando publicação... ${progress}%`;
    }

    await new Promise(r => setTimeout(r, 280));
    if (loading) { loading.style.pointerEvents='none'; loading.style.opacity='0'; await new Promise(r => setTimeout(r, 400)); loading.remove(); }

    buildUI();
    render();
    applyZoom();
  }

  function buildUI(){
    if (!thumbStrip) return;
    thumbStrip.innerHTML = '';
    for (let i=0;i<documentData.pages.length;i++){
      const t = document.createElement('button');
      t.className = 'thumb';
      t.setAttribute('role','listitem');
      t.setAttribute('aria-label', `Ir para página ${i+1}`);
      t.innerHTML = `<img src="${documentData.pages[i].image}" alt="Miniatura página ${i+1}" loading="lazy">`;
      t.addEventListener('click', ()=> goTo(i));
      t.addEventListener('keydown', (e)=> { if(e.key === 'Enter') goTo(i); });
      thumbStrip.appendChild(t);
    }
    const meta = document.getElementById('doc-meta');
    if (meta) meta.textContent = `${documentData.title} — ${documentData.author}`;
    updateThumbs();
    updateIndicator();
  }

  function render(){
    state.modeTwoPage = window.innerWidth > 900;
    if (state.modeTwoPage && (state.currentIndex % 2 === 1)) state.currentIndex = Math.max(0, state.currentIndex - 1);

    if (!spread) return;
    spread.innerHTML = '';
    const leftIndex = state.currentIndex;
    const rightIndex = state.modeTwoPage ? leftIndex + 1 : leftIndex;

    const leftFrame = createPageFrame(leftIndex, 'left');
    spread.appendChild(leftFrame);
    if (state.modeTwoPage) {
      const rightFrame = createPageFrame(rightIndex, 'right');
      spread.appendChild(rightFrame);
    }

    scalePagesToViewport();
    preloadAdjacent();
    updateThumbs();
    updateIndicator();
  }

  function createPageFrame(index, side='left'){
    const frame = document.createElement('div');
    frame.className = 'page-frame ' + side;
    frame.setAttribute('data-index', index);
    frame.setAttribute('tabindex', '0');
    frame.setAttribute('role','group');
    frame.setAttribute('aria-label', `Página ${index+1}`);

    const paper = document.createElement('div');
    paper.className = 'paper';
    const img = document.createElement('img');
    img.className = 'page-img';

    if (documentData.pages[index]){
      img.src = documentData.pages[index].image;
      img.alt = `Página ${index+1}`;
    } else {
      img.src = createBlankDataURL(index+1);
      img.alt = `Página vazia ${index+1}`;
    }

    paper.appendChild(img);
    frame.appendChild(paper);

    const hint = document.createElement('div');
    hint.className = 'hint';
    hint.innerHTML = `<div class="chev">${side==='left' ? '◀' : '▶'}</div>`;
    frame.appendChild(hint);

    frame.addEventListener('pointerdown', (e)=> onPointerDownPage(e, frame));
    frame.addEventListener('click', (e)=> onClickPage(e, frame));
    return frame;
  }

  function createBlankDataURL(n){
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='800' height='1100'><rect width='100%' height='100%' fill='#f5f7fb'/><text x='50%' y='50%' dominant-baseline='middle' text-anchor='middle' fill='#94a3b8' font-size='28'>Página ${n}</text></svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  function scalePagesToViewport(){
    if (!canvasEl || !spread) return;
    const areaW = canvasEl.clientWidth - 60;
    const areaH = canvasEl.clientHeight - 60;
    const frames = spread.querySelectorAll('.page-frame');
    if (!frames.length) return;
    const intrinsicAspect = 1200/1748;
    const pagesDisplayed = frames.length;
    let maxPageWidth = (areaW - (pagesDisplayed>1 ? 28 : 0)) / pagesDisplayed;
    let maxPageHeight = areaH;
    const pageHFromW = maxPageWidth / intrinsicAspect;
    let finalWidth, finalHeight;
    if (pageHFromW > maxPageHeight){ finalHeight = maxPageHeight; finalWidth = finalHeight * intrinsicAspect; }
    else { finalWidth = maxPageWidth; finalHeight = pageHFromW; }
    frames.forEach(f=>{ f.style.width = `${finalWidth}px`; f.style.height = `${finalHeight}px`; });
  }

  function preloadAdjacent(){
    const idx = state.currentIndex;
    [idx-2, idx-1, idx+1, idx+2].forEach(i=>{
      if(i>=0 && i<documentData.pages.length){
        const img = new Image();
        img.src = documentData.pages[i].image;
      }
    });
  }

  // goTo: align when two-page mode
  function goTo(index){
    if (index < 0) index = 0;
    if (index > documentData.pages.length-1) index = documentData.pages.length-1;
    if (state.modeTwoPage && (index % 2 === 1)) index = Math.max(0, index - 1);
    state.currentIndex = index;
    render();
    showUITemporarily();
  }

  // next/prev: compute target and animate, only set index after animation
  function next(){
    const step = state.modeTwoPage ? 2 : 1;
    const target = Math.min(state.currentIndex + step, documentData.pages.length-1);
    if (target === state.currentIndex) { flashEdge(); return; }
    simpleFlipEffect('next', target);
  }
  function prev(){
    const step = state.modeTwoPage ? 2 : 1;
    const target = Math.max(state.currentIndex - step, 0);
    if (target === state.currentIndex) { flashEdge(); return; }
    simpleFlipEffect('prev', target);
  }

  function flashEdge(){ if (spread) spread.animate([{transform:'translateY(0)'},{transform:'translateY(-6px)'},{transform:'translateY(0)'}], {duration:380, easing:'ease-out'}); }

  function updateThumbs(){
    if (!thumbStrip) return;
    const thumbs = thumbStrip.querySelectorAll('.thumb');
    thumbs.forEach((t,i)=>{ t.classList.toggle('active', i === state.currentIndex); t.setAttribute('aria-current', i===state.currentIndex ? 'true' : 'false'); });
  }

  function updateIndicator(){ if (!pageIndicator) return; pageIndicator.textContent = `Página ${Math.min(state.currentIndex+1, documentData.pages.length)} de ${documentData.pages.length}`; if (coverBadge) coverBadge.style.display = (state.currentIndex === 0) ? 'block' : 'none'; }

  // compute pivot & rotation sign so flip points the correct way
  function computeFlipParams(anchorFrame, direction){
    const isRight = anchorFrame.classList.contains('right');
    let origin, rotation;
    if (isRight) { origin = 'left center'; rotation = (direction === 'next') ? -180 : 180; }
    else { origin = 'right center'; rotation = (direction === 'next') ? 180 : -180; }
    return { origin, rotation };
  }

  // utility to append overlay to correct container (fullscreen element if present)
  function appendOverlayToContainer(overlay, rect){
    const container = document.fullscreenElement || document.body;
    const containerRect = container.getBoundingClientRect();
    // position overlay relative to container
    overlay.style.position = 'absolute';
    overlay.style.left = `${rect.left - containerRect.left + (container.scrollLeft || 0)}px`;
    overlay.style.top  = `${rect.top  - containerRect.top  + (container.scrollTop  || 0)}px`;
    overlay.style.zIndex = 99999;
    container.appendChild(overlay);
  }

  // simpleFlipEffect now gets a targetIndex and only updates state after anim
  function simpleFlipEffect(direction='next', targetIndex=null){
    if (state.flipInProgress) return;
    if (targetIndex === null) { if (direction === 'next') targetIndex = Math.min(state.currentIndex + 1, documentData.pages.length-1); else targetIndex = Math.max(state.currentIndex - 1, 0); }
    if (targetIndex === state.currentIndex) return;

    state.flipInProgress = true;
    const duration = 700;
    let anchorFrame = null;
    if (direction === 'next') anchorFrame = spread.querySelector('.page-frame.right') || spread.querySelector('.page-frame.left');
    else anchorFrame = spread.querySelector('.page-frame.left') || spread.querySelector('.page-frame.right');

    if (!anchorFrame){
      state.currentIndex = targetIndex;
      render();
      state.flipInProgress = false;
      return;
    }

    const rect = anchorFrame.getBoundingClientRect();
    const overlay = document.createElement('div');
    overlay.className = 'flip-overlay';
    overlay.style.width = `${rect.width}px`;
    overlay.style.height = `${rect.height}px`;

    const { origin, rotation } = computeFlipParams(anchorFrame, direction);
    overlay.style.transformOrigin = origin;
    overlay.style.pointerEvents = 'none';
    overlay.style.borderRadius = getComputedStyle(anchorFrame).borderRadius;

    const anchorIdx = parseInt(anchorFrame.dataset.index);
    const front = document.createElement('div');
    front.className = 'flip-surface';
    front.style.position = 'absolute'; front.style.inset = '0';
    front.innerHTML = `<img src="${documentData.pages[anchorIdx] ? documentData.pages[anchorIdx].image : createBlankDataURL(anchorIdx+1)}" style="width:100%;height:100%;object-fit:cover">`;
    front.style.transform = 'rotateY(0deg)';

    const back = document.createElement('div');
    back.className = 'flip-surface';
    back.style.position = 'absolute'; back.style.inset = '0';
    back.innerHTML = `<img src="${documentData.pages[targetIndex] ? documentData.pages[targetIndex].image : createBlankDataURL(targetIndex+1)}" style="width:100%;height:100%;object-fit:cover">`;
    back.style.transform = rotation > 0 ? 'rotateY(-180deg)' : 'rotateY(180deg)';

    const shadow = document.createElement('div');
    shadow.className = 'flip-shadow'; shadow.style.position='absolute'; shadow.style.inset='0'; shadow.style.opacity='0';

    overlay.appendChild(shadow); overlay.appendChild(front); overlay.appendChild(back);

    appendOverlayToContainer(overlay, rect);

    const keyframes = [ { transform:'rotateY(0deg)' }, { transform: `rotateY(${rotation}deg)` } ];
    const anim = overlay.animate(keyframes, { duration, easing: 'cubic-bezier(.22,.9,.31,1)', fill:'forwards' });

    let rafId;
    const start = performance.now();
    function raf(){
      const elapsed = performance.now() - start;
      const p = Math.min(1, elapsed / duration);
      const sv = Math.sin(p*Math.PI) * 0.9;
      shadow.style.opacity = (0.15 + sv*0.6).toFixed(3);
      overlay.style.boxShadow = `0 ${20 + sv*40}px ${60 + sv*80}px rgba(2,6,23,${0.6+sv*0.2})`;
      rafId = requestAnimationFrame(raf);
    }
    raf();

    anim.onfinish = () => {
      cancelAnimationFrame(rafId);
      overlay.remove();
      state.currentIndex = targetIndex;
      if (state.modeTwoPage && (state.currentIndex % 2 === 1)) state.currentIndex = Math.max(0, state.currentIndex - 1);
      render();
      state.flipInProgress = false;
    };
  }

  function onPointerDownPage(e, frame){
    if (e.button !== 0) return;
    try { frame.setPointerCapture?.(e.pointerId); } catch(e){}
    const rect = frame.getBoundingClientRect();
    const startX = e.clientX;
    const side = frame.classList.contains('right') ? 'right' : 'left';
    dragState = { startX, frame, side, rect, pointerId: e.pointerId };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    createDragOverlay(frame, startX, side);
  }

  function createDragOverlay(frame, startX, side){
    removeExistingDragOverlay();
    const rect = frame.getBoundingClientRect();
    const overlay = document.createElement('div');
    overlay.className = 'flip-overlay drag';
    overlay.style.width = `${rect.width}px`;
    overlay.style.height = `${rect.height}px`;

    const pivot = (side === 'right') ? 'left center' : 'right center';
    overlay.style.transformOrigin = pivot;
    overlay.style.pointerEvents = 'none';
    overlay.style.borderRadius = getComputedStyle(frame).borderRadius;

    const front = document.createElement('div'); front.className='flip-surface'; front.style.position='absolute'; front.style.inset='0';
    const img = frame.querySelector('.page-img');
    front.innerHTML = `<img src="${img?.src||createBlankDataURL(0)}" style="width:100%;height:100%;object-fit:cover">`;
    front.style.transform='rotateY(0deg)';

    const back = document.createElement('div'); back.className='flip-surface'; back.style.position='absolute'; back.style.inset='0';
    const idx = parseInt(frame.dataset.index);
    const step = state.modeTwoPage ? 2 : 1;
    const otherIdx = side === 'right' ? Math.min(idx + step, documentData.pages.length-1) : Math.max(idx - step, 0);
    back.innerHTML = `<img src="${(documentData.pages[otherIdx] ? documentData.pages[otherIdx].image : createBlankDataURL(otherIdx+1))}" style="width:100%;height:100%;object-fit:cover">`;
    back.style.transform='rotateY(180deg)';

    const shadow = document.createElement('div'); shadow.className='flip-shadow'; shadow.style.position='absolute'; shadow.style.inset='0'; shadow.style.opacity='0';

    overlay.appendChild(shadow); overlay.appendChild(front); overlay.appendChild(back);

    appendOverlayToContainer(overlay, rect);

    dragState.overlay = overlay; dragState.front = front; dragState.back = back; dragState.shadow = shadow;
    state.isDraggingFlip = true;
  }

  function removeExistingDragOverlay(){ const old = document.querySelector('.flip-overlay.drag'); if (old) old.remove(); state.isDraggingFlip = false; }

  function onPointerMove(e){
    if (!dragState) return;
    const dx = e.clientX - dragState.startX;
    const sign = dragState.side === 'right' ? -1 : 1;
    const w = dragState.rect.width || 1;
    let progress = (dx / w) * sign;
    progress = Math.max(-1, Math.min(1, progress));
    const angle = progress * 180;
    if (dragState.overlay) dragState.overlay.style.transform = `rotateY(${angle}deg)`;
    const shadowVal = Math.abs(Math.sin((angle*Math.PI)/360));
    if (dragState.shadow) dragState.shadow.style.opacity = (0.08 + shadowVal*0.7).toFixed(3);
  }

  function onPointerUp(e){
    if (!dragState) return;
    const overlay = dragState.overlay;
    const m = (overlay.style.transform || '').match(/rotateY\((-?\d+(\.\d+)?)deg\)/);
    let angle = 0;
    if (m) angle = parseFloat(m[1]);
    const completed = Math.abs(angle) > 70;
    const step = state.modeTwoPage ? 2 : 1;
    const targetIndex = completed ? (dragState.side === 'right' ? Math.min(state.currentIndex + step, documentData.pages.length-1) : Math.max(state.currentIndex - step, 0)) : state.currentIndex;
    const remaining = completed ? (angle > 0 ? 180 - angle : -180 - angle) : -angle;
    const duration = Math.min(550, Math.max(200, Math.abs(remaining)*2));

    overlay.animate([{ transform: `rotateY(${angle}deg)` }, { transform: `rotateY(${angle + remaining}deg)` }], { duration, easing:'cubic-bezier(.22,.9,.31,1)', fill:'forwards' })
    .onfinish = () => {
      removeExistingDragOverlay();
      state.currentIndex = targetIndex;
      if (state.modeTwoPage && (state.currentIndex % 2 === 1)) state.currentIndex = Math.max(0, state.currentIndex - 1);
      render();
    };

    try { window.removeEventListener('pointermove', onPointerMove); window.removeEventListener('pointerup', onPointerUp); window.removeEventListener('pointercancel', onPointerUp); } catch(e){}
    dragState = null;
  }

  function onClickPage(e, frame){
    if (state.flipInProgress || state.isDraggingFlip) return;
    const rect = frame.getBoundingClientRect();
    const cx = rect.left + rect.width/2;
    if (e.clientX >= cx) next(); else prev();
  }

  function applyZoom(){ if (!spread) return; spread.style.transformOrigin = 'center center'; spread.style.transition = 'transform 220ms ease'; spread.style.transform = `scale(${state.zoom}) translate(${pan.x}px, ${pan.y}px)`; const zbtn = document.getElementById('zoom-out'); if (zbtn) zbtn.textContent = `${Math.round(state.zoom*100)}%`; }
  function zoomIn(){ state.zoom = Math.min(state.maxZoom, +(state.zoom + 0.2).toFixed(2)); applyZoom(); showUITemporarily(); }
  function zoomOut(){ state.zoom = Math.max(state.minZoom, +(state.zoom - 0.2).toFixed(2)); applyZoom(); showUITemporarily(); }
  function zoomReset(){ state.zoom = 1; pan = {x:0,y:0,dragging:false,start:null}; applyZoom(); render(); }

  function onCanvasPointerDown(e){ if (!canvasEl) return; if (state.zoom <= 1) return; pan.dragging = true; pan.start = {x:e.clientX, y:e.clientY, originX: pan.x, originY: pan.y}; try { canvasEl.setPointerCapture?.(e.pointerId); }catch(e){} canvasEl.style.cursor='grabbing'; window.addEventListener('pointermove', onCanvasPointerMove); window.addEventListener('pointerup', onCanvasPointerUp); }
  function onCanvasPointerMove(e){ if(!pan.dragging) return; const dx = (e.clientX - pan.start.x)/state.zoom; const dy = (e.clientY - pan.start.y)/state.zoom; pan.x = pan.start.originX + dx; pan.y = pan.start.originY + dy; applyZoom(); }
  function onCanvasPointerUp(e){ pan.dragging = false; if (canvasEl) canvasEl.style.cursor='grab'; try{ window.removeEventListener('pointermove', onCanvasPointerMove); window.removeEventListener('pointerup', onCanvasPointerUp);}catch(e){} }

  function toggleSearch(){ if (!searchBox) return; searchBox.hidden = !searchBox.hidden; }
  function searchNext(){ if(!searchInput) return; const q = searchInput.value.trim().toLowerCase(); if(!q) return; for(let i=0;i<documentData.pages.length;i++){ const idx = (i) % documentData.pages.length; if(documentData.pages[idx].text && documentData.pages[idx].text.toLowerCase().includes(q)){ goTo(idx); return; } } alert('Nenhum resultado encontrado.'); }

  function toggleTheme(){ const root = document.documentElement; root.dataset.theme = (root.dataset.theme === 'light') ? 'dark' : 'light'; }
  function toggleFullscreen(){ if (!document.fullscreenElement) readerEl?.requestFullscreen?.(); else document.exitFullscreen?.(); }
  function exitFullscreen(){ if (document.fullscreenElement) document.exitFullscreen?.(); }

  function showUITemporarily(){ if(!controlsEl) return; controlsEl.classList.remove('hidden'); controlsEl.style.transition='none'; setTimeout(()=>controlsEl.style.transition='',20); }

  return { data: documentData, state, init, goTo, next, prev, zoomIn, zoomOut, zoomReset, applyZoom, onCanvasPointerDown, toggleSearch, searchNext, toggleTheme, toggleFullscreen, exitFullscreen };
})();