'use strict';

let soberItems = [];
let currentModalSoberId = null;
const resetFlashUntil = {};

const BEAN_SEED_SVG = `<span class="sober-bean-icon" aria-hidden="true"><svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor"><ellipse cx="8" cy="8" rx="4.2" ry="6.2" transform="rotate(-24 8 8)"/><path d="M5.6 5.2c1.4 1.8 3.2 3.8 4.8 5.6" stroke="#181224" stroke-width="1.2" stroke-linecap="round" fill="none"/></svg></span>`;

function toLocalIso(dateInput) {
    const d = dateInput ? new Date(dateInput) : new Date();
    if (Number.isNaN(d.getTime())) return '';
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

document.addEventListener('DOMContentLoaded', async () => {
    setDefaultSoberDateTime();
    try {
        soberItems = await db.sober.toArray();
        renderSober();
    } catch (e) { console.error('Kunde inte ladda spårning:', e); }
    setupSoberEvents();
    setInterval(renderSober, 1000);
});

function setDefaultSoberDateTime() {
    const el = document.getElementById('sober-start');
    if (el) el.value = toLocalIso(new Date());
}

function setupSoberEvents() {
    const cancelBtn = document.getElementById('sober-cancel-btn');
    if (cancelBtn) {
        cancelBtn.onclick = () => {
            document.getElementById('sober-form-section').classList.add('hidden');
            resetSoberForm();
        };
    }

    const form = document.getElementById('sober-form');
    if (form) form.onsubmit = handleSaveSober;

    const closeModal = document.getElementById('close-sober-modal');
    if (closeModal) closeModal.onclick = () => document.getElementById('sober-modal').classList.add('hidden');

    const updateBtn = document.getElementById('update-sober-start-btn');
    if (updateBtn) {
        updateBtn.onclick = async () => {
            const newStart = document.getElementById('edit-sober-start').value;
            if (!newStart || !currentModalSoberId) return;
            const item = soberItems.find(i => i.id === currentModalSoberId);
            if (item) {
                window.setGitHubStatus?.('saving');
                item.startDate = newStart;
                await db.sober.put(item);
                soberItems = await db.sober.toArray();
                document.getElementById('sober-modal').classList.add('hidden');
                renderSober();
                window.finishGitHubSaveStatus?.(450);
            }
        };
    }

    const deleteBtn = document.getElementById('delete-sober-btn');
    if (deleteBtn) {
        deleteBtn.onclick = async () => {
            if (currentModalSoberId && confirm('Radera denna spårning?')) {
                window.setGitHubStatus?.('saving');
                await db.sober.delete(currentModalSoberId);
                soberItems = await db.sober.toArray();
                document.getElementById('sober-modal').classList.add('hidden');
                renderSober();
                window.finishGitHubSaveStatus?.(450);
            }
        };
    }
}

async function handleSaveSober(e) {
    e.preventDefault();
    const id = document.getElementById('sober-id').value || 'sober_' + Date.now();
    const name = document.getElementById('sober-name').value.trim();
    const startDate = document.getElementById('sober-start').value;

    if (!name || !startDate) return alert('Fyll i alla fält.');

    window.setGitHubStatus?.('saving');
    await db.sober.put({ id, name, startDate });
    soberItems = await db.sober.toArray();

    document.getElementById('sober-form-section').classList.add('hidden');
    resetSoberForm();
    renderSober();
    window.finishGitHubSaveStatus?.(450);
}

function resetSoberForm() {
    const form = document.getElementById('sober-form');
    if (form) form.reset();
    const idField = document.getElementById('sober-id');
    if (idField) idField.value = '';
    setDefaultSoberDateTime();
}

function getBadges(days) {
    const list = [];

    if (days >= 365) {
        const years = Math.floor(days / 365);
        list.push({
            text: `🥇 ${years === 1 ? '1 år' : years + ' år'}`,
            bg: 'rgba(250, 204, 21, 0.2)',
            border: 'rgba(250, 204, 21, 0.55)',
            color: '#fde047',
            goldYear: true
        });
    }

    if (days >= 30) {
        const months = Math.floor(days / 30);
        list.push({
            text: `🌳 Månad ${months}`,
            bg: 'rgba(52, 211, 153, 0.14)',
            border: 'rgba(52, 211, 153, 0.35)',
            color: '#34d399'
        });
        if (days < 365) {
            list.push({
                text: '🏆 Milstolpe (30d+)',
                bg: 'rgba(234, 179, 8, 0.15)',
                border: 'rgba(234, 179, 8, 0.35)',
                color: '#facc15'
            });
        }
        return list;
    }

    if (days >= 7) {
        const weeks = Math.floor(days / 7);
        list.push({
            text: `🪴 Vecka ${weeks}`,
            bg: 'rgba(52, 211, 153, 0.14)',
            border: 'rgba(52, 211, 153, 0.35)',
            color: '#34d399'
        });
        return list;
    }

    if (days >= 1) {
        list.push({
            text: `🌱 Dag ${days}`,
            bg: 'rgba(192, 132, 252, 0.15)',
            border: 'rgba(192, 132, 252, 0.35)',
            color: '#c084fc'
        });
        return list;
    }

    list.push({
        text: `${BEAN_SEED_SVG} Started`,
        bg: 'rgba(192, 132, 252, 0.15)',
        border: 'rgba(192, 132, 252, 0.35)',
        color: '#c084fc'
    });
    return list;
}

function renderSober() {
    const c = document.getElementById('sober-container');
    if (!c) return;
    c.innerHTML = '';

    if (!soberItems.length) {
        c.innerHTML = '<p style="text-align:center;color:var(--text-muted);padding:20px;">Inga aktiva spårningar.</p>';
        return;
    }

    const now = Date.now();

    soberItems.forEach(item => {
        const dateObj = new Date(item.startDate);
        const validDate = !Number.isNaN(dateObj.getTime());
        const start = validDate ? dateObj.getTime() : now;
        const diff = now - start;

        let days = 0;
        let timeStr = '0d 0h 0m 0s';
        if (diff > 0) {
            days = Math.floor(diff / (1000 * 60 * 60 * 24));
            const hrs = Math.floor((diff / (1000 * 60 * 60)) % 24);
            const mins = Math.floor((diff / (1000 * 60)) % 60);
            const secs = Math.floor((diff / 1000) % 60);
            timeStr = `${days}d ${hrs}h ${mins}m ${secs}s`;
        }

        const badges = getBadges(days);
        const dayNum = validDate ? dateObj.getDate() : '--';
        const monStr = validDate ? dateObj.toLocaleString('sv-SE', { month: 'short' }).replace('.', '') : '';
        const isResetting = (resetFlashUntil[item.id] || 0) > now;

        const badgesHtml = badges.map(b =>
            `<span class="sober-status-badge${b.goldYear ? ' sober-year-trophy' : ''}" style="background:${b.bg};border-color:${b.border};color:${b.color};">${b.text}</span>`
        ).join('');

        const card = document.createElement('div');
        card.className = 'sober-card';
        card.innerHTML = `
            <div class="sober-date-badge">
                <span class="sober-day">${dayNum}</span>
                <span class="sober-mon">${monStr}</span>
            </div>
            <div class="sober-info">
                <div class="sober-timer">⏱ ${timeStr}</div>
                <div class="sober-title">${escapeHtml(item.name)}</div>
                <div class="sober-bottom-row">${badgesHtml}</div>
            </div>
            <div class="sober-right-group">
                <button type="button" class="sober-action-btn${isResetting ? ' reset-flash' : ''}" title="Nollställ till nu" onclick="event.stopPropagation(); resetSoberNow('${item.id}')">⏱</button>
                <button type="button" class="card-delete-btn" title="Radera" onclick="event.stopPropagation(); deleteSoberDirect('${item.id}')">✕</button>
            </div>
        `;
        card.onclick = () => openSoberModal(item);
        c.appendChild(card);
    });
}

window.resetSoberNow = async function(id) {
    const item = soberItems.find(x => x.id === id);
    if (!item) return;

    resetFlashUntil[id] = Date.now() + 2000;
    item.startDate = toLocalIso(new Date());
    renderSober();

    setTimeout(() => {
        delete resetFlashUntil[id];
        renderSober();
    }, 2000);

    try {
        window.setGitHubStatus?.('saving');
        await db.sober.put(item);
        soberItems = await db.sober.toArray();
        window.finishGitHubSaveStatus?.(450);
    } catch (e) {
        console.error('Kunde inte nollställa spårning:', e);
        window.setGitHubStatus?.('ready');
    }
};

window.editSober = id => {
    const item = soberItems.find(x => x.id === id);
    if (item) openSoberModal(item);
};

window.deleteSoberDirect = async function(id) {
    if (confirm('Radera denna spårning?')) {
        window.setGitHubStatus?.('saving');
        await db.sober.delete(id);
        soberItems = await db.sober.toArray();
        renderSober();
        window.finishGitHubSaveStatus?.(450);
    }
};

function openSoberModal(item) {
    currentModalSoberId = item.id;
    document.getElementById('edit-sober-start').value = toLocalIso(item.startDate) || toLocalIso(new Date());
    document.getElementById('sober-modal').classList.remove('hidden');
}

window.resetSoberForm = resetSoberForm;
