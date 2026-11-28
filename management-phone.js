/* UI Phone dùng cùng dữ liệu mẫu với bản PC để thử bàn giao giữa các vai trò. */
(() => {
  'use strict';

  const phone = matchMedia('(max-width: 759px)');
  const root = document.createElement('section');
  root.id = 'management-phone';
  root.hidden = true;
  document.querySelector('#main').append(root);

  let activeRole = '';
  let activeScreen = '';
  let orderQuery = '';
  let orderStatusFilter = 'all';
  let transitionGeneration = 0;
  let transitionTimer = 0;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  const icon = name => `<svg aria-hidden="true"><use href="#${name}"/></svg>`;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const snapshot = () => window.FleetPreview.snapshot();
  const qtyText = o => (window.FleetPreview.qtyText ? window.FleetPreview.qtyText(o) : `${o?.quantity || 0} ${o?.unit || 'm³'}`);
  const readTickets = () => window.FleetWorkflow?.tickets?.() || [];
  const readGov = () => window.FleetGovernance?.snapshot?.() || { changes: [], recovery: [], maintenance: [], support: [], supportGrants: [], jobs: [] };
  const formatShortTime = iso => (iso ? new Date(iso).toLocaleTimeString('vi-VN', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit' }) : '—');
  const ticketWorkspace = () => '<div data-phone-ticket-workspace></div>';
  const themes = [
    ['light', 'Sáng'],
    ['dark', 'Tối'],
    ['amber', 'Đen hổ phách'],
    ['moss', 'Rêu Lime'],
  ];

  const roleConfig = {
    dispatch: {
      title: 'Tổng quan điều phối',
      subtitle: 'Điều phối',
      screens: ['overview', 'orders', 'assignment', 'more', 'new-order', 'fleet', 'gps', 'reports', 'tickets', 'evidence', 'help-recovery'],
      navigation: [
        ['overview', 'home', 'Tổng quan'],
        ['orders', 'order', 'Đơn hàng'],
        ['assignment', 'dispatch', 'Điều phối'],
        ['more', 'gear', 'Thêm'],
      ],
    },
    admin: {
      title: 'Tổng quan vận hành',
      subtitle: 'Quản lý vận hành',
      screens: ['overview', 'activity', 'fleet', 'more', 'gps', 'tickets', 'maintenance', 'reports', 'role-review'],
      navigation: [
        ['overview', 'home', 'Tổng quan'],
        ['activity', 'activity', 'Nhật ký'],
        ['fleet', 'truck', 'Đội xe'],
        ['more', 'gear', 'Thêm'],
      ],
    },
    admin_system: {
      title: 'Quản trị hệ thống',
      subtitle: 'Hệ thống',
      screens: ['overview', 'accounts', 'requests', 'more', 'tickets', 'recovery', 'connections', 'data', 'controls', 'backups', 'logs'],
      navigation: [
        ['overview', 'home', 'Tổng quan'],
        ['accounts', 'layers', 'Tài khoản'],
        ['requests', 'order', 'Yêu cầu'],
        ['more', 'gear', 'Thêm'],
      ],
    },
  };

  function currentRole() {
    const role = window.FleetRoles?.role();
    return Object.hasOwn(roleConfig, role) ? role : '';
  }

  function roleInUrl(role) {
    return role === 'admin_system' ? 'system_admin' : role;
  }

  function screenFromUrl(role) {
    const params = new URL(location.href).searchParams;
    const requested = params.get('phone_view') || (params.get('flow') === 'tickets' ? 'tickets' : '');
    // Chỉ mặc định overview khi URL không chỉ định màn hình; nếu có màn hình lạ thì chuyển sang trang 404.
    return requested || 'overview';
  }

  function glassCard(title, content, iconName = 'layers', className = '', headAction = '') {
    const heading = headAction
      ? `<div class="management-card-head"><h2>${icon(iconName)}${title}</h2>${headAction}</div>`
      : `<h2>${icon(iconName)}${title}</h2>`;
    return `<section class="management-card management-glass ${className}">
      ${heading}${content}
    </section>`;
  }

  function metric(label, value = '—') {
    return `<div><strong>${value}</strong><span>${label}</span></div>`;
  }

  function actionRow(screen, iconName, label, meta = 'Chưa kết nối') {
    return `<button type="button" class="management-row" data-management-screen="${screen}">
      <span class="management-row-icon">${icon(iconName)}</span><span>${label}<small>${meta}</small></span><b aria-hidden="true">›</b>
    </button>`;
  }

  function routeMap() {
    // Sơ đồ chỉ giúp nhận biết khu vực bản đồ; không thể hiện GPS hoặc vị trí xe giả.
    return `<div class="management-map" role="img" aria-label="Khung bản đồ đội xe chưa kết nối dữ liệu GPS">
      <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="360" height="190" class="management-map-ground"/>
        <g class="management-map-blocks"><path d="M7 8h72v55H7zM102 7h73v43h-73zM202 8h59v65h-59zM285 6h68v51h-68zM12 87h57v50H12zM92 75h72v61H92zM190 91h76v45h-76zM291 79h58v62h-58zM4 158h88v27H4zM116 153h69v31h-69zM212 151h53v34h-53zM289 156h67v28h-67z"/></g>
        <g class="management-map-roads"><path d="M-10 67 370 62M-10 145 370 148M84-10 90 210M178-10 183 210M274-10 278 210M-20 182 370 18M-20 14 370 173"/></g>
        <path class="management-map-river" d="M260-20c-28 55 38 53 8 101s-7 72 26 129"/>
      </svg>
      <span>Chưa kết nối bản đồ / GPS</span>
    </div>`;
  }

  function emptyPage(title, copy, iconName, back = 'more') {
    return `<section class="management-empty management-glass">
      <span class="management-empty-icon">${icon(iconName)}</span>
      <h1>${title}</h1><p>${copy}</p>
      <button type="button" data-management-screen="${back}">Quay lại</button>
    </section>`;
  }

  function adminOverview() {
    const s = snapshot();
    const rSnap = window.FleetRoles?.snapshot?.() || { audit: [] };
    const gov = readGov();
    const openTickets = readTickets().filter(t => t.status === 'open');
    const pendingOrders = s.orders.filter(o => o.status === 'pending');
    const activeCount = s.vehicles.filter(v => v.availability !== 'maintenance').length;
    const days = [...new Set(s.orders.map(o => o.day))].sort();
    const lastMonth = (days[days.length - 1] || '2026-11-16').slice(0, 7);
    const months = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(`${lastMonth}-01T00:00:00Z`);
      d.setUTCMonth(d.getUTCMonth() - 5 + i);
      return d.toISOString().slice(0, 7);
    });
    const series = months.map(m => ({ label: `T${Number(m.slice(5))}`, total: s.orders.filter(o => o.day.startsWith(m)).length }));
    const peak = Math.max(2, ...series.map(x => x.total));
    return `<div class="v2p-stack">
      <section class="v2p-card v2p-light v2p-act">
        <div class="v2p-act-top">
          <div><strong>Bản đồ đội xe (${activeCount} xe hoạt động)</strong><small>Xem bản đồ toàn công ty trên trang riêng</small></div>
          <button type="button" class="v2p-btn" data-management-screen="gps">Mở bản đồ</button>
        </div>
      </section>
      <div class="v2p-kpis">
        <div class="v2p-kpi v2-kpi-blue"><span>Tổng đơn</span><strong>${String(s.orders.length).padStart(2, '0')}</strong></div>
        <div class="v2p-kpi v2-kpi-amber"><span>Bảo trì</span><strong>${String((gov.maintenance || []).filter(m => m.status === 'approved').length).padStart(2, '0')}</strong></div>
        <div class="v2p-kpi v2-kpi-green"><span>Ticket mở</span><strong>${String(openTickets.length).padStart(2, '0')}</strong></div>
      </div>
      <section class="v2p-card v2p-dark v2p-sec">
        <div class="v2p-hd"><h3>Thống kê đơn 6 tháng (đơn)</h3><span class="v2-tag v2-tag-blue">Tổng ${s.orders.length}</span></div>
        <div class="v2p-bars">${series.map((x, idx) => `<div class="v2p-bcol ${idx === series.length - 1 ? 'act' : ''}"><b>${x.total}</b><div class="v2p-btr"><span style="height:${Math.max(Math.round((x.total / peak) * 100), x.total ? 16 : 6)}%"></span></div><i>${x.label}</i></div>`).join('')}</div>
      </section>
      <div class="v2p-pair">
        <button type="button" class="v2p-card v2p-light v2p-mini" data-management-screen="activity"><strong>Nhật ký Điều phối</strong><small>${rSnap.audit.length} thao tác chỉ đọc</small></button>
        <button type="button" class="v2p-card v2p-dark v2p-mini" data-management-screen="tickets"><strong>Ticket (chỉ đọc)</strong><small>${openTickets.length} sự cố đang mở</small></button>
      </div>
      <section class="v2p-card v2p-light v2p-act">
        <div class="v2p-act-top">
          <div><strong>Đơn chưa phân xe (${pendingOrders.length})</strong><small>${pendingOrders[0] ? `${esc(pendingOrders[0].id)} · ${esc(pendingOrders[0].material)}` : 'Không có đơn chờ'}</small></div>
          <button type="button" class="v2p-btn" data-management-screen="activity">Xem</button>
        </div>
      </section>
    </div>`;
  }

  function quickDispatchCard(s, focusOrder, readyVehicles) {
    const quickCandidates = focusOrder && window.FleetPreview.candidates ? window.FleetPreview.candidates(focusOrder) : readyVehicles;
    const chosenPlate = quickCandidates.some(v => v.plate === s.selectedVehicle) ? s.selectedVehicle : (quickCandidates[0]?.plate || '');
    return `<section class="v2p-card v2p-light v2p-act">
      <div class="v2p-act-top">
        <div><strong>Điều phối nhanh · ${esc(focusOrder?.id || '—')}</strong><small>${focusOrder ? `${esc(focusOrder.material)} · ${esc(focusOrder.from)} → ${esc(focusOrder.to)}` : 'Chưa có đơn chờ'}</small></div>
        <button type="button" class="v2-ai-chip" data-v2-action="ai-suggest" ${focusOrder ? '' : 'disabled'}>${icon('spark')}Đề xuất AI</button>
      </div>
      <div class="v2p-ai-row">
        ${quickCandidates.slice(0, 3).map(v => {
          const isChosen = chosenPlate === v.plate;
          return `<button type="button" class="v2p-veh" data-v2-action="pick-vehicle" data-id="${esc(v.plate)}" aria-pressed="${isChosen}">${esc(v.plate)}</button>`;
        }).join('') || '<span class="v2-item-sub">Chưa có xe phù hợp</span>'}
        <button type="button" class="v2p-btn" data-v2-action="quick-assign" ${focusOrder && chosenPlate ? '' : 'disabled'}>Duyệt</button>
      </div>
    </section>`;
  }

  function dispatchOverview() {
    const s = snapshot();
    const pendingOrders = s.orders.filter(o => o.status === 'pending');
    const activeOrders = s.orders.filter(o => ['assigned', 'running'].includes(o.status));
    const readyVehicles = s.vehicles.filter(v => v.availability === 'ready' && !activeOrders.some(o => o.plate === v.plate));
    const activeCount = s.vehicles.filter(v => v.availability !== 'maintenance').length;
    const focusOrder = pendingOrders.find(o => o.id === s.selectedOrder) || pendingOrders[0];
    const v0 = readyVehicles[0] || s.vehicles[0];
    const vWarn = s.vehicles.find(v => v.gps === 'stale' || v.gps === 'offline') || s.vehicles[1] || s.vehicles[0];
    const st0 = v0 && activeOrders.some(o => o.plate === v0.plate) ? 'Đang chạy' : v0?.availability === 'maintenance' ? 'Bảo trì' : 'Sẵn sàng nhận đơn';
    const st1 = vWarn?.gps === 'offline' ? 'Mất tín hiệu GPS' : vWarn?.gps === 'stale' ? 'Cần kiểm tra GPS' : 'Có tín hiệu GPS';
    return `<div class="v2p-stack">
      <section class="v2p-card v2p-light v2p-act">
        <div class="v2p-act-top">
          <div><strong>Bản đồ đội xe (${activeCount} xe hoạt động)</strong><small>Xem vị trí và tuyến đường trên trang bản đồ riêng</small></div>
          <button type="button" class="v2p-btn" data-management-screen="gps">Mở bản đồ</button>
        </div>
      </section>
      <div class="v2p-kpis">
        <div class="v2p-kpi v2-kpi-amber"><span>Chờ xe</span><strong>${String(pendingOrders.length).padStart(2, '0')}</strong></div>
        <div class="v2p-kpi v2-kpi-blue"><span>Đang chạy</span><strong>${String(activeOrders.length).padStart(2, '0')}</strong></div>
        <div class="v2p-kpi v2-kpi-green"><span>Sẵn sàng</span><strong>${String(readyVehicles.length).padStart(2, '0')}</strong></div>
      </div>
      <section class="v2p-card v2p-dark v2p-sec">
        <div class="v2p-hd"><h3>Hàng chờ phân xe</h3><span class="v2-tag v2-tag-amber">${pendingOrders.length} đơn</span></div>
        <div class="v2p-list">${
          pendingOrders.slice(0, 2).map(o => `<button type="button" class="v2p-row" data-v2-action="focus-order" data-id="${esc(o.id)}" aria-pressed="${focusOrder?.id === o.id}">
            <div><strong>${esc(o.id)} · ${esc(o.material)} (${esc(qtyText(o))})</strong><small>${esc(o.from)} → ${esc(o.to)}</small></div>
            <span class="v2-tag v2-tag-amber">Chờ xe</span>
          </button>`).join('') || '<div class="v2-item-sub">Chưa có đơn chờ phân xe.</div>'
        }</div>
      </section>
      <div class="v2p-pair">
        <div class="v2p-card v2p-light v2p-mini"><strong>${esc(v0?.plate || '—')}</strong><small>${esc(st0)}</small></div>
        <div class="v2p-card v2p-dark v2p-mini"><strong>${esc(vWarn?.plate || '—')}</strong><small>${esc(st1)}</small></div>
      </div>
      ${quickDispatchCard(s, focusOrder, readyVehicles)}
    </div>`;
  }

  // Dùng chung thanh tìm kiếm + lọc trạng thái đơn cho cả Điều phối (Đơn hàng) và Admin (Tra cứu đơn).
  function filteredOrdersView(titlePrefix, headAction = '', dispatch = false) {
    const all = snapshot().orders;
    const q = orderQuery.trim().toLocaleLowerCase('vi');
    const filtered = all.filter(o => {
      if (orderStatusFilter !== 'all' && o.status !== orderStatusFilter) return false;
      if (!q) return true;
      return [o.id, o.material, o.from, o.to, o.plate || ''].join(' ').toLocaleLowerCase('vi').includes(q);
    });
    const toolbar = `<div class="phone-order-filters">
      <input type="search" data-phone-order-query value="${esc(orderQuery)}" placeholder="Tìm mã đơn, vật liệu, tuyến, xe…" aria-label="Tìm đơn hàng">
      <select data-phone-order-status aria-label="Lọc trạng thái đơn">
        <option value="all" ${orderStatusFilter === 'all' ? 'selected' : ''}>Tất cả (${all.length})</option>
        <option value="pending" ${orderStatusFilter === 'pending' ? 'selected' : ''}>Chờ phân xe</option>
        <option value="assigned" ${orderStatusFilter === 'assigned' ? 'selected' : ''}>Đã phân công</option>
        <option value="running" ${orderStatusFilter === 'running' ? 'selected' : ''}>Đang chạy</option>
        <option value="completed" ${orderStatusFilter === 'completed' ? 'selected' : ''}>Hoàn thành</option>
      </select>
    </div>`;
    return glassCard(`${titlePrefix} (${filtered.length})`, toolbar + orderRows(filtered, dispatch), 'order', '', headAction);
  }

  function dispatchOrders() {
    return filteredOrdersView('Đơn hàng', '<button type="button" class="primary" data-action="new-order">Tiếp nhận đơn</button>', true);
  }

  function orderRows(orders, dispatch = false) {
    const labels = window.FleetPreview.labels;
    return orders.map(o => `<div class="role-row"><div><strong>${esc(o.id)} · ${esc(o.material)}</strong><small>${esc(o.from)} → ${esc(o.to)}</small></div><span class="badge" data-status="${esc(o.status)}">${esc(labels[o.status])}</span>${dispatch && ['assigned', 'running'].includes(o.status) ? `<button type="button" class="secondary" data-workflow-action="trip-review" data-id="${esc(o.id)}">Kiểm chuyến</button>` : ''}</div>`).join('') || '<p>Chưa có đơn phù hợp.</p>';
  }

  function dispatchAssignment() {
    const api = window.FleetPreview;
    const { orders } = snapshot();
    const forms = orders.filter(o => o.status === 'pending').map(o => {
      const options = api.candidates(o);
      return `<form class="role-form" data-phone-assignment="${esc(o.id)}"><strong>${esc(o.id)} · ${esc(o.material)}</strong>${options.length ? `<label>Xe đủ điều kiện<select name="plate" required><option value="">Chọn xe</option>${options.map(v => `<option value="${esc(v.plate)}">${esc(v.plate)} · ${esc(v.type)}</option>`).join('')}</select></label><button class="secondary" type="submit">Xem phân công</button>` : '<p>Chưa có xe đủ điều kiện.</p>'}</form>`;
    });
    return glassCard('Chờ phân xe', forms.join('') || '<p>Chưa có đơn chờ phân xe.</p>', 'truck') + glassCard('Chuyến đang theo dõi', orderRows(orders.filter(o => ['assigned', 'running'].includes(o.status)), true), 'order');
  }

  function dispatchMore() {
    const openTickets = window.FleetWorkflow.tickets().filter(t => t.status === 'open').length;
    return glassCard('Chức năng Điều phối', `<div class="management-rows">${actionRow('evidence', 'camera', 'Bằng chứng 2 đầu & Ngoại lệ', 'Kiểm ảnh & duyệt hoàn thành')}${actionRow('tickets', 'alert', 'Khẩn cấp & Ticket 2 chiều', `${openTickets} ticket đang mở`)}${actionRow('help-recovery', 'switch-account', 'Hỗ trợ gửi quên mật khẩu', 'Gửi hàng chờ System Admin')}${actionRow('fleet', 'truck', 'Xe & tài xế (Ben/Cẩu/Đầu kéo)', `${snapshot().vehicles.length} xe`)}${actionRow('gps', 'pin', 'Theo dõi GPS Taris', 'Chu kỳ 10 phút')}${actionRow('reports', 'chart', 'Báo cáo tháng', 'Tách viên / kg / m³')}</div>`, 'gear');
  }

  function dispatchScreen(screen) {
    if (screen === 'overview') return dispatchOverview();
    if (screen === 'orders') return dispatchOrders();
    if (screen === 'new-order') return glassCard('Tiếp nhận đơn', '<button type="button" class="primary" data-action="new-order">Mở biểu mẫu</button>', 'order');
    if (screen === 'assignment') return dispatchAssignment();
    if (screen === 'tickets') return ticketWorkspace();
    if (screen === 'evidence') return glassCard('Kiểm bằng chứng', orderRows(snapshot().orders.filter(o => ['assigned', 'running'].includes(o.status)), true), 'camera');
    if (screen === 'gps') {
      const s = snapshot();
      const pendingOrders = s.orders.filter(o => o.status === 'pending');
      const activeOrders = s.orders.filter(o => ['assigned', 'running'].includes(o.status));
      const readyVehicles = s.vehicles.filter(v => v.availability === 'ready' && !activeOrders.some(o => o.plate === v.plate));
      const focusOrder = pendingOrders.find(o => o.id === s.selectedOrder) || pendingOrders[0];
      return `<div class="v2p-stack">
        ${glassCard('Bản đồ đội xe & GPS', routeMap(), 'pin', 'management-map-card')}
        ${quickDispatchCard(s, focusOrder, readyVehicles)}
        <section class="v2p-card v2p-light v2p-act">
          <div class="v2p-act-top">
            <div><strong>Trang Điều phối đầy đủ</strong><small>${pendingOrders.length} đơn đang chờ phân xe</small></div>
            <button type="button" class="v2p-btn" data-management-screen="assignment">Điều phối xe</button>
          </div>
        </section>
        ${glassCard('Trạng thái kết nối', '<p class="management-copy">Chưa có nguồn GPS Taris (chu kỳ 10 phút) để hiển thị xe hoặc hành trình.</p>', 'activity')}
      </div>`;
    }
    if (screen === 'help-recovery') {
      const rec = readGov().recovery || [];
      const rows = rec.map(r => `<div class="role-row"><div><strong>${esc(r.id)} · ${esc(r.target || 'Tài khoản')}</strong><small>${r.kind === 'username' ? 'Quên tên TK' : 'Quên mật khẩu'} · ${esc(r.submittedBy || 'Điều phối')}</small></div><span class="badge" data-status="${r.status === 'done' ? 'completed' : 'pending'}">${r.status === 'done' ? 'Đã cấp mã' : 'Chờ System Admin'}</span></div>`).join('');
      return glassCard('Hỗ trợ gửi quên mật khẩu', `<button type="button" class="primary" data-workflow-action="help-recovery">Gửi yêu cầu mới</button>${rows || '<p class="management-copy management-card-note">Chưa có yêu cầu khôi phục nào.</p>'}`, 'switch-account');
    }
    if (screen === 'fleet') {
      const s = snapshot();
      const activeOrders = s.orders.filter(o => ['assigned', 'running'].includes(o.status));
      const rows = s.vehicles.map(v => {
        const drv = s.drivers.find(d => d.id === v.driverId);
        const active = activeOrders.find(o => o.plate === v.plate);
        const st = active ? `Đang chạy ${active.id}` : v.availability === 'maintenance' ? 'Bảo trì' : v.availability === 'awaiting_check' ? 'Chờ duyệt sẵn sàng' : 'Sẵn sàng';
        const badgeKey = active ? 'running' : v.availability === 'maintenance' ? 'neutral' : v.availability === 'awaiting_check' ? 'pending' : 'completed';
        return `<div class="role-row"><div><strong>${esc(v.plate)} · ${esc(v.type)}</strong><small>${esc(drv?.name || 'Chưa gắn tài xế')} · ${esc(v.capacityText || '')}</small></div><span class="badge" data-status="${badgeKey}">${esc(st)}</span></div>`;
      }).join('');
      return glassCard(`Xe & tài xế (${s.vehicles.length})`, rows || '<p class="management-copy">Chưa có dữ liệu xe.</p>', 'truck');
    }
    if (screen === 'reports') {
      const orders = snapshot().orders;
      const done = orders.filter(o => o.status === 'completed').length;
      const running = orders.filter(o => ['assigned', 'running'].includes(o.status)).length;
      const pending = orders.filter(o => o.status === 'pending').length;
      return glassCard('Báo cáo đơn hàng mẫu', `<div class="management-metrics">${metric('Hoàn thành', done)}${metric('Đang chạy', running)}${metric('Chờ xe', pending)}</div>` + orderRows(orders), 'chart');
    }
    if (screen === 'more') return dispatchMore();
    if (screen === 'maintenance') {
      const gov = readGov();
      const maint = gov.maintenance || [];
      const support = gov.support || [];
      const maintRows = maint.map(r => `<div class="role-row"><div><strong>${esc(r.id)} · ${esc(r.target || 'Hệ thống')}</strong><small>${esc(r.text)} · ${esc(r.requestedBy || r.by || 'Admin')}</small></div><span class="badge" data-status="${r.status === 'done' ? 'completed' : 'pending'}">${r.status === 'done' ? 'Hoàn thành' : r.status === 'escalated' ? 'Đã chuyển dev' : 'Chờ System Admin'}</span></div>`).join('');
      const supRows = support.map(x => `<div class="role-row"><div><strong>${esc(x.id)}</strong><small>${esc(x.text)}</small></div></div>`).join('');
      return glassCard(`Yêu cầu bảo trì (${maint.length})`, `<button type="button" class="primary" data-role-action="request-new">Tạo yêu cầu bảo trì</button>${maintRows || '<p class="management-copy management-card-note">Chưa có yêu cầu bảo trì.</p>'}`, 'gear')
        + glassCard(`Thông báo khóa TK & bảo mật (${support.length})`, supRows || '<p class="management-copy">Chưa có thông báo.</p>', 'alert');
    }
    const pages = {
      assignment: ['Điều phối', 'Đơn chờ và xe đủ điều kiện (công bằng trước, tuyến sau) sẽ hiển thị khi kết nối dịch vụ.', 'truck', 'overview'],
      'new-order': ['Tiếp nhận đơn từ Sale', 'Biểu mẫu tiếp nhận (nhóm ưu tiên, đơn vị viên/kg/m³, ≤100 km) cần nguồn lưu phía máy chủ.', 'order', 'orders'],
      evidence: ['Bằng chứng 2 đầu & Ngoại lệ', 'Đối chiếu ảnh đầu nhận + đầu giao, duyệt hoàn thành, xác nhận xe sẵn sàng hoặc điều xe hỗ trợ khi xe hư.', 'camera', 'more'],
      tickets: ['Khẩn cấp 1 nút & Ticket', 'Tiếp nhận ảnh Khẩn cấp tự chụp từ tài xế, trao đổi 2 chiều và đóng hồ sơ chỉ đọc.', 'alert', 'more'],
      'help-recovery': ['Hỗ trợ gửi quên mật khẩu', 'Điều phối hỗ trợ gửi yêu cầu lên hàng chờ System Admin; không xác minh hay cấp mã thay System Admin.', 'switch-account', 'more'],
      fleet: ['Xe & tài xế', 'Danh sách xe (Ben / Cẩu / Đầu kéo / Dự phòng) và tài xế chưa được kết nối.', 'truck', 'more'],
      reports: ['Báo cáo', 'Số liệu báo cáo tách theo đơn vị viên / kg / m³ sẽ hiển thị khi có nguồn dữ liệu.', 'chart', 'more'],
    };
    return emptyPage(...pages[screen]);
  }

  function adminFleet() {
    const s = snapshot();
    const activeOrders = s.orders.filter(o => ['assigned', 'running'].includes(o.status));
    const rows = s.vehicles.map(v => {
      const drv = s.drivers.find(d => d.id === v.driverId);
      const active = activeOrders.find(o => o.plate === v.plate);
      const st = active ? `Đang chạy ${active.id}` : v.availability === 'maintenance' ? 'Bảo trì' : v.availability === 'awaiting_check' ? 'Chờ duyệt sẵn sàng' : 'Sẵn sàng';
      const badgeKey = active ? 'running' : v.availability === 'maintenance' ? 'neutral' : v.availability === 'awaiting_check' ? 'pending' : 'completed';
      return `<div class="role-row"><div><strong>${esc(v.plate)} · ${esc(v.type)}</strong><small>${esc(drv?.name || 'Chưa gắn tài xế')} · GPS: ${esc(v.gps || '—')}</small></div><span class="badge" data-status="${badgeKey}">${esc(st)}</span></div>`;
    }).join('');
    return glassCard(`Danh sách đội xe (${s.vehicles.length})`, rows || '<p class="management-copy">Chưa có dữ liệu xe.</p>', 'truck');
  }

  function adminMap() {
    return `${glassCard('Bản đồ đội xe', routeMap(), 'pin', 'management-map-card')}${glassCard('Trạng thái kết nối', '<p class="management-copy">Chưa có nguồn GPS để hiển thị xe hoặc thời gian cập nhật.</p>', 'activity')}`;
  }

  function adminMore() {
    return glassCard('Chức năng quản lý', `<div class="management-rows">${actionRow('gps', 'pin', 'Bản đồ đội xe', 'Chỉ đọc')}${actionRow('reports', 'chart', 'Tra cứu đơn mẫu', 'Chỉ đọc')}${actionRow('tickets', 'alert', 'Hồ sơ Ticket', 'Chỉ đọc')}${actionRow('role-review', 'switch-account', 'Yêu cầu đổi vai trò', 'Chỉ đọc')}${actionRow('maintenance', 'gear', 'Yêu cầu bảo trì & Khóa TK')}</div>`, 'gear');
  }

  function adminScreen(screen) {
    if (screen === 'overview') return adminOverview();
    if (screen === 'fleet') return adminFleet();
    if (screen === 'gps') return adminMap();
    if (screen === 'more') return adminMore();
    if (screen === 'tickets') return ticketWorkspace();
    if (screen === 'role-review') return glassCard('Yêu cầu đổi vai trò', `<button type="button" class="primary" data-phone-propose-role>Tạo yêu cầu đổi vai trò</button>` + window.FleetGovernance.adminRoleReview(), 'switch-account');
    if (screen === 'reports') return filteredOrdersView('Tra cứu đơn mẫu');
    if (screen === 'activity') return glassCard('Nhật ký vận hành', snapshot().activity.map(a => `<div class="role-row"><div><strong>${esc(a.text)}</strong><small>${esc(a.actor)} · ${esc(a.detail)}</small></div></div>`).join('') || '<p>Chưa có hoạt động.</p>', 'activity');
    if (screen === 'maintenance') {
      const gov = readGov();
      const maint = gov.maintenance || [];
      const support = gov.support || [];
      const maintRows = maint.map(r => `<div class="role-row"><div><strong>${esc(r.id)} · ${esc(r.target || 'Hệ thống')}</strong><small>${esc(r.text)} · ${esc(r.requestedBy || r.by || 'Admin')}</small></div><span class="badge" data-status="${r.status === 'done' ? 'completed' : 'pending'}">${r.status === 'done' ? 'Hoàn thành' : r.status === 'escalated' ? 'Đã chuyển dev' : 'Chờ System Admin'}</span></div>`).join('');
      const supRows = support.map(x => `<div class="role-row"><div><strong>${esc(x.id)}</strong><small>${esc(x.text)}</small></div></div>`).join('');
      return glassCard(`Yêu cầu bảo trì (${maint.length})`, `<button type="button" class="primary" data-role-action="request-new">Tạo yêu cầu bảo trì</button>${maintRows || '<p class="management-copy management-card-note">Chưa có yêu cầu bảo trì.</p>'}`, 'gear')
        + glassCard(`Thông báo khóa TK & bảo mật (${support.length})`, supRows || '<p class="management-copy">Chưa có thông báo.</p>', 'alert');
    }
    const pages = {
      activity: ['Nhật ký hoạt động Điều phối', 'Lịch sử phân công và hoàn thành của Điều phối viên (chỉ đọc). Admin không duyệt phân công hay đổi role tài khoản.', 'activity', 'overview'],
      reports: ['Báo cáo 6T/12T & Tra cứu đơn', 'Thống kê đơn theo tháng và tra cứu toàn công ty (chỉ đọc, không suy ra doanh thu).', 'chart', 'more'],
      tickets: ['Hồ sơ Ticket (Chỉ đọc)', 'Admin xem toàn bộ hội thoại và hồ sơ sự cố ở chế độ chỉ đọc.', 'alert', 'more'],
      maintenance: ['Yêu cầu bảo trì & Khóa TK', 'Gửi yêu cầu bảo trì sang System Admin và nhận thông báo khóa tài khoản khẩn cấp.', 'gear', 'more'],
    };
    return emptyPage(...pages[screen]);
  }

  function systemOverview() {
    const rSnap = window.FleetRoles?.snapshot?.() || { users: [], system: [] };
    const gov = readGov();
    const activeUsers = (rSnap.users || []).filter(u => !u.deleted && u.active);
    const pendingChanges = (gov.changes || []).filter(c => ['pending', 'approved', 'designated'].includes(c.status));
    const failedJobs = (gov.jobs || []).filter(j => j.status === 'failed');
    return `<div class="v2p-stack">
      <section class="v2p-card v2p-light v2p-hero">
        <div class="v2p-hd"><h2>Giám sát hạ tầng</h2><span class="v2p-pill">Bản thử · 4 phần</span></div>
        <div class="v2p-sys-2x2">
          <div class="v2p-sys-tile"><span class="v2-tag v2-tag-blue">GPS Taris</span><b>Chu kỳ 10p</b><small>Chưa nối API thật</small></div>
          <div class="v2p-sys-tile"><span class="v2-tag v2-tag-green">MongoDB</span><b>Dữ liệu mẫu</b><small>Sao lưu định kỳ</small></div>
          <div class="v2p-sys-tile"><span class="v2-tag v2-tag-green">Cloudflare</span><b>Zero Trust</b><small>Đã chốt · Chưa cấu hình</small></div>
          <div class="v2p-sys-tile"><span class="v2-tag v2-tag-amber">AI V1</span><b>Chờ duyệt</b><small>Lỗi mẫu: ${failedJobs.length}</small></div>
        </div>
      </section>
      <div class="v2p-kpis">
        <div class="v2p-kpi v2-kpi-blue"><span>Tài khoản</span><strong>${String(activeUsers.length).padStart(2, '0')}</strong></div>
        <div class="v2p-kpi v2-kpi-amber"><span>Đổi quyền</span><strong>${String(pendingChanges.length).padStart(2, '0')}</strong></div>
        <div class="v2p-kpi v2-kpi-red"><span>Tác vụ lỗi</span><strong>${String(failedJobs.length).padStart(2, '0')}</strong></div>
      </div>
      <section class="v2p-card v2p-dark v2p-sec">
        <div class="v2p-hd"><h3>Nhật ký an ninh & thay đổi</h3><span class="v2-tag v2-tag-blue">${rSnap.system.length} mục</span></div>
        <div class="v2p-list">${(rSnap.system || []).slice(0, 2).map(l => `<div class="v2p-row"><div><strong>${formatShortTime(l.at)} · ${esc(l.action)}</strong><small>${esc(l.actor)} · ${esc(l.before || '—')} → ${esc(l.after || '—')}</small></div><span class="v2-tag v2-tag-blue">Log</span></div>`).join('')}</div>
      </section>
      <div class="v2p-pair">
        <div class="v2p-card v2p-light v2p-mini"><strong>Tài khoản nội bộ</strong><small>${activeUsers.length} đang hoạt động</small></div>
        <div class="v2p-card v2p-dark v2p-mini"><strong>Passkey quản trị</strong><small>Admin & System Admin</small></div>
      </div>
      <section class="v2p-card v2p-light v2p-act">
        <div class="v2p-act-top">
          <div><strong>Quản lý tài khoản & khôi phục</strong><small>Cấp tài khoản thường · Không cần Admin duyệt</small></div>
          <button type="button" class="v2p-btn" data-management-screen="accounts">Mở</button>
        </div>
      </section>
    </div>`;
  }

  function systemMore() {
    return glassCard('Chức năng hệ thống', `<div class="management-rows">${actionRow('tickets', 'message', 'Kênh ticket')}${actionRow('recovery', 'order', 'Khôi phục truy cập')}${actionRow('connections', 'gear', 'Kết nối dịch vụ')}${actionRow('data', 'layers', 'Quản lý dữ liệu')}${actionRow('controls', 'chart', 'Điều khiển hệ thống')}${actionRow('backups', 'copy', 'Sao lưu')}${actionRow('logs', 'activity', 'Nhật ký hệ thống')}</div>`, 'gear');
  }

  function systemScreen(screen) {
    if (screen === 'overview') return systemOverview();
    if (screen === 'more') return systemMore();
    if (screen === 'tickets') return ticketWorkspace();
    const rSnap = window.FleetRoles?.snapshot?.() || { users: [], system: [] };
    const gov = readGov();
    const roleNames = { dispatch: 'Điều phối', admin: 'Quản lý vận hành', admin_system: 'Quản trị hệ thống', driver: 'Tài xế' };
    if (screen === 'accounts') {
      const activeUsers = (rSnap.users || []).filter(u => !u.deleted);
      const rows = activeUsers.map(u => {
        const canEdit = u.id !== 'U4';
        const canSwitchRole = canEdit && u.role !== 'admin_system';
        const actions = canEdit ? `<div class="management-row-actions">
          ${canSwitchRole ? `<button type="button" class="management-action-btn" data-gov="role-request" data-id="${esc(u.id)}">Đổi vai trò</button>` : ''}
          <button type="button" class="management-action-btn" data-gov="lock" data-id="${esc(u.id)}">${u.active ? 'Khóa TK' : 'Mở khóa'}</button>
        </div>` : '';
        return `<div class="role-row"><div class="management-row-body"><div class="management-row-head"><strong>${esc(u.name)}</strong><span class="badge" data-status="${u.active ? 'completed' : 'pending'}">${u.active ? 'Hoạt động' : 'Vô hiệu hóa'}</span></div><small>${esc(u.username || u.id)} · ${esc(roleNames[u.role] || u.role)} · ${esc(u.authMethod || 'Mật khẩu')}</small>${actions}</div></div>`;
      }).join('');
      return glassCard(`Tài khoản & quyền (${activeUsers.length})`, `<button type="button" class="primary" data-workflow-action="provision">Cấp tài khoản</button>${rows || '<p class="management-copy">Chưa có tài khoản mẫu.</p>'}`, 'layers');
    }
    if (screen === 'requests') {
      const maint = gov.maintenance || [];
      const changes = gov.changes || [];
      const maintRows = maint.map(r => {
        const actionBtn = r.status === 'approved' ? `<div class="management-row-actions"><button type="button" class="management-action-btn is-accent" data-gov="maintain" data-id="${esc(r.id)}">Xử lý</button></div>` : '';
        return `<div class="role-row"><div class="management-row-body"><div class="management-row-head"><strong>${esc(r.id)} · ${esc(r.target || 'Hệ thống')}</strong><span class="badge" data-status="${r.status === 'done' ? 'completed' : 'pending'}">${r.status === 'done' ? 'Hoàn thành' : r.status === 'escalated' ? 'Đã chuyển dev' : 'Chờ xử lý'}</span></div><small>${esc(r.text)} · ${esc(r.requestedBy || r.by || 'Admin')}</small>${actionBtn}</div></div>`;
      }).join('');
      const changeStatus = { designated: 'Chờ duyệt', done: 'Đã thực hiện', rejected: 'Đã từ chối', pending: 'Chờ System Admin', approved: 'Đã duyệt', applied: 'Đã áp dụng' };
      const changeRows = changes.map(c => {
        const canAct = c.userId && c.userId !== 'U4' && !['done', 'rejected', 'applied'].includes(c.status);
        const actionBtn = canAct ? `<div class="management-row-actions"><button type="button" class="management-action-btn is-accent" data-gov="role-request" data-id="${esc(c.userId)}">Đổi vai trò</button></div>` : '';
        return `<div class="role-row"><div class="management-row-body"><div class="management-row-head"><strong>${esc(c.id)} · ${esc(c.name || 'Đổi vai trò')}</strong><span class="badge" data-status="${c.status === 'done' || c.status === 'applied' ? 'completed' : c.status === 'rejected' ? 'neutral' : 'pending'}">${esc(changeStatus[c.status] || 'Chờ xử lý')}</span></div><small>${esc(roleNames[c.before] || c.before || '—')} → ${esc(roleNames[c.after] || c.after || '—')}${c.reason ? ` · ${esc(c.reason)}` : ''}</small>${actionBtn}</div></div>`;
      }).join('');
      return glassCard(`Yêu cầu bảo trì (${maint.length})`, maintRows || '<p class="management-copy">Chưa có yêu cầu bảo trì.</p>', 'gear')
        + glassCard(`Yêu cầu đổi vai trò (${changes.length})`, changeRows || '<p class="management-copy">Chưa có yêu cầu đổi vai trò.</p>', 'switch-account');
    }
    if (screen === 'recovery') {
      const list = gov.recovery || [];
      const rows = list.map(r => {
        const actionBtns = r.status === 'pending' ? `<div class="management-row-actions"><button type="button" class="management-action-btn is-accent" data-gov="recovery-approve" data-id="${esc(r.id)}">Duyệt</button><button type="button" class="management-action-btn" data-gov="recovery-reject" data-id="${esc(r.id)}">Từ chối</button></div>` : '';
        return `<div class="role-row"><div class="management-row-body"><div class="management-row-head"><strong>${esc(r.id)} · ${esc(r.target || r.username || r.name || 'Tài khoản')}</strong><span class="badge" data-status="${r.status === 'done' ? 'completed' : 'pending'}">${r.status === 'done' ? 'Đã cấp mã' : 'Chờ xác minh'}</span></div><small>${r.kind === 'username' ? 'Quên tên TK' : 'Quên mật khẩu'} · ${esc(r.submittedBy || 'Hàng chờ System Admin')} · ${formatShortTime(r.at)}</small>${actionBtns}</div></div>`;
      }).join('');
      return glassCard(`Khôi phục truy cập (${list.length})`, rows || '<p class="management-copy">Hiện không có yêu cầu khôi phục nào trong hàng chờ.</p>', 'order');
    }
    if (screen === 'connections') {
      return glassCard('Kết nối dịch vụ (mẫu)', `<div class="v2p-sys-2x2">
        <div class="v2p-sys-tile"><span class="v2-tag v2-tag-blue">GPS Taris</span><b>Chu kỳ 10p</b><small>Chưa nối API thật</small></div>
        <div class="v2p-sys-tile"><span class="v2-tag v2-tag-green">MongoDB</span><b>Dữ liệu mẫu</b><small>Đang dùng localStorage</small></div>
        <div class="v2p-sys-tile"><span class="v2-tag v2-tag-green">Cloudflare</span><b>Zero Trust</b><small>Đã chốt · Chưa cấu hình</small></div>
        <div class="v2p-sys-tile"><span class="v2-tag v2-tag-amber">AI V1</span><b>Đề xuất</b><small>Điều phối duyệt mọi lệnh</small></div>
      </div><div class="management-row-actions">
        <button type="button" class="management-action-btn is-accent" data-management="check" data-id="gps">Kiểm tra GPS mẫu</button>
        <button type="button" class="management-action-btn" data-management="check" data-id="sheets">Kiểm tra Sheets</button>
        <button type="button" class="management-action-btn" data-management="request" data-id="connection">Ghi yêu cầu hỗ trợ</button>
      </div>`, 'gear');
    }
    if (screen === 'controls') {
      const jobs = gov.jobs || [];
      const rows = jobs.map(j => {
        const retryBtn = j.status === 'failed' ? `<div class="management-row-actions"><button type="button" class="management-action-btn is-accent" data-gov="retry" data-id="${esc(j.id)}">Thử lại tác vụ</button></div>` : '';
        return `<div class="role-row"><div class="management-row-body"><div class="management-row-head"><strong>${esc(j.id)} · ${esc(j.name)}</strong><span class="badge" data-status="${j.status === 'failed' ? 'neutral' : 'completed'}">${j.status === 'failed' ? 'Lỗi mẫu' : 'Ổn định'}</span></div><small>Số lần thử: ${j.attempts || 0}</small>${retryBtn}</div></div>`;
      }).join('');
      return glassCard(`Điều khiển & tác vụ nền (${jobs.length})`, `${rows || '<p class="management-copy">Không có tác vụ nền.</p>'}<div class="management-row-actions">
        <button type="button" class="management-action-btn" data-management="toggle" data-id="ai">Bật/tắt AI mẫu</button>
        <button type="button" class="management-action-btn" data-management="request" data-id="maintenance">Lập yêu cầu bảo trì</button>
      </div>`, 'chart');
    }
    if (screen === 'data' || screen === 'backups') {
      const s = snapshot();
      const actions = screen === 'backups'
        ? `<div class="management-row-actions">
            <button type="button" class="management-action-btn is-accent" data-management="request" data-id="backup">Ghi yêu cầu sao lưu mẫu</button>
            <button type="button" class="management-action-btn" data-management="diagnostic">Xem bản chẩn đoán mẫu</button>
          </div>`
        : `<div class="management-row-actions">
            <button type="button" class="management-action-btn is-accent" data-management="scan">Kiểm tra liên kết đơn & xe</button>
            <button type="button" class="management-action-btn" data-management="request" data-id="data">Ghi yêu cầu hỗ trợ</button>
          </div>`;
      return glassCard(screen === 'backups' ? 'Sao lưu dữ liệu mẫu' : 'Tổng quan dữ liệu mẫu', `<div class="management-metrics">
        ${metric('Đơn hàng', s.orders.length)}
        ${metric('Xe', s.vehicles.length)}
        ${metric('Tài khoản', (rSnap.users || []).filter(u => !u.deleted).length)}
      </div><p class="management-copy management-card-note">Dữ liệu hiện lưu cục bộ trên trình duyệt để xem thử; chưa kết nối MongoDB máy chủ.</p>${actions}`, screen === 'backups' ? 'copy' : 'layers');
    }
    if (screen === 'logs') {
      const logs = rSnap.system || [];
      const rows = logs.map(l => `<div class="role-row"><div><strong>${formatShortTime(l.at)} · ${esc(l.action)}</strong><small>${esc(l.actor)} · ${esc(l.before || '—')} → ${esc(l.after || '—')}</small></div></div>`).join('');
      return glassCard(`Nhật ký hệ thống (${logs.length})`, rows || '<p class="management-copy">Chưa có nhật ký.</p>', 'activity');
    }
    return emptyPage('404 · Không tìm thấy trang', `Mục "${esc(screen)}" không tồn tại trong giao diện Hệ thống.`, 'alert', 'overview');
  }

  function activeNavigationId(role, screen) {
    const moreScreens = role === 'dispatch'
      ? ['fleet', 'gps', 'reports', 'tickets', 'evidence', 'help-recovery']
      : role === 'admin'
        ? ['gps', 'reports', 'tickets', 'maintenance', 'role-review']
        : ['tickets', 'recovery', 'connections', 'data', 'controls', 'backups', 'logs'];
    if (!roleConfig[role].screens.includes(screen)) return 'overview';
    if (moreScreens.includes(screen)) return 'more';
    if (role === 'dispatch' && screen === 'new-order') return 'orders';
    return screen;
  }

  function navigationIndex(role, screen) {
    const active = activeNavigationId(role, screen);
    return Math.max(0, roleConfig[role].navigation.findIndex(([id]) => id === active));
  }

  function padPosition(index) {
    // Vòm rộng đúng một cột; CSS dịch theo chỉ số tab nên tâm vòm luôn trùng tâm icon và chữ.
    return String(index);
  }

  function navigation(role, screen) {
    const active = activeNavigationId(role, screen);
    return roleConfig[role].navigation.map(([id, iconName, label]) => `<button type="button" data-management-screen="${id}" ${active === id ? 'aria-current="page"' : ''}>${icon(iconName)}<span>${label}</span></button>`).join('');
  }

  function screenContent(role, screen) {
    const html = role === 'dispatch' ? dispatchScreen(screen) : role === 'admin' ? adminScreen(screen) : systemScreen(screen);
    if (screen !== 'more' && activeNavigationId(role, screen) === 'more') {
      return `<div class="management-sub-back"><button type="button" class="v2p-pill-btn" data-management-screen="more">← Quay lại</button></div>${html}`;
    }
    return html;
  }

  function themeOptions() {
    const current = document.documentElement.dataset.theme || 'light';
    return themes.map(([value, label]) => `<option value="${value}" ${value === current ? 'selected' : ''}>${label}</option>`).join('');
  }

  function mountScreen(role, screen) {
    const config = roleConfig[role];
    const index = navigationIndex(role, screen);
    const shortRole = role === 'dispatch' ? 'Điều phối' : role === 'admin' ? 'Admin' : 'System Admin';
    root.innerHTML = `<header class="v2p-topbar management-glass" role="banner">
      <a class="v2p-brand" href="?role=${roleInUrl(role)}&phone_view=overview" aria-label="Fleet Autopilot — ${config.subtitle}">
        <span class="hs-brand-mark" aria-hidden="true"></span>
        <span>${esc(shortRole)}</span>
      </a>
      <div class="v2p-top-actions">
        <select class="v2p-theme-sel" data-management-theme aria-label="Chọn một trong bốn nền">${themeOptions()}</select>
        <a class="v2p-link-btn" href="./" aria-label="Chọn vai trò xem thử" title="Chọn vai trò">Vai trò</a>
      </div>
    </header>
    <div class="management-content"><div class="management-page is-current" data-management-page="${screen}">${screenContent(role, screen)}</div></div>
    <nav class="management-nav management-glass" aria-label="Điều hướng ${config.subtitle}" style="--management-nav-index:${padPosition(index)}">
      <span class="management-nav-indicator" aria-hidden="true"><svg class="management-nav-arch" viewBox="0 0 100 60" preserveAspectRatio="none"><path class="management-nav-arch-fill" d="M0 58.5 C16 58.5 18 5.5 50 5.5 C82 5.5 84 58.5 100 58.5 Z"/><path class="management-nav-arch-stroke" d="M0 58.5 C16 58.5 18 5.5 50 5.5 C82 5.5 84 58.5 100 58.5" vector-effect="non-scaling-stroke"/></svg></span>${navigation(role, screen)}
    </nav>`;

    if (screen === 'tickets') window.FleetWorkflow.mountTicketWorkspace();
    requestAnimationFrame(() => root.querySelector('.management-nav')?.classList.add('is-ready'));
  }

  function updateNavigation(role, screen, previousScreen) {
    const nav = root.querySelector('.management-nav');
    if (!nav) return;

    const nextIndex = navigationIndex(role, screen);
    const previousIndex = navigationIndex(role, previousScreen);
    const steps = Math.abs(nextIndex - previousIndex);
    const duration = steps > 2 ? 520 : steps > 1 ? 420 : 300;
    nav.style.setProperty('--management-nav-duration', `${duration}ms`);
    nav.style.setProperty('--management-nav-index', padPosition(nextIndex));
    nav.querySelectorAll('[data-management-screen]').forEach(button => {
      if (button.dataset.managementScreen === activeNavigationId(role, screen)) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
  }

  function settlePageTransition() {
    clearTimeout(transitionTimer);
    const content = root.querySelector('.management-content');
    if (!content) return;
    const pages = [...content.querySelectorAll('.management-page')];
    const current = pages[pages.length - 1];
    pages.forEach(page => {
      if (page !== current) page.remove();
    });
    if (!current) return;
    current.className = 'management-page is-current';
    current.removeAttribute('style');
  }

  function replacePage(role, screen) {
    const content = root.querySelector('.management-content');
    if (!content) return;
    const prevPage = content.querySelector('.management-page.is-current');
    const keepScroll = prevPage && prevPage.dataset.managementPage === screen ? prevPage.scrollTop : 0;
    content.innerHTML = `<div class="management-page is-current" data-management-page="${screen}">${screenContent(role, screen)}</div>`;
    const nextPage = content.querySelector('.management-page.is-current');
    if (nextPage && keepScroll) nextPage.scrollTop = keepScroll;
    if (screen === 'tickets') window.FleetWorkflow.mountTicketWorkspace();
  }

  function transitionPage(role, previousScreen, screen) {
    const content = root.querySelector('.management-content');
    if (!content) return;

    settlePageTransition();
    const current = content.querySelector('.management-page.is-current');
    const previousIndex = navigationIndex(role, previousScreen);
    const nextIndex = navigationIndex(role, screen);
    const steps = Math.abs(nextIndex - previousIndex);
    if (!current || previousIndex === nextIndex || reducedMotion.matches) {
      replacePage(role, screen);
      return;
    }

    const generation = ++transitionGeneration;
    const direction = nextIndex > previousIndex ? 1 : -1;
    const distance = steps > 2 ? 130 : steps > 1 ? 115 : 100;
    const duration = steps > 2 ? 520 : steps > 1 ? 420 : 300;
    const incoming = document.createElement('div');
    incoming.className = 'management-page is-incoming';
    incoming.dataset.managementPage = screen;
    incoming.style.setProperty('--management-page-duration', `${duration}ms`);
    incoming.style.setProperty('--management-enter-x', `${direction * distance}%`);
    incoming.style.setProperty('--management-exit-x', `${direction * -distance}%`);
    incoming.innerHTML = screenContent(role, screen);
    current.style.setProperty('--management-page-duration', `${duration}ms`);
    current.style.setProperty('--management-exit-x', `${direction * -distance}%`);
    content.append(incoming);

    // Ghi nhận vị trí xuất phát để chuyển cảnh vẫn chạy khi tab trình duyệt vừa được kích hoạt lại.
    incoming.getBoundingClientRect();
    current.classList.remove('is-current');
    current.classList.add('is-outgoing');
    incoming.classList.remove('is-incoming');
    incoming.classList.add('is-current');
    if (screen === 'tickets') window.FleetWorkflow.mountTicketWorkspace();

    const finishTransition = () => {
      if (generation !== transitionGeneration) return;
      settlePageTransition();
    };
    const handleTransitionEnd = event => {
      if (event.propertyName !== 'transform') return;
      incoming.removeEventListener('transitionend', handleTransitionEnd);
      finishTransition();
    };
    incoming.addEventListener('transitionend', handleTransitionEnd);
    transitionTimer = window.setTimeout(finishTransition, duration + 100);
  }

  function render() {
    const role = currentRole();
    const enabled = phone.matches && Boolean(role);
    document.body.classList.toggle('management-phone-active', enabled);
    root.hidden = !enabled;
    if (!enabled) {
      transitionGeneration += 1;
      clearTimeout(transitionTimer);
      activeRole = '';
      activeScreen = '';
      return;
    }

    const screen = screenFromUrl(role);
    const previousRole = activeRole;
    const previousScreen = activeScreen;
    activeRole = role;
    activeScreen = screen;
    if (previousRole !== role || !previousScreen || !root.querySelector('.management-content')) {
      transitionGeneration += 1;
      clearTimeout(transitionTimer);
      mountScreen(role, screen);
      return;
    }
    if (previousScreen === screen) return;

    updateNavigation(role, screen, previousScreen);
    transitionPage(role, previousScreen, screen);
  }

  root.addEventListener('click', event => {
    if (event.target.closest('[data-phone-propose-role]')) {
      const rSnap = window.FleetRoles?.snapshot?.() || { users: [] };
      const gov = readGov();
      const roleNames = { driver: 'Tài xế', dispatch: 'Điều phối', admin: 'Quản lý vận hành' };
      const users = (rSnap.users || []).filter(u => !u.deleted && u.role !== 'admin_system');
      const box = document.createElement('div');
      box.innerHTML = `<form class="role-form">
        <label>Tài khoản<select name="userId">${users.map(u => `<option value="${esc(u.id)}">${esc(u.name)} (${esc(roleNames[u.role] || u.role)})</option>`).join('')}</select></label>
        <label>Vai trò đề xuất<select name="after">${Object.entries(roleNames).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
        <label>Lý do đề xuất<textarea name="reason" rows="2" required maxlength="300" placeholder="VD: Bổ sung nhân sự ca tối"></textarea></label>
        <button class="primary" type="submit">Gửi sang System Admin</button>
      </form>`;
      window.FleetPreview.openModal('Tạo yêu cầu đổi vai trò', 'Admin gửi đề xuất để System Admin kiểm tra và thực hiện.', box);
      const form = box.querySelector('form');
      if (form) {
        form.onsubmit = (e) => {
          e.preventDefault();
          if (!form.reportValidity()) return;
          const f = new FormData(form);
          const u = users.find(x => x.id === f.get('userId'));
          const after = f.get('after');
          const reason = String(f.get('reason') || '').trim();
          if (!u || !roleNames[after] || !reason || u.role === after) {
            window.FleetPreview.toast?.('Chọn vai trò mới khác vai trò hiện tại và nhập lý do.');
            return;
          }
          const req = {
            id: 'Q-' + String((gov.changes?.length || 0) + 1).padStart(2, '0'),
            userId: u.id,
            name: u.name,
            before: u.role,
            after,
            reason,
            requestedBy: 'Trần Minh An (Admin)',
            at: new Date().toISOString(),
            status: 'pending',
            result: 'Admin đề xuất, chờ System Admin xử lý.',
          };
          gov.changes = gov.changes || [];
          gov.changes.unshift(req);
          window.FleetGovernance?.save?.();
          window.FleetGovernance?.log?.('Admin đề xuất đổi vai trò', roleNames[u.role], roleNames[after], req.id);
          document.querySelector('#modal')?.close();
          window.FleetPreview.toast?.('Đã gửi yêu cầu đổi vai trò sang System Admin.');
          refresh();
        };
      }
      return;
    }
    const v2Btn = event.target.closest('[data-v2-action]');
    if (v2Btn) {
      const act = v2Btn.dataset.v2Action;
      const id = v2Btn.dataset.id || '';
      const s = snapshot();
      const pendingOrders = s.orders.filter(o => o.status === 'pending');
      const focusOrder = pendingOrders.find(o => o.id === s.selectedOrder) || pendingOrders[0];
      if (act === 'focus-order') {
        if (s && id) {
          s.selectedOrder = id;
          const targetOrder = pendingOrders.find(o => o.id === id);
          const opts = targetOrder && window.FleetPreview.candidates ? window.FleetPreview.candidates(targetOrder) : [];
          if (opts.length && !opts.some(v => v.plate === s.selectedVehicle)) {
            s.selectedVehicle = opts[0].plate;
          }
        }
        window.FleetPreview.render?.();
      } else if (act === 'ai-suggest' && focusOrder) {
        const opts = window.FleetPreview.candidates ? window.FleetPreview.candidates(focusOrder) : [];
        if (opts.length) {
          s.selectedVehicle = opts[0].plate;
          window.FleetPreview.render?.();
          window.FleetPreview.toast?.(`Đã đề xuất ${opts[0].plate} (công bằng trước, tuyến sau).`);
        }
      } else if (act === 'pick-vehicle' && id) {
        s.selectedVehicle = id;
        window.FleetPreview.render?.();
      } else if (act === 'quick-assign' && focusOrder) {
        const opts = window.FleetPreview.candidates ? window.FleetPreview.candidates(focusOrder) : [];
        const plate = opts.some(v => v.plate === s.selectedVehicle) ? s.selectedVehicle : (opts[0]?.plate || '');
        if (plate) window.FleetPreview.confirmAssignment?.(focusOrder.id, plate);
      }
      return;
    }
    const button = event.target.closest('[data-management-screen]');
    if (!button) return;
    const url = new URL(location.href);
    url.searchParams.delete('flow');
    url.searchParams.delete('ticket');
    url.searchParams.set('phone_view', button.dataset.managementScreen);
    history.pushState(null, '', url);
    render();
    window.FleetWorkflow.sync();
  });

  root.addEventListener('submit', event => {
    const form = event.target;
    if (!form.matches('[data-phone-assignment]') || currentRole() !== 'dispatch') return;
    event.preventDefault();
    window.FleetPreview.confirmAssignment(form.dataset.phoneAssignment, new FormData(form).get('plate'));
  });

  root.addEventListener('input', event => {
    if (!event.target.matches('[data-phone-order-query]')) return;
    orderQuery = event.target.value;
    const pos = event.target.selectionStart;
    replacePage(activeRole, activeScreen);
    const inp = root.querySelector('[data-phone-order-query]');
    if (inp) {
      inp.focus({ preventScroll: true });
      if (typeof pos === 'number') inp.setSelectionRange(pos, pos);
    }
  });

  root.addEventListener('change', event => {
    if (event.target.matches('[data-phone-order-status]')) {
      orderStatusFilter = event.target.value;
      replacePage(activeRole, activeScreen);
      return;
    }
    if (!event.target.matches('[data-management-theme]')) return;
    const select = document.querySelector('#theme-select');
    select.value = event.target.value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });

  phone.addEventListener('change', render);
  function refresh() {
    render();
    if (root.hidden || !activeScreen) return;
    if (activeScreen === 'tickets') window.FleetWorkflow.mountTicketWorkspace();
    else replacePage(activeRole, activeScreen);
  }
  window.addEventListener('fleet:role-render', () => {
    if (activeRole === currentRole()) refresh();
    else render();
  });
  window.addEventListener('fleet:render', refresh);
  window.addEventListener('fleet:workflow-sync', refresh);
  window.addEventListener('fleet:governance-render', refresh);
  window.addEventListener('popstate', render);
  new MutationObserver(() => {
    const select = root.querySelector('[data-management-theme]');
    if (select) select.value = document.documentElement.dataset.theme || 'light';
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  render();
})();
