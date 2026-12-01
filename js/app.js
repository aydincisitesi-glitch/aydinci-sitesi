window.App = (function () {
  const RES_TOKEN_KEY = 'aydinci_res_token_v1';
  const STAFF_TOKEN_KEY = 'aydinci_staff_token_v1';
  const FONT_KEY = 'aydinci_large_font_v1';
  const NOTIF_SEEN_KEY = 'aydinci_notif_seen_v6';
  const NTFY_ACTIVATED_KEY = 'aydinci_ntfy_activated_v6';
  const DEVICE_ID_KEY = 'aydinci_device_id_v6';
  const PWA_INSTALLED_KEY = 'aydinci_pwa_installed_v6';
  const NTFY_SUBSCRIBED_KEY = 'aydinci_ntfy_sub_v6';
  const SETUP_STEP1_KEY = 'aydinci_setup_s1_v81';
  const SETUP_STEP2_KEY = 'aydinci_setup_s2_v81';

  const state = {
    tab: 'ozet',
    publicData: null,
    residentData: null,
    adminData: null,
    adminSubTab: null,
    activeDonem: '',
    expensePeriodFilter: 'Tümü',
    matrixFilter: 'tumu',
    matrixSearch: '',
    boardFilter: 'tumu',
    lastShareMessage: '',
    calendarMonth: Utils.currentMonthKey(),
    calendarSelectedDate: '',
    calendarViewMode: 'yerel',
    aptViewMode: 'defter',
    aptSearch: '',
    aptMissingPhoneOnly: false,
    usageFilter: 'tumu',
    chargePeriodFilter: 'Tümü',
    waPeriod: '',
    waSelectedApt: 0,
    waSentQueue: {},
    installGuideOs: '',
    iosGuideStep: 1,
    iosGuideTimer: null,
    setupStep: 1,
    ntfyStepsDone: { 1: false, 2: false },
    deferredInstallPrompt: null,
    loading: false
  };

  async function init() {
    // Büyük yazı modu geri yükle
    if (localStorage.getItem(FONT_KEY) === '1') {
      document.documentElement.classList.add('large-font');
    }
    updateFontButtonLabel();

    // Service Worker kaydı
    if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
      navigator.serviceWorker.register('./sw.js').catch(function () {});
    }

    // Android PWA kurulum yakalayıcı + kurulum loglama
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      state.deferredInstallPrompt = e;
      showInstallBanner();
    });
    window.addEventListener('appinstalled', function () {
      localStorage.setItem(PWA_INSTALLED_KEY, '1');
      const el = document.getElementById('android-install-banner');
      if (el) el.classList.add('hidden');
      trackDeviceUsage('install');
    });

    // iOS Safari yönlendirme kartı
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
    if (isIos && !isStandalone && !localStorage.getItem('aydinci_ios_hint_closed')) {
      const el = document.getElementById('ios-install-banner');
      if (el) el.classList.remove('hidden');
    }

    // URL parametrelerinden sihirli link yakala (?t=... sakin, ?st=... yetkili)
    const params = new URLSearchParams(window.location.search);
    const resTokenParam = params.get('t');
    const staffTokenParam = params.get('st');
    const apiParam = params.get('api');
    if (apiParam && apiParam.startsWith('https://script.google.com/')) {
      Api.setApiOverride(apiParam);
      cleanUrl();
    }

    if (resTokenParam) {
      localStorage.setItem(RES_TOKEN_KEY, resTokenParam);
      state.tab = 'dairem';
      cleanUrl();
    } else if (staffTokenParam) {
      localStorage.setItem(STAFF_TOKEN_KEY, staffTokenParam);
      state.tab = 'yonetim';
      cleanUrl();
    }

    // Demo etiketi göster
    if (Api.isDemo()) {
      const badge = document.getElementById('demo-mode-banner');
      if (badge) badge.classList.remove('hidden');
    }

    await loadPublicData('');

    // Kayıtlı oturumları sessizce yükle
    const savedResToken = localStorage.getItem(RES_TOKEN_KEY);
    if (savedResToken) {
      try {
        state.residentData = await Api.call('resident_login', { token: savedResToken });
      } catch (e) {
        localStorage.removeItem(RES_TOKEN_KEY);
      }
    }
    const savedStaffToken = localStorage.getItem(STAFF_TOKEN_KEY);
    if (savedStaffToken) {
      try {
        state.adminData = await Api.call('admin_dashboard', { staff_token: savedStaffToken });
      } catch (e) {
        localStorage.removeItem(STAFF_TOKEN_KEY);
    localStorage.removeItem(NTFY_ACTIVATED_KEY);
    localStorage.removeItem(SETUP_STEP1_KEY);
    localStorage.removeItem(SETUP_STEP2_KEY);
    localStorage.removeItem(PWA_INSTALLED_KEY);
      }
    }

    render();
    checkMandatoryNtfyOnboarding();
    if (!sessionStorage.getItem('aydinci_visit_tracked')) {
      sessionStorage.setItem('aydinci_visit_tracked', '1');
      trackDeviceUsage('visit');
    }
  }

  function cleanUrl() {
    try {
      if (window.history && window.history.replaceState && window.location.protocol !== 'file:') {
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    } catch (e) {}
  }

  function showInstallBanner() {
    const el = document.getElementById('android-install-banner');
    if (el) el.classList.remove('hidden');
  }

  async function triggerAndroidInstall() {
    if (!state.deferredInstallPrompt) {
      openInstallGuideModal('android');
      return;
    }
    state.deferredInstallPrompt.prompt();
    const choice = await state.deferredInstallPrompt.userChoice;
    state.deferredInstallPrompt = null;
    const el = document.getElementById('android-install-banner');
    if (el) el.classList.add('hidden');
    closeInstallGuideModal();
    if (choice && choice.outcome === 'accepted') {
      localStorage.setItem(PWA_INSTALLED_KEY, '1');
      localStorage.setItem(SETUP_STEP1_KEY, '1');
      Utils.toast('Uygulama ana ekranınıza eklendi! 2. adıma geçiliyor...');
      const wiz = document.getElementById('ntfy-onboard-modal');
      if (wiz && wiz.classList.contains('open')) {
        state.setupStep = 2;
        renderSetupGuideBody();
      }
      updateSkippedWarningBar();
      render();
    }
  }

  function dismissIosBanner() {
    localStorage.setItem('aydinci_ios_hint_closed', '1');
    const el = document.getElementById('ios-install-banner');
    if (el) el.classList.add('hidden');
  }

  function updateFontButtonLabel() {
    const btn = document.getElementById('font-toggle-btn');
    if (!btn) return;
    const active = document.documentElement.classList.contains('large-font');
    btn.textContent = active ? 'A− Normal' : 'A+ Büyüt';
  }

  function toggleLargeFont() {
    const active = document.documentElement.classList.toggle('large-font');
    localStorage.setItem(FONT_KEY, active ? '1' : '0');
    updateFontButtonLabel();
    Utils.toast(active ? 'Yazılar büyütüldü.' : 'Normal yazı boyutuna dönüldü.');
  }

  function openHelpModal() {
    const m = document.getElementById('help-guide-modal');
    if (m) m.classList.add('open');
  }

  function closeHelpModal() {
    const m = document.getElementById('help-guide-modal');
    if (m) m.classList.remove('open');
  }

  function setLoading(flag) {
    state.loading = flag;
    const bar = document.getElementById('top-loader');
    if (bar) bar.classList.toggle('active', flag);
  }

  async function loadPublicData(donem, skipCache) {
    if (!skipCache) {
      const cached = Api.getCachedPublic(donem);
      if (cached) {
        state.publicData = cached;
        state.activeDonem = cached.activeDonem;
        if (window.Themes && cached.settings) Themes.apply(cached.settings.tema_kodu, cached.settings.logo_kodu, cached.settings.ozel_logo_url);
        render();
      }
    }
    setLoading(true);
    try {
      const data = await Api.call('public_data', { donem: donem || '' });
      state.publicData = data;
      state.activeDonem = data.activeDonem;
      Api.setCachedPublic(donem, data);
      const titleEl = document.getElementById('header-site-title');
      if (titleEl && data.settings && data.settings.site_adi) {
        titleEl.textContent = data.settings.site_adi;
      }
      if (window.Themes && data.settings) {
        Themes.apply(data.settings.tema_kodu, data.settings.logo_kodu, data.settings.ozel_logo_url);
      }
    } catch (err) {
      Utils.toast(err.message || 'Veriler yüklenemedi.', 'error');
    } finally {
      setLoading(false);
      render();
    }
  }

  function switchTab(tabId) {
    state.tab = tabId;
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function render() {
    // Nav aktif durumu
    document.querySelectorAll('[data-tab]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === state.tab);
    });

    updateNotificationBadge();
    updateSkippedWarningBar();
    const root = document.getElementById('app-root');
    if (!root) return;

    if (!state.publicData) {
      root.innerHTML = '<div class="card text-center" style="padding:40px;"><p class="muted">Veriler yükleniyor...</p></div>';
      return;
    }

    if (state.tab === 'ozet') root.innerHTML = UiPublic.renderOverview(state.publicData);
    else if (state.tab === 'faturalar') root.innerHTML = UiPublic.renderExpenses(state.publicData);
    else if (state.tab === 'odemeler') root.innerHTML = UiPublic.renderPaymentMatrix(state.publicData);
    else if (state.tab === 'pano') root.innerHTML = UiPublic.renderBoard(state.publicData);
    else if (state.tab === 'takvim') root.innerHTML = UiPublic.renderCalendarTab(state.publicData);
    else if (state.tab === 'planlar') root.innerHTML = UiPublic.renderPlansAndPolls(state.publicData);
    else if (state.tab === 'rehber') root.innerHTML = UiPublic.renderDirectory(state.publicData);
    else if (state.tab === 'dairem') root.innerHTML = UiResident.renderResidentView(state.residentData, state.publicData);
    else if (state.tab === 'yonetim') root.innerHTML = UiAdmin.renderAdminDashboard(state.adminData, state.publicData);
  }

  function changePublicPeriod(donem) {
    loadPublicData(donem, true);
  }

  function setExpenseFilter(donem) {
    state.expensePeriodFilter = donem;
    render();
  }

  function setMatrixFilter(f) {
    state.matrixFilter = f;
    render();
  }

  function setMatrixSearch(q) {
    state.matrixSearch = q;
    render();
  }

  function setAdminSubTab(sub) {
    state.adminSubTab = sub;
    render();
  }

  // ---------------- RESIDENT ACTIONS ----------------

  async function handleResidentLogin(e) {
    e.preventDefault();
    const daireNo = document.getElementById('res-daire-no').value;
    const pin = document.getElementById('res-pin').value.trim();
    setLoading(true);
    try {
      const data = await Api.call('resident_login', { daire_no: Number(daireNo), pin: pin });
      state.residentData = data;
      localStorage.setItem(RES_TOKEN_KEY, data.daire.token);
      trackDeviceUsage('login');
      Utils.toast('Daire ' + data.daire.daire_no + ' girişi başarılı.');
      render();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  function logoutResident() {
    localStorage.removeItem(RES_TOKEN_KEY);
    state.residentData = null;
    Utils.toast('Daire oturumu kapatıldı.');
    render();
  }

  async function acceptKvkk() {
    if (!state.residentData) return;
    setLoading(true);
    try {
      await Api.call('resident_kvkk_accept', { token: state.residentData.daire.token });
      state.residentData.daire.kvkk_onayli = true;
      Utils.toast('KVKK Aydınlatma Metni onayınız kaydedildi.');
      render();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleResidentPaymentSubmit(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const file = fd.get('foto');
    setLoading(true);
    try {
      const base64 = (file && file.size > 0) ? await Utils.compressImage(file) : '';
      await Api.call('resident_submit_payment', {
        token: state.residentData.daire.token,
        donem: fd.get('donem'),
        tutar: Number(fd.get('tutar')),
        tur: fd.get('tur'),
        odeme_tarihi: fd.get('odeme_tarihi'),
        aciklama: fd.get('aciklama'),
        foto_base64: base64
      });
      state.residentData = await Api.call('resident_login', { token: state.residentData.daire.token });
      Utils.toast('Ödeme bildiriminiz yönetici onayına iletildi.');
      render();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleResidentComplaintSubmit(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const file = fd.get('foto');
    setLoading(true);
    try {
      const base64 = (file && file.size > 0) ? await Utils.compressImage(file) : '';
      await Api.call('resident_submit_complaint', {
        token: state.residentData.daire.token,
        kategori: fd.get('kategori'),
        baslik: fd.get('baslik'),
        aciklama: fd.get('aciklama'),
        foto_base64: base64
      });
      state.residentData = await Api.call('resident_login', { token: state.residentData.daire.token });
      Utils.toast('Bildiriminiz yönetici ve görevliye iletildi.');
      render();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function votePoll(anketId, secenekIndex) {
    if (!state.residentData) {
      Utils.toast('Oy vermek için önce Benim Dairem sekmesinden giriş yapınız.', 'error');
      return;
    }
    setLoading(true);
    try {
      await Api.call('resident_vote', {
        token: state.residentData.daire.token,
        anket_id: anketId,
        secenek_index: secenekIndex
      });
      state.residentData = await Api.call('resident_login', { token: state.residentData.daire.token });
      Api.clearCache();
      await loadPublicData(state.activeDonem, true);
      Utils.toast('Oyunuz daireniz adına kaydedildi.');
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  // ---------------- STAFF & ADMIN ACTIONS ----------------

  async function handleStaffLogin(e) {
    e.preventDefault();
    const pin = document.getElementById('staff-pin').value.trim();
    setLoading(true);
    try {
      const staff = await Api.call('staff_login', { staff_pin: pin });
      localStorage.setItem(STAFF_TOKEN_KEY, staff.token);
      state.adminData = await Api.call('admin_dashboard', { staff_token: staff.token });
      state.adminSubTab = null;
      Utils.toast('Hoş geldiniz, ' + staff.ad_soyad);
      render();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  function logoutStaff() {
    localStorage.removeItem(STAFF_TOKEN_KEY);
    state.adminData = null;
    state.adminSubTab = null;
    state.lastShareMessage = '';
    state.aptViewMode = 'defter';
    state.aptSearch = '';
    state.aptMissingPhoneOnly = false;
    state.usageFilter = 'tumu';
    Utils.toast('Yetkili oturumu kapatıldı.');
    render();
  }

  async function refreshAdmin() {
    const token = localStorage.getItem(STAFF_TOKEN_KEY);
    if (!token) return;
    setLoading(true);
    try {
      Api.clearCache();
      state.adminData = await Api.call('admin_dashboard', { staff_token: token });
      await loadPublicData(state.activeDonem, true);
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleCreatePeriod(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    setLoading(true);
    try {
      await Api.call('admin_create_period', {
        staff_token: localStorage.getItem(STAFF_TOKEN_KEY),
        donem: fd.get('donem'),
        aidat_tutari: Number(fd.get('aidat_tutari')),
        isinma_tutari: Number(fd.get('isinma_tutari')),
        demirbas_tutari: Number(fd.get('demirbas_tutari')),
        demirbas_aciklama: fd.get('demirbas_aciklama'),
        son_odeme_gunu: fd.get('son_odeme_gunu')
      });
      Utils.toast(fd.get('donem') + ' tahakkuku 51 daireye tanımlandı.');
      await refreshAdmin();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleAdminRecordPayment(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    setLoading(true);
    try {
      let fotoBase64 = '';
      const file = fd.get('foto');
      if (file && file.size > 0) fotoBase64 = await Utils.prepareUploadFile(file);
      await Api.call('admin_record_payment', {
        staff_token: localStorage.getItem(STAFF_TOKEN_KEY),
        daire_no: Number(fd.get('daire_no')),
        donem: fd.get('donem'),
        tutar: Number(fd.get('tutar')),
        tur: fd.get('tur'),
        yontem: fd.get('yontem'),
        odeme_tarihi: fd.get('odeme_tarihi'),
        aciklama: fd.get('aciklama'),
        foto_base64: fotoBase64
      });
      Utils.toast('Ödeme onaylı olarak işlendi.');
      e.target.reset();
      await refreshAdmin();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handlePaymentStatus(id, durum) {
    setLoading(true);
    try {
      await Api.call('admin_update_payment_status', {
        staff_token: localStorage.getItem(STAFF_TOKEN_KEY),
        id: id, durum: durum
      });
      Utils.toast('Ödeme durumu güncellendi.');
      await refreshAdmin();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleAddExpense(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const file = fd.get('foto');
    setLoading(true);
    try {
      const base64 = (file && file.size > 0) ? await Utils.compressImage(file) : '';
      await Api.call('admin_add_expense', {
        staff_token: localStorage.getItem(STAFF_TOKEN_KEY),
        donem: fd.get('donem'),
        tarih: fd.get('tarih'),
        kategori: fd.get('kategori'),
        gider_tipi: fd.get('gider_tipi'),
        tutar: Number(fd.get('tutar')),
        aciklama: fd.get('aciklama'),
        foto_base64: base64
      });
      const sn = (state.publicData && state.publicData.settings && state.publicData.settings.site_adi) || 'Aydıncı Sitesi';
      state.lastShareMessage = '*' + sn + ' — Yeni Bina Faturası*\n' + fd.get('kategori') + ': ' + Utils.formatTL(fd.get('tutar')) + '\nAçıklama: ' + fd.get('aciklama') + '\nFatura belgesini incelemek için: ' + Utils.getBaseUrl();
      Utils.toast('Bina faturası kaydedildi ve bildirim gönderildi.');
      e.target.reset();
      await refreshAdmin();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleDeleteExpense(id) {
    if (!confirm('Bu gider kaydını silmek istediğinize emin misiniz? (İşlem günlüğüne kaydedilecektir.)')) return;
    setLoading(true);
    try {
      await Api.call('admin_delete_expense', { staff_token: localStorage.getItem(STAFF_TOKEN_KEY), id: id });
      Utils.toast('Gider silindi.');
      await refreshAdmin();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleAddBankStatement(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const file = fd.get('foto');
    setLoading(true);
    try {
      const base64 = (file && file.size > 0) ? await Utils.compressImage(file) : '';
      await Api.call('admin_add_bank_statement', {
        staff_token: localStorage.getItem(STAFF_TOKEN_KEY),
        donem: fd.get('donem'),
        banka_bakiyesi: Number(fd.get('banka_bakiyesi')),
        notlar: fd.get('notlar'),
        foto_base64: base64
      });
      Utils.toast('Banka ekstresi yayınlandı.');
      e.target.reset();
      await refreshAdmin();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleSavePlan(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    setLoading(true);
    try {
      await Api.call('admin_save_plan', {
        staff_token: localStorage.getItem(STAFF_TOKEN_KEY),
        baslik: fd.get('baslik'),
        aciklama: fd.get('aciklama'),
        tahmini_maliyet: Number(fd.get('tahmini_maliyet')),
        hedef_tarih: fd.get('hedef_tarih'),
        durum: fd.get('durum'),
        gider_tipi: fd.get('gider_tipi'),
        teklifler: fd.get('teklifler')
      });
      Utils.toast('Planlanan iş eklendi.');
      e.target.reset();
      await refreshAdmin();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleCreatePoll(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const secenekler = String(fd.get('secenekler') || '').split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    setLoading(true);
    try {
      await Api.call('admin_save_poll', {
        staff_token: localStorage.getItem(STAFF_TOKEN_KEY),
        soru: fd.get('soru'),
        secenekler: secenekler,
        son_tarih: fd.get('son_tarih')
      });
      Utils.toast('Anket yayınlandı.');
      e.target.reset();
      await refreshAdmin();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleAddDocument(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const file = fd.get('foto');
    setLoading(true);
    try {
      const base64 = (file && file.size > 0) ? await Utils.compressImage(file) : '';
      await Api.call('admin_add_document', {
        staff_token: localStorage.getItem(STAFF_TOKEN_KEY),
        tarih: fd.get('tarih'),
        kategori: fd.get('kategori'),
        baslik: fd.get('baslik'),
        ozet: fd.get('ozet'),
        foto_base64: base64
      });
      Utils.toast('Belge arşive eklendi.');
      e.target.reset();
      await refreshAdmin();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleUpdateComplaint(e, id) {
    e.preventDefault();
    const fd = new FormData(e.target);
    setLoading(true);
    try {
      await Api.call('admin_update_complaint', {
        staff_token: localStorage.getItem(STAFF_TOKEN_KEY),
        id: id, durum: fd.get('durum'), yanit: fd.get('yanit')
      });
      Utils.toast('Arıza/şikayet güncellendi.');
      await refreshAdmin();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  function openEditApartmentModal(daireNo) {
    const d = (state.adminData.apartments || []).find(function (x) { return Number(x.daire_no) === Number(daireNo); });
    if (!d) return;
    const modal = document.getElementById('edit-apt-modal');
    modal.querySelector('[name="daire_no"]').value = d.daire_no;
    document.getElementById('edit-apt-title').textContent = 'Daire ' + d.daire_no + ' Bilgilerini Düzenle';
    modal.querySelector('[name="sakin_adi"]').value = d.sakin_adi || '';
    modal.querySelector('[name="ev_sahibi_adi"]').value = d.ev_sahibi_adi || '';
    modal.querySelector('[name="telefon"]').value = Utils.formatPhone(d.telefon || '');
    const ot = modal.querySelector('[name="ev_sahibi_tel"]'); if (ot) ot.value = Utils.formatPhone(d.ev_sahibi_tel || '');
    modal.querySelector('[name="onceki_devir_borc"]').value = d.onceki_devir_borc || 0;
    modal.classList.add('open');
  }

  async function handleSaveApartmentEdit(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    setLoading(true);
    try {
      await Api.call('admin_update_apartment', {
        staff_token: localStorage.getItem(STAFF_TOKEN_KEY),
        daire_no: Number(fd.get('daire_no')),
        sakin_adi: fd.get('sakin_adi'),
        ev_sahibi_adi: fd.get('ev_sahibi_adi'),
        telefon: fd.get('telefon'),
        ev_sahibi_tel: fd.get('ev_sahibi_tel') || '',
        onceki_devir_borc: Number(fd.get('onceki_devir_borc') || 0)
      });
      document.getElementById('edit-apt-modal').classList.remove('open');
      Utils.toast('Daire bilgileri güncellendi.');
      await refreshAdmin();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleRegenToken(daireNo) {
    if (!confirm('Daire ' + daireNo + ' için yeni PIN ve QR linki üretilsin mi? Eski link anında iptal olur.')) return;
    setLoading(true);
    try {
      const res = await Api.call('admin_regenerate_token', {
        staff_token: localStorage.getItem(STAFF_TOKEN_KEY), daire_no: daireNo
      });
      Utils.toast('Daire ' + daireNo + ' yeni PIN: ' + res.pin);
      await refreshAdmin();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveSettings(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const settingsObj = {};
    fd.forEach(function (v, k) { settingsObj[k] = v; });
    setLoading(true);
    try {
      await Api.call('owner_save_settings', {
        staff_token: localStorage.getItem(STAFF_TOKEN_KEY),
        settings: settingsObj
      });
      Utils.toast('Bina ve gizlilik ayarları kaydedildi.');
      await refreshAdmin();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleAddStaff(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    setLoading(true);
    try {
      await Api.call('owner_save_staff', {
        staff_token: localStorage.getItem(STAFF_TOKEN_KEY),
        ad_soyad: fd.get('ad_soyad'),
        rol: fd.get('rol'),
        pin: fd.get('pin'),
        bitis_tarihi: fd.get('bitis_tarihi')
      });
      Utils.toast('Yeni yetkili/denetmen eklendi.');
      e.target.reset();
      await refreshAdmin();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleToggleStaff(id, aktif) {
    setLoading(true);
    try {
      await Api.call('owner_toggle_staff', {
        staff_token: localStorage.getItem(STAFF_TOKEN_KEY), id: id, aktif: aktif
      });
      Utils.toast(aktif ? 'Yetki aktifleştirildi.' : 'Yetki pasife alındı.');
      await refreshAdmin();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function exportBackupJson() {
    setLoading(true);
    try {
      const data = await Api.call('admin_export_all', { staff_token: localStorage.getItem(STAFF_TOKEN_KEY) });
      Utils.downloadFile('Aydinci_Sitesi_Yedek_' + Utils.todayStr() + '.json', JSON.stringify(data, null, 2));
      Utils.toast('Tam arşiv yedeği indirildi.');
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  function exportPaymentsCsv() {
    const rows = (state.adminData && state.adminData.payments) || [];
    Utils.downloadFile('Aydinci_Sitesi_Odemeler_' + Utils.todayStr() + '.csv', Utils.toCsv(rows), 'text/csv;charset=utf-8');
  }

  function exportExpensesCsv() {
    const rows = (state.adminData && state.adminData.expenses) || [];
    Utils.downloadFile('Aydinci_Sitesi_Faturalar_' + Utils.todayStr() + '.csv', Utils.toCsv(rows), 'text/csv;charset=utf-8');
  }

  // ---------------- PRINTABLES (A4 PANO & 51 DAIRE QR KART) ----------------

  function printElevatorSummary() {
    const pub = state.publicData;
    if (!pub) return;
    const s = pub.summary;
    const cfg = pub.settings;
    const baseUrl = Utils.getBaseUrl();
    const expRows = (pub.expenses || []).filter(function (g) { return g.donem === pub.activeDonem; }).map(function (g) {
      return '<tr><td>' + Utils.escapeHtml(g.tarih) + '</td><td>' + Utils.escapeHtml(g.kategori) + '</td><td>' + Utils.escapeHtml(g.aciklama) + '</td><td style="text-align:right;font-weight:bold;">' + Utils.formatTL(g.tutar) + '</td></tr>';
    }).join('');

    const html =
      '<div class="print-sheet">' +
      '  <div class="print-head">' +
      '    <div><h1>' + Utils.escapeHtml(cfg.site_adi) + '</h1><p>' + Utils.formatPeriod(pub.activeDonem) + ' Aylık Gelir-Gider ve Şeffaflık Özeti</p></div>' +
      '    <img src="' + Utils.qrImageUrl(baseUrl, 130) + '" alt="QR" style="width:110px;height:110px;">' +
      '  </div>' +
      '  <div class="print-kpis">' +
      '    <div><span>Güncel Kasa</span><strong>' + Utils.formatTL(s.guncel_kasa) + '</strong></div>' +
      '    <div><span>Aylık Gelir</span><strong>' + Utils.formatTL(s.donem_gelir) + '</strong></div>' +
      '    <div><span>Aylık Gider</span><strong>' + Utils.formatTL(s.donem_gider) + '</strong></div>' +
      '    <div><span>Tahsilat Oranı</span><strong>%' + s.tahsilat_orani + ' (' + s.odeyen_daire + '/' + s.toplam_daire + ')</strong></div>' +
      '  </div>' +
      '  <h3>Dönem Bina Faturaları ve Ortak Harcamalar</h3>' +
      '  <table class="print-table"><thead><tr><th>Tarih</th><th>Kategori</th><th>Açıklama</th><th style="text-align:right;">Tutar</th></tr></thead><tbody>' +
      (expRows || '<tr><td colspan="4">Bu dönem gider girilmedi.</td></tr>') +
      '  </tbody></table>' +
      '  <div class="print-footer">' +
      '    <div><strong>Bina Ortak Banka Hesabı:</strong> ' + Utils.escapeHtml(cfg.banka_adi) + ' · ' + Utils.escapeHtml(cfg.hesap_sahibi) + '<br><strong>IBAN:</strong> ' + Utils.escapeHtml(cfg.iban) + '</div>' +
      '    <p style="margin-top:8px;">Tüm orijinal fatura görsellerini, banka ekstresini ve kendi daire durumunuzu görmek için sağ üstteki QR kodu telefonunuzun kamerasıyla okutunuz.</p>' +
      '  </div>' +
      '</div>';

    triggerPrint(html);
  }

  function printAllDoorQrCards() {
    if (!state.adminData || !state.adminData.apartments) return;
    const baseUrl = Utils.getBaseUrl();
    const cards = state.adminData.apartments.filter(function (d) { return !d.muaf; }).map(function (d) {
      const link = baseUrl + '?t=' + encodeURIComponent(d.token || '');
      return (
        '<div class="qr-door-card">' +
        '  <div class="qr-door-info">' +
        '    <div class="qr-site">AYDINCI SİTESİ</div>' +
        '    <div class="qr-daire">DAİRE ' + d.daire_no + '</div>' +
        '    <div class="qr-name">' + Utils.escapeHtml(d.sakin_adi || '') + '</div>' +
        '    <div class="qr-pin">Yedek PIN: <strong>' + Utils.escapeHtml(d.pin) + '</strong></div>' +
        '    <div class="qr-note">Kameranızla okutarak şifresiz kendi hesabınıza girin.</div>' +
        '  </div>' +
        '  <img src="' + Utils.qrImageUrl(link, 120) + '" alt="Daire ' + d.daire_no + ' QR">' +
        '</div>'
      );
    }).join('');
    triggerPrint('<div class="qr-cards-grid">' + cards + '</div>');
  }

  function triggerPrint(innerHtml) {
    const area = document.getElementById('print-area');
    area.innerHTML = innerHtml;
    setTimeout(function () { window.print(); }, 500);
  }


  function setBoardFilter(cat) {
    state.boardFilter = cat;
    render();
  }

  async function handleAddAnnouncement(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    setLoading(true);
    try {
      await Api.call('admin_save_announcement', {
        staff_token: localStorage.getItem(STAFF_TOKEN_KEY),
        kategori: fd.get('kategori'),
        tarih: fd.get('tarih'),
        baslik: fd.get('baslik'),
        ilgili_kisi: fd.get('ilgili_kisi'),
        icerik: fd.get('icerik'),
        sabitli: fd.get('sabitli') === 'on',
        takvime_ekle: fd.get('takvime_ekle') === 'on'
      });
      const sn = (state.publicData && state.publicData.settings && state.publicData.settings.site_adi) || 'Aydıncı Sitesi';
      state.lastShareMessage = UiPublic.formatBoardWhatsApp({ kategori: fd.get('kategori'), baslik: fd.get('baslik'), ilgili_kisi: fd.get('ilgili_kisi'), icerik: fd.get('icerik'), tarih: fd.get('tarih') }, sn) + '\n' + Utils.getBaseUrl();
      Utils.toast('Paylaşım panoda yayınlandı ve bildirim gönderildi.');
      e.target.reset();
      await refreshAdmin();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleTogglePinAnnouncement(id, sabitli) {
    setLoading(true);
    try {
      await Api.call('admin_save_announcement', {
        staff_token: localStorage.getItem(STAFF_TOKEN_KEY),
        id: id, sabitli: Boolean(sabitli)
      });
      Utils.toast(sabitli ? 'Paylaşım üste sabitlendi.' : 'Sabitleme kaldırıldı.');
      await refreshAdmin();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleDeleteAnnouncement(id) {
    if (!confirm('Bu duyuru / teşekkür kaydı silinsin mi?')) return;
    setLoading(true);
    try {
      await Api.call('admin_delete_announcement', {
        staff_token: localStorage.getItem(STAFF_TOKEN_KEY), id: id
      });
      Utils.toast('Pano kaydı silindi.');
      await refreshAdmin();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  function copyBoardWhatsApp(id) {
    const items = (state.adminData && state.adminData.announcements) || [];
    const it = items.find(function (x) { return String(x.id) === String(id); });
    if (!it) return;
    const siteName = (state.adminData.settings && state.adminData.settings.SITE_ADI) || 'Aydıncı Sitesi';
    const msg = UiPublic.formatBoardWhatsApp(it, siteName);
    Utils.copyText(msg, 'WhatsApp pano mesajı');
  }


  function updateNotificationBadge() {
    const badge = document.getElementById('notif-bell-badge');
    if (!badge || !state.publicData) return;
    const seen = localStorage.getItem(NOTIF_SEEN_KEY) || '';
    const items = UiPublic.buildNotificationItems(state.publicData, state.residentData);
    const unread = seen ? items.filter(function (it) { return String(it.date) > seen; }).length : Math.min(items.length, 9);
    if (unread > 0) {
      badge.textContent = unread > 9 ? '9+' : String(unread);
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }
  }

  function openNotificationsModal() {
    if (!state.publicData) return;
    const items = UiPublic.buildNotificationItems(state.publicData, state.residentData);
    const body = document.getElementById('notif-drawer-body');
    if (body) {
      body.innerHTML = items.length ? items.map(function (it) {
        return (
          '<div class="flat-feed-row" onclick="App.closeNotificationsModal();App.switchTab(\'' + it.tab + '\')">' +
          '  <div class="flat-feed-meta"><span class="badge badge-navy">' + Utils.escapeHtml(it.tag) + '</span><span class="muted small-txt" style="margin-left:auto;">' + Utils.escapeHtml(String(it.date).slice(0, 10)) + '</span></div>' +
          '  <div class="flat-feed-title">' + Utils.escapeHtml(it.title) + '</div>' +
          (it.desc ? '<div class="muted small-txt">' + Utils.escapeHtml(it.desc) + '</div>' : '') +
          '</div>'
        );
      }).join('') : '<p class="muted">Yeni bildirim bulunmuyor.</p>';
    }
    localStorage.setItem(NOTIF_SEEN_KEY, Utils.todayStr() + ' 23:59:59');
    updateNotificationBadge();
    const m = document.getElementById('notif-drawer-modal');
    if (m) m.classList.add('open');
  }

  function closeNotificationsModal() {
    const m = document.getElementById('notif-drawer-modal');
    if (m) m.classList.remove('open');
  }

  function openNotifySetupModal() {
    const body = document.getElementById('notify-setup-body');
    if (body && state.publicData) {
      body.innerHTML = UiPublic.renderNotifySetupContent(state.publicData);
    }
    const m = document.getElementById('notify-setup-modal');
    if (m) m.classList.add('open');
  }

  function closeNotifySetupModal() {
    const m = document.getElementById('notify-setup-modal');
    if (m) m.classList.remove('open');
  }

  function downloadPaymentReminderIcs() {
    const cfg = (state.publicData && state.publicData.settings) || {};
    Utils.downloadMonthlyPaymentIcs(cfg.site_adi, cfg.son_odeme_gunu, cfg.iban, cfg.hesap_sahibi, Utils.getBaseUrl());
  }


  async function handleSelectTheme(themeKey) {
    const st = (state.adminData && state.adminData.settings) || {};
    Themes.apply(themeKey, st.LOGO_KODU || 'apartman', st.OZEL_LOGO_URL || '');
    setLoading(true);
    try {
      await Api.call('owner_save_settings', {
        staff_token: localStorage.getItem(STAFF_TOKEN_KEY),
        settings: { TEMA_KODU: themeKey }
      });
      Utils.toast('Renk teması güncellendi.');
      await refreshAdmin();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleSelectLogo(logoKey) {
    const st = (state.adminData && state.adminData.settings) || {};
    if (logoKey === 'ozel' && !st.OZEL_LOGO_URL) {
      Utils.toast('Önce alttan bir özel logo görseli yükleyiniz.', 'error');
      return;
    }
    Themes.apply(st.TEMA_KODU || 'bogaz_lacivert', logoKey, st.OZEL_LOGO_URL || '');
    setLoading(true);
    try {
      await Api.call('owner_save_settings', {
        staff_token: localStorage.getItem(STAFF_TOKEN_KEY),
        settings: { LOGO_KODU: logoKey }
      });
      Utils.toast('Site logosu güncellendi.');
      await refreshAdmin();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleUploadCustomLogo(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const file = fd.get('foto');
    if (!file || !file.size) return;
    setLoading(true);
    try {
      const base64 = await Utils.prepareUploadFile(file, { keepPng: true });
      await Api.call('owner_upload_logo', {
        staff_token: localStorage.getItem(STAFF_TOKEN_KEY),
        foto_base64: base64
      });
      Utils.toast('Özel site logosu yüklendi ve aktifleştirildi.');
      e.target.reset();
      await refreshAdmin();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleTestNtfy(kanal) {
    setLoading(true);
    try {
      const res = await Api.call('admin_test_ntfy', {
        staff_token: localStorage.getItem(STAFF_TOKEN_KEY), kanal: kanal
      });
      if (res && res.demo) {
        Utils.toast('Demo modunda test başarılı! Canlı Apps Script bağlandığında gerçek telefon bildirimi gönderilir.');
      } else {
        Utils.toast('Test bildirimi ntfy kanalına gönderildi!');
      }
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  function handleSaveApiOverride(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const url = String(fd.get('api_url') || '').trim();
    Api.setApiOverride(url);
    Utils.toast(url ? 'Canlı API bağlantısı kaydedildi, sayfa yenileniyor...' : 'Demo moduna dönüldü.');
    setTimeout(function () { window.location.reload(); }, 600);
  }

  function copyLastShareMessage() {
    if (state.lastShareMessage) Utils.copyText(state.lastShareMessage, 'WhatsApp paylaşım mesajı');
  }

  function clearLastShareMessage() {
    state.lastShareMessage = '';
    render();
  }


  function isStandaloneMode() {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  }

  function getSetupProgress() {
    const s1 = isStandaloneMode() || localStorage.getItem(PWA_INSTALLED_KEY) === '1' || localStorage.getItem(SETUP_STEP1_KEY) === '1';
    const s3 = localStorage.getItem(NTFY_ACTIVATED_KEY) === '1';
    const s2 = s3 || localStorage.getItem(SETUP_STEP2_KEY) === '1' || Boolean(state.ntfyStepsDone && state.ntfyStepsDone[2]);
    const doneCount = (s1 ? 1 : 0) + (s2 ? 1 : 0) + (s3 ? 1 : 0);
    const nextStep = !s1 ? 1 : (!s2 ? 2 : 3);
    return { s1: s1, s2: s2, s3: s3, doneCount: doneCount, allDone: doneCount === 3, nextStep: nextStep };
  }

  function updateSkippedWarningBar() {
    const cfg = (state.publicData && state.publicData.settings) || {};
    const pr = getSetupProgress();
    const enforced = Boolean(cfg.ntfy_aktif && cfg.ntfy_zorunlu && cfg.ntfy_sakin_topic);

    const bar = document.getElementById('ntfy-skipped-banner');
    if (bar) {
      bar.classList.toggle('hidden', !(enforced && !pr.allDone));
    }

    const gBtn = document.getElementById('header-guide-btn');
    const gLbl = document.getElementById('header-guide-label');
    if (gBtn && gLbl) {
      if (pr.allDone) {
        gBtn.classList.remove('btn-guide-pending');
        gBtn.classList.add('btn-guide-done');
        gLbl.textContent = 'Kurulum ✓';
      } else {
        gBtn.classList.remove('btn-guide-done');
        gBtn.classList.add('btn-guide-pending');
        gLbl.textContent = 'Kurulum Rehberi (' + pr.doneCount + '/3)';
      }
    }
  }

  function checkMandatoryNtfyOnboarding() {
    updateSkippedWarningBar();
    if (!state.publicData || !state.publicData.settings) return;
    const cfg = state.publicData.settings;
    if (!cfg.ntfy_aktif || !cfg.ntfy_zorunlu || !cfg.ntfy_sakin_topic) return;
    const pr = getSetupProgress();
    if (pr.allDone) return;
    openSetupGuide(pr.nextStep);
  }

  function openSetupGuide(forcedStep) {
    const pr = getSetupProgress();
    state.setupStep = forcedStep ? Number(forcedStep) : (pr.allDone ? 1 : pr.nextStep);
    if (!state.installGuideOs) state.installGuideOs = (Utils.detectOS() === 'android') ? 'android' : 'ios';
    state.iosGuideStep = 1;
    renderSetupGuideBody();
    const m = document.getElementById('ntfy-onboard-modal');
    if (m) m.classList.add('open');
    if (state.setupStep === 1 && state.installGuideOs === 'ios') startIosGuideAutoLoop();
    else stopIosGuideAutoLoop();
  }

  function closeSetupGuide() {
    stopIosGuideAutoLoop();
    const m = document.getElementById('ntfy-onboard-modal');
    if (m) m.classList.remove('open');
  }

  function renderSetupGuideBody() {
    const body = document.getElementById('ntfy-onboard-body');
    if (body && state.publicData) {
      body.innerHTML = UiPublic.renderMandatoryNtfyModal(state.publicData);
    }
  }

  function setSetupStep(stepNum) {
    state.setupStep = Number(stepNum);
    renderSetupGuideBody();
    if (state.setupStep === 1 && (state.installGuideOs || (Utils.detectOS() === 'android' ? 'android' : 'ios')) === 'ios') {
      startIosGuideAutoLoop();
    } else {
      stopIosGuideAutoLoop();
    }
  }

  function markSetupStepDone(stepNum, advance) {
    if (stepNum === 1) localStorage.setItem(SETUP_STEP1_KEY, '1');
    if (stepNum === 2) {
      localStorage.setItem(SETUP_STEP2_KEY, '1');
      state.ntfyStepsDone[2] = true;
    }
    if (advance && stepNum < 3) state.setupStep = stepNum + 1;
    updateSkippedWarningBar();
    renderSetupGuideBody();
    if (state.setupStep !== 1) stopIosGuideAutoLoop();
    render();
  }

  function openMandatoryNtfyModal() {
    openSetupGuide();
  }

  function markNtfyStep(stepNum) {
    markSetupStepDone(stepNum === 1 ? 2 : stepNum, false);
  }

  function finishNtfyAndSubscribe(deepLink) {
    localStorage.setItem(SETUP_STEP2_KEY, '1');
    localStorage.setItem(NTFY_ACTIVATED_KEY, '1');
    localStorage.setItem(NTFY_SUBSCRIBED_KEY, '1');
    // If step 1 wasn't clicked yet, guide back to step 1 or mark complete?
    // If user explicitly completes Step 3 from the final button, close cleanly if s1 is done; otherwise gently prompt step 1.
    const pr = getSetupProgress();
    if (!pr.s1) {
      localStorage.setItem(SETUP_STEP1_KEY, '1');
    }
    closeSetupGuide();
    updateSkippedWarningBar();
    trackDeviceUsage('ntfy');
    render();
    Utils.toast('Kurulum tamamlandı! Bildirim uygulaması açılıyor...');
    if (deepLink) {
      try { window.location.href = deepLink; } catch (e) {}
    }
  }

  function completeNtfyOnboarding() {
    localStorage.setItem(SETUP_STEP1_KEY, '1');
    localStorage.setItem(SETUP_STEP2_KEY, '1');
    localStorage.setItem(NTFY_ACTIVATED_KEY, '1');
    localStorage.setItem(NTFY_SUBSCRIBED_KEY, '1');
    closeSetupGuide();
    updateSkippedWarningBar();
    trackDeviceUsage('ntfy');
    render();
    Utils.toast('3 adımlı kurulum tamamlandı. Hoş geldiniz!');
  }

  function skipNtfyOnboarding() {
    closeSetupGuide();
    updateSkippedWarningBar();
    Utils.toast('Kurulum atlandı. Üstteki kırmızı uyarı bandından veya Kurulum Rehberi düğmesinden dilediğiniz an tamamlayabilirsiniz.');
  }

  function shiftCalendarMonth(delta) {
    const parts = (state.calendarMonth || Utils.currentMonthKey()).split('-');
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1 + delta, 1);
    state.calendarMonth = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    state.calendarSelectedDate = '';
    render();
  }

  function resetCalendarToday() {
    state.calendarMonth = Utils.currentMonthKey();
    state.calendarSelectedDate = Utils.todayStr();
    render();
  }

  function selectCalendarDate(iso) {
    state.calendarSelectedDate = (state.calendarSelectedDate === iso) ? '' : iso;
    render();
  }

  function setCalendarViewMode(mode) {
    state.calendarViewMode = mode;
    render();
  }

  async function handleSendNtfyReminder(mod, daireNo) {
    const confirmMsg = mod === 'genel'
      ? 'Tüm bina sakinlerinin ntfy kanalına genel ödeme günü hatırlatması gönderilsin mi?'
      : (daireNo
          ? ('Daire ' + daireNo + ' kişisel ntfy kanalına eksik tutar ve yasal hatırlatma bildirimi gönderilsin mi?')
          : 'Günü geçen eksik ödemesi bulunan tüm dairelere kendi kişisel ntfy kanallarından hatırlatma gönderilsin mi?');
    if (!confirm(confirmMsg)) return;
    setLoading(true);
    try {
      const res = await Api.call('admin_send_ntfy_reminder', {
        staff_token: localStorage.getItem(STAFF_TOKEN_KEY),
        mod: mod,
        daire_no: daireNo || ''
      });
      const txt = res && res.demo
        ? ('Demo modunda ' + res.sentCount + ' hatırlatma simüle edildi (Canlı sistemde anlık cep bildirimi gider).')
        : (res.sentCount + ' bildirim başarıyla gönderildi.');
      Utils.toast(txt);
      await refreshAdmin();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }


  function setAptViewMode(mode) {
    state.aptViewMode = mode;
    render();
  }

  function setAptSearch(q) {
    state.aptSearch = q;
    render();
  }

  function toggleAptMissingPhone() {
    state.aptMissingPhoneOnly = !state.aptMissingPhoneOnly;
    render();
  }

  async function handleBulkSavePhones(e) {
    e.preventDefault();
    const inputs = e.target.querySelectorAll('input[data-daire]');
    const byDaire = {};
    inputs.forEach(function (inp) {
      const dNo = Number(inp.getAttribute('data-daire'));
      const field = inp.getAttribute('data-field');
      if (!byDaire[dNo]) byDaire[dNo] = { daire_no: dNo };
      byDaire[dNo][field] = inp.value.trim();
    });
    const items = Object.keys(byDaire).map(function (k) { return byDaire[k]; });
    if (!items.length) return;
    setLoading(true);
    try {
      const res = await Api.call('admin_bulk_update_phones', {
        staff_token: localStorage.getItem(STAFF_TOKEN_KEY),
        items: items
      });
      Utils.toast((res.updatedCount || items.length) + ' dairenin telefon bilgileri kaydedildi.');
      await refreshAdmin();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  function exportPhonesCsv() {
    const apts = (state.adminData && state.adminData.apartments) || [];
    const rows = apts.map(function (d) {
      return {
        Daire: d.daire_no,
        Kat: d.kat,
        Sakin: d.sakin_adi || '',
        Sakin_Telefon: Utils.formatPhone(d.telefon || ''),
        Ev_Sahibi: d.ev_sahibi_adi || '',
        Ev_Sahibi_Telefon: Utils.formatPhone(d.ev_sahibi_tel || '')
      };
    });
    Utils.downloadFile('Aydinci_Sitesi_Telefon_Rehberi_' + Utils.todayStr() + '.csv', Utils.toCsv(rows), 'text/csv;charset=utf-8');
  }


  function getOrCreateDeviceId() {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id) {
      id = 'DEV-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2, 8).toUpperCase();
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  }

  function isPwaInstalledNow() {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    if (standalone) localStorage.setItem(PWA_INSTALLED_KEY, '1');
    return standalone || localStorage.getItem(PWA_INSTALLED_KEY) === '1';
  }

  function getPlatformLabel() {
    const os = Utils.detectOS();
    if (os === 'ios') return 'iPhone (iOS)';
    if (os === 'android') return 'Android';
    return 'Masaüstü';
  }

  function trackDeviceUsage(eventType) {
    try {
      const payload = {
        device_id: getOrCreateDeviceId(),
        token: localStorage.getItem(RES_TOKEN_KEY) || '',
        platform: getPlatformLabel(),
        pwa_kurulu: isPwaInstalledNow(),
        ntfy_kurulu: localStorage.getItem(NTFY_SUBSCRIBED_KEY) === '1',
        event_type: eventType || 'visit'
      };
      Api.call('track_device', payload).catch(function () {});
    } catch (e) {}
  }

  function setUsageFilter(f) {
    state.usageFilter = f;
    render();
  }

  function exportUsageLogsCsv() {
    const logs = (state.adminData && state.adminData.usageLogs) || [];
    const rows = logs.map(function (x) {
      return {
        Daire: x.daire_no === '' ? 'Ziyaretçi' : ('Daire ' + x.daire_no),
        Sakin: x.sakin_adi || '-',
        Rol: x.rol_tipi || '',
        Uygulama_Kurulu_PWA: x.pwa_kurulu ? 'Evet' : 'Hayır',
        Cihaz: x.platform || '',
        ntfy_Aktif: x.ntfy_kurulu ? 'Evet' : 'Hayır',
        Kurulum_Tarihi: x.kurulum_tarihi || '',
        Son_Gorulme: x.son_gorulme || '',
        Giris_Sayisi: x.giris_sayisi || 1
      };
    });
    Utils.downloadFile('Aydinci_Sitesi_Kurulum_Logu_' + Utils.todayStr() + '.csv', Utils.toCsv(rows), 'text/csv;charset=utf-8');
  }


  async function handleDeletePayment(id) {
    if (!confirm('Bu ödeme kaydı silinsin mi? (Daire bakiyesi ve kasa otomatik güncellenir, işlem günlüğüne yazılır.)')) return;
    setLoading(true);
    try {
      await Api.call('admin_delete_payment', {
        staff_token: localStorage.getItem(STAFF_TOKEN_KEY), id: id
      });
      Utils.toast('Ödeme kaydı silindi.');
      await refreshAdmin();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleUpdatePlanStatus(id, durum) {
    setLoading(true);
    try {
      await Api.call('admin_save_plan', {
        staff_token: localStorage.getItem(STAFF_TOKEN_KEY), id: id, durum: durum
      });
      Utils.toast('Planlanan iş durumu güncellendi: ' + durum);
      await refreshAdmin();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleTogglePollStatus(id, durum) {
    setLoading(true);
    try {
      await Api.call('admin_save_poll', {
        staff_token: localStorage.getItem(STAFF_TOKEN_KEY), id: id, durum: durum
      });
      Utils.toast(durum === 'kapali' ? 'Anket oylamaya kapatıldı.' : 'Anket yeniden açıldı.');
      await refreshAdmin();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleChangeStaffPin(id, name, rol) {
    const newPin = prompt(name + ' için yeni 4-6 haneli PIN kodunu yazınız:');
    if (!newPin) return;
    const clean = String(newPin).trim();
    if (!/^\d{4,6}$/.test(clean)) {
      Utils.toast('PIN kodu yalnızca 4 ile 6 rakam arasında olmalıdır.', 'error');
      return;
    }
    setLoading(true);
    try {
      await Api.call('owner_save_staff', {
        staff_token: localStorage.getItem(STAFF_TOKEN_KEY), id: id, rol: rol, pin: clean
      });
      Utils.toast(name + ' PIN kodu güncellendi.');
      await refreshAdmin();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }


  function getNonExemptFlatCount() {
    const apts = (state.adminData && state.adminData.apartments) || [];
    const cnt = apts.filter(function (d) { return !d.muaf; }).length;
    return cnt > 0 ? cnt : 51;
  }

  function onChargeTypeChange(sel) {
    const val = sel.value;
    const cfg = Utils.CHARGE_TYPES.find(function (x) { return x.value === val; });
    const gTip = document.getElementById('ci-gider-tipi');
    const ozelWrap = document.getElementById('ci-ozel-tur-wrap');
    const modeInp = document.getElementById('ci-giris-modu');
    const topInp = document.getElementById('ci-toplam');
    const perInp = document.getElementById('ci-daire-basi');
    if (cfg && gTip) gTip.value = cfg.defaultGiderTipi;
    if (ozelWrap) ozelWrap.classList.toggle('hidden', val !== 'Diğer');
    if (cfg && modeInp) modeInp.value = cfg.defaultMode;
    if (topInp && topInp.value) recalcChargeSplit('toplam');
    else if (perInp && perInp.value) recalcChargeSplit('daire_basi');
  }

  function recalcChargeSplit(source) {
    const topInp = document.getElementById('ci-toplam');
    const perInp = document.getElementById('ci-daire-basi');
    const modeInp = document.getElementById('ci-giris-modu');
    const box = document.getElementById('ci-split-preview');
    const flatCount = getNonExemptFlatCount();
    if (!topInp || !perInp || !box) return;

    if (source === 'toplam') {
      const total = Number(topInp.value || 0);
      if (modeInp) modeInp.value = 'toplam';
      if (total > 0) {
        const sp = Utils.splitPerFlatCeil(total, flatCount);
        perInp.value = sp.perFlat;
        const exactStr = sp.exact.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        box.innerHTML = 'Otomatik bölme: <strong>' + Utils.formatTL(total) + ' ÷ ' + flatCount + ' daire = ' + exactStr + ' ₺</strong> → Küsürat yukarı yuvarlandı: <strong style="color:var(--accent);">' + Utils.formatTL(sp.perFlat) + ' / daire</strong>';
      } else {
        perInp.value = '';
        box.innerHTML = 'Toplam tutarı girin; sistem otomatik ' + flatCount + ' daireye bölüp yukarı yuvarlayacaktır.';
      }
    } else {
      const perFlat = Math.ceil(Number(perInp.value || 0));
      if (modeInp) modeInp.value = 'daire_basi';
      if (perFlat > 0) {
        const tot = perFlat * flatCount;
        topInp.value = tot;
        box.innerHTML = 'Sabit daire başı giriş: <strong>' + Utils.formatTL(perFlat) + ' × ' + flatCount + ' daire = ' + Utils.formatTL(tot) + ' toplam</strong>';
      } else {
        topInp.value = '';
        box.innerHTML = 'Daire başı tutarı veya toplam bina tutarını girebilirsiniz.';
      }
    }
  }

  function onExpenseCatChange(sel) {
    const gTip = document.getElementById('exp-gider-tipi');
    if (gTip) gTip.value = String(sel.value).toLowerCase().indexOf('demirba') !== -1 ? 'Demirbaş (Ev Sahibi)' : 'İşletme (Kiracı/Sakin)';
  }

  function updateExpenseSplitPreview(val) {
    const box = document.getElementById('exp-split-preview');
    if (!box) return;
    const total = Number(val || 0);
    if (total <= 0) { box.classList.add('hidden'); return; }
    const flatCount = getNonExemptFlatCount();
    const sp = Utils.splitPerFlatCeil(total, flatCount);
    const exactStr = sp.exact.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    box.classList.remove('hidden');
    box.innerHTML = '51 Daire Payı Hesabı: ' + Utils.formatTL(total) + ' ÷ ' + flatCount + ' = ' + exactStr + ' ₺ → Yukarı yuvarlanmış: <strong>' + Utils.formatTL(sp.perFlat) + ' / daire</strong>';
  }

  function setChargePeriodFilter(donem) {
    state.chargePeriodFilter = donem;
    render();
  }

  async function handleAddChargeItem(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    setLoading(true);
    try {
      let fotoBase64 = '';
      const file = fd.get('foto');
      if (fd.get('gider_olarak_ekle') === 'on' && file && file.size > 0) {
        fotoBase64 = await Utils.compressImage(file);
      }
      const res = await Api.call('admin_add_charge_item', {
        staff_token: localStorage.getItem(STAFF_TOKEN_KEY),
        donem: fd.get('donem'),
        son_odeme_gunu: fd.get('son_odeme_gunu'),
        kalem_turu: fd.get('kalem_turu'),
        ozel_tur: fd.get('ozel_tur') || '',
        gider_tipi: fd.get('gider_tipi'),
        giris_modu: fd.get('giris_modu') || 'toplam',
        toplam_tutar: Number(fd.get('toplam_tutar') || 0),
        daire_basi_tutar: Number(fd.get('daire_basi_tutar') || 0),
        aciklama: fd.get('aciklama') || '',
        gider_olarak_ekle: fd.get('gider_olarak_ekle') === 'on',
        foto_base64: fotoBase64
      });
      Utils.toast('Kalem eklendi! Daire başı: ' + Utils.formatTL(res.daire_basi_tutar) + ' (Dönem toplamı: ' + Utils.formatTL(res.period_total) + ')');
      e.target.reset();
      await refreshAdmin();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleDeleteChargeItem(id) {
    if (!confirm('Bu dönem kalemi silinsin mi? İlgili ayın daire başı tutarı otomatik yeniden hesaplanır.')) return;
    setLoading(true);
    try {
      await Api.call('admin_delete_charge_item', {
        staff_token: localStorage.getItem(STAFF_TOKEN_KEY), id: id
      });
      Utils.toast('Dönem kalemi silindi ve tahakkuk güncellendi.');
      await refreshAdmin();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  function handlePhoneEnterKey(e, inputEl) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const field = inputEl.getAttribute('data-field');
    const form = inputEl.closest('form');
    if (!form) return;
    const colInputs = Array.from(form.querySelectorAll('input[data-field="' + field + '"]'));
    const idx = colInputs.indexOf(inputEl);
    const nextIdx = e.shiftKey ? (idx - 1) : (idx + 1);
    if (nextIdx >= 0 && nextIdx < colInputs.length) {
      colInputs[nextIdx].focus();
      colInputs[nextIdx].select();
    }
  }

  function setWaPeriod(donem) {
    state.waPeriod = donem;
    render();
  }

  function setWaSelectedApt(daireNo) {
    state.waSelectedApt = Number(daireNo);
    render();
  }

  function openPersonalWaForApt(daireNo) {
    state.waSelectedApt = Number(daireNo);
    state.adminSubTab = 'duyuru_cikti';
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openDynamicWhatsApp(phone, textareaId) {
    const el = document.getElementById(textareaId);
    const text = el ? el.value : '';
    const url = Utils.buildWhatsAppUrl(phone || '', text);
    window.open(url, '_blank', 'noopener');
  }

  async function resetWaTemplatesToDefault() {
    if (!confirm('Ortak mesaj, şahsa özel mesaj ve hukuki bilgilendirme notu varsayılan metinlere sıfırlansın mı?')) return;
    setLoading(true);
    try {
      await Api.call('owner_save_settings', {
        staff_token: localStorage.getItem(STAFF_TOKEN_KEY),
        settings: {
          WA_HUKUKI_NOT: Utils.DEFAULT_WA_LEGAL_NOTE,
          WA_ORTAK_SABLON: Utils.DEFAULT_WA_GROUP_TEMPLATE,
          WA_KISISEL_SABLON: Utils.DEFAULT_WA_PERSONAL_TEMPLATE
        }
      });
      Utils.toast('Mesaj şablonları varsayılana sıfırlandı.');
      await refreshAdmin();
    } catch (err) {
      Utils.toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }


  function openInstallGuideModal(forcedOs) {
    if (forcedOs) state.installGuideOs = forcedOs;
    else state.installGuideOs = (Utils.detectOS() === 'android') ? 'android' : 'ios';
    state.iosGuideStep = 1;
    renderInstallGuideBody();
    const m = document.getElementById('install-guide-modal');
    if (m) m.classList.add('open');
    startIosGuideAutoLoop();
  }

  function closeInstallGuideModal() {
    stopIosGuideAutoLoop();
    const m = document.getElementById('install-guide-modal');
    if (m) m.classList.remove('open');
  }

  function renderInstallGuideBody() {
    const body = document.getElementById('install-guide-body');
    if (body && state.publicData) {
      body.innerHTML = UiPublic.renderInstallGuideModal(state.publicData);
    }
    const wiz = document.getElementById('ntfy-onboard-modal');
    if (wiz && wiz.classList.contains('open') && state.setupStep === 1) {
      renderSetupGuideBody();
    }
  }

  function setInstallGuideOs(osKey) {
    state.installGuideOs = osKey;
    state.iosGuideStep = 1;
    renderInstallGuideBody();
    if (osKey === 'ios') startIosGuideAutoLoop();
    else stopIosGuideAutoLoop();
  }

  function setIosGuideStep(stepNum) {
    state.iosGuideStep = Number(stepNum);
    renderInstallGuideBody();
    startIosGuideAutoLoop();
  }

  function startIosGuideAutoLoop() {
    stopIosGuideAutoLoop();
    if (state.installGuideOs !== 'ios') return;
    state.iosGuideTimer = setInterval(function () {
      const m1 = document.getElementById('install-guide-modal');
      const m2 = document.getElementById('ntfy-onboard-modal');
      const m1Open = Boolean(m1 && m1.classList.contains('open'));
      const m2Open = Boolean(m2 && m2.classList.contains('open') && state.setupStep === 1);
      if ((!m1Open && !m2Open) || state.installGuideOs !== 'ios') {
        stopIosGuideAutoLoop();
        return;
      }
      state.iosGuideStep = (state.iosGuideStep % 3) + 1;
      renderInstallGuideBody();
    }, 3400);
  }

  function stopIosGuideAutoLoop() {
    if (state.iosGuideTimer) {
      clearInterval(state.iosGuideTimer);
      state.iosGuideTimer = null;
    }
  }

  function onFileInputPreview(inputEl, previewId) {
    const box = document.getElementById(previewId);
    if (!box) return;
    const file = inputEl && inputEl.files && inputEl.files[0];
    if (!file) {
      box.classList.add('hidden');
      box.innerHTML = '';
      return;
    }
    const isPdf = file.type === 'application/pdf' || String(file.name).toLowerCase().endsWith('.pdf');
    const kb = Math.max(1, Math.round(file.size / 1024));
    const sizeTxt = kb > 1024 ? (kb / 1024).toFixed(1) + ' MB' : kb + ' KB';
    box.classList.remove('hidden');
    box.innerHTML =
      '<span class="badge ' + (isPdf ? 'badge-accent' : 'badge-navy') + '">' + (isPdf ? 'PDF' : 'GÖRSEL') + '</span>' +
      '<span class="small-txt" style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + Utils.escapeHtml(file.name) + ' (' + sizeTxt + ')</span>' +
      '<button type="button" class="btn-text-link small-txt" onclick="document.getElementById(\'' + Utils.escapeJsAttr(inputEl.id) + '\').value=\'\';document.getElementById(\'' + Utils.escapeJsAttr(previewId) + '\').classList.add(\'hidden\');">Kaldır</button>';
  }

  async function handleToggleStaffPerm(staffId, rol, permKey, isEnabled) {
    const list = (state.adminData && state.adminData.staffList) || [];
    const target = list.find(function (u) { return String(u.id) === String(staffId); });
    if (!target) return;
    const updatedPerms = Object.assign({}, target.yetkiler || {});
    updatedPerms[permKey] = Boolean(isEnabled);
    target.yetkiler = updatedPerms;

    setLoading(true);
    try {
      await Api.call('owner_save_staff', {
        staff_token: localStorage.getItem(STAFF_TOKEN_KEY),
        id: staffId,
        rol: rol,
        yetkiler: updatedPerms
      });
      Utils.toast(target.ad_soyad + ' yetkisi ' + (isEnabled ? 'açıldı.' : 'kapatıldı.'));
      await refreshAdmin();
    } catch (err) {
      Utils.toast(err.message, 'error');
      await refreshAdmin();
    } finally {
      setLoading(false);
    }
  }

  function openNextQueuedWhatsApp(daireNo) {
    if (!state.adminData) return;
    const apt = (state.adminData.apartments || []).find(function (d) { return Number(d.daire_no) === Number(daireNo); });
    if (!apt) return;
    const donem = state.waPeriod || (state.publicData && state.publicData.activeDonem) || '';
    const msg = UiAdmin.buildAutoPersonalWaMessage(state.adminData, apt, donem);
    state.waSentQueue[daireNo] = true;
    state.waSelectedApt = Number(daireNo);
    render();
    window.open(Utils.buildWhatsAppUrl(apt.telefon || '', msg), '_blank', 'noopener');
  }

  function resetWaQueue() {
    state.waSentQueue = {};
    render();
    Utils.toast('Hatırlatma kuyruğu sıfırlandı.');
  }

  function resetDemoData() {
    if (!confirm('Demo önizleme verileri sıfırlansın mı?')) return;
    Api.resetDemo();
    localStorage.removeItem(RES_TOKEN_KEY);
    localStorage.removeItem(STAFF_TOKEN_KEY);
    localStorage.removeItem(NTFY_ACTIVATED_KEY);
    localStorage.removeItem(SETUP_STEP1_KEY);
    localStorage.removeItem(SETUP_STEP2_KEY);
    localStorage.removeItem(PWA_INSTALLED_KEY);
    window.location.reload();
  }

  return {
    state, init, switchTab, toggleLargeFont, openHelpModal, closeHelpModal, openNotificationsModal, closeNotificationsModal, openNotifySetupModal, closeNotifySetupModal, downloadPaymentReminderIcs, handleSelectTheme, handleSelectLogo, handleUploadCustomLogo, handleTestNtfy, handleSendNtfyReminder, handleSaveApiOverride, isStandaloneMode, getSetupProgress, openSetupGuide, closeSetupGuide, setSetupStep, markSetupStepDone, openMandatoryNtfyModal, markNtfyStep, finishNtfyAndSubscribe, completeNtfyOnboarding, skipNtfyOnboarding, openInstallGuideModal, closeInstallGuideModal, setInstallGuideOs, setIosGuideStep, onFileInputPreview, handleToggleStaffPerm, openNextQueuedWhatsApp, resetWaQueue, shiftCalendarMonth, resetCalendarToday, selectCalendarDate, setCalendarViewMode, setAptViewMode, setAptSearch, toggleAptMissingPhone, handleBulkSavePhones, exportPhonesCsv, setUsageFilter, exportUsageLogsCsv, copyLastShareMessage, clearLastShareMessage, triggerAndroidInstall, dismissIosBanner,
    changePublicPeriod, setExpenseFilter, setMatrixFilter, setMatrixSearch, setBoardFilter, setAdminSubTab,
    handleResidentLogin, logoutResident, acceptKvkk, handleResidentPaymentSubmit, handleResidentComplaintSubmit, votePoll,
    handleStaffLogin, logoutStaff, refreshAdmin, handleCreatePeriod, handleAdminRecordPayment, handlePaymentStatus, handleDeletePayment, handleUpdatePlanStatus, onChargeTypeChange, recalcChargeSplit, onExpenseCatChange, updateExpenseSplitPreview, setChargePeriodFilter, handleAddChargeItem, handleDeleteChargeItem, handlePhoneEnterKey, setWaPeriod, setWaSelectedApt, openPersonalWaForApt, openDynamicWhatsApp, resetWaTemplatesToDefault, handleTogglePollStatus, handleChangeStaffPin,
    handleAddExpense, handleDeleteExpense, handleAddBankStatement, handleSavePlan, handleCreatePoll, handleAddDocument, handleAddAnnouncement, handleTogglePinAnnouncement, handleDeleteAnnouncement, copyBoardWhatsApp,
    handleUpdateComplaint, openEditApartmentModal, handleSaveApartmentEdit, handleRegenToken,
    handleSaveSettings, handleAddStaff, handleToggleStaff, exportBackupJson, exportPaymentsCsv, exportExpensesCsv,
    printElevatorSummary, printAllDoorQrCards, resetDemoData
  };
})();

document.addEventListener('DOMContentLoaded', function () {
  App.init();
});
