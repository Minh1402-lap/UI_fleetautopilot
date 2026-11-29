/* Mẫu 2 (Spatial UI kính phân tầng đậm-nhạt) — giao diện chính trên desktop (>=760px) cho UI thử nghiệm Fleet Autopilot.
 * Trách nhiệm:
 * - Dựng dashboard Bento gộp gọn trên desktop (>=760px) cho 3 vai trò:
 *   Điều phối, Quản lý vận hành (Admin), Quản trị hệ thống (System Admin).
 * - Điện thoại (<760px) giữ nguyên giao diện #management-phone (management-phone.js).
 * - Đọc dữ liệu dùng chung từ FleetPreview / FleetRoles / workflow / governance;
 *   mọi thao tác điều hướng, tạo đơn, kiểm tra chuyến, duyệt phân công đều nối thẳng về handler thật. */
(() => {
  'use strict';

  const api = window.FleetPreview;
  const roles = window.FleetRoles;
  if (!api || !roles) return;

  const $ = (s) => document.querySelector(s);
  const esc = (v) =>
    String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = (name) => `<svg aria-hidden="true"><use href="#${name}"/></svg>`;

  const STYLE_KEY = 'fleet-ui-style-v1';
  const WF_KEY = 'fleet-autopilot-workflow-v2';
  const GOV_KEY = 'fleet-autopilot-governance-v2';
  const qtyText = (o) => (api.qtyText ? api.qtyText(o) : `${o?.quantity || 0} ${o?.unit || 'm³'}`);

  let uiStyle = readInitialStyle();
  let mapZoom = 1;
  let adminChartMonths = 6;
  let selectedAdminMonth = '';
  let selectedVehiclePlate = '';

  function readInitialStyle() {
    // Mẫu 2 là giao diện chính duy nhất; chuẩn hóa tham số ui cũ nếu có.
    const url = new URL(location.href);
    const param = url.searchParams.get('ui');
    if (param === 'v1' || param === 'v3') {
      url.searchParams.set('ui', 'v2');
      history.replaceState(null, '', url);
    }
    try {
      localStorage.setItem(STYLE_KEY, 'v2');
    } catch {}
    return 'v2';
  }

  function saveStyle() {
    uiStyle = 'v2';
  }

  function readJson(key, fallback) {
    try {
      const raw = JSON.parse(localStorage.getItem(key));
      return raw || fallback;
    } catch {
      return fallback;
    }
  }

  // Đọc danh sách ticket dùng chung (ưu tiên nguồn sống từ FleetWorkflow để không bị 0 khi chưa ghi localStorage)
  function readTickets() {
    if (window.FleetWorkflow?.tickets) return window.FleetWorkflow.tickets() || [];
    return readJson(WF_KEY, { tickets: [] }).tickets || [];
  }

  // Đọc dữ liệu quản trị dùng chung (fallback khớp governance.js v2)
  function readGov() {
    if (window.FleetGovernance?.snapshot) return window.FleetGovernance.snapshot();
    return readJson(GOV_KEY, {
      changes: [],
      recovery: [],
      maintenance: [],
      support: [],
      supportGrants: [],
      jobs: [{ id: 'JOB-017', name: 'Đồng bộ trạng thái GPS', status: 'failed', attempts: 0 }],
    });
  }

  function currentClock() {
    return new Date().toLocaleTimeString('vi-VN', {
      timeZone: 'Asia/Bangkok',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function formatShortTime(iso) {
    if (!iso) return '—';
    return new Date(iso).toLocaleTimeString('vi-VN', {
      timeZone: 'Asia/Bangkok',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  // Khung gốc chứa lưới Bento Mẫu 2, đặt ngay trong #main trước footer
  const v2Root = document.createElement('section');
  v2Root.id = 'spatial-v2-root';
  v2Root.setAttribute('aria-label', 'Bảng điều khiển Mẫu 2');
  v2Root.hidden = true;
  const mainEl = $('#main');
  const footerEl = mainEl?.querySelector('footer');
  if (mainEl && footerEl) mainEl.insertBefore(v2Root, footerEl);
  else mainEl?.append(v2Root);

  function isDesktop() {
    return window.innerWidth >= 760;
  }

  function isRoleHome() {
    return document.body.classList.contains('role-home-active');
  }

  // Xác định màn hiện tại có hiển thị lưới Bento Mẫu 2 không (các trang con vẫn giữ khung kính Mẫu 2)
  function shouldShowBento() {
    const role = roles.role();
    if (!['dispatch', 'admin', 'admin_system'].includes(role)) return false;
    const params = new URLSearchParams(location.search);
    if (params.get('flow') === 'tickets') return false;
    if (role === 'dispatch') {
      const p = params.get('page') || 'dispatch';
      return p === 'dispatch' || p === 'overview';
    }
    if (role === 'admin') {
      const ap = params.get('admin_page') || 'overview';
      return ap === 'overview';
    }
    if (role === 'admin_system') {
      const sp = params.get('system_page') || 'health';
      return sp === 'health';
    }
    return false;
  }

  // Bản đồ đội xe tích hợp thanh thông tin xe đang chọn ngay trên Bento để không cần trang GPS trùng lặp
  function buildMapMarkup(vehicles, activeOrders, titleText, drivers = [], showDetailBtn = true) {
    const activeCount = vehicles.filter((v) => v.availability !== 'maintenance').length;
    const activePlate = vehicles.some((v) => v.plate === selectedVehiclePlate)
      ? selectedVehiclePlate
      : vehicles[0]?.plate || '';
    const activeVeh = vehicles.find((v) => v.plate === activePlate);
    const activeOrd = activeVeh ? activeOrders.find((o) => o.plate === activeVeh.plate) : null;
    const activeDriver = activeVeh ? drivers.find((d) => d.id === activeVeh.driverId) : null;

    const gpsText = activeVeh
      ? activeVeh.gps === 'offline'
        ? 'Mất tín hiệu GPS mẫu'
        : activeVeh.gps === 'stale'
        ? 'Chưa cập nhật GPS mẫu'
        : 'Có tín hiệu GPS mẫu'
      : '';
    const stateText = activeOrd
      ? `Đang chạy ${activeOrd.id} (${activeOrd.to})`
      : activeVeh?.availability === 'maintenance'
      ? 'Đang bảo trì'
      : 'Sẵn sàng nhận đơn';

    const pins = vehicles
      .slice(0, 4)
      .map((v, i) => {
        const coords = [
          ['14%', '20%'],
          ['58%', '24%'],
          ['20%', '54%'],
          ['40%', '72%'],
        ][i];
        const ord = activeOrders.find((o) => o.plate === v.plate);
        const dotClass =
          v.gps === 'offline' ? 'v2-dot-red' : v.gps === 'stale' ? 'v2-dot-amber' : ord ? 'v2-dot-blue' : 'v2-dot-green';
        const pressed = activePlate === v.plate ? 'true' : 'false';
        return `<button type="button" class="v2-map-pin" style="left:${coords[0]};top:${coords[1]}" data-v2-action="select-vehicle" data-id="${esc(v.plate)}" aria-pressed="${pressed}"><span class="v2-dot ${dotClass}"></span>${esc(v.plate)}</button>`;
      })
      .join('');

    return `
      <div class="v2-hero-head">
        <h2>${esc(titleText)}</h2>
        <span class="v2-hero-pill">${activeCount} xe hoạt động</span>
      </div>
      <div class="v2-map-box">
        <svg viewBox="0 0 600 320" preserveAspectRatio="xMidYMid slice" style="transform:scale(${mapZoom})">
          <g fill="none" stroke="var(--v2-map-road)" stroke-width="1.4">
            <path d="M-20 80 L170 20 L360 95 L620 25"/>
            <path d="M-10 185 L155 125 L355 195 L620 120"/>
            <path d="M-15 275 L210 180 L450 285 L620 215"/>
            <path d="M90 -10 L210 330 M240 -10 L355 330 M395 -10 L515 330 M520 -10 L610 240"/>
          </g>
          <path d="M340 -15 C320 45 415 35 395 85 C375 135 315 120 355 170 C395 220 465 180 475 240"
                fill="none" stroke="var(--v2-map-river)" stroke-width="26" stroke-linecap="round"/>
          <path d="M130 96 C155 140 215 175 292 224 C345 190 405 148 475 115"
                fill="none" stroke="var(--v2-route)" stroke-width="3.6" stroke-linecap="round"/>
          <circle cx="130" cy="96" r="6" fill="var(--v2-route)"/>
          <circle cx="475" cy="115" r="6" fill="var(--v2-route)"/>
        </svg>
        ${pins}
        <div class="v2-map-zoom">
          <button type="button" data-v2-action="map-in" aria-label="Phóng to bản đồ">+</button>
          <button type="button" data-v2-action="map-out" aria-label="Thu nhỏ bản đồ">−</button>
        </div>
        <span class="v2-map-caption">Sơ đồ minh họa · Chưa kết nối GPS Taris</span>
      </div>
      ${
        activeVeh
          ? `<div class="v2-map-bar">
              <div class="v2-map-bar-info">
                <strong>${esc(activeVeh.plate)}</strong>
                <span>${esc(activeDriver?.name || 'Chưa gán tài xế')} · ${esc(stateText)} · ${esc(gpsText)}</span>
              </div>
              ${
                showDetailBtn
                  ? `<button type="button" class="v2-map-bar-btn" data-action="detail-vehicle" data-id="${esc(activeVeh.plate)}">Chi tiết xe →</button>`
                  : ''
              }
            </div>`
          : ''
      }`;
  }

  function renderDispatchBento() {
    const s = api.snapshot();
    const openTickets = readTickets().filter((t) => t.status === 'open');
    const pendingOrders = s.orders.filter((o) => o.status === 'pending');
    const assignedOrders = s.orders.filter((o) => o.status === 'assigned');
    const activeOrders = s.orders.filter((o) => ['assigned', 'running'].includes(o.status));
    const focusOrder = pendingOrders.find((o) => o.id === s.selectedOrder) || pendingOrders[0];
    const readyVehicles = api.candidates(focusOrder);
    const assignmentPlate = api.selectedAssignmentPlate(focusOrder);
    const staleVehicles = s.vehicles.filter((v) => v.gps === 'stale' || v.gps === 'offline');

    const mapFocusPlate = s.vehicles.some((v) => v.plate === selectedVehiclePlate)
      ? selectedVehiclePlate
      : s.vehicles[0]?.plate || '';

    const queueRows =
      pendingOrders
        .slice(0, 4)
        .map((o) => {
          // Đồng bộ màu badge theo trạng thái đơn "Chờ phân xe" thay vì đổi màu theo vị trí dòng
          const tagCls = 'v2-tag-amber';
          const isFocused = focusOrder?.id === o.id;
          return `<button type="button" class="v2-list-item" data-v2-action="focus-order" data-id="${esc(o.id)}" aria-pressed="${isFocused}">
            <div class="v2-item-main">
              <div class="v2-item-title"><strong>${esc(o.id)}</strong><span>· ${esc(o.material)} (${esc(qtyText(o))})</span></div>
              <div class="v2-item-sub">${esc(o.customerGroup || '')} · ${esc(o.from)} → ${esc(o.to)}${o.distanceKm ? ` · ${o.distanceKm} km` : ''}</div>
            </div>
            <span class="v2-tag ${tagCls}">Chờ phân xe</span>
          </button>`;
        })
        .join('') || '<div class="v2-item-sub">Hiện không có đơn chờ phân xe trong dữ liệu mẫu.</div>';

    const bottomVehicles = s.vehicles
      .slice(0, 4)
      .map((v, i) => {
        const isLight = i % 2 === 0;
        const ord = activeOrders.find((o) => o.plate === v.plate);
        const stText = ord
          ? 'Đang chạy'
          : v.availability === 'maintenance'
          ? 'Bảo trì'
          : 'Sẵn sàng';
        const tagCls = ord ? 'v2-tag-blue' : v.availability === 'maintenance' ? 'v2-tag-amber' : 'v2-tag-green';
        const subText = ord ? `${ord.id} · ${ord.to}` : v.gps === 'stale' ? 'Chưa cập nhật GPS mẫu' : 'Sẵn sàng nhận đơn';
        const isSelected = mapFocusPlate === v.plate;
        return `<button type="button" class="v2-tile ${isLight ? 'v2-card-light' : 'v2-card-dark'}" data-v2-action="select-vehicle" data-id="${esc(v.plate)}" aria-pressed="${isSelected}">
          <div class="v2-tile-top">
            <span class="v2-tile-ico">${icon('truck')}</span>
            <span class="v2-tag ${tagCls}">${stText}</span>
          </div>
          <div>
            <div class="v2-tile-title">${esc(v.plate)}</div>
            <div class="v2-tile-sub">${esc(subText)}</div>
          </div>
        </button>`;
      })
      .join('');

    const attentionItems = [
      ...staleVehicles.slice(0, 1).map((v) => ({
        col: 'red',
        title: `${v.plate} chưa cập nhật GPS`,
        sub: 'Chọn để xem trạng thái xe trên bản đồ',
        act: 'select-vehicle',
        id: v.plate,
      })),
      ...pendingOrders.slice(0, 1).map((o) => ({
        col: 'amber',
        title: `${o.id} chờ phân công`,
        sub: `${o.material} · ${o.from} → ${o.to}`,
        act: 'focus-order',
        id: o.id,
      })),
      ...openTickets.slice(0, 1).map((t) => ({
        col: 'blue',
        title: `${t.code} · ${t.kind}`,
        sub: 'Ticket sự cố đang mở · Mở trao đổi ↗',
        act: 'go-tickets',
        id: t.id,
      })),
    ];

    const attentionHtml =
      attentionItems
        .map(
          (item) => `<button type="button" class="v2-q-item" data-v2-action="${item.act}" data-id="${esc(item.id)}">
            <span class="v2-dot v2-dot-${item.col}"></span>
            <div>
              <div class="v2-q-title">${esc(item.title)}</div>
              <div class="v2-q-sub">${esc(item.sub)}</div>
            </div>
          </button>`
        )
        .join('') || '<div class="v2-q-sub">Không có mục cần chú ý trong dữ liệu mẫu.</div>';

    v2Root.innerHTML = `
      <div class="v2-main">
        <div class="v2-top-grid">
          <section class="v2-hero v2-card-light">
            ${buildMapMarkup(s.vehicles, activeOrders, 'Bản đồ đội xe', s.drivers, true)}
          </section>
          <div class="v2-mid-col">
            <section class="v2-mid-panel v2-card-dark">
              <div class="v2-card-hd">
                <div>
                  <h3>Hàng chờ phân xe hôm nay</h3>
                  <div class="v2-hd-sub">Chọn đơn để điều phối nhanh ở cột phải</div>
                </div>
                <div class="v2-hd-tools">
                  <button type="button" class="v2-hd-link" data-v2-action="go-page" data-id="orders">Sổ đơn ↗</button>
                  <span class="v2-tag v2-tag-amber">${pendingOrders.length} đơn</span>
                </div>
              </div>
              <div class="v2-list">${queueRows}</div>
            </section>
            <div class="v2-kpi-row">
              <button type="button" class="v2-kpi v2-kpi-amber" data-v2-action="go-page" data-id="orders">
                <div class="v2-kpi-top"><span>Đơn chờ xử lý</span><span class="v2-tag v2-tag-amber">${pendingOrders.length}</span></div>
                <strong>${String(pendingOrders.length).padStart(2, '0')}</strong>
              </button>
              <button type="button" class="v2-kpi v2-kpi-blue" data-v2-action="go-page" data-id="fleet">
                <div class="v2-kpi-top"><span>Chuyến đang chạy</span><span class="v2-tag v2-tag-blue">${activeOrders.length}</span></div>
                <strong>${String(activeOrders.length).padStart(2, '0')}</strong>
              </button>
              <button type="button" class="v2-kpi v2-kpi-green" data-v2-action="go-page" data-id="fleet">
                <div class="v2-kpi-top"><span>Xe sẵn sàng</span><span class="v2-tag v2-tag-green">${readyVehicles.length}</span></div>
                <strong>${String(readyVehicles.length).padStart(2, '0')}</strong>
              </button>
            </div>
          </div>
        </div>
        <div class="v2-bottom-row">${bottomVehicles}</div>
      </div>
      <aside class="v2-right-col">
        <div class="v2-clock">
          <div class="v2-clock-time">${currentClock()}</div>
          <div class="v2-clock-sub">Điều phối vận hành</div>
        </div>
        <div class="v2-rw-box">
          <div class="v2-rw-head"><span>Cần chú ý ngay</span><span class="v2-rw-count">${attentionItems.length} mục</span></div>
          ${attentionHtml}
        </div>
        <div class="v2-flt-row">
          <button type="button" class="v2-flt-btn active" data-action="new-order">${icon('order')}<span>+ Nhận đơn</span></button>
          <button type="button" class="v2-flt-btn" data-workflow-action="trip-list">${icon('truck')}<span>Bằng chứng</span></button>
          <button type="button" class="v2-flt-btn" data-workflow-action="help-recovery">${icon('switch-account')}<span>Quên MK</span></button>
        </div>
        <div class="v2-action-card v2-card-light">
          <div class="v2-action-hd">
            <h4>Điều phối nhanh</h4>
            <button type="button" class="v2-ai-chip" disabled>${icon('spark')}AI chưa kết nối</button>
          </div>
          <div class="v2-action-l1">${focusOrder ? `${esc(focusOrder.id)} · ${esc(focusOrder.material)} (${esc(qtyText(focusOrder))})` : 'Chưa có đơn chờ'}</div>
          <div class="v2-action-l2">${focusOrder ? `${esc(focusOrder.customerGroup || '')} · ${esc(focusOrder.from)} → ${esc(focusOrder.to)}` : 'Tạo đơn mới bằng nút + Nhận đơn'}</div>
          <div class="v2-ai-picks" role="group" aria-label="Chọn xe sẵn sàng phù hợp loại hàng">${readyVehicles
            .map((v) => {
              const isChosen = assignmentPlate === v.plate;
              return `<button type="button" class="v2-ai-veh" data-v2-action="pick-vehicle" data-id="${esc(v.plate)}" aria-pressed="${isChosen}">${esc(v.plate)}<small>${esc(v.type)}</small></button>`;
            })
            .join('') || (focusOrder ? '<span class="v2-item-sub">Chưa có xe phù hợp</span>' : '')}</div>
          <div class="v2-ai-note">Công bằng trước, tuyến sau (chưa chốt công thức) · ${assignedOrders.length} đơn chờ TX xác nhận</div>
          <button type="button" class="v2-action-btn" data-v2-action="quick-assign" ${assignmentPlate ? '' : 'disabled'}>Duyệt phân công</button>
        </div>
      </aside>`;
  }

  function renderAdminBento() {
    const s = api.snapshot();
    const gov = readGov();
    const pendingOrders = s.orders.filter((o) => o.status === 'pending');
    const activeOrders = s.orders.filter((o) => ['assigned', 'running'].includes(o.status));
    const openTickets = readTickets().filter((t) => t.status === 'open');
    const pendingChanges = (gov.changes || []).filter((c) => c.status === 'pending');
    const pendingMaint = (gov.maintenance || []).filter((m) => m.status === 'approved');

    // Tính dữ liệu biểu đồ 6/12 tháng trực tiếp từ danh sách đơn hàng mẫu (không đoán số)
    const days = [...new Set(s.orders.map((o) => o.day))].sort();
    const lastMonth = (days[days.length - 1] || '2026-11-16').slice(0, 7);
    const months = Array.from({ length: adminChartMonths }, (_, i) => {
      const d = new Date(`${lastMonth}-01T00:00:00Z`);
      d.setUTCMonth(d.getUTCMonth() - adminChartMonths + 1 + i);
      return d.toISOString().slice(0, 7);
    });
    const series = months.map((m) => {
      const grp = s.orders.filter((o) => o.day.startsWith(m));
      const done = grp.filter((o) => o.status === 'completed').length;
      return { month: m, label: `T${Number(m.slice(5))}`, total: grp.length, done, rest: grp.length - done };
    });
    const peak = Math.max(2, ...series.map((x) => x.total));
    const totalInRange = series.reduce((n, x) => n + x.total, 0);
    const doneInRange = series.reduce((n, x) => n + x.done, 0);
    const activeBar =
      series.find((x) => x.month === selectedAdminMonth) ||
      series.reduce((best, cur) => (cur.total >= best.total ? cur : best), series[0]);

    const barsHtml = series
      .map((x) => {
        const hPct = Math.round((x.total / peak) * 100);
        const donePct = x.total ? Math.round((x.done / x.total) * 100) : 0;
        const restPct = x.total ? 100 - donePct : 0;
        const isAct = x.month === activeBar.month;
        return `<button type="button" class="v2-bar-col ${isAct ? 'active' : ''}" data-v2-action="admin-bar" data-id="${x.month}" title="Tháng ${x.month}: ${x.total} đơn (${x.done} hoàn thành, ${x.rest} đang/chờ)">
          <span class="v2-bar-num">${x.total}</span>
          <div class="v2-bar-track">
            <div class="v2-bar-fill" style="height:${Math.max(hPct, x.total ? 26 : 5)}%">
              ${x.rest > 0 ? `<span class="v2-bar-rest" style="height:${restPct}%"><b>${x.rest}</b></span>` : ''}
              ${x.done > 0 ? `<span class="v2-bar-done" style="height:${donePct}%"><b>${x.done}</b></span>` : ''}
            </div>
          </div>
          <span class="v2-bar-lbl">${x.label}</span>
        </button>`;
      })
      .join('');

    const pendingOrderRows =
      pendingOrders
        .slice(0, 3)
        .map(
          (o) => `<button type="button" class="v2-q-item" data-v2-action="admin-page" data-id="approvals">
            <span class="v2-dot v2-dot-amber"></span>
            <div>
              <div class="v2-q-title">${esc(o.id)} · ${esc(o.material)} (${esc(qtyText(o))})</div>
              <div class="v2-q-sub">${esc(o.from)} → ${esc(o.to)}</div>
            </div>
          </button>`
        )
        .join('') || '<div class="v2-q-sub">Không có đơn chưa phân xe.</div>';

    const lockAlerts = gov.support || [];

    v2Root.innerHTML = `
      <div class="v2-main">
        <div class="v2-top-grid">
          <section class="v2-hero v2-card-light">
            ${buildMapMarkup(s.vehicles, activeOrders, 'Bản đồ đội xe toàn công ty', s.drivers, false)}
          </section>
          <div class="v2-mid-col">
            <section class="v2-mid-panel v2-card-dark">
              <div class="v2-card-hd">
                <div>
                  <h3>Thống kê đơn ${adminChartMonths} tháng (đơn)</h3>
                  <div class="v2-hd-sub">Tổng ${totalInRange} đơn · Xong ${doneInRange} · Chưa xong ${totalInRange - doneInRange}</div>
                </div>
                <div class="v2-seg" role="group" aria-label="Khoảng tháng">
                  <button type="button" data-v2-action="admin-months" data-id="6" aria-pressed="${adminChartMonths === 6}">6T</button>
                  <button type="button" data-v2-action="admin-months" data-id="12" aria-pressed="${adminChartMonths === 12}">12T</button>
                </div>
              </div>
              <div class="v2-chart-body">
                <div class="v2-y-axis"><span>${peak}</span><span>${Math.round(peak / 2)}</span><span>0</span></div>
                <div class="v2-bars-wrap">
                  <div class="v2-grid-lines"><span></span><span></span><span></span></div>
                  <div class="v2-bars" style="grid-template-columns:repeat(${adminChartMonths},1fr)">${barsHtml}</div>
                </div>
              </div>
              <div class="v2-chart-detail">
                <strong>${activeBar.label}/${activeBar.month.slice(2, 4)}:</strong> ${activeBar.total} đơn · ${activeBar.done} hoàn thành · ${activeBar.rest} đang/chờ
              </div>
              <div class="v2-chart-legend">
                <span><i style="background:var(--v2-accent)"></i>Hoàn thành (${doneInRange})</span>
                <span><i style="background:rgba(255,255,255,0.28)"></i>Đang chạy / Chờ (${totalInRange - doneInRange})</span>
              </div>
            </section>
            <div class="v2-kpi-row">
              <button type="button" class="v2-kpi v2-kpi-blue" data-v2-action="admin-page" data-id="approvals">
                <div class="v2-kpi-top"><span>Tổng đơn mẫu</span><span class="v2-tag v2-tag-blue">${s.orders.length}</span></div>
                <strong>${String(s.orders.length).padStart(2, '0')}</strong>
              </button>
              <button type="button" class="v2-kpi v2-kpi-amber" data-v2-action="admin-page" data-id="maintenance">
                <div class="v2-kpi-top"><span>Phiếu bảo trì</span><span class="v2-tag v2-tag-amber">${pendingMaint.length}</span></div>
                <strong>${String(pendingMaint.length).padStart(2, '0')}</strong>
              </button>
              <button type="button" class="v2-kpi v2-kpi-green" data-v2-action="admin-page" data-id="tickets">
                <div class="v2-kpi-top"><span>Ticket mở</span><span class="v2-tag v2-tag-green">${openTickets.length}</span></div>
                <strong>${String(openTickets.length).padStart(2, '0')}</strong>
              </button>
            </div>
          </div>
        </div>
        <div class="v2-bottom-row">
          <button type="button" class="v2-tile v2-card-light" data-v2-action="admin-page" data-id="approvals">
            <div class="v2-tile-top"><span class="v2-tile-ico">${icon('activity')}</span><span class="v2-pill-solid-blue">Chỉ đọc</span></div>
            <div><div class="v2-tile-title">Nhật ký & Hoạt động</div><div class="v2-tile-sub">${roles.snapshot().audit.length} thao tác Điều phối</div></div>
          </button>
          <button type="button" class="v2-tile v2-card-dark" data-v2-action="admin-page" data-id="tickets">
            <div class="v2-tile-top"><span class="v2-tile-ico">${icon('message')}</span><span class="v2-dot v2-dot-blue" title="Chỉ đọc" aria-label="Chỉ đọc"></span></div>
            <div><div class="v2-tile-title">Hồ sơ Ticket</div><div class="v2-tile-sub">${openTickets.length} sự cố đang theo dõi</div></div>
          </button>
          <button type="button" class="v2-tile v2-card-light" data-v2-action="admin-page" data-id="maintenance">
            <div class="v2-tile-top"><span class="v2-tile-ico">${icon('gear')}</span><span class="v2-pill-solid-amber">Kỹ thuật</span></div>
            <div><div class="v2-tile-title">Yêu cầu bảo trì</div><div class="v2-tile-sub">${pendingMaint.length} phiếu gửi System Admin</div></div>
          </button>
          <button type="button" class="v2-tile v2-card-dark" data-v2-action="admin-page" data-id="maintenance">
            <div class="v2-tile-top"><span class="v2-tile-ico">${icon('alert')}</span><span class="v2-dot v2-dot-amber" title="Cảnh báo" aria-label="Cảnh báo"></span></div>
            <div><div class="v2-tile-title">Cảnh báo hệ thống</div><div class="v2-tile-sub">${lockAlerts.length} thông báo khóa TK</div></div>
          </button>
        </div>
      </div>
      <aside class="v2-right-col">
        <div class="v2-clock">
          <div class="v2-clock-time">${currentClock()}</div>
          <div class="v2-clock-sub">Quản lý vận hành</div>
        </div>
        <div class="v2-rw-box">
          <div class="v2-rw-head"><span>Đơn chưa phân xe</span><span class="v2-rw-count">${pendingOrders.length} đơn chờ</span></div>
          ${pendingOrderRows}
        </div>
        <div class="v2-flt-row">
          <button type="button" class="v2-flt-btn active" data-gov="maintenance-new">${icon('gear')}<span>+ Bảo trì</span></button>
          <button type="button" class="v2-flt-btn" data-v2-action="admin-page" data-id="approvals">${icon('order')}<span>Nhật ký</span></button>
          <button type="button" class="v2-flt-btn" data-v2-action="admin-page" data-id="tickets">${icon('alert')}<span>Ticket (${openTickets.length})</span></button>
        </div>
        <div class="v2-action-card v2-card-light">
          <h4>Bảo trì & Thông báo khóa TK</h4>
          <div class="v2-action-l1">${lockAlerts[0] ? esc(lockAlerts[0].id) : 'Giám sát vận hành toàn công ty'}</div>
          <div class="v2-action-l2">${lockAlerts[0] ? esc(lockAlerts[0].text) : 'Phân quyền role do System Admin phụ trách'}</div>
          <button type="button" class="v2-action-btn" data-v2-action="admin-page" data-id="maintenance">Bảo trì & Yêu cầu đổi vai trò</button>
        </div>
      </aside>`;
  }

  function renderSystemAdminBento() {
    const rSnap = roles.snapshot();
    const gov = readGov();
    const activeUsers = (rSnap.users || []).filter((u) => !u.deleted && u.active);
    const pendingRecovery = (gov.recovery || []).filter((r) => r.status === 'pending');
    const pendingChanges = (gov.changes || []).filter((c) => ['pending', 'approved', 'designated'].includes(c.status));
    const failedJobs = (gov.jobs || []).filter((j) => j.status === 'failed');
    const logs = (rSnap.system || []).slice(0, 4);

    const services = [
      { name: 'GPS Taris API', tag: 'running', metric: 'Chu kỳ 10p', sub: 'Đồng bộ vị trí đội xe (mẫu)', foot: 'Trạng thái: Chưa nối API thật', page: 'connections' },
      { name: 'MongoDB chính', tag: 'completed', metric: 'Dữ liệu mẫu', sub: 'Lưu trữ đơn, chuyến và nhật ký', foot: 'Sao lưu định kỳ · Xem chẩn đoán', page: 'backup' },
      { name: 'Cloudflare Tunnel', tag: 'completed', metric: 'Zero Trust', sub: 'Đóng port inbound · Bảo vệ truy cập', foot: 'Đã chốt phương án · Chưa cấu hình', page: 'security' },
      { name: 'AI Đề xuất V1', tag: 'pending', metric: 'Điều phối duyệt', sub: 'Đề xuất xe · Không tự phân công', foot: 'Tác vụ lỗi mẫu: ' + failedJobs.length, page: 'controls' },
    ];

    const serviceCards = services
      .map(
        (sv) => `<button type="button" class="v2-sys-node" data-v2-action="system-page" data-id="${sv.page}">
          <div class="v2-sys-top">
            <span class="v2-tag v2-tag-${sv.tag === 'completed' ? 'green' : sv.tag === 'running' ? 'blue' : 'amber'}">${esc(sv.name)}</span>
            <span class="v2-item-sub">${esc(sv.metric)}</span>
          </div>
          <div class="v2-sys-sub">${esc(sv.sub)}</div>
          <div class="v2-sys-foot">${esc(sv.foot)}</div>
        </button>`
      )
      .join('');

    const logTag = (action) => {
      const a = String(action || '').toLowerCase();
      if (/cảnh báo|khóa|bất thường|lỗi|ip/.test(a)) return { cls: 'v2-tag-red', label: 'Cảnh báo' };
      if (/role|vai trò|quyền|duyệt/.test(a)) return { cls: 'v2-tag-amber', label: 'Quyền' };
      if (/sao lưu|backup/.test(a)) return { cls: 'v2-tag-green', label: 'Sao lưu' };
      if (/mật khẩu|mã|khôi phục/.test(a)) return { cls: 'v2-tag-blue', label: 'Khôi phục' };
      return { cls: 'v2-tag-blue', label: 'Nhật ký' };
    };
    const logRows =
      logs
        .map((l) => {
          const t = logTag(l.action);
          return `<button type="button" class="v2-list-item" data-v2-action="system-page" data-id="logs">
            <div class="v2-item-main">
              <div class="v2-item-title"><strong>${formatShortTime(l.at)}</strong><span>· ${esc(l.action)}</span></div>
              <div class="v2-item-sub">${esc(l.actor)} · ${esc(l.before || '—')} → ${esc(l.after || '—')}</div>
            </div>
            <span class="v2-tag ${t.cls}">${t.label}</span>
          </button>`;
        })
        .join('') || '<div class="v2-item-sub">Chưa có nhật ký thay đổi.</div>';

    v2Root.innerHTML = `
      <div class="v2-main">
        <div class="v2-top-grid">
          <section class="v2-hero v2-card-light">
            <div class="v2-hero-head">
              <h2>Giám sát kết nối & hạ tầng</h2>
              <span class="v2-hero-pill">Bản thử · 4 thành phần</span>
            </div>
            <div class="v2-sys-grid">${serviceCards}</div>
          </section>
          <div class="v2-mid-col">
            <section class="v2-mid-panel v2-card-dark">
              <div class="v2-card-hd">
                <div>
                  <h3>Nhật ký an ninh & thay đổi</h3>
                  <div class="v2-hd-sub">Ghi nhận người thực hiện, trước → sau</div>
                </div>
                <span class="v2-tag v2-tag-blue">${rSnap.system.length} mục</span>
              </div>
              <div class="v2-list">${logRows}</div>
            </section>
            <div class="v2-kpi-row">
              <button type="button" class="v2-kpi v2-kpi-blue" data-v2-action="system-page" data-id="accounts">
                <div class="v2-kpi-top"><span>Tài khoản</span><span class="v2-tag v2-tag-blue">${activeUsers.length}</span></div>
                <strong>${String(activeUsers.length).padStart(2, '0')}</strong>
              </button>
              <button type="button" class="v2-kpi v2-kpi-amber" data-v2-action="system-page" data-id="changes">
                <div class="v2-kpi-top"><span>Khôi phục TK/MK</span><span class="v2-tag v2-tag-amber">${pendingRecovery.length}</span></div>
                <strong>${String(pendingRecovery.length).padStart(2, '0')}</strong>
              </button>
              <button type="button" class="v2-kpi v2-kpi-red" data-v2-action="system-page" data-id="maintenance">
                <div class="v2-kpi-top"><span>Tác vụ lỗi</span><span class="v2-tag v2-tag-red">${failedJobs.length}</span></div>
                <strong>${String(failedJobs.length).padStart(2, '0')}</strong>
              </button>
            </div>
          </div>
        </div>
        <div class="v2-bottom-row">
          <button type="button" class="v2-tile v2-card-light" data-v2-action="system-page" data-id="accounts">
            <div class="v2-tile-top"><span class="v2-tile-ico">${icon('switch-account')}</span><span class="v2-pill-solid-amber">Nội bộ</span></div>
            <div><div class="v2-tile-title">Tài khoản & khôi phục</div><div class="v2-tile-sub">${activeUsers.length} tài khoản hoạt động</div></div>
          </button>
          <button type="button" class="v2-tile v2-card-dark" data-v2-action="system-page" data-id="changes">
            <div class="v2-tile-top"><span class="v2-tile-ico">${icon('layers')}</span><span class="v2-dot v2-dot-blue" title="Phân quyền" aria-label="Phân quyền"></span></div>
            <div><div class="v2-tile-title">Thay đổi quyền</div><div class="v2-tile-sub">${pendingChanges.length} yêu cầu đang theo dõi</div></div>
          </button>
          <button type="button" class="v2-tile v2-card-light" data-v2-action="system-page" data-id="connections">
            <div class="v2-tile-top"><span class="v2-tile-ico">${icon('pin')}</span><span class="v2-pill-solid-green">Kết nối</span></div>
            <div><div class="v2-tile-title">Đồng bộ GPS Taris</div><div class="v2-tile-sub">Chu kỳ 10 phút · Kiểm tra kết nối</div></div>
          </button>
          <button type="button" class="v2-tile v2-card-dark" data-v2-action="system-page" data-id="security">
            <div class="v2-tile-top"><span class="v2-tile-ico">${icon('alert')}</span><span class="v2-dot v2-dot-red" title="An ninh" aria-label="An ninh"></span></div>
            <div><div class="v2-tile-title">An ninh & nhật ký</div><div class="v2-tile-sub">Đối chiếu cảnh báo & bằng chứng</div></div>
          </button>
        </div>
      </div>
      <aside class="v2-right-col">
        <div class="v2-clock">
          <div class="v2-clock-time">${currentClock()}</div>
          <div class="v2-clock-sub">Quản trị hệ thống</div>
        </div>
        <div class="v2-rw-box">
          <div class="v2-rw-head"><span>Cảnh báo & tác vụ</span><span class="v2-rw-count">Trực tiếp</span></div>
          <button type="button" class="v2-q-item" data-v2-action="system-page" data-id="maintenance">
            <span class="v2-dot v2-dot-red"></span>
            <div><div class="v2-q-title">${failedJobs.length} tác vụ nền lỗi mẫu</div><div class="v2-q-sub">Mở trang Hỗ trợ & bảo trì ↗</div></div>
          </button>
          <button type="button" class="v2-q-item" data-v2-action="system-page" data-id="changes">
            <span class="v2-dot v2-dot-amber"></span>
            <div><div class="v2-q-title">${pendingRecovery.length} yêu cầu quên TK/MK · ${pendingChanges.length} duyệt quản trị</div><div class="v2-q-sub">Xác minh cấp mã 1 lần · Cấm tự duyệt quản trị</div></div>
          </button>
          <button type="button" class="v2-q-item" data-v2-action="system-page" data-id="security">
            <span class="v2-dot v2-dot-green"></span>
            <div><div class="v2-q-title">An ninh & nhật ký chỉ đọc</div><div class="v2-q-sub">Đối chiếu bằng chứng đăng nhập</div></div>
          </button>
        </div>
        <div class="v2-flt-row">
          <button type="button" class="v2-flt-btn active" data-gov="provision">${icon('switch-account')}<span>+ Cấp TK</span></button>
          <button type="button" class="v2-flt-btn" data-v2-action="system-page" data-id="changes">${icon('layers')}<span>Đổi quyền</span></button>
          <button type="button" class="v2-flt-btn" data-v2-action="system-page" data-id="security">${icon('alert')}<span>An ninh</span></button>
        </div>
        <div class="v2-action-card v2-card-light">
          <h4>Cấp tài khoản nội bộ</h4>
          <div class="v2-action-l1">Tài xế / Điều phối · Không cần Admin duyệt</div>
          <div class="v2-action-l2">Passkey riêng cho hai vai trò quản trị</div>
          <button type="button" class="v2-action-btn" data-v2-action="system-page" data-id="accounts">Mở Tài khoản & truy cập</button>
        </div>
      </aside>`;
  }

  // Đồng bộ thanh menu pill khi ẩn các tab trùng lặp để trang đang mở luôn đánh dấu chính xác
  function syncNavLabelsAndActive(role) {
    const params = new URLSearchParams(location.search);
    if (role === 'dispatch') {
      const isTickets = params.get('flow') === 'tickets';
      const p = params.get('page') || 'dispatch';
      const overviewBtn = document.querySelector('.sidebar nav button[data-page="Tổng quan"]');
      const dispatchBtn = document.querySelector('.sidebar nav button[data-page="Điều phối"]');
      const ticketsBtn = document.querySelector('.sidebar nav button[data-workflow-action="tickets"]');
      if (isTickets) {
        document.querySelectorAll('.sidebar nav button[data-page]').forEach((b) => {
          b.classList.remove('active');
          b.removeAttribute('aria-current');
        });
        ticketsBtn?.classList.add('active');
        ticketsBtn?.setAttribute('aria-current', 'page');
        const crumb = $('.crumb');
        if (crumb) crumb.innerHTML = `${icon('home')}<span>/</span>Sự cố & ticket`;
      } else {
        ticketsBtn?.classList.remove('active');
        ticketsBtn?.removeAttribute('aria-current');
        const pageLabels = {
          dispatch: 'Điều phối',
          overview: 'Điều phối',
          orders: 'Đơn hàng',
          fleet: 'Xe & tài xế',
          gps: 'GPS',
          reports: 'Báo cáo',
        };
        const targetLabel = pageLabels[p] || 'Điều phối';
        document.querySelectorAll('.sidebar nav button[data-page]').forEach((b) => {
          const isMatch = b.dataset.page === targetLabel;
          b.classList.toggle('active', isMatch);
          if (isMatch) b.setAttribute('aria-current', 'page');
          else b.removeAttribute('aria-current');
        });
        if (p === 'overview') {
          const crumb = $('.crumb');
          if (crumb) crumb.innerHTML = `${icon('home')}<span>/</span>Điều phối`;
        }
      }
    }
    if (role === 'admin') {
      const appBtn = document.getElementById('admin-nav-approvals');
      if (appBtn) {
        appBtn.title = 'Nhật ký & Hoạt động';
        const lbl = appBtn.querySelector('.nav-label');
        if (lbl) lbl.textContent = 'Nhật ký & Hoạt động';
      }
      if ((params.get('admin_page') || 'overview') === 'approvals' && params.get('flow') !== 'tickets') {
        const h1 = $('#role-view .page-heading h1');
        if (h1) h1.textContent = 'Nhật ký phê duyệt & Hoạt động';
        const crumb = $('.crumb');
        if (crumb) crumb.innerHTML = `${icon('home')}<span>/</span>NHẬT KÝ & HOẠT ĐỘNG`;
      }
    }
  }

  function sync() {
    const role = roles.role();
    const eligibleRole = !isRoleHome() && role !== 'driver';
    const activeDesktopV2 = uiStyle === 'v2' && isDesktop() && eligibleRole;
    const showBento = activeDesktopV2 && shouldShowBento();

    document.documentElement.classList.toggle('ui-v2-html', activeDesktopV2);
    if (activeDesktopV2) {
      document.documentElement.style.setProperty('background-color', 'var(--v2-bg-solid)', 'important');
      document.documentElement.style.setProperty('background-image', 'var(--v2-bg-grad)', 'important');
      document.documentElement.style.setProperty('background-attachment', 'fixed', 'important');
    } else {
      document.documentElement.style.removeProperty('background-color');
      document.documentElement.style.removeProperty('background-image');
      document.documentElement.style.removeProperty('background-attachment');
    }
    document.body.classList.toggle('ui-v2', activeDesktopV2);
    document.body.classList.toggle('ui-v2-bento-active', showBento);
    document.body.classList.remove('ui-v2-phone');
    v2Root.hidden = !showBento;

    if (activeDesktopV2) {
      syncNavLabelsAndActive(role);
    }

    if (!showBento) return;
    if (role === 'dispatch') renderDispatchBento();
    else if (role === 'admin') renderAdminBento();
    else if (role === 'admin_system') renderSystemAdminBento();
  }

  // Xử lý tương tác trên lưới Bento Mẫu 2: ủy quyền về đúng luồng hiện có của prototype
  v2Root.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-v2-action]');
    if (!btn) return;
    const action = btn.dataset.v2Action;
    const id = btn.dataset.id || '';

    if (action === 'map-in') {
      mapZoom = Math.min(1.5, +(mapZoom + 0.15).toFixed(2));
      sync();
      return;
    }
    if (action === 'map-out') {
      mapZoom = Math.max(1, +(mapZoom - 0.15).toFixed(2));
      sync();
      return;
    }
    if (action === 'select-vehicle') {
      selectedVehiclePlate = id;
      sync();
      return;
    }
    if (action === 'admin-months') {
      adminChartMonths = id === '12' ? 12 : 6;
      selectedAdminMonth = '';
      sync();
      return;
    }
    if (action === 'admin-bar') {
      selectedAdminMonth = id;
      sync();
      return;
    }
    if (action === 'go-page') {
      const map = { overview: 'Tổng quan', orders: 'Đơn hàng', dispatch: 'Điều phối', fleet: 'Xe & tài xế', gps: 'GPS', reports: 'Báo cáo' };
      const navBtn = document.querySelector(`.sidebar nav button[data-page="${map[id] || ''}"]`);
      navBtn?.click();
      return;
    }
    if (action === 'go-tickets') {
      document.querySelector('[data-workflow-action="tickets"]')?.click();
      return;
    }
    if (action === 'focus-order') {
      // Cập nhật trực tiếp selectedOrder trên state sống để không bị kẹt khi #dispatch-order chưa nạp option
      const s = api.snapshot();
      if (s && id) s.selectedOrder = id;
      const picker = $('#dispatch-order');
      if (picker && [...picker.options].some((o) => o.value === id)) {
        picker.value = id;
        picker.dispatchEvent(new Event('change', { bubbles: true }));
      } else {
        api.render?.();
      }
      sync();
      return;
    }
    if (action === 'dispatch-order') {
      const picker = $('#dispatch-order');
      if (picker && [...picker.options].some((o) => o.value === id)) {
        picker.value = id;
        picker.dispatchEvent(new Event('change', { bubbles: true }));
      }
      $('#assign')?.click();
      return;
    }
    if (action === 'pick-vehicle') {
      const s = api.snapshot();
      const pending = s.orders.filter((o) => o.status === 'pending');
      const active = pending.find((o) => o.id === s.selectedOrder) || pending[0];
      api.selectAssignmentVehicle(active?.id, id);
      setTimeout(sync, 20);
      return;
    }
    if (action === 'quick-assign') {
      const s = api.snapshot();
      const pending = s.orders.filter((o) => o.status === 'pending');
      const active = pending.find((o) => o.id === s.selectedOrder) || pending[0];
      if (api.selectedAssignmentPlate(active)) api.confirmAssignment(active.id);
      return;
    }
    if (action === 'admin-page') {
      const nav = document.querySelector(`.role-nav [data-workflow-action="admin-page"][data-id="${CSS.escape(id)}"]`);
      nav?.click();
      return;
    }
    if (action === 'system-page') {
      const nav = document.querySelector(`.role-nav [data-gov="system-page"][data-id="${CSS.escape(id)}"]`);
      nav?.click();
    }
  });

  // Bỏ focus ngay sau khi bấm chuột để :focus-within không giữ thanh menu mở sau khi chuyển trang
  document.addEventListener('click', (e) => {
    const sbBtn = e.target.closest('.sidebar a, .sidebar button');
    if (sbBtn && uiStyle === 'v2' && isDesktop() && e.detail > 0) {
      sbBtn.blur();
      document.getElementById('main')?.focus({ preventScroll: true });
      requestAnimationFrame(() => {
        if (document.activeElement instanceof HTMLElement && document.querySelector('.sidebar')?.contains(document.activeElement)) {
          document.activeElement.blur();
          document.getElementById('main')?.focus({ preventScroll: true });
        }
      });
    }
  });

  // Đồng bộ lại khi đổi vai trò, đổi trang, cập nhật dữ liệu mẫu hoặc thay đổi kích thước cửa sổ
  window.FleetUIStyle = { get: () => 'v2', set: saveStyle };
  const sidebarEl = document.querySelector('.sidebar');
  if (sidebarEl) {
    sidebarEl.addEventListener('mouseleave', () => {
      if (uiStyle === 'v2' && isDesktop() && document.activeElement instanceof HTMLElement && sidebarEl.contains(document.activeElement)) {
        document.activeElement.blur();
      }
    });
  }
  window.addEventListener('fleet:role-render', () => requestAnimationFrame(sync));
  window.addEventListener('fleet:render', () => requestAnimationFrame(sync));
  window.addEventListener('fleet:workflow-sync', () => requestAnimationFrame(sync));
  window.addEventListener('fleet:commit', () => requestAnimationFrame(sync));
  window.addEventListener('popstate', () => requestAnimationFrame(sync));
  window.addEventListener('resize', () => requestAnimationFrame(sync));

  sync();
})();
