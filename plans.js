'use strict';

let plans = [];
let currentModalPlanId = null;

document.addEventListener('DOMContentLoaded', async () => {
    setDefaultPlanDateTime();
    await loadPlansFromDb();
    setupPlanEvents();
    setInterval(renderPlans, 1000);
});

async function loadPlansFromDb() {
    const c = document.getElementById('plans-container');
    try {
        if (!window.db || !window.db.plans) {
            if (c) c.innerHTML = '<p style="text-align:center;color:var(--text-muted);padding:20px;">Databasen är inte redo.</p>';
            return;
        }
        plans = await window.db.plans.toArray();
        sortPlans();
        renderPlans();
    } catch (e) {
        console.error('Kunde inte ladda planer:', e);
        if (c) c.innerHTML = `<p style="text-align:center;color:var(--text-muted);padding:20px;">Fel vid läsning av planer: ${escapeHtml(e.message || e)}</p>`;
    }
}

window.refreshPlans = loadPlansFromDb;

function setDefaultPlanDateTime() {
    const now = new Date();
    const dateEl = document.getElementById('plan-date');
    const timeEl = document.getElementById('plan-time');
    if (dateEl) dateEl.value = now.toISOString().split('T')[0];
    if (timeEl) timeEl.value = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function sortPlans() {
    plans.sort((a, b) => new Date(`${a.date}T${a.time || '00:00'}`) - new Date(`${b.date}T${b.time || '00:00'}`));
}

function setupPlanEvents() {
    const cancelBtn = document.getElementById('plan-cancel-btn');
    if (cancelBtn) {
        cancelBtn.onclick = () => {
            document.getElementById('plan-form-section').classList.add('hidden');
            resetPlanForm();
        };
    }

    const form = document.getElementById('plan-form');
    if (form) form.onsubmit = handleSavePlan;

    const closeModal = document.getElementById('close-plan-modal');
    if (closeModal) closeModal.onclick = () => document.getElementById('plan-modal').classList.add('hidden');

    const deleteModalBtn = document.getElementById('delete-plan-modal-btn');
    if (deleteModalBtn) {
        deleteModalBtn.onclick = () => {
            if (currentModalPlanId && confirm('Radera händelsen?')) {
                deletePlan(currentModalPlanId);
                document.getElementById('plan-modal').classList.add('hidden');
            }
        };
    }
}

async function handleSavePlan(e) {
    e.preventDefault();
    const id = document.getElementById('plan-id').value || 'plan_' + Date.now();
    const date = document.getElementById('plan-date').value;
    const time = document.getElementById('plan-time').value;
    const title = document.getElementById('plan-title').value.trim();
    const extra = document.getElementById('plan-extra').value.trim();

    if (!date || !time || !title) return alert('Fyll i datum, tid och händelse.');
    if (!window.db || !window.db.plans) return alert('Kunde inte spara: databasen är inte redo.');

    window.setGitHubStatus?.('saving');
    try {
        await window.db.plans.put({ id, date, time, title, extra });
        plans = await window.db.plans.toArray();
        sortPlans();
        document.getElementById('plan-form-section').classList.add('hidden');
        resetPlanForm();
        renderPlans();
        window.finishGitHubSaveStatus?.(450);
        if (typeof window.autoSaveToGitHub === 'function') window.autoSaveToGitHub();
    } catch (err) {
        console.error('Kunde inte spara händelse:', err);
        window.setGitHubStatus?.('ready');
        alert(`Kunde inte spara händelsen: ${err.message || err}`);
    }
}

function resetPlanForm() {
    document.getElementById('plan-form')?.reset();
    const idField = document.getElementById('plan-id');
    if (idField) idField.value = '';
    setDefaultPlanDateTime();
}

function renderPlans() {
    const c = document.getElementById('plans-container');
    if (!c) return;
    c.innerHTML = '';
    sortPlans();
    if (!plans.length) {
        c.innerHTML = '<p style="text-align:center;color:var(--text-muted);padding:20px;">Inga planerade händelser.</p>';
        return;
    }
    const now = Date.now();
    plans.forEach(p => {
        const item = document.createElement('div');
        item.className = 'plan-item';
        const diff = new Date(`${p.date}T${p.time || '00:00'}`).getTime() - now;
        let countdownText = 'Nu / Utförd';
        if (diff > 0) {
            const days = Math.floor(diff / 86400000);
            const hrs = Math.floor((diff / 3600000) % 24);
            const mins = Math.floor((diff / 60000) % 60);
            const secs = Math.floor((diff / 1000) % 60);
            countdownText = days > 0 ? `${days}d ${hrs}h ${mins}m` : `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
        }
        item.innerHTML = `<div class="plan-main-info"><div class="plan-title-text">${escapeHtml(p.title)}</div><div class="plan-date-text">${p.date} kl ${p.time}</div></div><div class="plan-countdown-display">${countdownText}</div>`;
        item.onclick = () => openPlanModal(p);
        c.appendChild(item);
    });
}

function openPlanModal(plan) {
    currentModalPlanId = plan.id;
    document.getElementById('plan-modal-content-container').innerHTML = `<h2 style="font-size:1.25rem;color:var(--text-main);margin-bottom:8px;">${escapeHtml(plan.title)}</h2><p style="color:var(--text-secondary);font-size:0.95rem;margin-bottom:12px;"><b>Datum &amp; tid:</b> ${plan.date} kl ${plan.time}</p>${plan.extra ? `<p style="color:var(--text-secondary);font-size:0.9rem;margin-bottom:16px;">📍 <b>Extra info / Adress:</b> ${escapeHtml(plan.extra)}</p>` : ''}<div style="margin-top:20px;text-align:right;"><button type="button" onclick="editPlan('${plan.id}')" class="btn-primary">Redigera</button></div>`;
    document.getElementById('plan-modal').classList.remove('hidden');
}

window.editPlan = id => {
    const p = plans.find(x => x.id === id);
    if (!p) return;
    document.getElementById('plan-modal').classList.add('hidden');
    document.getElementById('plan-form-section').classList.remove('hidden');
    document.getElementById('plan-id').value = p.id;
    document.getElementById('plan-date').value = p.date;
    document.getElementById('plan-time').value = p.time;
    document.getElementById('plan-title').value = p.title;
    document.getElementById('plan-extra').value = p.extra || '';
};

async function deletePlan(id) {
    if (!window.db || !window.db.plans) return alert('Databasen är inte redo.');
    window.setGitHubStatus?.('saving');
    try {
        await window.db.plans.delete(id);
        plans = await window.db.plans.toArray();
        sortPlans();
        renderPlans();
        window.finishGitHubSaveStatus?.(450);
        if (typeof window.autoSaveToGitHub === 'function') window.autoSaveToGitHub();
    } catch (err) {
        console.error('Kunde inte radera händelse:', err);
        window.setGitHubStatus?.('ready');
        alert(`Kunde inte radera händelsen: ${err.message || err}`);
    }
}
