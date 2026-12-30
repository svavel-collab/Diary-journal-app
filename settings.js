'use strict';

(function () {
    const PIN_ENABLED_KEY = 'journal_pin_enabled';
    const PIN_HASH_KEY = 'journal_pin_hash';
    const HIDDEN_IMAGES_KEY = 'journal_hidden_images_v1';
    const PIN_REGEX = /^\d{4}$/;

    let pinBuffer = '';
    let pinMode = 'unlock';
    let pinResolve = null;

    function isValidPin(pin) {
        return PIN_REGEX.test((pin || '').trim());
    }

    async function hashPin(pin) {
        const data = new TextEncoder().encode(pin);
        const buf = await crypto.subtle.digest('SHA-256', data);
        return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    }

    function updatePinDots() {
        const dots = document.querySelectorAll('#pin-dots .pin-dot');
        dots.forEach((dot, idx) => {
            dot.style.background = idx < pinBuffer.length ? '#a78bfa' : 'transparent';
        });
    }

    function closePinPad(result = null) {
        const lockScreen = document.getElementById('pin-lock-screen');
        pinBuffer = '';
        updatePinDots();
        if (lockScreen) lockScreen.classList.add('hidden');
        const resolver = pinResolve;
        pinResolve = null;
        if (resolver) resolver(result);
    }

    function openPinPad(mode, title, subtitle) {
        const lockScreen = document.getElementById('pin-lock-screen');
        const titleEl = document.getElementById('pin-pad-title');
        const subEl = document.getElementById('pin-pad-subtitle');
        const errEl = document.getElementById('pin-lock-error');
        const cancelBtn = document.getElementById('pin-cancel-btn');
        const spacer = document.getElementById('pin-spacer');

        if (!lockScreen) return Promise.resolve(null);

        pinMode = mode;
        pinBuffer = '';
        updatePinDots();
        if (titleEl) titleEl.textContent = title;
        if (subEl) subEl.textContent = subtitle;
        if (errEl) errEl.textContent = '';

        const allowCancel = mode !== 'unlock';
        if (cancelBtn) cancelBtn.classList.toggle('hidden', !allowCancel);
        if (spacer) spacer.classList.toggle('hidden', allowCancel);

        lockScreen.classList.remove('hidden');

        return new Promise((resolve) => {
            pinResolve = resolve;
        });
    }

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

    function showImportToast(message = 'Importen lyckades') {
        const existing = document.getElementById('import-toast');
        if (existing) existing.remove();

        const toast = document.createElement('div');
        toast.id = 'import-toast';
        toast.textContent = message;
        Object.assign(toast.style, {
            position: 'fixed',
            left: '50%',
            bottom: '24px',
            transform: 'translateX(-50%)',
            background: 'rgba(24, 24, 34, 0.96)',
            color: '#f4f4f8',
            border: '1px solid rgba(167, 139, 250, 0.45)',
            borderRadius: '999px',
            padding: '8px 16px',
            fontSize: '0.88rem',
            fontWeight: '500',
            zIndex: '10000',
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.45)',
            pointerEvents: 'none'
        });

        document.body.appendChild(toast);
        setTimeout(() => toast.remove(), 1800);
    }

    function loadHiddenImagesMap() {
        try {
            const raw = localStorage.getItem(HIDDEN_IMAGES_KEY);
            const parsed = raw ? JSON.parse(raw) : {};
            return parsed && typeof parsed === 'object' ? parsed : {};
        } catch (_) {
            return {};
        }
    }

    function applyImportedHiddenImages(importedMap) {
        const next = {};
        if (importedMap && typeof importedMap === 'object') {
            Object.entries(importedMap).forEach(([postId, hidden]) => {
                if (hidden) next[String(postId)] = true;
            });
        }
        try {
            localStorage.setItem(HIDDEN_IMAGES_KEY, JSON.stringify(next));
        } catch (_) {}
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

    async function compressDataUrl(src, maxSize = 720, quality = 0.8) {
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

    function setupPinKeypad() {
        const errEl = document.getElementById('pin-lock-error');
        const backBtn = document.getElementById('pin-back-btn');
        const cancelBtn = document.getElementById('pin-cancel-btn');

        document.querySelectorAll('#pin-keypad .pin-key').forEach((btn) => {
            btn.addEventListener('click', async () => {
                if (pinBuffer.length >= 4) return;
                pinBuffer += btn.dataset.digit || '';
                updatePinDots();
                if (errEl) errEl.textContent = '';

                if (pinBuffer.length === 4) {
                    const entered = pinBuffer;
                    if (pinMode === 'unlock') {
                        const storedHash = localStorage.getItem(PIN_HASH_KEY);
                        if ((await hashPin(entered)) === storedHash) {
                            closePinPad(true);
                        } else {
                            pinBuffer = '';
                            updatePinDots();
                            if (errEl) errEl.textContent = 'Fel PIN-kod.';
                        }
                    } else {
                        closePinPad(entered);
                    }
                }
            });
        });

        if (backBtn) {
            backBtn.addEventListener('click', () => {
                pinBuffer = pinBuffer.slice(0, -1);
                updatePinDots();
                if (errEl) errEl.textContent = '';
            });
        }

        if (cancelBtn) {
            cancelBtn.addEventListener('click', () => closePinPad(null));
        }
    }

    async function initPinLock() {
        const enabled = localStorage.getItem(PIN_ENABLED_KEY) === '1';
        const storedHash = localStorage.getItem(PIN_HASH_KEY);
        if (!enabled || !storedHash) return;
        await openPinPad('unlock', 'Låst', 'Ange din 4-siffriga PIN-kod.');
    }

    function initSettings() {
        const settingsModal = document.getElementById('settings-modal');
        const settingsBtn = document.getElementById('settings-btn');
        const closeSettings = document.getElementById('close-settings');
        const pinToggle = document.getElementById('pin-toggle');
        const changePinBtn = document.getElementById('change-pin-btn');
        const compressBtn = document.getElementById('compress-images-btn');
        const compressInfo = document.getElementById('compress-result-info');
        const exportBtn = document.getElementById('export-btn');
        const importBtn = document.getElementById('import-btn');
        const importFile = document.getElementById('import-file');

        setupPinKeypad();
        initPinLock();

        if (pinToggle) {
            pinToggle.checked = localStorage.getItem(PIN_ENABLED_KEY) === '1' && Boolean(localStorage.getItem(PIN_HASH_KEY));
            pinToggle.addEventListener('change', async () => {
                if (pinToggle.checked) {
                    const pin = await openPinPad('set', 'Ny PIN-kod', 'Välj en 4-siffrig PIN-kod.');
                    if (!isValidPin(pin)) {
                        pinToggle.checked = false;
                        return;
                    }
                    localStorage.setItem(PIN_HASH_KEY, await hashPin(pin));
                    localStorage.setItem(PIN_ENABLED_KEY, '1');
                    alert('4-siffrig PIN aktiverad.');
                } else {
                    const storedHash = localStorage.getItem(PIN_HASH_KEY);
                    if (storedHash) {
                        const pin = await openPinPad('verify', 'Bekräfta PIN', 'Ange nuvarande PIN-kod för att stänga av.');
                        if (!isValidPin(pin) || (await hashPin(pin)) !== storedHash) {
                            pinToggle.checked = true;
                            return alert('Fel PIN-kod.');
                        }
                    }
                    localStorage.removeItem(PIN_ENABLED_KEY);
                    alert('PIN-kod avaktiverad.');
                }
            });
        }

        if (changePinBtn) {
            changePinBtn.addEventListener('click', async () => {
                const storedHash = localStorage.getItem(PIN_HASH_KEY);
                if (storedHash) {
                    const current = await openPinPad('verify', 'Nuvarande PIN', 'Ange nuvarande 4-siffriga PIN-kod.');
                    if (!isValidPin(current) || (await hashPin(current)) !== storedHash) {
                        return alert('Fel PIN-kod.');
                    }
                }
                const nextPin = await openPinPad('set', 'Ny PIN-kod', 'Ange ny 4-siffrig PIN-kod.');
                if (!isValidPin(nextPin)) return;
                localStorage.setItem(PIN_HASH_KEY, await hashPin(nextPin));
                localStorage.setItem(PIN_ENABLED_KEY, '1');
                if (pinToggle) pinToggle.checked = true;
                alert('PIN-koden är uppdaterad.');
            });
        }

        if (settingsBtn && settingsModal) {
            settingsBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                settingsModal.classList.remove('hidden');
            });
        }

        if (closeSettings && settingsModal) {
            closeSettings.addEventListener('click', () => settingsModal.classList.add('hidden'));
        }

        if (settingsModal) {
            settingsModal.addEventListener('click', (e) => {
                if (e.target === settingsModal) settingsModal.classList.add('hidden');
            });
        }

        if (compressBtn) {
            compressBtn.addEventListener('click', async () => {
                const database = window.db;
                if (!database || !database.posts) {
                    alert('Databasen är inte redo.');
                    return;
                }
                if (!confirm('Komprimera alla sparade inläggsbilder till max 720px och 0.80 kvalitet?')) return;

                try {
                    window.setGitHubStatus?.('saving');
                    showStatus('Komprimerar bilder...', true);
                    const allPosts = await database.posts.toArray();
                    let beforeBytes = 0;
                    let afterBytes = 0;
                    let updatedCount = 0;

                    for (const post of allPosts) {
                        if (Array.isArray(post.images) && post.images.length > 0) {
                            const newImgs = [];
                            for (const imgSrc of post.images) {
                                beforeBytes += estimateBytesFromDataUrl(imgSrc);
                                const compressed = await compressDataUrl(imgSrc, 720, 0.8);
                                afterBytes += estimateBytesFromDataUrl(compressed);
                                newImgs.push(compressed);
                            }
                            post.images = newImgs;
                            await database.posts.put(post);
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
            });
        }

        if (exportBtn) {
            exportBtn.addEventListener('click', async () => {
                try {
                    const database = window.db;
                    if (!database) {
                        alert('Databasen är inte redo.');
                        return;
                    }

                    showStatus('Exporterar data...', true);

                    const backupData = {
                        posts: await database.posts.toArray(),
                        plans: await database.plans.toArray(),
                        notes: await database.notes.toArray(),
                        sober: await database.sober.toArray(),
                        hiddenImages: loadHiddenImagesMap(),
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

                    setTimeout(() => hideStatus(), 500);
                } catch (err) {
                    hideStatus();
                    console.error('Exportfel:', err);
                    alert('Kunde inte exportera data.');
                }
            });
        }

        if (importBtn && importFile) {
            importBtn.addEventListener('click', () => importFile.click());

            importFile.addEventListener('change', (e) => {
                const file = e.target.files[0];
                if (!file) return;

                showStatus('Läser in och importerar fil...', true);

                const reader = new FileReader();
                reader.onload = async (event) => {
                    try {
                        const database = window.db;
                        if (!database) throw new Error('Databasen hittades inte.');

                        let content = event.target.result;
                        if (content.charCodeAt(0) === 0xFEFF) content = content.slice(1);

                        const data = JSON.parse(content);

                        await database.transaction('rw', database.posts, database.plans, database.notes, database.sober, async () => {
                            if (Array.isArray(data.posts)) await database.posts.bulkPut(data.posts);
                            if (Array.isArray(data.plans)) await database.plans.bulkPut(data.plans);
                            if (Array.isArray(data.notes)) await database.notes.bulkPut(data.notes);
                            if (Array.isArray(data.sober)) await database.sober.bulkPut(data.sober);
                        });

                        applyImportedHiddenImages(data.hiddenImages);

                        hideStatus();
                        showImportToast('Importen lyckades');
                        setTimeout(() => location.reload(), 900);
                    } catch (err) {
                        hideStatus();
                        console.error('Importfel:', err);
                        alert(`Kunde inte läsa filen: ${err.message}`);
                    } finally {
                        e.target.value = '';
                    }
                };

                reader.onerror = () => {
                    hideStatus();
                    alert('Kunde inte läsa filen från enheten.');
                    e.target.value = '';
                };

                reader.readAsText(file, 'UTF-8');
            });
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initSettings);
    } else {
        initSettings();
    }
})();
