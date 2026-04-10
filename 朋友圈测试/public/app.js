(() => {
  // ── State ──────────────────────────────────────────
  let files = []; // { file: File, url: string }[]

  // ── DOM refs ───────────────────────────────────────
  const pages = {
    home: document.getElementById('page-home'),
    upload: document.getElementById('page-upload'),
    loading: document.getElementById('page-loading'),
    result: document.getElementById('page-result'),
  };
  const fileInput = document.getElementById('file-input');
  const uploadArea = document.getElementById('upload-area');
  const uploadPlaceholder = document.getElementById('upload-placeholder');
  const previewGrid = document.getElementById('preview-grid');
  const uploadCount = document.getElementById('upload-count');
  const btnSubmit = document.getElementById('btn-submit');
  const toast = document.getElementById('toast');

  // ── Page navigation ────────────────────────────────
  function showPage(name) {
    Object.values(pages).forEach(p => p.classList.remove('active'));
    pages[name].classList.add('active');
  }

  document.getElementById('btn-start').addEventListener('click', () => showPage('upload'));
  document.getElementById('btn-back').addEventListener('click', () => showPage('home'));
  document.getElementById('btn-reanalyze').addEventListener('click', () => {
    files = [];
    renderPreviews();
    showPage('upload');
  });

  // ── Upload ─────────────────────────────────────────
  uploadPlaceholder.addEventListener('click', () => fileInput.click());

  fileInput.addEventListener('change', () => {
    addFiles(Array.from(fileInput.files));
    fileInput.value = '';
  });

  // Drag & drop (desktop)
  uploadArea.addEventListener('dragover', e => { e.preventDefault(); uploadArea.style.opacity = '0.75'; });
  uploadArea.addEventListener('dragleave', () => { uploadArea.style.opacity = ''; });
  uploadArea.addEventListener('drop', e => {
    e.preventDefault();
    uploadArea.style.opacity = '';
    addFiles(Array.from(e.dataTransfer.files).filter(f => f.type.startsWith('image/')));
  });

  function addFiles(newFiles) {
    const valid = newFiles.filter(f => {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) {
        showToast(`${f.name} 格式不支持，请上传 JPG/PNG/WEBP`);
        return false;
      }
      if (f.size > 10 * 1024 * 1024) {
        showToast(`${f.name} 超过 10MB 限制`);
        return false;
      }
      return true;
    });

    if (files.length + valid.length > 20) {
      showToast('最多上传 20 张截图');
      valid.splice(20 - files.length);
    }

    valid.forEach(f => {
      files.push({ file: f, url: URL.createObjectURL(f) });
    });

    renderPreviews();
  }

  function removeFile(index) {
    URL.revokeObjectURL(files[index].url);
    files.splice(index, 1);
    renderPreviews();
  }

  function renderPreviews() {
    previewGrid.innerHTML = '';

    files.forEach((item, i) => {
      const div = document.createElement('div');
      div.className = 'preview-item';
      const img = document.createElement('img');
      img.src = item.url;
      img.alt = `截图 ${i + 1}`;
      const btn = document.createElement('button');
      btn.className = 'remove-btn';
      btn.innerHTML = '&times;';
      btn.addEventListener('click', e => { e.stopPropagation(); removeFile(i); });
      div.appendChild(img);
      div.appendChild(btn);
      previewGrid.appendChild(div);
    });

    // Add more button
    if (files.length < 20) {
      const addBtn = document.createElement('div');
      addBtn.className = 'add-more-btn';
      addBtn.textContent = '+';
      addBtn.addEventListener('click', () => fileInput.click());
      previewGrid.appendChild(addBtn);
    }

    // Show/hide placeholder
    uploadPlaceholder.style.display = files.length === 0 ? '' : 'none';

    // Update count
    const count = files.length;
    uploadCount.innerHTML = `已添加 <strong>${count}</strong> 张${count < 5 ? `，还需 <strong>${5 - count}</strong> 张` : '，可以开始分析了'}`;
    btnSubmit.disabled = count < 5;
  }

  // ── Image compression ──────────────────────────────
  function compressImage(file, maxSize = 1200, quality = 0.82) {
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxSize || height > maxSize) {
          if (width > height) { height = Math.round(height * maxSize / width); width = maxSize; }
          else { width = Math.round(width * maxSize / height); height = maxSize; }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width; canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        canvas.toBlob(blob => resolve(new File([blob], file.name, { type: 'image/jpeg' })), 'image/jpeg', quality);
      };
      img.src = URL.createObjectURL(file);
    });
  }

  // ── Submit ─────────────────────────────────────────
  btnSubmit.addEventListener('click', async () => {
    if (files.length < 5) return;
    showPage('loading');
    startLoadingAnimation();

    const compressed = await Promise.all(files.map(item => compressImage(item.file)));
    const formData = new FormData();
    compressed.forEach(f => formData.append('images', f));

    try {
      const res = await fetch('/api/analyze', { method: 'POST', body: formData });
      const data = await res.json();

      if (!res.ok) {
        showPage('upload');
        showToast(data.error || '分析失败，请重试');
        return;
      }

      renderResult(data);
      showPage('result');
    } catch (err) {
      showPage('upload');
      showToast('网络错误，请检查连接后重试');
    }
  });

  // ── Loading animation ──────────────────────────────
  let loadingTimer = null;
  function startLoadingAnimation() {
    const steps = [
      document.getElementById('step-1'),
      document.getElementById('step-2'),
      document.getElementById('step-3'),
    ];
    steps.forEach(s => s.classList.remove('active'));
    steps[0].classList.add('active');
    let i = 0;
    clearInterval(loadingTimer);
    loadingTimer = setInterval(() => {
      steps[i].classList.remove('active');
      i = (i + 1) % steps.length;
      steps[i].classList.add('active');
    }, 6000);
  }

  // ── Render result ──────────────────────────────────
  function renderResult(data) {
    clearInterval(loadingTimer);

    // Portrait
    const { portrait, style, strategy, summary } = data;

    // Personality tags + descs
    const tagsEl = document.getElementById('personality-tags');
    const descsEl = document.getElementById('personality-descs');
    tagsEl.innerHTML = '';
    descsEl.innerHTML = '';
    (portrait.personality || []).forEach(p => {
      const tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = p.tag;
      tagsEl.appendChild(tag);

      const desc = document.createElement('div');
      desc.className = 'desc-item';
      desc.innerHTML = `<strong>${p.tag}</strong>：${p.desc}`;
      descsEl.appendChild(desc);
    });

    // Interests
    const interestsEl = document.getElementById('interests');
    interestsEl.innerHTML = '';
    (portrait.interests || []).forEach(i => {
      const span = document.createElement('span');
      span.className = 'tag-neutral';
      span.textContent = i;
      interestsEl.appendChild(span);
    });

    document.getElementById('lifestyle').textContent = portrait.lifestyle || '—';
    document.getElementById('emotion-status').textContent = portrait.emotion_status || '—';

    // Style
    document.getElementById('style-frequency').textContent = style.frequency || '—';
    const contentTypesEl = document.getElementById('style-content-types');
    contentTypesEl.innerHTML = '';
    (style.content_types || []).forEach(t => {
      const span = document.createElement('span');
      span.className = 'tag-neutral';
      span.textContent = t;
      contentTypesEl.appendChild(span);
    });
    document.getElementById('style-mood').textContent = style.mood || '—';
    document.getElementById('style-expression').textContent = style.expression || '—';

    // Strategy - topics
    const topicsEl = document.getElementById('topics');
    topicsEl.innerHTML = '';
    (strategy.topics || []).forEach(t => {
      const div = document.createElement('div');
      div.className = 'topic-item';
      div.innerHTML = `<div class="topic-title">${t.topic}</div><div class="topic-example">"${t.example}"</div>`;
      topicsEl.appendChild(div);
    });

    // Strategy - date ideas
    const datesEl = document.getElementById('date-ideas');
    datesEl.innerHTML = '';
    (strategy.date_ideas || []).forEach(d => {
      const div = document.createElement('div');
      div.className = 'date-item';
      div.innerHTML = `<div class="date-scene">📍 ${d.scene}</div><div class="date-reason">${d.reason}</div>`;
      datesEl.appendChild(div);
    });

    // Strategy - avoid
    const avoidEl = document.getElementById('avoid-list');
    avoidEl.innerHTML = '';
    (strategy.avoid || []).forEach(a => {
      const li = document.createElement('li');
      li.textContent = a;
      avoidEl.appendChild(li);
    });

    document.getElementById('confession').textContent = strategy.confession || '—';

    // Summary
    document.getElementById('summary-text').textContent = summary || '';

    // Reset to first tab
    switchTab('portrait');
  }

  // ── Tabs ───────────────────────────────────────────
  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => switchTab(tab.dataset.tab));
  });

  function switchTab(name) {
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === name));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.toggle('active', c.id === `tab-${name}`));
  }

  // ── Toast ──────────────────────────────────────────
  let toastTimer = null;
  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 3000);
  }
})();
