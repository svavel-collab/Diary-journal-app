'use strict';

let posts = [];
let currentImages = [];
let currentModalPostId = null;
let lightboxImages = [];
let lightboxIndex = 0;
const HIDDEN_IMAGES_STORAGE_KEY = 'journal_hidden_images_v1';

function getLocalDateString(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

document.addEventListener('DOMContentLoaded', async () => {
    setDefaultPostDate();
    await loadPostsFromDb();
    setupPostEvents();
});

function loadHiddenImageMap() {
    try {
        const raw = localStorage.getItem(HIDDEN_IMAGES_STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (_) {
        return {};
    }
}

function saveHiddenImageMap(map) {
    try {
        localStorage.setItem(HIDDEN_IMAGES_STORAGE_KEY, JSON.stringify(map));
    } catch (_) {}
}

function isPostImagesHidden(postId) {
    const map = loadHiddenImageMap();
    return Boolean(map[String(postId)]);
}

function getEyeIconSvg() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12c1.7-3.9 6-7 10-7s8.3 3.1 10 7c-1.7 3.9-6 7-10 7s-8.3-3.1-10-7z"/><circle cx="12" cy="12" r="3"/></svg>';
}

window.togglePostImages = function (event, postId) {
    event.preventDefault();
    event.stopPropagation();
    const key = String(postId);
    const map = loadHiddenImageMap();
    map[key] = !map[key];
    if (!map[key]) delete map[key];
    saveHiddenImageMap(map);

    const card = document.querySelector(`[data-post-id="${CSS.escape(key)}"]`);
    if (!card) return;
    const hidden = Boolean(map[key]);
    card.classList.toggle('images-hidden', hidden);
    const btn = card.querySelector('.secret-eye-btn');
    if (btn) {
        btn.blur();
        btn.setAttribute('aria-pressed', String(hidden));
        btn.setAttribute('aria-label', hidden ? 'Visa bilder' : 'Dölj bilder');
    }
};

async function loadPostsFromDb() {
    const c = document.getElementById('posts-container');
    try {
        if (!window.db || !window.db.posts) {
            if (c) c.innerHTML = '<p style="text-align:center;color:var(--text-muted);padding:20px;">Databasen är inte redo.</p>';
            return;
        }
        posts = await window.db.posts.toArray();
        sortPosts();
        renderPosts();
    } catch (e) {
        console.error('Kunde inte ladda inlägg:', e);
        if (c) c.innerHTML = `<p style="text-align:center;color:var(--text-muted);padding:20px;">Fel vid läsning av inlägg: ${escapeHtml(e.message || e)}</p>`;
    }
}

window.refreshPosts = loadPostsFromDb;

function restoreFormSection() {
    const formSection = document.getElementById('form-section');
    const journalView = document.getElementById('journal-view');
    const postsContainer = document.getElementById('posts-container');
    if (formSection && journalView && postsContainer && formSection.parentNode !== journalView) {
        journalView.insertBefore(formSection, postsContainer);
    }
}

function closeJournalForm() {
    const formSection = document.getElementById('form-section');
    if (formSection) formSection.classList.add('hidden');
    restoreFormSection();
    resetJournalForm();
}

function setDefaultPostDate() {
    const today = getLocalDateString();
    const el = document.getElementById('post-date');
    if (el) el.value = today;
}

function sortPosts() {
    posts.sort((a, b) => new Date(b.date) - new Date(a.date) || String(b.id).localeCompare(String(a.id)));
}

function setupPostEvents() {
    const cancelBtn = document.getElementById('cancel-btn');
    if (cancelBtn) cancelBtn.onclick = closeJournalForm;

    const form = document.getElementById('journal-form');
    if (form) form.onsubmit = handleSavePost;

    const imageInput = document.getElementById('post-images');
    if (imageInput) imageInput.onchange = handleImageUpload;

    const closeModal = document.getElementById('close-modal');
    if (closeModal) closeModal.onclick = () => document.getElementById('post-modal').classList.add('hidden');

    const deleteModalBtn = document.getElementById('delete-modal-btn');
    if (deleteModalBtn) {
        deleteModalBtn.onclick = () => {
            if (currentModalPostId && confirm('Radera inlägget?')) {
                deletePost(currentModalPostId);
                document.getElementById('post-modal').classList.add('hidden');
            }
        };
    }

    const lbClose = document.getElementById('lightbox-close');
    if (lbClose) lbClose.onclick = () => document.getElementById('lightbox').classList.add('hidden');

    const lbPrev = document.getElementById('lightbox-prev');
    if (lbPrev) lbPrev.onclick = () => navigateLightbox(-1);

    const lbNext = document.getElementById('lightbox-next');
    if (lbNext) lbNext.onclick = () => navigateLightbox(1);

    const searchInput = document.getElementById('search-input');
    if (searchInput) {
        searchInput.oninput = function () {
            const clearBtn = document.getElementById('clear-search-btn');
            if (clearBtn) clearBtn.classList.toggle('hidden', !this.value);
            renderPosts();
        };
    }

    const clearBtn = document.getElementById('clear-search-btn');
    if (clearBtn) {
        clearBtn.onclick = () => {
            document.getElementById('search-input').value = '';
            clearBtn.classList.add('hidden');
            renderPosts();
        };
    }
}

async function handleImageUpload(e) {
    const files = Array.from(e.target.files);
    if (currentImages.length + files.length > 5) {
        alert('Max 5 bilder tillåtna.');
        e.target.value = '';
        return;
    }
    for (const file of files) {
        const compressed = await compressImage(file);
        currentImages.push(compressed);
    }
    renderImagePreviews();
    e.target.value = '';
}

function renderImagePreviews() {
    const c = document.getElementById('image-preview-container');
    if (!c) return;
    c.innerHTML = '';
    currentImages.forEach((src, i) => {
        const w = document.createElement('div');
        w.className = 'preview-item';
        w.innerHTML = `<img src="${src}" alt="Förhandsgranskning"><button type="button" class="remove-img-btn" aria-label="Ta bort bild" onclick="removePreviewImage(${i})"><img src="delete-icon.png" alt="Ta bort"></button>`;
        c.appendChild(w);
    });
}
window.removePreviewImage = i => { currentImages.splice(i, 1); renderImagePreviews(); };

async function handleSavePost(e) {
    e.preventDefault();
    const id = document.getElementById('post-id').value || 'post_' + Date.now();
    const title = document.getElementById('post-title').value.trim();
    const date = document.getElementById('post-date').value;
    const tags = (document.getElementById('post-tags').value || '').split(',').map(t => t.trim()).filter(Boolean);
    const content = document.getElementById('post-content').value.trim();

    if (!title || !date || !content) return alert('Fyll i alla obligatoriska fält.');

    window.setGitHubStatus?.('saving');

    try {
        await db.posts.put({ id, title, date, tags, content, images: [...currentImages] });
        posts = await db.posts.toArray();
        sortPosts();

        closeJournalForm();
        renderPosts();
        window.finishGitHubSaveStatus?.(450);
    } catch (err) {
        console.error('Kunde inte spara inlägg:', err);
        window.setGitHubStatus?.('ready');
        alert('Kunde inte spara inlägget.');
    }
}

function resetJournalForm() {
    document.getElementById('journal-form').reset();
    document.getElementById('post-id').value = '';
    currentImages = [];
    const previewContainer = document.getElementById('image-preview-container');
    if (previewContainer) previewContainer.innerHTML = '';
    setDefaultPostDate();
}

function renderPosts() {
    restoreFormSection();
    const c = document.getElementById('posts-container');
    if (!c) return;
    c.innerHTML = '';
    sortPosts();

    const searchInput = document.getElementById('search-input');
    const search = searchInput ? searchInput.value.toLowerCase().trim() : '';

    const filtered = posts.filter(p => {
        if (search && !p.title.toLowerCase().includes(search) && !p.content.toLowerCase().includes(search) && (!p.tags || !p.tags.some(t => t.toLowerCase().includes(search)))) return false;
        return true;
    });

    if (!filtered.length) {
        c.innerHTML = `<p style="text-align:center;color:var(--text-muted);padding:20px;">${search ? 'Inga inlägg hittades.' : 'Inga inlägg i databasen.'}</p>`;
        return;
    }

    const hiddenMap = loadHiddenImageMap();

    filtered.forEach(p => {
        const card = document.createElement('div');
        const hasImages = Array.isArray(p.images) && p.images.length > 0;
        const isHidden = hasImages && Boolean(hiddenMap[String(p.id)]);

        card.className = `post-card${isHidden ? ' images-hidden' : ''}`;
        card.dataset.postId = p.id;
        const imgs = p.images || [];
        const safeId = String(p.id).replace(/'/g, "\\'");

        card.innerHTML = `
            <div class="post-header-row">
                <div class="post-title">${escapeHtml(p.title)}</div>
                <div class="post-date-badge">${p.date}</div>
            </div>
            <div class="post-preview-text">${escapeHtml(p.content)}</div>
            ${imgs.length ? `<div class="post-images">${imgs.map(img => `<div class="post-image-slot"><img src="${img}" alt=""></div>`).join('')}</div>` : ''}
            <div>${p.tags ? p.tags.map(t => `<span class="post-tag">#${escapeHtml(t)}</span>`).join('') : ''}</div>
            <span role="button" tabindex="0" class="secret-eye-btn" aria-label="${isHidden ? 'Visa bilder' : 'Dölj bilder'}" aria-pressed="${isHidden}" onclick="togglePostImages(event, '${safeId}')">${getEyeIconSvg()}</span>
        `;
        card.onclick = () => openPostModal(p);
        c.appendChild(card);
    });
}

function openPostModal(post) {
    currentModalPostId = post.id;
    const imgs = post.images || [];
    const imgsJson = JSON.stringify(imgs).replace(/"/g, '&quot;');
    const hidden = isPostImagesHidden(post.id);

    document.getElementById('modal-content-container').innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
            <h2 style="font-size:1.25rem;color:var(--text-main);">${escapeHtml(post.title)}</h2>
            <span style="font-size:0.85rem;color:var(--text-muted)">${post.date}</span>
        </div>
        <p style="white-space:pre-wrap;color:var(--text-secondary);line-height:1.5;margin-bottom:16px;">${escapeHtml(post.content)}</p>
        ${imgs.length ? `<div class="post-images${hidden ? ' images-hidden' : ''}">${imgs.map((img, i) => `<div class="post-image-slot"><img src="${img}" onclick="event.stopPropagation();openLightbox(${imgsJson},${i})"></div>`).join('')}</div>` : ''}
        <div style="margin-top:10px;">${post.tags ? post.tags.map(t => `<span class="post-tag">#${escapeHtml(t)}</span>`).join('') : ''}</div>
        <div style="margin-top:20px;text-align:right"><button type="button" onclick="editPost('${post.id}')" class="btn-primary">Redigera</button></div>
    `;
    document.getElementById('post-modal').classList.remove('hidden');
}

window.editPost = id => {
    const p = posts.find(x => x.id === id);
    if (!p) return;
    document.getElementById('post-modal').classList.add('hidden');

    const formSection = document.getElementById('form-section');
    const cardEl = document.querySelector(`[data-post-id="${CSS.escape(String(id))}"]`);
    if (formSection && cardEl) {
        cardEl.after(formSection);
    }

    formSection.classList.remove('hidden');
    document.getElementById('post-id').value = p.id;
    document.getElementById('post-title').value = p.title;
    document.getElementById('post-date').value = p.date;
    document.getElementById('post-tags').value = p.tags ? p.tags.join(', ') : '';
    document.getElementById('post-content').value = p.content;
    currentImages = p.images ? [...p.images] : [];
    renderImagePreviews();

    formSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
};

async function deletePost(id) {
    const map = loadHiddenImageMap();
    if (map[String(id)]) {
        delete map[String(id)];
        saveHiddenImageMap(map);
    }
    if (document.getElementById('post-id')?.value === id) {
        closeJournalForm();
    }
    await db.posts.delete(id);
    posts = await db.posts.toArray();
    sortPosts();
    renderPosts();
}

window.openLightbox = (imgs, idx) => {
    lightboxImages = imgs;
    lightboxIndex = idx;
    updateLightboxImg();
    document.getElementById('lightbox').classList.remove('hidden');
};

function updateLightboxImg() {
    document.getElementById('lightbox-img').src = lightboxImages[lightboxIndex];
}

function navigateLightbox(dir) {
    lightboxIndex = (lightboxIndex + dir + lightboxImages.length) % lightboxImages.length;
    updateLightboxImg();
}
