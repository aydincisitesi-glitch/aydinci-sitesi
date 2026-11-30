window.Utils = (function () {
  const MONTHS_TR = [
    'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
    'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'
  ];

  function formatTL(val) {
    const n = Number(val || 0);
    return new Intl.NumberFormat('tr-TR', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2
    }).format(n) + ' ₺';
  }

  function formatPeriod(ym) {
    if (!ym || !/^\d{4}-\d{2}$/.test(String(ym))) return ym || '-';
    const parts = String(ym).split('-');
    const idx = parseInt(parts[1], 10) - 1;
    return (MONTHS_TR[idx] || parts[1]) + ' ' + parts[0];
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escapeJsAttr(str) {
    return String(str == null ? '' : str)
      .replace(/\\/g, '\\\\')
      .replace(/'/g, "\\'")
      .replace(/\r?\n/g, ' ')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function maskName(fullName) {
    const parts = String(fullName || '').trim().split(/\s+/);
    return parts.map(function (w) {
      if (!w) return '';
      if (w.length <= 2) return w[0] + '*';
      return w.slice(0, 2) + '***';
    }).join(' ');
  }

  function currentMonthKey() {
    const d = new Date();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    return d.getFullYear() + '-' + m;
  }

  function todayStr() {
    const d = new Date();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function copyText(text, label) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        toast((label || 'Metin') + ' panoya kopyalandı.');
      }).catch(function () {
        fallbackCopy(text, label);
      });
    } else {
      fallbackCopy(text, label);
    }
  }

  function fallbackCopy(text, label) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      toast((label || 'Metin') + ' panoya kopyalandı.');
    } catch (e) {
      toast('Kopyalama desteklenmiyor; metni elle seçiniz.', 'error');
    }
    document.body.removeChild(ta);
  }

  function toast(message, type) {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      document.body.appendChild(container);
    }
    const el = document.createElement('div');
    el.className = 'toast toast-' + (type || 'success');
    el.textContent = message;
    container.appendChild(el);
    setTimeout(function () {
      el.classList.add('toast-hide');
      setTimeout(function () { el.remove(); }, 300);
    }, 3200);
  }

  function compressImage(file) {
    return new Promise(function (resolve, reject) {
      if (!file) return resolve('');
      const reader = new FileReader();
      reader.onload = function (ev) {
        const img = new Image();
        img.onload = function () {
          const maxW = (window.APP_CONFIG && window.APP_CONFIG.IMAGE_MAX_WIDTH) || 1280;
          const quality = (window.APP_CONFIG && window.APP_CONFIG.IMAGE_QUALITY) || 0.72;
          let w = img.width;
          let h = img.height;
          if (w > maxW) {
            h = Math.round((h * maxW) / w);
            w = maxW;
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.onerror = function () { reject(new Error('Görsel okunamadı.')); };
        img.src = ev.target.result;
      };
      reader.onerror = function () { reject(new Error('Dosya okunamadı.')); };
      reader.readAsDataURL(file);
    });
  }

  function getBaseUrl() {
    if (window.APP_CONFIG && window.APP_CONFIG.PUBLIC_BASE_URL) {
      return window.APP_CONFIG.PUBLIC_BASE_URL.replace(/\/$/, '');
    }
    if (window.location.protocol === 'file:') return window.location.href.split('?')[0];
    return window.location.origin + window.location.pathname;
  }

  function qrImageUrl(data, size) {
    const s = size || 220;
    return 'https://api.qrserver.com/v1/create-qr-code/?size=' + s + 'x' + s + '&margin=8&data=' + encodeURIComponent(data);
  }

  function buildWhatsAppUrl(phone, text) {
    let clean = String(phone || '').replace(/\D/g, '');
    if (clean.startsWith('0')) clean = '9' + clean;
    else if (clean.length === 10) clean = '90' + clean;
    if (clean) {
      return 'https://wa.me/' + clean + '?text=' + encodeURIComponent(text);
    }
    return 'https://wa.me/?text=' + encodeURIComponent(text);
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime || 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function toCsv(rows) {
    if (!rows || !rows.length) return '';
    const keys = Object.keys(rows[0]);
    const lines = [keys.join(';')];
    rows.forEach(function (r) {
      lines.push(keys.map(function (k) {
        const v = String(r[k] == null ? '' : r[k]).replace(/"/g, '""');
        return '"' + v + '"';
      }).join(';'));
    });
    return '\uFEFF' + lines.join('\n');
  }

  function openImageModal(url, title) {
    if (!url) return;
    let modal = document.getElementById('image-preview-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'image-preview-modal';
      modal.className = 'modal-backdrop';
      modal.innerHTML =
        '<div class="modal-card modal-lg">' +
        '  <div class="modal-header"><h3 id="img-modal-title">Belge Görüntüle</h3>' +
        '  <button class="btn-icon" onclick="document.getElementById(\'image-preview-modal\').classList.remove(\'open\')">✕</button></div>' +
        '  <div class="modal-body text-center">' +
        '    <img id="img-modal-src" src="" alt="Belge" style="max-width:100%;max-height:70vh;border-radius:8px;">' +
        '    <div style="margin-top:12px;"><a id="img-modal-link" href="" target="_blank" rel="noopener" class="btn btn-outline btn-sm">Yeni Sekmede Aç</a></div>' +
        '  </div>' +
        '</div>';
      modal.addEventListener('click', function (e) {
        if (e.target === modal) modal.classList.remove('open');
      });
      document.body.appendChild(modal);
    }
    document.getElementById('img-modal-title').textContent = title || 'Belge / Fatura';
    document.getElementById('img-modal-src').src = url;
    document.getElementById('img-modal-link').href = url;
    modal.classList.add('open');
  }


  const ICONS = {
    home:     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1v-9.5z"/></svg>',
    key:      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 11-7.778 7.778 5.5 5.5 0 017.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/></svg>',
    bill:     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>',
    check:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"/></svg>',
    star:     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>',
    plan:     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z"/></svg>',
    phone:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"/></svg>',
    copy:     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>',
    bank:     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18M3 10h18M5 6l7-3 7 3M4 10v11m16-11v11M8 14v3m4-3v3m4-3v3"/></svg>',
    notice:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0"/></svg>',
    pin:      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5M9 10.76a2 2 0 01-1.11 1.79l-1.78.9A2 2 0 005 15.24V16h14v-.76a2 2 0 00-1.11-1.79l-1.78-.9A2 2 0 0115 10.76V7a1 1 0 011-1 2 2 0 000-4H8a2 2 0 000 4 1 1 0 011 1v3.76z"/></svg>',
    shield:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/></svg>',
    help:     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 015.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    back:     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>',
    arrow:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>',
    users:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/></svg>',
    settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z"/></svg>',
    print:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>',
    heart:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/></svg>',
    user:     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
    bell:     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 01-3.46 0"/></svg>',
    calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
    phoneApp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="2" width="14" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>',
    palette:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r=".5"/><circle cx="17.5" cy="10.5" r=".5"/><circle cx="8.5" cy="7.5" r=".5"/><circle cx="6.5" cy="12.5" r=".5"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 011.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>'
  };

  function icon(name, cls) {
    return '<span class="ico ' + (cls || '') + '" aria-hidden="true">' + (ICONS[name] || '') + '</span>';
  }


  function detectOS() {
    const ua = navigator.userAgent || '';
    if (/iphone|ipad|ipod/i.test(ua)) return 'ios';
    if (/android/i.test(ua)) return 'android';
    return 'desktop';
  }

  function downloadMonthlyPaymentIcs(siteName, dueDay, iban, hesapSahibi, appUrl) {
    const d = new Date();
    const day = Math.min(28, Math.max(1, Number(dueDay || 15)));
    let y = d.getFullYear(), m = d.getMonth() + 1;
    if (d.getDate() > day) { m++; if (m > 12) { m = 1; y++; } }
    const dtStart = String(y) + String(m).padStart(2, '0') + String(day).padStart(2, '0');
    const nowStamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const desc = (siteName || 'Aydinci Sitesi') + ' Aidat ve Isinma Son Odeme Gunu.\\nIBAN: ' + (iban || '') + '\\nAlici: ' + (hesapSahibi || '') + (appUrl ? '\\nUygulama: ' + appUrl : '');
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Aydinci Sitesi//Yonetim PWA//TR',
      'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT',
      'UID:aydinci-aidat-' + dtStart + '@aydincisitesi',
      'DTSTAMP:' + nowStamp,
      'DTSTART;VALUE=DATE:' + dtStart,
      'RRULE:FREQ=MONTHLY;BYMONTHDAY=' + day,
      'SUMMARY:' + (siteName || 'Aydinci Sitesi') + ' — Aidat & Isinma Son Odeme Gunu',
      'DESCRIPTION:' + desc,
      'BEGIN:VALARM',
      'TRIGGER:-P2D',
      'ACTION:DISPLAY',
      'DESCRIPTION:Aidat ve isinma son odeme gunune 2 gun kaldi.',
      'END:VALARM',
      'BEGIN:VALARM',
      'TRIGGER:PT9H',
      'ACTION:DISPLAY',
      'DESCRIPTION:Bugun aidat ve isinma son odeme gunu.',
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR'
    ].join('\r\n');
    downloadFile('Aydinci_Sitesi_Aylik_Hatirlatici.ics', ics, 'text/calendar;charset=utf-8');
    toast('Takvim hatırlatıcısı indirildi. Dosyaya dokunarak takviminize ekleyin.');
  }


  function buildDueDate(donem, dueDay) {
    if (!donem || !/^\d{4}-\d{2}$/.test(String(donem))) return '';
    const d = Math.min(28, Math.max(1, Number(dueDay || 15)));
    return String(donem) + '-' + String(d).padStart(2, '0');
  }

  function diffDaysFromToday(isoDateStr) {
    if (!isoDateStr || !/^\d{4}-\d{2}-\d{2}$/.test(String(isoDateStr))) return 0;
    const p = String(isoDateStr).split('-');
    const target = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((target.getTime() - today.getTime()) / 86400000);
  }

  function analyzeResidentLedger(ledger, oncekiDevir, defaultDueDay, icraEsikAy, gecikmeOran) {
    const threshold = Math.max(1, Number(icraEsikAy || 3));
    const rate = Number(gecikmeOran || 5);
    const overdueItems = [];
    const upcomingItems = [];
    const paidItems = [];

    if (Number(oncekiDevir || 0) > 0) {
      overdueItems.push({
        donem: 'Önceki Devir',
        label: 'Sisteme Geçiş Öncesi Devir',
        dueDate: '',
        daysOverdue: 0,
        toplam_borc: Number(oncekiDevir),
        odenen: 0,
        kalan: Number(oncekiDevir),
        isPartial: false
      });
    }

    (ledger || []).forEach(function (l) {
      const dueDate = buildDueDate(l.donem, l.son_odeme_gunu || defaultDueDay);
      const daysDiff = diffDaysFromToday(dueDate); // negative = overdue, >=0 = upcoming/today
      const item = Object.assign({}, l, {
        label: formatPeriod(l.donem),
        dueDate: dueDate,
        daysDiff: daysDiff,
        daysOverdue: daysDiff < 0 ? Math.abs(daysDiff) : 0,
        daysLeft: daysDiff >= 0 ? daysDiff : 0,
        isPartial: Number(l.odenen || 0) > 0 && Number(l.kalan || 0) > 0
      });

      if (Number(l.kalan || 0) <= 0) {
        paidItems.push(item);
      } else if (daysDiff < 0) {
        overdueItems.push(item);
      } else {
        upcomingItems.push(item);
      }
    });

    const overdueTotal = overdueItems.reduce(function (s, x) { return s + Number(x.kalan || 0); }, 0);
    const upcomingTotal = upcomingItems.reduce(function (s, x) { return s + Number(x.kalan || 0); }, 0);
    const overdueCount = overdueItems.length;

    let legalLevel = 'temiz'; // temiz | yaklasan | uyari | icra_esigi
    if (overdueCount >= threshold) legalLevel = 'icra_esigi';
    else if (overdueCount > 0) legalLevel = 'uyari';
    else if (upcomingTotal > 0) legalLevel = 'yaklasan';

    // Estimated informational KMK m.20 delay fee (daily pro-rata of monthly %5)
    const estimatedDelayFee = overdueItems.reduce(function (sum, it) {
      if (it.daysOverdue <= 0) return sum;
      return sum + (Number(it.kalan || 0) * (rate / 100) * (it.daysOverdue / 30));
    }, 0);

    return {
      overdueItems,
      upcomingItems,
      paidItems,
      overdueTotal,
      upcomingTotal,
      overdueCount,
      threshold,
      rate,
      legalLevel,
      estimatedDelayFee: Math.round(estimatedDelayFee * 100) / 100
    };
  }


  function formatPhone(raw) {
    const digits = String(raw || '').replace(/\D/g, '');
    if (!digits) return '';
    let d = digits;
    if (d.length === 12 && d.startsWith('90')) d = '0' + d.slice(2);
    else if (d.length === 10 && d.startsWith('5')) d = '0' + d;
    if (d.length === 11 && d.startsWith('0')) {
      return d.slice(0, 4) + ' ' + d.slice(4, 7) + ' ' + d.slice(7, 9) + ' ' + d.slice(9, 11);
    }
    return String(raw || '').trim();
  }

  function telHref(raw) {
    const digits = String(raw || '').replace(/\D/g, '');
    if (!digits) return '';
    if (digits.length === 10 && digits.startsWith('5')) return 'tel:0' + digits;
    return 'tel:' + digits;
  }

  return {
    icon,
    formatPhone,
    telHref,
    buildDueDate,
    diffDaysFromToday,
    analyzeResidentLedger,
    detectOS,
    downloadMonthlyPaymentIcs,
    formatTL,
    formatPeriod,
    escapeHtml,
    escapeJsAttr,
    maskName,
    currentMonthKey,
    todayStr,
    copyText,
    toast,
    compressImage,
    getBaseUrl,
    qrImageUrl,
    buildWhatsAppUrl,
    downloadFile,
    toCsv,
    openImageModal
  };
})();
