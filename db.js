'use strict';

window.db = new Dexie("DigitalJournalDB");
const db = window.db;

db.version(1).stores({
    posts: 'id, date, title',
    plans: 'id, date, time',
    notes: 'id, date',
    sober: 'id, name, startDate'
});

function escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function updateHeaderDate() {
    const el = document.getElementById('header-date');
    if (el) {
        const d = new Date();
        el.textContent = `${d.getDate()} ${d.toLocaleString('sv-SE', { month: 'short' }).replace('.', '')}`;
    }
}

function compressImage(file) {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = (event) => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                let width = img.width;
                let height = img.height;
                const maxDim = 1080;

                if (width > height && width > maxDim) {
                    height = Math.round((height * maxDim) / width);
                    width = maxDim;
                } else if (height > maxDim) {
                    width = Math.round((width * maxDim) / height);
                    height = maxDim;
                }

                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, width, height);
                const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
                const beforeMb = (file.size / (1024 * 1024)).toFixed(2);
                const base64Len = dataUrl.split(',')[1]?.length || 0;
                const afterBytes = Math.round((base64Len * 3) / 4);
                const afterMb = (afterBytes / (1024 * 1024)).toFixed(2);
                const infoEl = document.getElementById('image-compression-info');
                const msg = `${file.name}: ${beforeMb} MB -> ${afterMb} MB`;
                if (infoEl) infoEl.textContent = msg;
                console.log(msg);
                resolve(dataUrl);
            };
            img.src = event.target.result;
        };
        reader.readAsDataURL(file);
    });
}
