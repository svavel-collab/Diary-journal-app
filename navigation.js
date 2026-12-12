'use strict';

let githubStatusTimer = null;

function updateHeaderDate() {
    const el = document.getElementById('header-date');
    if (!el) return;
    const now = new Date();
    el.textContent = now.toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' }).replace('.', '');
}

window.setGitHubStatus = function(state = 'ready') {
    const el = document.getElementById('github-status');
    if (!el) return;

    if (githubStatusTimer) {
        clearTimeout(githubStatusTimer);
        githubStatusTimer = null;
    }

    const now = new Date();
    const datePart = now.toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' }).replace('.', '');
    const timePart = now.toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' });

    if (state === 'saving') {
        el.textContent = '• Sparar till GitHub...';
        el.style.color = '#c084fc';
    } else if (state === 'updated') {
        el.textContent = `• GitHub uppdaterad · ${datePart} ${timePart}`;
        el.style.color = '#34d399';
    } else {
        el.textContent = '• GitHub redo';
        el.style.color = '#34d399';
    }
};

window.finishGitHubSaveStatus = function(delayMs = 450) {
    if (githubStatusTimer) clearTimeout(githubStatusTimer);
    githubStatusTimer = setTimeout(() => {
        window.setGitHubStatus('updated');
    }, delayMs);
};

document.addEventListener('DOMContentLoaded', () => {
    const views = [
        { key: 'journal', btn: document.getElementById('nav-journal'), view: document.getElementById('journal-view'), title: 'Journal', form: document.getElementById('form-section') },
        { key: 'plans', btn: document.getElementById('nav-plans'), view: document.getElementById('plan-view'), title: 'Planering', form: document.getElementById('plan-form-section') },
        { key: 'notes', btn: document.getElementById('nav-notes'), view: document.getElementById('notes-view'), title: 'Notes', form: document.getElementById('notes-form-section') },
        { key: 'sober', btn: document.getElementById('nav-sober'), view: document.getElementById('sober-view'), title: 'Tracker', form: document.getElementById('sober-form-section') }
    ];

    function switchView(activeKey) {
        views.forEach(item => {
            if (item.key === activeKey) {
                item.btn?.classList.add('active');
                item.view?.classList.remove('hidden');
                const titleEl = document.getElementById('view-title');
                if (titleEl) titleEl.innerHTML = `${item.title} <span id="header-date"></span>`;
                updateHeaderDate();
            } else {
                item.btn?.classList.remove('active');
                item.view?.classList.add('hidden');
                item.form?.classList.add('hidden');
            }
        });
    }

    views.forEach(item => {
        if (item.btn) item.btn.onclick = () => switchView(item.key);
    });

    const fab = document.getElementById('global-fab');
    if (fab) {
        fab.onclick = () => {
            const active = views.find(v => v.view && !v.view.classList.contains('hidden'));
            if (!active || !active.form) return;

            if (active.key === 'journal' && typeof resetJournalForm === 'function') resetJournalForm();
            if (active.key === 'plans' && typeof resetPlanForm === 'function') resetPlanForm();
            if (active.key === 'notes' && typeof resetNoteForm === 'function') resetNoteForm();
            if (active.key === 'sober') {
                if (typeof resetSoberForm === 'function') resetSoberForm();
                const now = new Date();
                const pad = n => String(n).padStart(2, '0');
                const localIso = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
                const soberStartInput = document.getElementById('sober-start');
                if (soberStartInput) soberStartInput.value = localIso;
            }

            active.form.classList.toggle('hidden');
        };
    }

    updateHeaderDate();
    window.setGitHubStatus('ready');
});
