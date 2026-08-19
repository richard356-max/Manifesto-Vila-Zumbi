document.addEventListener('DOMContentLoaded', async () => {
  const manifestPath = 'content/Manifesto-Vila-Zumbi/manifest.json';
  try {
    const res = await fetch(manifestPath);
    if (!res.ok) throw new Error('Manifesto não encontrado: ' + manifestPath);
    const manifest = await res.json();

    const viewer = document.getElementById('viewer');
    if (!viewer) {
      console.error('Elemento #viewer não encontrado no index.html');
      return;
    }
    viewer.innerHTML = '';

    for (const page of manifest.pages) {
      const pageEl = document.createElement('article');
      pageEl.className = 'mag-page';

      // texto em cima
      if (page.text) {
        try {
          const txtRes = await fetch(page.text);
          if (txtRes.ok) {
            const txt = await txtRes.text();
            const caption = document.createElement('div');
            caption.className = 'mag-page-text';
            caption.innerHTML = txt.replace(/\n/g, '<br>');
            pageEl.appendChild(caption);
          }
        } catch (e) { console.warn('Erro ao carregar texto', page.text, e); }
      }

      // imagem abaixo do texto
      if (page.image) {
        const imgWrap = document.createElement('div');
        imgWrap.className = 'mag-page-image-wrap';
        const img = document.createElement('img');
        img.src = page.image;
        img.alt = `Página ${page.id || ''}`;
        img.loading = 'lazy';
        img.className = 'mag-page-img';
        imgWrap.appendChild(img);
        pageEl.appendChild(imgWrap);
      }

      viewer.appendChild(pageEl);
    }
  } catch (err) {
    console.error(err);
    const viewer = document.getElementById('viewer');
    if (viewer) viewer.textContent = 'Erro ao carregar a revista.';
  }
});
