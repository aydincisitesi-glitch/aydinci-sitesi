window.UiAdmin = (function () {

  function computeAdminOverdueSummary(dash) {
    const st = dash.settings || {};
    const defDue = Number(st.SON_ODEME_GUNU || 15);
    const threshold = Math.max(1, Number(st.ICRA_ESIK_AY || 3));
    const todayIso = Utils.todayStr();
    const periods = dash.periods || [];
    const list = [];

    (dash.apartments || []).forEach(function (d) {
      if (d.muaf) return;
      let overdueSum = Number(d.onceki_devir_borc || 0);
      let overdueMonths = overdueSum > 0 ? 1 : 0;
      periods.forEach(function (per) {
        const dueStr = Utils.buildDueDate(per.donem, per.son_odeme_gunu || defDue);
        if (dueStr && dueStr < todayIso) {
          const expected = Number(per.aidat_tutari || 0) + Number(per.isinma_tutari || 0) + Number(per.demirbas_tutari || 0);
          const paid = (d.donem_odemeleri && d.donem_odemeleri[per.donem]) || 0;
          const missing = Math.max(0, expected - paid);
          if (missing > 0) {
            overdueSum += missing;
            overdueMonths++;
          }
        }
      });
      if (overdueSum > 0) {
        list.push({
          daire_no: d.daire_no,
          sakin_adi: d.sakin_adi || 'Boş Daire',
          telefon: d.telefon || '',
          overdueSum: overdueSum,
          overdueMonths: overdueMonths,
          atThreshold: overdueMonths >= threshold
        });
      }
    });

    list.sort(function (a, b) { return b.overdueMonths - a.overdueMonths || b.overdueSum - a.overdueSum; });
    return {
      list: list,
      threshold: threshold,
      totalOverdue: list.reduce(function (s, x) { return s + x.overdueSum; }, 0),
      atThresholdCount: list.filter(function (x) { return x.atThreshold; }).length
    };
  }

  function renderStaffLogin() {
    return (
      UiPublic.renderBackBar('Yönetim, Denetçi & Görevli Girişi', 'Bu bölüm sadece bina yöneticisi, görevli, denetçi ve sistem sahibi içindir. Sakinlerin girmesine gerek yoktur.') +
      '<div class="auth-wrap">' +
      '  <div class="card auth-card">' +
      '    <h2>Yönetim / Denetçi / Görevli Girişi</h2>' +
      '    <p class="muted" style="margin:6px 0 18px;">Yetkili PIN kodunuzu girin veya size verilen kişisel yetkili linki kullanın.</p>' +
      '    <form onsubmit="App.handleStaffLogin(event)">' +
      '      <div class="form-group"><label>Yetkili PIN Kodu</label><input id="staff-pin" type="password" inputmode="numeric" class="input-text" placeholder="4 haneli yetkili PIN" required></div>' +
      '      <button type="submit" class="btn btn-primary btn-block">Yetkili Paneline Gir</button>' +
      '    </form>' +
      (Api.isDemo() ? (
        '<div class="demo-hint"><strong>Demo Yetkili PIN Kodları:</strong><br>' +
        'Sistem Sahibi (Siz): <code>2828</code> · Yönetici: <code>5151</code> · Denetçi: <code>3333</code> · Görevli: <code>0051</code></div>'
      ) : '') +
      '  </div>' +
      '</div>'
    );
  }

  function renderComplaintsManager(complaints) {
    if (!complaints || !complaints.length) return '<div class="card"><p class="muted">Açık veya geçmiş arıza/şikayet bulunmuyor.</p></div>';
    return complaints.map(function (c) {
      const cls = c.durum === 'cozuldu' ? 'badge-success' : c.durum === 'inceleniyor' ? 'badge-warning' : 'badge-danger';
      return (
        '<div class="card">' +
        '  <div class="card-header"><h3>Daire ' + c.daire_no + ' — ' + Utils.escapeHtml(c.baslik) + '</h3><span class="badge ' + cls + '">' + Utils.escapeHtml(c.durum.toUpperCase()) + '</span></div>' +
        '  <p style="margin-bottom:8px;">' + Utils.escapeHtml(c.aciklama) + '</p>' +
        '  <div class="muted small-txt" style="margin-bottom:10px;">' + Utils.escapeHtml(c.kategori) + ' · ' + Utils.escapeHtml(c.olusturma_tarihi) +
        (c.foto_url ? ' · <button class="btn-link" onclick="Utils.openImageModal(\'' + Utils.escapeHtml(c.foto_url) + '\', \'Arıza Fotoğrafı\')">Fotoğrafı Gör</button>' : '') + '</div>' +
        '  <form class="inline-form" onsubmit="App.handleUpdateComplaint(event, \'' + Utils.escapeHtml(c.id) + '\')">' +
        '    <select name="durum" class="input-select" style="max-width:150px;">' +
        '      <option value="acik"' + (c.durum === 'acik' ? ' selected' : '') + '>Açık</option>' +
        '      <option value="inceleniyor"' + (c.durum === 'inceleniyor' ? ' selected' : '') + '>İnceleniyor</option>' +
        '      <option value="cozuldu"' + (c.durum === 'cozuldu' ? ' selected' : '') + '>Çözüldü</option>' +
        '    </select>' +
        '    <input name="yanit" type="text" class="input-text" placeholder="Sakin için yanıt/not..." value="' + Utils.escapeHtml(c.yanit || '') + '">' +
        '    <button type="submit" class="btn btn-primary btn-sm">Kaydet</button>' +
        '  </form>' +
        '</div>'
      );
    }).join('');
  }

  function renderAdminDashboard(dash, pub) {
    if (!dash || !dash.staff) return renderStaffLogin();
    const role = dash.staff.rol;
    const roleLabels = { sahip: 'Sistem Sahibi', yonetici: 'Bina Yöneticisi', denetci: 'Denetçi (Salt Okunur)', gorevli: 'Bina Görevlisi' };

    // Görevli yalnızca arıza/şikayet ekranını görür
    if (role === 'gorevli') {
      const ntfyTop = dash.ntfy_yonetim_topic || '';
      return (
        UiPublic.renderBackBar('Görevli Arıza Takip Paneli', 'Sakinlerin bildirdiği arızaları burada görüp "Çözüldü" olarak işaretleyebilirsiniz.') +
        '<div class="toolbar-row">' +
        '  <div class="muted small-txt">Görevli: <strong>' + Utils.escapeHtml(dash.staff.ad_soyad) + '</strong></div>' +
        '  <button class="btn btn-outline btn-sm" onclick="App.logoutStaff()">Çıkış Yap</button>' +
        '</div>' +
        (ntfyTop ? (
          '<div class="iban-bar-card" style="margin-bottom:16px;">' +
          '  <div><strong>Anlık Arıza Bildirimi (ntfy)</strong><div class="muted small-txt">Sakin arıza bildirdiğinde telefonunuza anında bildirim düşmesi için 1 kez abone olun.</div></div>' +
          '  <a class="btn btn-accent btn-sm" href="ntfy://ntfy.sh/' + Utils.escapeHtml(encodeURIComponent(ntfyTop)) + '">Tek Tıkla Abone Ol</a>' +
          '</div>'
        ) : '') +
        renderComplaintsManager(dash.complaints)
      );
    }

    const subTab = App.state.adminSubTab || (role === 'denetci' ? 'daireler' : 'tahsilat');
    const tabs = [];
    if (role !== 'denetci') tabs.push({ id: 'tahsilat', label: 'Ödeme & Tahakkuk', hint: 'Sakinlerden gelen ödemeleri onaylayın, elden/havale ödeme girin veya yeni ayın aidat/ısınma tutarını belirleyin.' });
    tabs.push({ id: 'daireler', label: '52 Daire, Telefon & Linkler', hint: 'Sakin ve ev sahiplerinin telefon numaralarını tek tek veya toplu kaydedin; borç takibi yapın, tek dokunuşla arayın veya WhatsApp giriş linki gönderin.' });
    if (role !== 'denetci') tabs.push({ id: 'giderler', label: 'Faturalar & Ekstre', hint: 'Bina adına gelen doğalgaz, elektrik, asansör faturalarını ve ay sonu banka ekstresini ekleyin.' });
    if (role !== 'denetci') tabs.push({ id: 'pano_yonet', label: 'Duyuru & Teşekkür', hint: 'Gönüllü teşekkürleri, genel duyurular ile taziye, düğün ve geçmiş olsun ilanlarını yayınlayın, sabitleyin veya WhatsApp\'a kopyalayın.' });
    if (role !== 'denetci') tabs.push({ id: 'planlar', label: 'Plan / Anket / Karar', hint: 'Yapılacak işleri, maliyet tekliflerini, bina anketlerini ve karar defteri belgelerini ekleyin.' });
    tabs.push({ id: 'arizalar', label: 'Arızalar (' + (dash.complaints || []).filter(function (c) { return c.durum !== 'cozuldu'; }).length + ')', hint: 'Sakinlerin gönderdiği arıza ve şikayetleri inceleyip yanıtlayın.' });
    if (role !== 'denetci') tabs.push({ id: 'duyuru_cikti', label: 'WhatsApp & A4 Çıktı', hint: 'Bina WhatsApp grubuna hazır özet mesajı kopyalayın veya asansör panosu / kapı altı QR kartlarını yazdırın.' });
    if (role !== 'denetci') tabs.push({ id: 'gorunum_bildirim', label: 'Tema, Logo & Bildirim', hint: '5 kurumsal renk teması ve 5 bağımsız logo arasında anında geçiş yapın; canlı takvim ve olay bazlı anlık bildirim (ntfy) ayarlarını yönetin.' });
    if (role === 'sahip') tabs.push({ id: 'yetki_ayar', label: 'Denetmen & Gizlilik', hint: 'Denetmen yetkilendirin, ortak ekrandaki ödeme görünümünü (Kapalı / Yıldızlı / Açık) ve bina IBAN bilgilerini düzenleyin.' });
    else if (role === 'yonetici') tabs.push({ id: 'yetki_ayar', label: 'Bina Ayarları', hint: 'Bina IBAN, ortak ekran ödeme görünümü, duyuru ve telefon bilgilerini düzenleyin.' });
    tabs.push({
      id: 'denetim',
      label: role === 'denetci' ? 'Kayıtlar & Yedek' : 'Kurulum Logu, Kayıtlar & Yedek',
      hint: role === 'denetci'
        ? 'Kimin ne zaman hangi kaydı değiştirdiğini görün ve mali arşivi dışa aktarın.'
        : 'Kaç dairenin ve hangi sakinlerin uygulamayı indirdiğini (PWA), ntfy kurduğunu, işlem geçmişini görün ve tam arşivi yedekleyin. (Yalnızca yönetim görür.)'
    });

    const activeTabObj = tabs.find(function (t) { return t.id === subTab; }) || tabs[0];
    const navHtml =
      '<div class="subtab-grid">' + tabs.map(function (t) {
        return '<button class="subtab-btn ' + (subTab === t.id ? 'active' : '') + '" onclick="App.setAdminSubTab(\'' + t.id + '\')">' + t.label + '</button>';
      }).join('') + '</div>' +
      (activeTabObj && activeTabObj.hint ? '<div class="admin-hint-bar"><strong>Bu sekmede ne yapılır?</strong> ' + Utils.escapeHtml(activeTabObj.hint) + '</div>' : '');

    let bodyHtml = '';
    if (subTab === 'tahsilat') bodyHtml = renderPaymentsAndAccrual(dash);
    else if (subTab === 'daireler') bodyHtml = renderApartmentsTab(dash, role);
    else if (subTab === 'giderler') bodyHtml = renderExpensesAdminTab(dash);
    else if (subTab === 'pano_yonet') bodyHtml = renderBoardAdminTab(dash);
    else if (subTab === 'planlar') bodyHtml = renderPlansPollsDocsAdmin(dash);
    else if (subTab === 'arizalar') bodyHtml = renderComplaintsManager(dash.complaints);
    else if (subTab === 'duyuru_cikti') bodyHtml = renderWhatsAppAndPrintTab(dash, pub);
    else if (subTab === 'gorunum_bildirim') bodyHtml = renderThemeAndNotificationsTab(dash);
    else if (subTab === 'yetki_ayar') bodyHtml = renderOwnerSettingsAndStaffTab(dash, role);
    else if (subTab === 'denetim') bodyHtml = renderAuditAndBackupTab(dash, role);

    return (
      UiPublic.renderBackBar((roleLabels[role] || role) + ' Paneli', dash.staff.ad_soyad + (dash.staff.bitis_tarihi ? ' · Yetki Bitiş: ' + dash.staff.bitis_tarihi : '')) +
      '<div class="toolbar-row" style="margin-top:-8px;">' +
      '  <div class="muted small-txt">Aşağıdaki sekmelerden yapmak istediğiniz işlemi seçin:</div>' +

      '  <div class="btn-group">' +
      '    <button class="btn btn-outline btn-sm" onclick="App.refreshAdmin()">Yenile</button>' +
      '    <button class="btn btn-outline btn-sm" onclick="App.logoutStaff()">Çıkış</button>' +
      '  </div>' +
      '</div>' +
      navHtml +
      (App.state.lastShareMessage ? (
        '<div class="iban-bar-card" style="margin-bottom:16px;">' +
        '  <div><strong>Kayıt Tamamlandı — WhatsApp Grubunda Paylaşın</strong><div class="muted small-txt">' + Utils.escapeHtml(App.state.lastShareMessage.slice(0, 120)) + '...</div></div>' +
        '  <div class="btn-group">' +
        '    <button class="btn btn-primary btn-sm" onclick="App.copyLastShareMessage()">Mesajı Kopyala</button>' +
        '    <a class="btn btn-accent btn-sm" target="_blank" rel="noopener" href="' + Utils.escapeHtml(Utils.buildWhatsAppUrl('', App.state.lastShareMessage)) + '">WhatsApp\'ta Aç</a>' +
        '    <button class="btn btn-outline btn-sm" onclick="App.clearLastShareMessage()">Kapat</button>' +
        '  </div>' +
        '</div>'
      ) : '') +
      bodyHtml
    );
  }

  function renderPaymentsAndAccrual(dash) {
    const pending = (dash.payments || []).filter(function (o) { return o.durum === 'onay_bekliyor'; });
    const periodOpts = (dash.periods || []).map(function (p) {
      return '<option value="' + Utils.escapeHtml(p.donem) + '">' + Utils.formatPeriod(p.donem) + '</option>';
    }).join('') || ('<option value="' + Utils.currentMonthKey() + '">' + Utils.formatPeriod(Utils.currentMonthKey()) + '</option>');

    const aptOpts = (dash.apartments || []).filter(function (d) { return !d.muaf; }).map(function (d) {
      return '<option value="' + d.daire_no + '">Daire ' + d.daire_no + ' - ' + Utils.escapeHtml(d.sakin_adi || 'Boş') + (d.kalan_borc > 0 ? ' (Kalan: ' + Utils.formatTL(d.kalan_borc) + ')' : '') + '</option>';
    }).join('');

    const pendingHtml = pending.map(function (o) {
      return (
        '<div class="list-item">' +
        '  <div class="list-item-main">' +
        '    <div class="list-item-title">Daire ' + o.daire_no + ' — ' + Utils.formatTL(o.tutar) + ' <span class="badge badge-warning">Onay Bekliyor</span></div>' +
        '    <div class="list-item-meta">' + Utils.formatPeriod(o.donem) + ' · ' + Utils.escapeHtml(o.tur) + ' · ' + Utils.escapeHtml(o.odeme_tarihi) + (o.aciklama ? ' · ' + Utils.escapeHtml(o.aciklama) : '') + '</div>' +
        '  </div>' +
        '  <div class="btn-group">' +
        (o.dekont_url ? '<button class="btn btn-outline btn-sm" onclick="Utils.openImageModal(\'' + Utils.escapeHtml(o.dekont_url) + '\', \'Daire ' + o.daire_no + ' Dekontu\')">Dekont</button>' : '') +
        '    <button class="btn btn-primary btn-sm" onclick="App.handlePaymentStatus(\'' + Utils.escapeHtml(o.id) + '\', \'onaylandi\')">Onayla</button>' +
        '    <button class="btn btn-danger btn-sm" onclick="App.handlePaymentStatus(\'' + Utils.escapeHtml(o.id) + '\', \'reddedildi\')">Reddet</button>' +
        '  </div>' +
        '</div>'
      );
    }).join('');

    const ov = computeAdminOverdueSummary(dash);
    const overduePanelHtml =
      '<div class="card">' +
      '  <div class="card-header">' +
      '    <div><h3>Günü Geçen & Eksik Ödemeler · ntfy Hatırlatma Merkezi</h3>' +
      '    <p class="muted small-txt">Toplam <strong>' + ov.list.length + ' dairede</strong> günü geçen <strong>' + Utils.formatTL(ov.totalOverdue) + '</strong> eksik ödeme var' +
      (ov.atThresholdCount > 0 ? ' · <strong class="text-danger">' + ov.atThresholdCount + ' daire yasal takip eşiğinde (' + ov.threshold + '+ dönem)</strong>' : '') + '</p></div>' +
      '    <div class="btn-group">' +
      '      <button class="btn btn-outline btn-sm" onclick="App.handleSendNtfyReminder(\'genel\')">Tüm Binaya Hatırlatma (ntfy)</button>' +
      (ov.list.length ? '<button class="btn btn-accent btn-sm" onclick="App.handleSendNtfyReminder(\'gecikenler\')">Geciken ' + ov.list.length + ' Daireye Kişisel Hatırlatma (ntfy)</button>' : '') +
      '    </div>' +
      '  </div>' +
      (ov.list.length ? (
        '  <div class="table-wrap"><table class="data-table"><thead><tr><th>Daire</th><th>Sakin</th><th class="text-center">Geciken Dönem</th><th class="text-right">Eksik Tutar</th><th class="text-right">Hızlı Hatırlatma</th></tr></thead><tbody>' +
        ov.list.slice(0, 12).map(function (x) {
          return (
            '<tr>' +
            '  <td><strong>Daire ' + x.daire_no + '</strong></td>' +
            '  <td>' + Utils.escapeHtml(x.sakin_adi) + '</td>' +
            '  <td class="text-center">' + (x.atThreshold ? '<span class="badge badge-danger">' + x.overdueMonths + ' Dönem · İcra Eşiği</span>' : '<span class="badge badge-warning">' + x.overdueMonths + ' Dönem</span>') + '</td>' +
            '  <td class="text-right"><strong class="text-danger">' + Utils.formatTL(x.overdueSum) + '</strong></td>' +
            '  <td class="text-right"><div class="btn-group-wrap" style="justify-content:flex-end;">' +
            (x.telefon ? '<a class="btn btn-outline btn-xs" href="' + Utils.escapeHtml(Utils.telHref(x.telefon)) + '">Ara</a>' : '') +
            '    <button class="btn btn-outline btn-xs" onclick="App.handleSendNtfyReminder(\'gecikenler\', ' + x.daire_no + ')">ntfy</button>' +
            '  </div></td>' +
            '</tr>'
          );
        }).join('') +
        '  </tbody></table></div>'
      ) : '<p class="muted small-txt">Günü geçmiş eksik ödeme bulunmuyor.</p>') +
      '</div>';

    return (
      overduePanelHtml +
      (pending.length ? '<div class="card list-card"><div class="card-header"><h3>Onay Bekleyen Sakin Ödeme Bildirimleri (' + pending.length + ')</h3></div>' + pendingHtml + '</div>' : '') +
      '<div class="grid-2">' +
      '  <div class="card">' +
      '    <h3>1. Yeni Ödeme İşle (Havale / Elden)</h3>' +
      '    <p class="muted small-txt" style="margin-bottom:12px;">Kısmi ödeme girerseniz kalan tutar otomatik sonraki döneme devreder.</p>' +
      '    <form onsubmit="App.handleAdminRecordPayment(event)">' +
      '      <div class="form-group"><label>Daire</label><select name="daire_no" class="input-select" required>' + aptOpts + '</select></div>' +
      '      <div class="form-row">' +
      '        <div class="form-group"><label>Dönem</label><select name="donem" class="input-select">' + periodOpts + '</select></div>' +
      '        <div class="form-group"><label>Tutar (TL)</label><input name="tutar" type="number" step="0.01" min="1" class="input-text" required></div>' +
      '      </div>' +
      '      <div class="form-row">' +
      '        <div class="form-group"><label>Kalem</label><select name="tur" class="input-select"><option>Aidat + Isınma</option><option>Aidat</option><option>Isınma</option><option>Demirbaş / Ek Gider</option><option>Devreden Borç</option></select></div>' +
      '        <div class="form-group"><label>Yöntem</label><select name="yontem" class="input-select"><option>Havale/EFT</option><option>Elden Makbuz</option></select></div>' +
      '      </div>' +
      '      <div class="form-row">' +
      '        <div class="form-group"><label>Ödeme Tarihi</label><input name="odeme_tarihi" type="date" class="input-text" value="' + Utils.todayStr() + '"></div>' +
      '        <div class="form-group"><label>Açıklama</label><input name="aciklama" type="text" class="input-text" placeholder="Banka ref / not"></div>' +
      '      </div>' +
      '      <button type="submit" class="btn btn-primary btn-block">Ödemeyi Onaylı Kaydet</button>' +
      '    </form>' +
      '  </div>' +

      '  <div class="card">' +
      '    <h3>2. Aylık Eşit Tahakkuk Aç (51 Daire)</h3>' +
      '    <p class="muted small-txt" style="margin-bottom:12px;">Tüm dairelere eşit Aidat, Isınma ve varsa Demirbaş tek tıkla borçlandırılır. Daire 0 (Görevli) otomatik muaf tutulur.</p>' +
      '    <form onsubmit="App.handleCreatePeriod(event)">' +
      '      <div class="form-row">' +
      '        <div class="form-group"><label>Dönem (YYYY-AA)</label><input name="donem" type="month" class="input-text" value="' + Utils.currentMonthKey() + '" required></div>' +
      '        <div class="form-group"><label>Son Ödeme Günü</label><input name="son_odeme_gunu" type="number" min="1" max="31" class="input-text" value="' + Utils.escapeHtml((dash.settings && dash.settings.SON_ODEME_GUNU) || '15') + '"></div>' +
      '      </div>' +
      '      <div class="form-row">' +
      '        <div class="form-group"><label>Eşit Aidat (TL)</label><input name="aidat_tutari" type="number" min="0" step="1" class="input-text" placeholder="Örn: 750" required></div>' +
      '        <div class="form-group"><label>Eşit Isınma Payı (TL)</label><input name="isinma_tutari" type="number" min="0" step="1" class="input-text" placeholder="Örn: 1450" value="0"></div>' +
      '      </div>' +
      '      <div class="form-row">' +
      '        <div class="form-group"><label>Demirbaş / Ek Gider (TL)</label><input name="demirbas_tutari" type="number" min="0" step="1" class="input-text" value="0"></div>' +
      '        <div class="form-group"><label>Ek Gider Açıklaması</label><input name="demirbas_aciklama" type="text" class="input-text" placeholder="Örn: Çatı onarım payı"></div>' +
      '      </div>' +
      '      <button type="submit" class="btn btn-accent btn-block">51 Daireye Tahakkuku Kaydet</button>' +
      '    </form>' +
      '  </div>' +
      '</div>' +

      '<div class="card table-card">' +
      '  <div class="card-header"><div><h3>Son İşlenen Ödemeler (Son 20 Kayıt)</h3><p class="muted small-txt">Hatalı girilen bir ödeme varsa yanındaki Sil tuşuyla kaldırabilirsiniz (işlem günlüğüne kaydedilir).</p></div></div>' +
      '  <div class="table-wrap"><table class="data-table"><thead><tr><th>Tarih</th><th>Daire</th><th>Dönem / Tür</th><th class="text-right">Tutar</th><th>Durum</th><th class="text-right">İşlem</th></tr></thead><tbody>' +
      ((dash.payments || []).slice(0, 20).map(function (o) {
        const bCls = o.durum === 'onaylandi' ? 'badge-success' : (o.durum === 'reddedildi' ? 'badge-danger' : 'badge-warning');
        const bLbl = o.durum === 'onaylandi' ? 'Onaylı' : (o.durum === 'reddedildi' ? 'Reddedildi' : 'Bekliyor');
        return (
          '<tr>' +
          '  <td class="small-txt">' + Utils.escapeHtml(o.odeme_tarihi || '') + '</td>' +
          '  <td><strong>Daire ' + o.daire_no + '</strong></td>' +
          '  <td>' + Utils.escapeHtml(o.donem) + '<div class="muted small-txt">' + Utils.escapeHtml(o.tur || '') + ' · ' + Utils.escapeHtml(o.yontem || '') + '</div></td>' +
          '  <td class="text-right"><strong>' + Utils.formatTL(o.tutar) + '</strong></td>' +
          '  <td><span class="badge ' + bCls + '">' + bLbl + '</span></td>' +
          '  <td class="text-right"><button class="btn btn-danger btn-xs" onclick="App.handleDeletePayment(\'' + Utils.escapeJsAttr(o.id) + '\')">Sil</button></td>' +
          '</tr>'
        );
      }).join('') || '<tr><td colspan="6" class="text-center muted">Henüz ödeme kaydı yok.</td></tr>') +
      '  </tbody></table></div>' +
      '</div>'
    );
  }

  function renderApartmentsTab(dash, role) {
    const baseUrl = Utils.getBaseUrl();
    const isReadOnly = role === 'denetci';
    const periods = (dash.periods || []).slice(0, 4);
    const viewMode = (!isReadOnly && App.state.aptViewMode === 'telefonlar') ? 'telefonlar' : 'defter';
    const searchQ = (App.state.aptSearch || '').toLowerCase().trim();
    const onlyMissingPhone = Boolean(App.state.aptMissingPhoneOnly);

    const allApts = dash.apartments || [];
    const savedPhoneCount = allApts.filter(function (d) { return Boolean(String(d.telefon || '').trim()); }).length;

    const filtered = allApts.filter(function (d) {
      if (onlyMissingPhone && String(d.telefon || '').trim() !== '') return false;
      if (searchQ) {
        const hay = ('daire ' + d.daire_no + ' ' + d.kat + ' ' + (d.sakin_adi || '') + ' ' + (d.ev_sahibi_adi || '') + ' ' + (d.telefon || '') + ' ' + (d.ev_sahibi_tel || '')).toLowerCase();
        if (!hay.includes(searchQ)) return false;
      }
      return true;
    });

    const headerToolbar =
      '<div class="toolbar-strip">' +
      '  <div class="btn-group">' +
      '    <button class="btn ' + (viewMode === 'defter' ? 'btn-primary' : 'btn-outline') + ' btn-sm" onclick="App.setAptViewMode(\'defter\')">Ödeme Defteri & Linkler</button>' +
      (!isReadOnly ? '<button class="btn ' + (viewMode === 'telefonlar' ? 'btn-primary' : 'btn-outline') + ' btn-sm" onclick="App.setAptViewMode(\'telefonlar\')">Telefon Rehberi & Toplu Kayıt (' + savedPhoneCount + '/' + allApts.length + ')</button>' : '') +
      '  </div>' +
      '  <div class="btn-group" style="align-items:center;">' +
      '    <input type="search" class="input-text" style="width:220px;" placeholder="Daire, isim veya telefon ara..." value="' + Utils.escapeHtml(App.state.aptSearch || '') + '" oninput="App.setAptSearch(this.value)">' +
      (!isReadOnly ? '<button class="btn ' + (onlyMissingPhone ? 'btn-accent' : 'btn-outline') + ' btn-sm" onclick="App.toggleAptMissingPhone()">' + (onlyMissingPhone ? 'Tümü' : 'Telefonu Eksikler (' + (allApts.length - savedPhoneCount) + ')') + '</button>' : '') +
      (!isReadOnly ? '<button class="btn btn-outline btn-sm" onclick="App.exportPhonesCsv()">Rehber CSV</button>' : '') +
      '  </div>' +
      '</div>';

    // MODE 2: HIZLI TELEFON REHBERİ (TOPLU KAYIT)
    if (viewMode === 'telefonlar' && !isReadOnly) {
      const phoneRows = filtered.map(function (d) {
        const fmtTel = Utils.formatPhone(d.telefon);
        const fmtOwnerTel = Utils.formatPhone(d.ev_sahibi_tel);
        return (
          '<tr>' +
          '  <td><strong>Daire ' + d.daire_no + '</strong><div class="muted small-txt">' + Utils.escapeHtml(d.kat) + '</div></td>' +
          '  <td><strong>' + Utils.escapeHtml(d.sakin_adi || '(Boş Daire)') + '</strong>' +
          (d.ev_sahibi_adi ? '<div class="muted small-txt">Ev Sahibi: ' + Utils.escapeHtml(d.ev_sahibi_adi) + '</div>' : '') + '</td>' +
          '  <td><input type="tel" class="input-text input-tel-cell" data-daire="' + d.daire_no + '" data-field="telefon" placeholder="05XX XXX XX XX" value="' + Utils.escapeHtml(fmtTel) + '"></td>' +
          '  <td><input type="tel" class="input-text input-tel-cell" data-daire="' + d.daire_no + '" data-field="ev_sahibi_tel" placeholder="Kiracı varsa ev sahibi tel" value="' + Utils.escapeHtml(fmtOwnerTel) + '"></td>' +
          '  <td class="text-right"><div class="btn-group-wrap" style="justify-content:flex-end;">' +
          (fmtTel ? '<a class="btn btn-outline btn-xs" href="' + Utils.escapeHtml(Utils.telHref(d.telefon)) + '">Ara</a>' : '') +
          (fmtTel ? '<a class="btn btn-outline btn-xs" target="_blank" rel="noopener" href="' + Utils.escapeHtml(Utils.buildWhatsAppUrl(d.telefon, 'Merhaba ' + (d.sakin_adi || '') + ', Aydıncı Sitesi yönetimi adına ulaşıyorum.')) + '">WA</a>' : '') +
          '    <button type="button" class="btn btn-outline btn-xs" onclick="App.openEditApartmentModal(' + d.daire_no + ')">Detay</button>' +
          '  </div></td>' +
          '</tr>'
        );
      }).join('');

      return (
        headerToolbar +
        '<form onsubmit="App.handleBulkSavePhones(event)">' +
        '  <div class="card table-card">' +
        '    <div class="card-header">' +
        '      <div><h3>Sakin & Ev Sahibi Telefon Rehberi (Yalnızca Yönetim Görür)</h3><p class="muted small-txt">Numaraları yazıp üst veya alttaki <strong>Tüm Telefonları Kaydet</strong> düğmesine basın. KVKK gereği telefon numaraları sakinlere ve ortak ekrana kesinlikle gösterilmez.</p></div>' +
        '      <button type="submit" class="btn btn-primary btn-sm">Tüm Telefonları Kaydet</button>' +
        '    </div>' +
        '    <div class="table-wrap"><table class="data-table"><thead><tr><th>Daire</th><th>Sakin / Ev Sahibi</th><th>Sakin Telefonu</th><th>Ev Sahibi Telefonu (Opsiyonel)</th><th class="text-right">Hızlı İletişim</th></tr></thead><tbody>' +
        (phoneRows || '<tr><td colspan="5" class="text-center muted">Filtreye uygun daire bulunamadı.</td></tr>') +
        '    </tbody></table></div>' +
        '    <div style="padding:14px 20px;border-top:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">' +
        '      <span class="muted small-txt">Kayıtlı telefon: <strong>' + savedPhoneCount + ' / ' + allApts.length + '</strong> daire</span>' +
        '      <button type="submit" class="btn btn-primary">Tüm Telefonları Kaydet</button>' +
        '    </div>' +
        '  </div>' +
        '</form>'
      );
    }

    // MODE 1: ÖDEME DEFTERİ & LİNKLER (ARTIK TELEFON SÜTUNU İLE)
    const rows = filtered.map(function (d) {
      const magicLink = baseUrl + '?t=' + encodeURIComponent(d.token || '');
      const ownerLink = baseUrl + '?t=' + encodeURIComponent(d.ev_sahibi_token || '');
      const waMsg = 'Merhaba ' + (d.sakin_adi || ('Daire ' + d.daire_no)) + ', Aydıncı Sitesi şeffaf gelir-gider ve aidat takip uygulamanıza aşağıdaki kişisel linkten şifre girmeden tek tıkla giriş yapabilirsiniz:\n' + magicLink + '\n(Yedek PIN kodunuz: ' + d.pin + ')';
      const remindMsg = 'Merhaba, Aydıncı Sitesi Daire ' + d.daire_no + ' güncel bakiyeniz ' + Utils.formatTL(d.kalan_borc) + ' olarak görünmektedir. Bina IBAN ve detaylar için linkiniz:\n' + magicLink;
      const fmtTel = Utils.formatPhone(d.telefon);
      const fmtOwnerTel = Utils.formatPhone(d.ev_sahibi_tel);

      const perCols = periods.map(function (per) {
        if (d.muaf) return '<td class="text-center muted">Muaf</td>';
        const expected = Number(per.aidat_tutari || 0) + Number(per.isinma_tutari || 0) + Number(per.demirbas_tutari || 0);
        const paid = (d.donem_odemeleri && d.donem_odemeleri[per.donem]) || 0;
        const cls = paid >= expected && expected > 0 ? 'text-success' : paid > 0 ? 'text-warning' : 'text-danger';
        return '<td class="text-right ' + cls + '">' + Utils.formatTL(paid) + '</td>';
      }).join('');

      const phoneCell = isReadOnly ? '' : (
        '  <td class="phone-cell">' +
        (fmtTel
          ? '<a class="phone-link" href="' + Utils.escapeHtml(Utils.telHref(d.telefon)) + '">' + Utils.escapeHtml(fmtTel) + '</a>'
          : '<button class="btn-text-link small-txt" onclick="App.openEditApartmentModal(' + d.daire_no + ')">+ Tel Ekle</button>') +
        (fmtOwnerTel ? '<div class="muted small-txt">Malik: <a class="phone-link" href="' + Utils.escapeHtml(Utils.telHref(d.ev_sahibi_tel)) + '">' + Utils.escapeHtml(fmtOwnerTel) + '</a></div>' : '') +
        '  </td>'
      );

      return (
        '<tr>' +
        '  <td><strong>Daire ' + d.daire_no + '</strong><div class="muted small-txt">' + Utils.escapeHtml(d.kat) + '</div></td>' +
        '  <td>' + Utils.escapeHtml(d.sakin_adi || '(Boş)') +
        (d.ev_sahibi_adi ? '<div class="muted small-txt">Malik: ' + Utils.escapeHtml(d.ev_sahibi_adi) + '</div>' : '') +
        (d.kvkk_onay_tarihi ? '<div class="text-success small-txt">KVKK Onaylı</div>' : '') + '</td>' +
        phoneCell +
        perCols +
        '  <td class="text-right">' + (d.kalan_borc > 0 ? '<strong class="text-danger">' + Utils.formatTL(d.kalan_borc) + '</strong>' : '<span class="badge badge-success">Borç Yok</span>') + '</td>' +
        (!isReadOnly ? (
          '  <td><div class="btn-group-wrap">' +
          '    <button class="btn btn-outline btn-xs" onclick="Utils.copyText(\'' + Utils.escapeHtml(magicLink) + '\', \'Daire ' + d.daire_no + ' Giriş Linki\')">Link</button>' +
          '    <a class="btn btn-outline btn-xs" target="_blank" rel="noopener" href="' + Utils.escapeHtml(Utils.buildWhatsAppUrl(d.telefon, waMsg)) + '">WA Giriş</a>' +
          (d.kalan_borc > 0 ? '<a class="btn btn-warning btn-xs" target="_blank" rel="noopener" href="' + Utils.escapeHtml(Utils.buildWhatsAppUrl(d.telefon, remindMsg)) + '">Hatırlat</a>' : '') +
          '    <button class="btn btn-outline btn-xs" onclick="App.openEditApartmentModal(' + d.daire_no + ')">Düzenle</button>' +
          '    <button class="btn btn-outline btn-xs" title="Taşınmada eski QR/Linki iptal eder" onclick="App.handleRegenToken(' + d.daire_no + ')">Kod Yenile</button>' +
          '    <button class="btn btn-outline btn-xs" title="Ev sahibine ayrı erişim linki" onclick="Utils.copyText(\'' + Utils.escapeHtml(ownerLink) + '\', \'Ev Sahibi Linki\')">Malik Linki</button>' +
          '  </div></td>'
        ) : '') +
        '</tr>'
      );
    }).join('');

    return (
      headerToolbar +
      '<div class="card table-card">' +
      '  <div class="card-header"><h3>51+1 Daire Ödeme Defteri, Telefonlar & Giriş Linkleri</h3>' +
      (!isReadOnly ? '<span class="muted small-txt">Kayıtlı telefon: <strong>' + savedPhoneCount + '/' + allApts.length + '</strong> · Numaraları hızlı girmek için üstten <strong>Telefon Rehberi</strong>ne geçin.</span>' : '<span class="badge badge-neutral">Denetçi Salt Okunur</span>') +
      '  </div>' +
      '  <div class="table-wrap"><table class="data-table"><thead><tr><th>Daire</th><th>Sakin / Malik</th>' + (!isReadOnly ? '<th>Telefon</th>' : '') +
      periods.map(function (per) { return '<th class="text-right">' + Utils.escapeHtml(per.donem) + '</th>'; }).join('') +
      '<th class="text-right">Toplam Kalan</th>' + (!isReadOnly ? '<th>İşlemler</th>' : '') +
      '</tr></thead><tbody>' + (rows || '<tr><td colspan="9" class="text-center muted">Aramanıza uygun daire bulunamadı.</td></tr>') + '</tbody></table></div>' +
      '</div>'
    );
  }

  function renderExpensesAdminTab(dash) {
    const expRows = (dash.expenses || []).map(function (g) {
      return (
        '<tr>' +
        '  <td>' + Utils.escapeHtml(g.tarih) + '<div class="muted small-txt">' + Utils.escapeHtml(g.donem) + '</div></td>' +
        '  <td><strong>' + Utils.escapeHtml(g.kategori) + '</strong><div class="muted small-txt">' + Utils.escapeHtml(g.gider_tipi) + '</div></td>' +
        '  <td>' + Utils.escapeHtml(g.aciklama) + '</td>' +
        '  <td class="text-right"><strong>' + Utils.formatTL(g.tutar) + '</strong></td>' +
        '  <td class="text-right">' +
        (g.fatura_url ? '<button class="btn btn-outline btn-xs" onclick="Utils.openImageModal(\'' + Utils.escapeHtml(g.fatura_url) + '\', \'Fatura\')">Gör</button> ' : '') +
        '    <button class="btn btn-danger btn-xs" onclick="App.handleDeleteExpense(\'' + Utils.escapeHtml(g.id) + '\')">Sil</button>' +
        '  </td>' +
        '</tr>'
      );
    }).join('');

    return (
      '<div class="grid-2">' +
      '  <div class="card">' +
      '    <h3>Bina Faturası / Ortak Gider Ekle</h3>' +
      '    <p class="muted small-txt" style="margin-bottom:10px;">Fotoğraflar telefonda otomatik ~120 KB\'a sıkıştırılıp Google Drive\'a yüklenir.</p>' +
      '    <form onsubmit="App.handleAddExpense(event)">' +
      '      <div class="form-row">' +
      '        <div class="form-group"><label>Dönem</label><input name="donem" type="month" class="input-text" value="' + Utils.currentMonthKey() + '" required></div>' +
      '        <div class="form-group"><label>Fatura Tarihi</label><input name="tarih" type="date" class="input-text" value="' + Utils.todayStr() + '" required></div>' +
      '      </div>' +
      '      <div class="form-row">' +
      '        <div class="form-group"><label>Kategori</label><select name="kategori" class="input-select"><option>Merkezi Doğalgaz</option><option>Ortak Elektrik</option><option>Ortak Su</option><option>Görevli Maaş & SGK</option><option>Asansör Bakım</option><option>Temizlik & Sarf</option><option>Demirbaş / Onarım</option><option>Bina Sigortası</option><option>Diğer</option></select></div>' +
      '        <div class="form-group"><label>Gider Tipi</label><select name="gider_tipi" class="input-select"><option>İşletme (Kiracı/Sakin)</option><option>Demirbaş (Ev Sahibi)</option></select></div>' +
      '      </div>' +
      '      <div class="form-row">' +
      '        <div class="form-group"><label>Tutar (TL)</label><input name="tutar" type="number" step="0.01" min="1" class="input-text" required></div>' +
      '        <div class="form-group"><label>Fatura / Makbuz Fotoğrafı</label><input name="foto" type="file" accept="image/*" class="input-file"></div>' +
      '      </div>' +
      '      <div class="form-group"><label>Açıklama</label><input name="aciklama" type="text" class="input-text" placeholder="Örn: Kasım 2026 ortak elektrik faturası" required></div>' +
      '      <button type="submit" class="btn btn-primary btn-block">Faturayı Kaydet</button>' +
      '    </form>' +
      '  </div>' +

      '  <div class="card">' +
      '    <h3>Aylık Banka Ekstresi Doğrulaması Ekle</h3>' +
      '    <p class="muted small-txt" style="margin-bottom:10px;">Ay sonunda bina banka hesabının gerçek bakiyesini ve ekran görüntüsünü paylaşarak tam güven sağlayın.</p>' +
      '    <form onsubmit="App.handleAddBankStatement(event)">' +
      '      <div class="form-row">' +
      '        <div class="form-group"><label>Dönem</label><input name="donem" type="month" class="input-text" value="' + Utils.currentMonthKey() + '" required></div>' +
      '        <div class="form-group"><label>Bankadaki Gerçek Bakiye (TL)</label><input name="banka_bakiyesi" type="number" step="0.01" class="input-text" required></div>' +
      '      </div>' +
      '      <div class="form-group"><label>Açıklama / Not</label><input name="notlar" type="text" class="input-text" placeholder="Örn: Ziraat Bankası ay sonu kapanış ekstresi"></div>' +
      '      <div class="form-group"><label>Banka Ekstresi Görseli</label><input name="foto" type="file" accept="image/*" class="input-file"></div>' +
      '      <button type="submit" class="btn btn-accent btn-block">Ekstreyi Yayınla</button>' +
      '    </form>' +
      '  </div>' +
      '</div>' +

      '<div class="card table-card"><div class="card-header"><h3>Kayıtlı Bina Faturaları</h3></div>' +
      '<div class="table-wrap"><table class="data-table"><thead><tr><th>Tarih</th><th>Kategori</th><th>Açıklama</th><th class="text-right">Tutar</th><th class="text-right">İşlem</th></tr></thead><tbody>' +
      (expRows || '<tr><td colspan="5" class="text-center muted">Kayıt yok.</td></tr>') +
      '</tbody></table></div></div>'
    );
  }

  function renderPlansPollsDocsAdmin(dash) {
    return (
      '<div class="grid-2">' +
      '  <div class="card">' +
      '    <h3>Planlanan İş & Tahmini Maliyet Ekle</h3>' +
      '    <form onsubmit="App.handleSavePlan(event)">' +
      '      <div class="form-group"><label>İşin Başlığı</label><input name="baslik" type="text" class="input-text" required></div>' +
      '      <div class="form-group"><label>Açıklama</label><textarea name="aciklama" rows="2" class="input-text"></textarea></div>' +
      '      <div class="form-row">' +
      '        <div class="form-group"><label>Tahmini Maliyet (TL)</label><input name="tahmini_maliyet" type="number" class="input-text" required></div>' +
      '        <div class="form-group"><label>Hedef Tarih</label><input name="hedef_tarih" type="date" class="input-text"></div>' +
      '      </div>' +
      '      <div class="form-row">' +
      '        <div class="form-group"><label>Durum</label><select name="durum" class="input-select"><option>Planlandı</option><option>Teklif Alınıyor</option><option>Devam Ediyor</option><option>Tamamlandı</option></select></div>' +
      '        <div class="form-group"><label>Gider Türü</label><select name="gider_tipi" class="input-select"><option>Demirbaş (Ev Sahibi)</option><option>İşletme (Kiracı/Sakin)</option></select></div>' +
      '      </div>' +
      '      <div class="form-group"><label>Alınan Teklifler (Karşılaştırma)</label><input name="teklifler" type="text" class="input-text" placeholder="Firma A: 12.000 TL | Firma B: 15.000 TL"></div>' +
      '      <button type="submit" class="btn btn-primary btn-block">Planlanan İşi Kaydet</button>' +
      '    </form>' +
      '  </div>' +

      '  <div class="card">' +
      '    <h3>Mini Anket / Oylama Başlat</h3>' +
      '    <form onsubmit="App.handleCreatePoll(event)">' +
      '      <div class="form-group"><label>Anket Sorusu</label><input name="soru" type="text" class="input-text" placeholder="Örn: Dış cephe rengi hangisi olsun?" required></div>' +
      '      <div class="form-group"><label>Seçenekler (Her satıra 1 seçenek)</label><textarea name="secenekler" rows="4" class="input-text" placeholder="Seçenek 1&#10;Seçenek 2&#10;Seçenek 3" required></textarea></div>' +
      '      <div class="form-group"><label>Son Oylama Tarihi</label><input name="son_tarih" type="date" class="input-text"></div>' +
      '      <button type="submit" class="btn btn-accent btn-block">Anketi Yayınla</button>' +
      '    </form>' +
      '  </div>' +
      '</div>' +

      '<div class="card">' +
      '  <h3>Karar Defteri / Resmi Belge Ekle (Asansör Raporu, Sigorta, Kurul Kararı)</h3>' +
      '  <form onsubmit="App.handleAddDocument(event)">' +
      '    <div class="form-row">' +
      '      <div class="form-group"><label>Tarih</label><input name="tarih" type="date" class="input-text" value="' + Utils.todayStr() + '"></div>' +
      '      <div class="form-group"><label>Kategori</label><select name="kategori" class="input-select"><option>Karar Defteri</option><option>Asansör Muayene</option><option>Bina Sigortası</option><option>Duyuru / Tutanak</option></select></div>' +
      '      <div class="form-group"><label>Belge Görseli</label><input name="foto" type="file" accept="image/*" class="input-file"></div>' +
      '    </div>' +
      '    <div class="form-group"><label>Belge Başlığı</label><input name="baslik" type="text" class="input-text" required></div>' +
      '    <div class="form-group"><label>Kısa Özet</label><input name="ozet" type="text" class="input-text"></div>' +
      '    <button type="submit" class="btn btn-primary">Belgeyi Arşive Ekle</button>' +
      '  </form>' +
      '</div>' +

      '<div class="grid-2">' +
      '  <div class="card list-card">' +
      '    <div class="card-header"><h3>Mevcut Planlanan İşler (' + (dash.plannedWorks || []).length + ')</h3></div>' +
      ((dash.plannedWorks || []).map(function (pl) {
        return (
          '<div class="list-item">' +
          '  <div class="list-item-main">' +
          '    <div class="list-item-title">' + Utils.escapeHtml(pl.baslik) + '</div>' +
          '    <div class="list-item-meta">' + Utils.formatTL(pl.tahmini_maliyet) + (pl.hedef_tarih ? ' · Hedef: ' + Utils.escapeHtml(pl.hedef_tarih) : '') + '</div>' +
          '  </div>' +
          '  <select class="input-select" style="width:145px;padding:6px 8px;font-size:0.82rem;" onchange="App.handleUpdatePlanStatus(\'' + Utils.escapeJsAttr(pl.id) + '\', this.value)">' +
          '    <option value="Planlandı"' + (pl.durum === 'Planlandı' ? ' selected' : '') + '>Planlandı</option>' +
          '    <option value="Teklif Alınıyor"' + (pl.durum === 'Teklif Alınıyor' ? ' selected' : '') + '>Teklif Alınıyor</option>' +
          '    <option value="Devam Ediyor"' + (pl.durum === 'Devam Ediyor' ? ' selected' : '') + '>Devam Ediyor</option>' +
          '    <option value="Tamamlandı"' + (pl.durum === 'Tamamlandı' ? ' selected' : '') + '>Tamamlandı</option>' +
          '  </select>' +
          '</div>'
        );
      }).join('') || '<p class="muted pad">Kayıtlı planlanan iş yok.</p>') +
      '  </div>' +

      '  <div class="card list-card">' +
      '    <div class="card-header"><h3>Mevcut Bina Anketleri (' + (dash.polls || []).length + ')</h3></div>' +
      ((dash.polls || []).map(function (an) {
        const isOpen = an.durum === 'aktif';
        return (
          '<div class="list-item">' +
          '  <div class="list-item-main">' +
          '    <div class="list-item-title">' + Utils.escapeHtml(an.soru) + '</div>' +
          '    <div class="list-item-meta">' + (isOpen ? '<span class="badge badge-success">Açık</span>' : '<span class="badge badge-neutral">Kapalı</span>') + (an.son_tarih ? ' · Son: ' + Utils.escapeHtml(an.son_tarih) : '') + '</div>' +
          '  </div>' +
          '  <button class="btn ' + (isOpen ? 'btn-outline' : 'btn-primary') + ' btn-xs" onclick="App.handleTogglePollStatus(\'' + Utils.escapeJsAttr(an.id) + '\', \'' + (isOpen ? 'kapali' : 'aktif') + '\')">' + (isOpen ? 'Oylamayı Kapat' : 'Yeniden Aç') + '</button>' +
          '</div>'
        );
      }).join('') || '<p class="muted pad">Henüz anket yok.</p>') +
      '  </div>' +
      '</div>'
    );
  }

  function renderWhatsAppAndPrintTab(dash, pub) {
    const s = (pub && pub.summary) || {};
    const cfg = (pub && pub.settings) || {};
    const activeDonem = (pub && pub.activeDonem) || Utils.currentMonthKey();
    const baseUrl = Utils.getBaseUrl();

    const waGroupText =
      '🏢 *' + (cfg.site_adi || 'Aydıncı Sitesi') + ' — ' + Utils.formatPeriod(activeDonem) + ' Bilgilendirmesi*\n\n' +
      '📊 Güncel Bina Kasası: ' + Utils.formatTL(s.guncel_kasa) + '\n' +
      '✅ Tahsilat Durumu: ' + (s.odeyen_daire || 0) + '/' + (s.toplam_daire || 51) + ' daire (%' + (s.tahsilat_orani || 0) + ')\n' +
      '🧾 Aylık Toplam Gider: ' + Utils.formatTL(s.donem_gider) + '\n' +
      '📅 Son Ödeme Günü: Ayın ' + (cfg.son_odeme_gunu || 15) + '\'i\n\n' +
      'Tüm bina faturaları, banka ekstresi ve kendi daire bakiyeniz için:\n' + baseUrl + '\n\n' +
      '🏦 IBAN: ' + (cfg.iban || '') + '\nAlıcı: ' + (cfg.hesap_sahibi || '');

    return (
      '<div class="grid-2">' +
      '  <div class="card">' +
      '    <h3>KVKK Uyumlu Bina WhatsApp Grubu Mesajı</h3>' +
      '    <p class="muted small-txt" style="margin-bottom:10px;">Borçlu isimleri ifşa etmeden, şeffaf özet ve link paylaşımı için tek tıkla kopyalayıp gruba atın.</p>' +
      '    <textarea id="wa-group-textarea" rows="10" class="input-text">' + Utils.escapeHtml(waGroupText) + '</textarea>' +
      '    <div class="btn-group" style="margin-top:10px;">' +
      '      <button class="btn btn-primary" onclick="Utils.copyText(document.getElementById(\'wa-group-textarea\').value, \'WhatsApp mesajı\')">Mesajı Kopyala</button>' +
      '      <a class="btn btn-outline" target="_blank" rel="noopener" href="' + Utils.escapeHtml(Utils.buildWhatsAppUrl('', waGroupText)) + '">WhatsApp\'ta Aç</a>' +
      '    </div>' +
      '  </div>' +

      '  <div class="card">' +
      '    <h3>Yazdırılabilir A4 Panolar & Kapı Altı QR Kartları</h3>' +
      '    <p class="muted" style="margin-bottom:14px;">Akıllı telefonu olmayan veya şifre girmekte zorlanan sakinler için tek tıkla PDF/yazıcı çıktıları:</p>' +
      '    <div class="stack-btns">' +
      '      <button class="btn btn-primary btn-block" onclick="App.printElevatorSummary()">🖨️ Asansör Panosu A4 Gelir-Gider Özeti + Ortak QR</button>' +
      '      <button class="btn btn-accent btn-block" onclick="App.printAllDoorQrCards()">✂️ 51 Daire Kapı Altı Kişisel QR + PIN Kartları (7 Sayfa A4)</button>' +
      '    </div>' +
      '    <p class="muted small-txt" style="margin-top:10px;">Not: "Yazdır" penceresinde hedef olarak <strong>PDF Olarak Kaydet</strong> seçip kırtasiyeden veya yazıcıdan çıktı alabilirsiniz.</p>' +
      '  </div>' +
      '</div>'
    );
  }

  function renderOwnerSettingsAndStaffTab(dash, role) {
    const st = dash.settings || {};
    const isOwner = role === 'sahip';
    const baseUrl = Utils.getBaseUrl();

    let staffHtml = '';
    if (isOwner) {
      const staffRows = (dash.staffList || []).map(function (u) {
        const staffLink = baseUrl + '?st=' + encodeURIComponent(u.token || '');
        return (
          '<tr>' +
          '  <td><strong>' + Utils.escapeHtml(u.ad_soyad) + '</strong><div class="muted small-txt">PIN: <code>' + Utils.escapeHtml(u.pin) + '</code></div></td>' +
          '  <td><span class="badge badge-neutral">' + Utils.escapeHtml(u.rol.toUpperCase()) + '</span></td>' +
          '  <td>' + (u.bitis_tarihi ? Utils.escapeHtml(u.bitis_tarihi) : 'Süresiz') + '</td>' +
          '  <td>' + (u.aktif ? '<span class="badge badge-success">Aktif</span>' : '<span class="badge badge-danger">Pasif</span>') + '</td>' +
          '  <td><div class="btn-group-wrap">' +
          '    <button class="btn btn-outline btn-xs" onclick="Utils.copyText(\'' + Utils.escapeJsAttr(staffLink) + '\', \'Yetkili Giriş Linki\')">Link Kopyala</button>' +
          '    <button class="btn btn-outline btn-xs" onclick="App.handleChangeStaffPin(\'' + Utils.escapeJsAttr(u.id) + '\', \'' + Utils.escapeJsAttr(u.ad_soyad) + '\', \'' + Utils.escapeJsAttr(u.rol) + '\')">PIN Değiştir</button>' +
          (u.rol !== 'sahip' ? (
            '    <button class="btn ' + (u.aktif ? 'btn-danger' : 'btn-primary') + ' btn-xs" onclick="App.handleToggleStaff(\'' + Utils.escapeHtml(u.id) + '\', ' + (!u.aktif) + ')">' + (u.aktif ? 'Yetkiyi Al' : 'Aktifleştir') + '</button>'
          ) : '') +
          '  </div></td>' +
          '</tr>'
        );
      }).join('');

      staffHtml =
        '<div class="card">' +
        '  <h3>Denetmen & Yetkili Yönetimi (Yalnızca Sistem Sahibi)</h3>' +
        '  <p class="muted small-txt" style="margin-bottom:12px;">İstediğiniz komşuya süreli (örn. 7 günlük kurul incelemesi) veya süresiz salt-okunur <strong>Denetçi</strong> yetkisi verip dilediğiniz an tek tıkla geri alabilirsiniz.</p>' +
        '  <form class="form-grid-4" onsubmit="App.handleAddStaff(event)">' +
        '    <input name="ad_soyad" type="text" class="input-text" placeholder="Ad Soyad (Örn: Ali Çopur)" required>' +
        '    <select name="rol" class="input-select"><option value="denetci">Denetçi (Salt Okunur)</option><option value="yonetici">Yönetici</option><option value="gorevli">Görevli</option></select>' +
        '    <input name="pin" type="text" maxlength="6" class="input-text" placeholder="PIN (Boş=Otomatik)">' +
        '    <input name="bitis_tarihi" type="date" class="input-text" title="Boş bırakılırsa süresiz olur">' +
        '    <button type="submit" class="btn btn-primary">Yetkili Ekle</button>' +
        '  </form>' +
        '  <div class="table-wrap" style="margin-top:14px;"><table class="data-table"><thead><tr><th>Yetkili</th><th>Rol</th><th>Geçerlilik</th><th>Durum</th><th>İşlem</th></tr></thead><tbody>' + staffRows + '</tbody></table></div>' +
        '</div>';
    }

    return (
      staffHtml +
      '<div class="card">' +
      '  <h3>Ortak QR Ödeme Görünümü & Bina Ayarları</h3>' +
      '  <form onsubmit="App.handleSaveSettings(event)">' +
      '    <div class="privacy-box">' +
      '      <h4>Ortak Alanda QR Okutunca "Ay Ay Kim Ne Ödedi" Görünümü</h4>' +
      '      <p class="muted small-txt" style="margin:4px 0 10px;">KVKK uyarısı: Açık/yıldızlı daire borç listesinin ortak alanda gösterilmesi için Kat Malikleri Kurulu kararı alınması önerilir. Buradan istediğiniz an 3 mod arasında geçiş yapabilirsiniz.</p>' +
      '      <div class="form-row">' +
      '        <div class="form-group"><label>Ödeme Listesi Görünüm Modu</label><select name="GENEL_ODEME_GORUNUM" class="input-select">' +
      '          <option value="kapali"' + (st.GENEL_ODEME_GORUNUM === 'kapali' ? ' selected' : '') + '>Kapalı (Sadece genel tahsilat % — En Güvenli KVKK)</option>' +
      '          <option value="yildizli"' + (st.GENEL_ODEME_GORUNUM === 'yildizli' ? ' selected' : '') + '>Yıldızlı / Maskeli İsim (Örn: Te*** Er***)</option>' +
      '          <option value="acik"' + (st.GENEL_ODEME_GORUNUM === 'acik' ? ' selected' : '') + '>Yıldızsız / Açık İsim (Tam Liste)</option>' +
      '        </select></div>' +
      '        <div class="form-group"><label>Ortak Listede Daire No Gösterilsin mi?</label><select name="GENEL_DAIRE_NO_GOSTER" class="input-select">' +
      '          <option value="evet"' + (st.GENEL_DAIRE_NO_GOSTER !== 'hayir' ? ' selected' : '') + '>Evet (Daire No Göster)</option>' +
      '          <option value="hayir"' + (st.GENEL_DAIRE_NO_GOSTER === 'hayir' ? ' selected' : '') + '>Hayır (Daire No Gizle)</option>' +
      '        </select></div>' +
      '      </div>' +
      '    </div>' +

      '    <div class="form-row">' +
      '      <div class="form-group"><label>Bina Adı</label><input name="SITE_ADI" class="input-text" value="' + Utils.escapeHtml(st.SITE_ADI || '') + '"></div>' +
      '      <div class="form-group"><label>Banka Adı</label><input name="BANKA_ADI" class="input-text" value="' + Utils.escapeHtml(st.BANKA_ADI || '') + '"></div>' +
      '    </div>' +
      '    <div class="form-row">' +
      '      <div class="form-group"><label>Bina IBAN</label><input name="IBAN" class="input-text" value="' + Utils.escapeHtml(st.IBAN || '') + '"></div>' +
      '      <div class="form-group"><label>Hesap Alıcı Adı</label><input name="HESAP_SAHIBI" class="input-text" value="' + Utils.escapeHtml(st.HESAP_SAHIBI || '') + '"></div>' +
      '    </div>' +
      '    <div class="form-row">' +
      '      <div class="form-group"><label>Açılış Kasa Bakiyesi (TL)</label><input name="BASLANGIC_KASA" type="number" step="0.01" class="input-text" value="' + Utils.escapeHtml(st.BASLANGIC_KASA || '0') + '"></div>' +
      '      <div class="form-group"><label>Varsayılan Son Ödeme Günü</label><input name="SON_ODEME_GUNU" type="number" min="1" max="31" class="input-text" value="' + Utils.escapeHtml(st.SON_ODEME_GUNU || '15') + '"></div>' +
      '      <div class="form-group"><label>Bina Vergi No</label><input name="VERGI_NO" class="input-text" value="' + Utils.escapeHtml(st.VERGI_NO || '') + '"></div>' +
      '    </div>' +
      '    <div class="form-row">' +
      '      <div class="form-group"><label>Yönetici Adı</label><input name="YONETICI_AD" class="input-text" value="' + Utils.escapeHtml(st.YONETICI_AD || '') + '"></div>' +
      '      <div class="form-group"><label>Yönetici Telefonu</label><input name="YONETICI_TEL" class="input-text" value="' + Utils.escapeHtml(st.YONETICI_TEL || '') + '"></div>' +
      '      <div class="form-group"><label>Asansör Acil Tel</label><input name="ASANSOR_TEL" class="input-text" value="' + Utils.escapeHtml(st.ASANSOR_TEL || '') + '"></div>' +
      '    </div>' +
      '    <div class="form-group"><label>Ana Ekran Duyurusu</label><input name="DUYURU_METNI" class="input-text" value="' + Utils.escapeHtml(st.DUYURU_METNI || '') + '"></div>' +
      '    <div class="form-group"><label>Bina Kuralları</label><textarea name="BINA_KURALLARI" rows="2" class="input-text">' + Utils.escapeHtml(st.BINA_KURALLARI || '') + '</textarea></div>' +
      '    <button type="submit" class="btn btn-primary">Tüm Ayarları Kaydet</button>' +
      '  </form>' +
      '</div>'
    );
  }

  function renderUsageLogSection(dash) {
    const logs = dash.usageLogs || [];
    const apts = (dash.apartments || []).filter(function (d) { return !d.muaf; });
    const baseUrl = Utils.getBaseUrl();
    const filter = App.state.usageFilter || 'tumu';

    const installedLogs = logs.filter(function (x) { return Boolean(x.pwa_kurulu); });
    const installedFlatSet = {};
    const loggedInFlatSet = {};
    const ntfyFlatSet = {};

    logs.forEach(function (x) {
      if (x.daire_no !== '' && x.daire_no !== null && x.daire_no !== undefined) {
        loggedInFlatSet[String(x.daire_no)] = true;
        if (x.pwa_kurulu) installedFlatSet[String(x.daire_no)] = true;
        if (x.ntfy_kurulu) ntfyFlatSet[String(x.daire_no)] = true;
      }
    });

    const installedFlatsCount = Object.keys(installedFlatSet).length;
    const loggedInFlatsCount = Object.keys(loggedInFlatSet).length;
    const ntfyDevicesCount = logs.filter(function (x) { return Boolean(x.ntfy_kurulu); }).length;
    const neverLoggedApts = apts.filter(function (d) { return !loggedInFlatSet[String(d.daire_no)]; });

    let tableHtml = '';
    if (filter === 'girmeyenler') {
      const missingRows = neverLoggedApts.map(function (d) {
        const magicLink = baseUrl + '?t=' + encodeURIComponent(d.token || '');
        const waMsg = 'Merhaba ' + (d.sakin_adi || ('Daire ' + d.daire_no)) + ', Aydıncı Sitesi uygulamasına aşağıdaki kişisel linkten tek tıkla giriş yapıp ana ekranınıza ekleyebilirsiniz:\n' + magicLink + '\n(Yedek PIN: ' + d.pin + ')';
        return (
          '<tr>' +
          '  <td><strong>Daire ' + d.daire_no + '</strong><div class="muted small-txt">' + Utils.escapeHtml(d.kat) + '</div></td>' +
          '  <td>' + Utils.escapeHtml(d.sakin_adi || '(Boş Daire)') + '</td>' +
          '  <td><span class="badge badge-neutral">Henüz Giriş Yok</span></td>' +
          '  <td class="text-right"><div class="btn-group-wrap" style="justify-content:flex-end;">' +
          '    <a class="btn btn-outline btn-xs" target="_blank" rel="noopener" href="' + Utils.escapeHtml(Utils.buildWhatsAppUrl(d.telefon, waMsg)) + '">WA Davet Gönder</a>' +
          '    <button class="btn btn-outline btn-xs" onclick="Utils.copyText(\'' + Utils.escapeHtml(magicLink) + '\', \'Daire ' + d.daire_no + ' Linki\')">Link Kopyala</button>' +
          '  </div></td>' +
          '</tr>'
        );
      }).join('');
      tableHtml =
        '<div class="table-wrap"><table class="data-table"><thead><tr><th>Daire</th><th>Sakin</th><th>Durum</th><th class="text-right">Davet</th></tr></thead><tbody>' +
        (missingRows || '<tr><td colspan="4" class="text-center muted">Harika! Tüm daireler sisteme en az bir kez giriş yapmış.</td></tr>') +
        '</tbody></table></div>';
    } else {
      const shown = logs.filter(function (x) {
        if (filter === 'pwa') return Boolean(x.pwa_kurulu);
        if (filter === 'tarayici') return !x.pwa_kurulu;
        return true;
      });
      const logRows = shown.map(function (x) {
        const hasFlat = x.daire_no !== '' && x.daire_no !== null && x.daire_no !== undefined;
        const daireCell = hasFlat
          ? ('<strong>Daire ' + x.daire_no + '</strong>' + (x.rol_tipi === 'ev_sahibi' ? '<div class="muted small-txt">Ev Sahibi</div>' : ''))
          : '<span class="muted">Giriş Yapmadı</span>';
        const sakinCell = hasFlat ? Utils.escapeHtml(x.sakin_adi || ('Daire ' + x.daire_no)) : '<span class="muted small-txt">Ortak QR / Ziyaretçi</span>';
        const pwaBadge = x.pwa_kurulu
          ? '<span class="badge badge-success">Uygulama Kurulu</span>'
          : '<span class="badge badge-neutral">Tarayıcı</span>';
        const ntfyBadge = x.ntfy_kurulu
          ? '<span class="badge badge-navy">Aktif</span>'
          : '<span class="muted small-txt">—</span>';
        return (
          '<tr>' +
          '  <td>' + daireCell + '</td>' +
          '  <td>' + sakinCell + '</td>' +
          '  <td>' + pwaBadge + '</td>' +
          '  <td>' + Utils.escapeHtml(x.platform || '-') + '</td>' +
          '  <td class="text-center">' + ntfyBadge + '</td>' +
          '  <td class="small-txt">' +
          (x.kurulum_tarihi ? '<div>Kurulum: ' + Utils.escapeHtml(x.kurulum_tarihi.slice(0, 16)) + '</div>' : '') +
          '    <div class="muted">Son: ' + Utils.escapeHtml((x.son_gorulme || '').slice(0, 16)) + ' (' + Number(x.giris_sayisi || 1) + ' kez)</div>' +
          '  </td>' +
          '</tr>'
        );
      }).join('');
      tableHtml =
        '<div class="table-wrap"><table class="data-table"><thead><tr><th>Daire</th><th>Sakin</th><th>Durum</th><th>Cihaz</th><th class="text-center">ntfy</th><th>Tarih / Giriş</th></tr></thead><tbody>' +
        (logRows || '<tr><td colspan="6" class="text-center muted">Bu filtrede kayıt bulunmuyor.</td></tr>') +
        '</tbody></table></div>';
    }

    return (
      '<div class="card table-card">' +
      '  <div class="card-header">' +
      '    <div><h3>Uygulama İndirme & Kurulum Logu (Yalnızca Yönetim Görür)</h3><p class="muted small-txt">Hangi daire ve sakinlerin uygulamayı ana ekranına kurduğunu (PWA), tarayıcıdan girdiğini ve ntfy bildirimini açtığını takip edin.</p></div>' +
      '    <button class="btn btn-outline btn-sm" onclick="App.exportUsageLogsCsv()">Kurulum Logu CSV</button>' +
      '  </div>' +
      '  <div style="padding:0 22px 16px;">' +
      '    <div class="kpi-grid" style="margin-bottom:14px;">' +
      '      <div class="kpi-card"><span class="kpi-label">Uygulamayı İndiren (PWA)</span><strong class="kpi-value text-success">' + installedFlatsCount + ' Daire</strong><span class="muted small-txt">Toplam ' + installedLogs.length + ' cihaz kurulu</span></div>' +
      '      <div class="kpi-card"><span class="kpi-label">Sisteme Giren Daire</span><strong class="kpi-value">' + loggedInFlatsCount + ' / ' + apts.length + '</strong><span class="muted small-txt">Toplam ' + logs.length + ' aktif cihaz</span></div>' +
      '      <div class="kpi-card"><span class="kpi-label">ntfy Bildirimi Aktif</span><strong class="kpi-value">' + ntfyDevicesCount + ' Cihaz</strong><span class="muted small-txt">' + Object.keys(ntfyFlatSet).length + ' kayıtlı daire</span></div>' +
      '      <div class="kpi-card"><span class="kpi-label">Henüz Hiç Girmeyen</span><strong class="kpi-value text-warning">' + neverLoggedApts.length + ' Daire</strong><span class="muted small-txt">Aşağıdan WA davet atılabilir</span></div>' +
      '    </div>' +
      '    <div class="chip-group">' +
      '      <button class="chip ' + (filter === 'tumu' ? 'active' : '') + '" onclick="App.setUsageFilter(\'tumu\')">Tüm Cihazlar (' + logs.length + ')</button>' +
      '      <button class="chip ' + (filter === 'pwa' ? 'active' : '') + '" onclick="App.setUsageFilter(\'pwa\')">Uygulamayı İndirenler (' + installedLogs.length + ')</button>' +
      '      <button class="chip ' + (filter === 'tarayici' ? 'active' : '') + '" onclick="App.setUsageFilter(\'tarayici\')">Sadece Tarayıcı (' + (logs.length - installedLogs.length) + ')</button>' +
      '      <button class="chip ' + (filter === 'girmeyenler' ? 'active' : '') + '" onclick="App.setUsageFilter(\'girmeyenler\')">Henüz Girmeyen Daireler (' + neverLoggedApts.length + ')</button>' +
      '    </div>' +
      '  </div>' +
      tableHtml +
      '</div>'
    );
  }

  function renderAuditAndBackupTab(dash, role) {
    const isManager = role === 'sahip' || role === 'yonetici';
    const logRows = (dash.logs || []).map(function (l) {
      return '<tr><td>' + Utils.escapeHtml(l.tarih) + '</td><td><strong>' + Utils.escapeHtml(l.aktor) + '</strong> (' + Utils.escapeHtml(l.rol) + ')</td><td><code>' + Utils.escapeHtml(l.islem) + '</code></td><td>' + Utils.escapeHtml(l.detay) + '</td></tr>';
    }).join('');

    return (
      (isManager ? renderUsageLogSection(dash) : '') +
      '<div class="card">' +
      '  <h3>Yönetim Devri & Tam Arşiv Yedeği</h3>' +
      '  <p class="muted" style="margin:6px 0 12px;">Yöneticilik devrinde veya aylık arşivleme için tüm gelir-gider, daire bakiyesi ve işlem kayıtlarını tek tıkla indirebilirsiniz.</p>' +
      '  <div class="btn-group">' +
      '    <button class="btn btn-primary" onclick="App.exportBackupJson()">Tam Yedek İndir (JSON)</button>' +
      '    <button class="btn btn-outline" onclick="App.exportPaymentsCsv()">Ödemeler Tablosu (Excel/CSV)</button>' +
      '    <button class="btn btn-outline" onclick="App.exportExpensesCsv()">Faturalar Tablosu (Excel/CSV)</button>' +
      '  </div>' +
      '</div>' +
      '<div class="card table-card"><div class="card-header"><h3>Otomatik Değişiklik & Denetim Günlüğü (Audit Log)</h3></div>' +
      '<div class="table-wrap"><table class="data-table"><thead><tr><th>Tarih</th><th>İşlemi Yapan</th><th>İşlem</th><th>Detay</th></tr></thead><tbody>' +
      (logRows || '<tr><td colspan="4" class="text-center muted">Kayıt yok.</td></tr>') +
      '</tbody></table></div></div>'
    );
  }


  function renderBoardAdminTab(dash) {
    const items = dash.announcements || [];
    const siteName = (dash.settings && dash.settings.SITE_ADI) || 'Aydıncı Sitesi';

    const listHtml = items.map(function (it) {
      const m = UiPublic.getBoardMeta(it.kategori);
      const waText = UiPublic.formatBoardWhatsApp(it, siteName);
      return (
        '<div class="list-item">' +
        '  <div class="list-item-main">' +
        '    <div class="list-item-title">' +
        '      <span class="badge ' + m.badgeCls + '">' + m.short + '</span>' +
        (it.sabitli ? '<span class="badge badge-neutral">📌 Sabitli</span>' : '') +
        '      <span>' + Utils.escapeHtml(it.baslik) + '</span>' +
        '    </div>' +
        (it.ilgili_kisi ? '<div class="list-item-sub"><strong>İlgili / Teşekkür Edilen:</strong> ' + Utils.escapeHtml(it.ilgili_kisi) + '</div>' : '') +
        '    <div class="list-item-sub">' + Utils.escapeHtml(it.icerik) + '</div>' +
        '    <div class="list-item-meta">Tarih: ' + Utils.escapeHtml(it.tarih) + ' · Ekleyen: ' + Utils.escapeHtml(it.ekleyen || 'Yönetim') + '</div>' +
        '  </div>' +
        '  <div class="btn-group-wrap" style="flex-shrink:0;max-width:210px;justify-content:flex-end;">' +
        '    <button class="btn btn-outline btn-xs" onclick="App.copyBoardWhatsApp(\'' + Utils.escapeHtml(it.id) + '\')">WA Kopyala</button>' +
        '    <button class="btn btn-outline btn-xs" onclick="App.handleTogglePinAnnouncement(\'' + Utils.escapeHtml(it.id) + '\', ' + (!it.sabitli) + ')">' + (it.sabitli ? 'Sabiti Kaldır' : 'Sabitle') + '</button>' +
        '    <button class="btn btn-danger btn-xs" onclick="App.handleDeleteAnnouncement(\'' + Utils.escapeHtml(it.id) + '\')">Sil</button>' +
        '  </div>' +
        '</div>'
      );
    }).join('');

    return (
      '<div class="card">' +
      '  <h3>📢 Yeni Duyuru, Gönüllü Teşekkür veya Komşuluk İlanı Yayınla</h3>' +
      '  <p class="muted small-txt" style="margin:4px 0 12px;">Gönüllü iş yapan komşuları onure etmek, genel duyuru yapmak veya taziye / düğün / geçmiş olsun paylaşmak için aşağıdan kategori seçip yayınlayın. <em>(Not: Taziye, hastalık, düğün veya teşekkür paylaşımlarında ilgili komşumuzun/ailenin rızası dahilinde yayın yapınız.)</em></p>' +
      '  <form onsubmit="App.handleAddAnnouncement(event)">' +
      '    <div class="form-row">' +
      '      <div class="form-group"><label>Etiket / Kategori</label><select name="kategori" class="input-select" required>' +
      '        <option value="tesekkur">🌟 Teşekkür / Gönüllü Emek</option>' +
      '        <option value="duyuru">📢 Genel Duyuru (Kesinti, Bakım, Toplantı)</option>' +
      '        <option value="taziye">🕊️ Taziye / Başsağlığı</option>' +
      '        <option value="dugun">💐 Düğün / Nişan / Doğum Kutlaması</option>' +
      '        <option value="gecmis_olsun">💚 Hastalık / Geçmiş Olsun</option>' +
      '      </select></div>' +
      '      <div class="form-group"><label>Tarih</label><input name="tarih" type="date" class="input-text" value="' + Utils.todayStr() + '" required></div>' +
      '    </div>' +
      '    <div class="form-row">' +
      '      <div class="form-group"><label>Başlık</label><input name="baslik" type="text" class="input-text" placeholder="Örn: Bahçe düzenlemesi için teşekkürler / Su kesintisi duyurusu" required></div>' +
      '      <div class="form-group"><label>Teşekkür Edilen / İlgili Kişi veya Daire (İsteğe Bağlı)</label><input name="ilgili_kisi" type="text" class="input-text" placeholder="Örn: Daire 12 Mustafa Bey / Tüm Sakinlerimiz"></div>' +
      '    </div>' +
      '    <div class="form-group"><label>Duyuru / Teşekkür Metni</label><textarea name="icerik" rows="3" class="input-text" placeholder="Detaylı mesajı buraya yazınız..." required></textarea></div>' +
      '    <div class="form-group" style="display:flex;align-items:center;gap:8px;">' +
      '      <input id="ann-pin-cb" name="sabitli" type="checkbox" style="width:18px;height:18px;">' +
      '      <label for="ann-pin-cb" style="margin:0;cursor:pointer;">Panonun en üstünde sabitle</label>' +
      '    </div>' +
      '    <div class="form-group" style="display:flex;align-items:center;gap:8px;">' +
      '      <input id="ann-cal-cb" name="takvime_ekle" type="checkbox" style="width:18px;height:18px;">' +
      '      <label for="ann-cal-cb" style="margin:0;cursor:pointer;">Seçilen tarihte Canlı Bina Takvimine de otomatik ekle</label>' +
      '    </div>' +
      '    <button type="submit" class="btn btn-primary">Panoda Yayınla</button>' +
      '  </form>' +
      '</div>' +

      '<div class="card list-card">' +
      '  <div class="card-header"><h3>Yayındaki Duyurular & Teşekkürler (' + items.length + ')</h3></div>' +
      (listHtml || '<p class="muted pad">Henüz pano paylaşımı eklenmemiş.</p>') +
      '</div>'
    );
  }


  function renderThemeAndNotificationsTab(dash) {
    const st = dash.settings || {};
    const curTheme = st.TEMA_KODU || 'bogaz_lacivert';
    const curLogo = st.LOGO_KODU || 'apartman';
    const customLogo = st.OZEL_LOGO_URL || '';
    const sakinTopic = st.NTFY_SAKIN_TOPIC || '';
    const yonetimTopic = st.NTFY_YONETIM_TOPIC || '';
    const siteName = st.SITE_ADI || 'Aydıncı Sitesi';

    const themeCards = Object.keys(Themes.PALETTES).map(function (key) {
      const p = Themes.PALETTES[key];
      const active = key === curTheme;
      return (
        '<button type="button" class="theme-swatch-card ' + (active ? 'active' : '') + '" onclick="App.handleSelectTheme(\'' + key + '\')">' +
        '  <div class="swatch-strip">' +
        '    <span style="background:' + p.vars['--navy-900'] + ';flex:2;"></span>' +
        '    <span style="background:' + p.vars['--navy-700'] + ';flex:1;"></span>' +
        '    <span style="background:' + p.vars['--accent'] + ';flex:0.7;"></span>' +
        '    <span style="background:' + p.vars['--bg'] + ';flex:0.8;"></span>' +
        '  </div>' +
        '  <div class="swatch-title">' + Utils.escapeHtml(p.name) + (active ? ' ✓' : '') + '</div>' +
        '  <div class="swatch-desc">' + Utils.escapeHtml(p.desc) + '</div>' +
        '</button>'
      );
    }).join('');

    const logoCards = Object.keys(Themes.LOGOS).map(function (key) {
      const l = Themes.LOGOS[key];
      const active = key === curLogo;
      const preview = (key === 'ozel' && !customLogo)
        ? '<span class="logo-empty-box">Görsel Yok</span>'
        : Themes.getLogoHtml(key, curTheme, customLogo, 44);
      return (
        '<button type="button" class="logo-picker-card ' + (active ? 'active' : '') + '" onclick="App.handleSelectLogo(\'' + key + '\')">' +
        '  <div class="logo-picker-preview">' + preview + '</div>' +
        '  <div class="swatch-title">' + Utils.escapeHtml(l.name) + (active ? ' ✓' : '') + '</div>' +
        '  <div class="swatch-desc">' + Utils.escapeHtml(l.desc) + '</div>' +
        '</button>'
      );
    }).join('');

    const caretakerNtfyMsg =
      'Merhaba, ' + siteName + ' anlık arıza ve ödeme bildirimlerini telefonunuzda görmek için:\n' +
      '1) Ücretsiz ntfy uygulamasını indirin (Android: https://play.google.com/store/apps/details?id=io.heckel.ntfy | iPhone: https://apps.apple.com/app/ntfy/id1625396347)\n' +
      '2) İndirdikten sonra bu linke 1 kez dokunun: ntfy://ntfy.sh/' + yonetimTopic;

    const currentApiUrl = Api.getEffectiveApiUrl();

    return (
      '<div class="card">' +
      '  <div class="card-header"><div><h3>1. Renk Teması Seçimi (5 Kurumsal Palet)</h3><p class="muted small-txt">Seçtiğiniz tema tüm sakinlerin ekranında, grafiklerde ve vektör logoda anında uygulanır.</p></div></div>' +
      '  <div class="theme-grid">' + themeCards + '</div>' +
      '</div>' +

      '<div class="card">' +
      '  <div class="card-header"><div><h3>2. Site Logosu Seçimi (Renkten Bağımsız)</h3><p class="muted small-txt">Hazır 4 vektör logodan birini seçin veya kendi özel site logonuzu yükleyin.</p></div></div>' +
      '  <div class="logo-grid">' + logoCards + '</div>' +
      '  <form class="inline-form" style="margin-top:14px;padding-top:14px;border-top:1px solid var(--border);" onsubmit="App.handleUploadCustomLogo(event)">' +
      '    <input name="foto" type="file" accept="image/*" class="input-file" style="max-width:320px;" required>' +
      '    <button type="submit" class="btn btn-outline btn-sm">Özel Logo Yükle ve Aktifleştir</button>' +
      '  </form>' +
      '</div>' +

      '<div class="card">' +
      '  <div class="card-header"><div><h3>3. Bildirim & Canlı Takvim Merkezi (0 TL)</h3><p class="muted small-txt">Yalnızca yeni fatura, dönem, duyuru, arıza veya dekont eklendiğinde anlık bildirim gider; boş günlerde bildirim gönderilmez.</p></div></div>' +
      '  <form onsubmit="App.handleSaveSettings(event)">' +
      '    <div class="form-row">' +
      '      <div class="form-group"><label>ntfy Anlık Bildirimleri</label><select name="NTFY_AKTIF" class="input-select">' +
      '        <option value="evet"' + (st.NTFY_AKTIF !== 'hayir' ? ' selected' : '') + '>Aktif (Fatura, duyuru, arıza ve hatırlatmalarda)</option>' +
      '        <option value="hayir"' + (st.NTFY_AKTIF === 'hayir' ? ' selected' : '') + '>Kapalı</option>' +
      '      </select></div>' +
      '      <div class="form-group"><label>İlk Açılışta ntfy Kurulum Ekranı (Zorunlu Gibi)</label><select name="NTFY_ZORUNLU_KURULUM" class="input-select">' +
      '        <option value="evet"' + (st.NTFY_ZORUNLU_KURULUM !== 'hayir' ? ' selected' : '') + '>Aktif (İlk girişte kurulum ekranı açılır)</option>' +
      '        <option value="hayir"' + (st.NTFY_ZORUNLU_KURULUM === 'hayir' ? ' selected' : '') + '>Kapalı (Sadece isteğe bağlı menüden)</option>' +
      '      </select></div>' +
      '    </div>' +
      '    <div class="form-row">' +
      '      <div class="form-group"><label>Sakin ntfy Kanal Adı (Otomatik Üretilir)</label><input name="NTFY_SAKIN_TOPIC" class="input-text" value="' + Utils.escapeHtml(sakinTopic) + '"></div>' +
      '      <div class="form-group"><label>Yönetim & Görevli Özel ntfy Kanalı</label><input name="NTFY_YONETIM_TOPIC" class="input-text" value="' + Utils.escapeHtml(yonetimTopic) + '"></div>' +
      '    </div>' +
      '    <div class="form-group"><label>Canlı Web Uygulaması Adresi (Anlık ntfy bildirimlerine tıklanabilir link olarak eklenir)</label><input name="PWA_URL" type="url" class="input-text" placeholder="https://kullanici.github.io/aydinci-sitesi/" value="' + Utils.escapeHtml(st.PWA_URL || Utils.getBaseUrl()) + '"></div>' +
      '    <button type="submit" class="btn btn-primary btn-sm">Bildirim Ayarlarını Kaydet</button>' +
      '  </form>' +

      '  <hr class="sep">' +

      '  <div class="grid-2">' +
      '    <div class="privacy-box" style="margin-bottom:0;">' +
      '      <strong>Yönetici & Görevli Anlık Bildirim (Arıza / Dekont)</strong>' +
      '      <p class="muted small-txt" style="margin:4px 0 10px;">Sakin dekont veya arıza gönderdiğinde anında telefonunuz çalsın:</p>' +
      '      <div class="btn-group">' +
      '        <a class="btn btn-accent btn-xs" href="ntfy://ntfy.sh/' + Utils.escapeHtml(encodeURIComponent(yonetimTopic)) + '">Tek Tıkla Abone Ol</a>' +
      '        <button class="btn btn-outline btn-xs" onclick="App.handleTestNtfy(\'yonetim\')">Test Gönder</button>' +
      '        <a class="btn btn-outline btn-xs" target="_blank" rel="noopener" href="' + Utils.escapeHtml(Utils.buildWhatsAppUrl(st.GOREVLI_TEL || '', caretakerNtfyMsg)) + '">Görevliye WA Gönder</a>' +
      '      </div>' +
      '    </div>' +
      '    <div class="privacy-box" style="margin-bottom:0;">' +
      '      <strong>Sakin Duyuru & Fatura Kanalı</strong>' +
      '      <p class="muted small-txt" style="margin:4px 0 10px;">Sakinler "Bildirim & Takvim Kur" ekranından tek dokunuşla abone olur:</p>' +
      '      <div class="btn-group">' +
      '        <a class="btn btn-primary btn-xs" href="ntfy://ntfy.sh/' + Utils.escapeHtml(encodeURIComponent(sakinTopic)) + '">Kanala Abone Ol</a>' +
      '        <button class="btn btn-outline btn-xs" onclick="App.handleTestNtfy(\'sakin\')">Test Gönder</button>' +
      '        <button class="btn btn-outline btn-xs" onclick="App.openMandatoryNtfyModal()">Kurulum Ekranını Önizle</button>' +
      '      </div>' +
      '    </div>' +
      '  </div>' +

      '  <hr class="sep">' +
      '  <div class="privacy-box">' +
      '    <strong>4. Yasal Hatırlatma & İcra Takibi Eşiği Ayarları (634 sayılı KMK m. 20)</strong>' +
      '    <p class="muted small-txt" style="margin:4px 0 12px;">Günü geçen ödemelerde sakinlere gösterilen teşvik edici yasal bilgilendirme ve icra eşiği ayarları:</p>' +
      '    <form onsubmit="App.handleSaveSettings(event)">' +
      '      <div class="form-row">' +
      '        <div class="form-group"><label>İcra Takibi Uyarı Eşiği (Dönem Sayısı)</label><input name="ICRA_ESIK_AY" type="number" min="1" max="12" class="input-text" value="' + Utils.escapeHtml(st.ICRA_ESIK_AY || '3') + '"></div>' +
      '        <div class="form-group"><label>KMK m.20 Aylık Gecikme Tazminatı Oranı (%)</label><input name="GECIKME_TAZMINATI_ORANI" type="number" min="0" max="20" step="0.5" class="input-text" value="' + Utils.escapeHtml(st.GECIKME_TAZMINATI_ORANI || '5') + '"></div>' +
      '      </div>' +
      '      <div class="form-group"><label>Daire Ekranında Gösterilecek Yasal Bilgilendirme Metni</label><textarea name="YASAL_UYARI_METNI" rows="2" class="input-text">' + Utils.escapeHtml(st.YASAL_UYARI_METNI || '') + '</textarea></div>' +
      '      <button type="submit" class="btn btn-primary btn-sm">Yasal Ayarları Kaydet</button>' +
      '    </form>' +
      '  </div>' +

      '  <div class="privacy-box" style="margin-bottom:0;">' +
      '    <strong>Hızlı API Bağlantısı (Tek Tıkla Canlıya Geçiş Testi)</strong>' +
      '    <p class="muted small-txt" style="margin:4px 0 10px;">Google Apps Script Web App adresinizi buradan kaydederek anında canlı veritabanına bağlanabilirsiniz. (Tüm sakinler için kalıcı olarak <code>js/config.js</code> içine de yapıştırın.)</p>' +
      '    <form class="inline-form" onsubmit="App.handleSaveApiOverride(event)">' +
      '      <input name="api_url" type="url" class="input-text" placeholder="https://script.google.com/macros/s/.../exec" value="' + Utils.escapeHtml(currentApiUrl) + '">' +
      '      <button type="submit" class="btn btn-outline btn-sm">Bağlan</button>' +
      '    </form>' +
      '  </div>' +
      '</div>'
    );
  }

  return { renderAdminDashboard };
})();
