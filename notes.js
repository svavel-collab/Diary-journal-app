'use strict';

let notes = [];

document.addEventListener('DOMContentLoaded', async () => {
    try {
        await loadNotesFromDb();
    } catch (e) {
        console.error('Kunde inte ladda anteckningar:', e);
    }
    setupNoteEvents();
});

async function loadNotesFromDb() {
    const c = document.getElementById('notes-container');
    if (!window.db || !window.db.notes) {
        if (c) {
            c.innerHTML = '<p style="text-align:center;color:var(--text-muted);padding:20px;">Databasen är inte redo.</p>';
        }
        return;
    }
    notes = await window.db.notes.toArray();
    sortNotes();
    renderNotes();
}

window.refreshNotes = loadNotesFromDb;

function sortNotes() {
    notes.sort((a, b) => String(b.id).localeCompare(String(a.id)));
}

function setupNoteEvents() {
    const navNotes = document.getElementById('nav-notes');
    if (navNotes) {
        navNotes.addEventListener('click', () => {
            loadNotesFromDb().catch(e => console.error('Kunde inte ladda anteckningar:', e));
        });
    }

    const cancelBtn = document.getElementById('note-cancel-btn');
    if (cancelBtn) {
        cancelBtn.onclick = () => {
            const formSec = document.getElementById('notes-form-section');
            if (formSec) {
                formSec.classList.add('hidden');
                formSec.classList.remove('fullscreen-editor');
            }
            resetNoteForm();
        };
    }

    const form = document.getElementById('notes-form');
    if (form) form.onsubmit = handleSaveNote;
}

async function handleSaveNote(e) {
    e.preventDefault();
    const id = document.getElementById('note-id').value || 'note_' + Date.now();
    const title = document.getElementById('note-title').value.trim();
    const content = document.getElementById('note-content').value.trim();

    if (!title || !content) return alert('Fyll i alla fält.');
    if (!window.db || !window.db.notes) {
        return alert('Kunde inte spara: databasen är inte redo.');
    }

    const now = new Date();
    const date = now.toLocaleDateString('sv-SE');
    const time = now.toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' });

    window.setGitHubStatus?.('saving');
    try {
        await window.db.notes.put({ id, title, content, date, time });
        notes = await window.db.notes.toArray();
        sortNotes();

        const formSec = document.getElementById('notes-form-section');
        if (formSec) {
            formSec.classList.add('hidden');
            formSec.classList.remove('fullscreen-editor');
        }
        resetNoteForm();
        renderNotes();
        window.finishGitHubSaveStatus?.(450);
    } catch (err) {
        console.error('Kunde inte spara anteckning:', err);
        window.setGitHubStatus?.('ready');
        alert(`Kunde inte spara anteckningen: ${err.message || err}`);
    }
}

function resetNoteForm() {
    const form = document.getElementById('notes-form');
    if (form) form.reset();
    const idField = document.getElementById('note-id');
    if (idField) idField.value = '';
}

function renderNotes() {
    const c = document.getElementById('notes-container');
    if (!c) return;
    c.innerHTML = '';
    sortNotes();

    if (!notes.length) {
        c.innerHTML = '<p style="text-align:center;color:var(--text-muted);padding:20px;">Inga anteckningar sparade.</p>';
        return;
    }

    notes.forEach(n => {
        const item = document.createElement('div');
        item.className = 'note-card';

        item.innerHTML = `
            <div class="note-card-content">
                <div class="note-card-title">${escapeHtml(n.title)}</div>
                <div class="note-card-preview">${escapeHtml(n.content)}</div>
            </div>
            <div class="note-card-right">
                <span class="note-time-badge">${n.time || '00:00'}</span>
                <button type="button" class="card-delete-btn" title="Radera" onclick="deleteNoteDirect(event, '${n.id}')">✕</button>
            </div>
        `;
        item.onclick = () => editNote(n.id);
        c.appendChild(item);
    });
}

window.deleteNoteDirect = async function(e, id) {
    e.stopPropagation();
    if (confirm('Radera anteckningen?')) {
        window.setGitHubStatus?.('saving');
        await window.db.notes.delete(id);
        notes = await window.db.notes.toArray();
        sortNotes();
        renderNotes();
        window.finishGitHubSaveStatus?.(450);
    }
};

window.editNote = id => {
    const n = notes.find(x => x.id === id);
    if (!n) return;
    const formSec = document.getElementById('notes-form-section');
    if (formSec) {
        formSec.classList.remove('hidden');
        formSec.classList.add('fullscreen-editor');
    }
    document.getElementById('note-id').value = n.id;
    document.getElementById('note-title').value = n.title;
    document.getElementById('note-content').value = n.content;
};
