'use strict';

(function () {
    function showStatus(text, showSpinner = true) {
        const statusText = document.getElementById('status-text');
        const statusSpinner = document.getElementById('status-spinner');
        const statusModal = document.getElementById('status-modal');
        if (statusText) statusText.textContent = text;
        if (statusSpinner) statusSpinner.style.display = showSpinner ? 'block' : 'none';
        if (statusModal) statusModal.classList.remove('hidden');
    }

    function hideStatus() {
        const statusModal = document.getElementById('status-modal');
        if (statusModal) statusModal.classList.add('hidden');
    }

    function estimateBytesFromDataUrl(src) {
        if (!src || typeof src !== 'string') return 0;
        const commaIdx = src.indexOf(',');
        const base64 = commaIdx >= 0 ? src.slice(commaIdx + 1) : src;
        if (!base64) return 0;
        const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
        return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
    }

    function formatMb(bytes) {
        const mb = bytes / (1024 * 1024);
        if (mb >= 1) return `${mb.toFixed(2)} MB`;
        return `${(bytes / 1024).toFixed(0)} KB`;
    }

    async function compressDataUrl(src, maxSize = 450, quality = 0.45) {
        return new Promise((resolve) => {
            const img = new Image();
            img.onload = () => {
                let { width, height } = img;
                if (width > maxSize || height > maxSize) {
                    if (width > height) {
                        height = Math.round((height * maxSize) / width);
                        width = maxSize;
                    } else {
                        width = Math.round((width * maxSize) / height);
                        height = maxSize;
                    }
                }
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, width, height);
                resolve(canvas.toDataURL('image/jpeg', quality));
            };
            img.onerror = () => resolve(src);
            img.src = src;
        });
    }

    function initSettings() {
        const settingsModal = document.getElementById('settings-modal');
        const settingsBtn = document.getElementById('settings-btn');
        const closeSettings = document.getElementById('close-settings');
        const compressBtn = document.getElementById('compress-images-btn');
        const compressInfo = document.getElementById('compress-result-info');
        const exportBtn = document.getElementById('export-btn');
        const importBtn = document.getElementById('import-btn');
        const importFile = document.getElementById('import-file');

        if (settingsBtn && settingsModal) {
            settingsBtn.onclick = () => settingsModal.classList.remove('hidden');
        }

        if (closeSettings && settingsModal) {
            closeSettings.onclick = () => settingsModal.classList.add('hidden');
        }

        if (settingsModal) {
            settingsModal.onclick = (e) => {
                if (e.target === settingsModal) settingsModal.classList.add('hidden');
            };
        }

        if (compressBtn) {
            compressBtn.onclick = async () => {
                if (!window.db || !db.posts) {
                    alert('Databasen är inte redo.');
                    return;
                }
                if (!confirm('Komprimera alla sparade inläggsbilder till max 450px och 0.45 kvalitet?')) return;

                try {
                    window.setGitHubStatus?.('saving');
                    showStatus('Komprimerar bilder...', true);
                    const allPosts = await db.posts.toArray();
                    let beforeBytes = 0;
                    let afterBytes = 0;
                    let updatedCount = 0;

                    for (const post of allPosts) {
                        if (Array.isArray(post.images) && post.images.length > 0) {
                            const newImgs = [];
                            for (const imgSrc of post.images) {
                                beforeBytes += estimateBytesFromDataUrl(imgSrc);
                                const compressed = await compressDataUrl(imgSrc, 450, 0.45);
                                afterBytes += estimateBytesFromDataUrl(compressed);
                                newImgs.push(compressed);
                            }
                            post.images = newImgs;
                            await db.posts.put(post);
                            updatedCount++;
                        }
                    }

                    if (typeof refreshPosts === 'function') await refreshPosts();
                    window.finishGitHubSaveStatus?.(450);
                    hideStatus();

                    const summary = `storlek ${formatMb(beforeBytes)}, nu: ${formatMb(afterBytes)}`;
                    if (compressInfo) compressInfo.textContent = summary;
                    alert(`Klart! (${updatedCount} inlägg) — ${summary}`);
                } catch (err) {
                    hideStatus();
                    window.setGitHubStatus?.('ready');
                    console.error('Komprimeringsfel:', err);
                    alert('Kunde inte komprimera bilderna.');
                }
            };
        }

        if (exportBtn) {
            exportBtn.onclick = async () => {
                try {
                    if (!window.db) {
                        alert('Databasen är inte redo.');
                        return;
                    }

                    showStatus('Exporterar data...', true);

                    const backupData = {
                        posts: await db.posts.toArray(),
                        plans: await db.plans.toArray(),
                        notes: await db.notes.toArray(),
                        sober: await db.sober.toArray(),
                        exportDate: new Date().toISOString()
                    };

                    const jsonString = JSON.stringify(backupData, null, 2);
                    const blob = new Blob([jsonString], { type: 'application/json' });
                    const url = URL.createObjectURL(blob);

                    const now = new Date();
                    const year = String(now.getFullYear()).slice(-2);
                    const month = String(now.getMonth() + 1).padStart(2, '0');
                    const day = String(now.getDate()).padStart(2, '0');
                    const fileName = `Journal_${year}${month}${day}.json`;

                    const a = document.createElement('a');
                    a.href = url;
                    a.download = fileName;
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    URL.revokeObjectURL(url);

                    setTimeout(() => {
                        hideStatus();
                        alert('Export klar!');
                    }, 600);
                } catch (err) {
                    hideStatus();
                    console.error('Exportfel:', err);
                    alert('Kunde inte exportera data.');
                }
            };
        }

        if (importBtn && importFile) {
            importBtn.onclick = () => importFile.click();

            importFile.onchange = (e) => {
                const file = e.target.files[0];
                if (!file) return;

                if (!confirm('Detta ersätter eller fyller på din nuvarande databas. Vill du fortsätta?')) {
                    e.target.value = '';
                    return;
                }

                showStatus('Läser in och importerar fil...', true);

                const reader = new FileReader();
                reader.onload = async (event) => {
                    try {
                        if (!window.db) throw new Error('Databasen hittades inte.');

                        let content = event.target.result;
                        if (content.charCodeAt(0) === 0xFEFF) content = content.slice(1);

                        const data = JSON.parse(content);

                        await db.transaction('rw', db.posts, db.plans, db.notes, db.sober, async () => {
                            if (Array.isArray(data.posts)) await db.posts.bulkPut(data.posts);
                            if (Array.isArray(data.plans)) await db.plans.bulkPut(data.plans);
                            if (Array.isArray(data.notes)) await db.notes.bulkPut(data.notes);
                            if (Array.isArray(data.sober)) await db.sober.bulkPut(data.sober);
                        });

                        setTimeout(() => {
                            hideStatus();
                            alert('Importen lyckades!');
                            location.reload();
                        }, 800);
                    } catch (err) {
                        hideStatus();
                        console.error('Importfel:', err);
                        alert(`Kunde inte läsa filen: ${err.message}`);
                    }
                };

                reader.onerror = () => {
                    hideStatus();
                    alert('Kunde inte läsa filen från enheten.');
                };

                reader.readAsText(file, 'UTF-8');
            };
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initSettings);
    } else {
        initSettings();
    }
})();
