window.Portfolio = (() => {
  'use strict';
  const $ = (id) => document.getElementById(id),
    node = (tag, text, cls) => {
      const e = document.createElement(tag);
      if (text !== undefined) e.textContent = text;
      if (cls) e.className = cls;
      return e;
    };
  const drawings = {
    accounting:
      '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M8 6h8M8 10h1m3 0h1m3 0h.1M8 14h1m3 0h1m3 0h.1M8 18h1m3 0h1m3 0h.1"/>',
    marketing: '<path d="m3 10 13-6v16L3 15zM16 9l4-2m-4 8 4 2M7 17l1 5h4l-2-6M20 12h3"/>',
    government:
      '<path d="M14 2H5v20h14V7zM14 2v6h5M8 12h8M8 16h5"/><circle cx="17" cy="18" r="3"/>',
    hr: '<circle cx="12" cy="7" r="4"/><path d="M5 22v-3a7 7 0 0 1 14 0v3M3 5a3 3 0 0 0 0 6m18-6a3 3 0 0 1 0 6M1 19v-3m22 3v-3"/>',
    intelligence: '<path d="M3 21h19M5 18v-5h4v5m3 0V9h4v9m3 0V4h3v14M3 8l7-4 4 2 6-5"/>',
    it: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 22h8M12 17v5"/>',
    folder: '<path d="M2 7V4h8l2 3h10v14H2zM2 10h20"/>',
    video: '<rect x="2" y="4" width="20" height="16" rx="3"/><path d="m10 8 6 4-6 4z"/>',
    flyer: '<path d="M5 2h14v20H5zM8 6h8M8 10h8M8 14h8M8 18h4"/>',
    arrow: '<path d="M7 17 18 6M7 6h11v11"/>',
  };
  function icon(key) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('fill', 'none');
    s.setAttribute('stroke', 'currentColor');
    s.setAttribute('aria-hidden', 'true');
    s.innerHTML = drawings[key] || drawings.folder;
    return s;
  }
  function button(text, cls, fn) {
    const b = node('button', text, cls);
    b.type = 'button';
    b.onclick = fn;
    return b;
  }
  let owner = '',
    epoch = 0,
    loading = false,
    pendingLoad = false,
    categories = [],
    folders = [],
    services = [],
    access = [],
    staff = [],
    selected = '',
    page = 'browse',
    records = [],
    saleLimit = 100,
    salesVersion = 0;
  let salesFilter = { search: '', from: '', to: '' },
    editorKind = '',
    editorRecord = null,
    editorRequest = '',
    saving = false,
    saleRequest = '',
    exporting = false;
  const admin = () => currentProfile()?.role === 'admin',
    category = () => categories.find((c) => c.id === selected),
    canSell = () =>
      !!category() &&
      category().availability === 'available' &&
      !category().archived &&
      (admin() ||
        access.some((a) => a.category_id === selected && a.user_id === owner && a.can_sell));
  const context = () => ({ id: owner, epoch, client: clientForProfile() }),
    valid = (c) => c.epoch === epoch && c.id === currentProfile()?.id;
  function status(error) {
    $('pfStatus').textContent = error
      ? /fetch|network/i.test(error.message)
        ? 'Connection interrupted. Please try Refresh.'
        : error.message || 'Portfolio could not load.'
      : '';
  }
  function empty(title, message, key = 'folder') {
    const box = node('div', undefined, 'pf-empty');
    box.append(icon(key), node('h3', title), node('p', message));
    return box;
  }
  function sync() {
    const id = currentProfile()?.id || '';
    if (id === owner) return;
    owner = id;
    epoch++;
    categories = [];
    folders = [];
    services = [];
    access = [];
    staff = [];
    records = [];
    selected = '';
    page = 'browse';
    salesFilter = { search: '', from: '', to: '' };
    loading = false;
    saving = false;
    salesVersion++;
    for (const id of ['pfEditor', 'pfSaleDialog', 'pfDetailDialog']) if ($(id)?.open) $(id).close();
    for (const id of ['pfCategories', 'pfBrowse', 'pfSales', 'pfManage']) $(id)?.replaceChildren();
    $('pfNewSale').classList.add('hidden');
    $('pfManageTab').classList.add('hidden');
    status();
  }
  async function load() {
    sync();
    if (!owner) return;
    if (loading) {
      pendingLoad = true;
      return;
    }
    loading = true;
    const c = context();
    $('pfRefresh').disabled = true;
    $('pfStatus').textContent = 'Loading portfolio…';
    try {
      if (preview) {
        categories = [
          {
            id: 'marketing',
            name: 'Marketing',
            description: 'Creative work and customer briefs.',
            icon: 'marketing',
            availability: 'available',
            show_portfolio: true,
          },
        ];
        folders = ['Videos & Reels', 'Flyers', 'Websites'].map((name, i) => ({
          id: String(i),
          category_id: 'marketing',
          name,
          description: 'Portfolio folder',
          drive_url: '',
        }));
        services = [];
        access = [];
        staff = [];
      } else {
        const results = await Promise.all([
          c.client.from('pf_categories').select('*').order('sort_order').order('name'),
          c.client.from('pf_folders').select('*').order('sort_order').order('name'),
          c.client.from('pf_services').select('*').order('name'),
          c.client.from('pf_access').select('*'),
          admin()
            ? c.client
                .from('att_profiles')
                .select('id,name,employee_id,role')
                .eq('active', true)
                .order('name')
            : Promise.resolve({ data: [] }),
        ]);
        if (!valid(c)) return;
        [categories, folders, services, access, staff] = results.map(check);
      }
      if (!categories.some((x) => x.id === selected))
        selected =
          (
            categories.find((x) => x.slug === 'marketing' && !x.archived) ||
            categories.find((x) => !x.archived) ||
            categories[0]
          )?.id || '';
      if (!admin() && page === 'manage') page = 'browse';
      status();
      render();
      if (page === 'sales') await loadSales();
    } catch (e) {
      if (valid(c)) status(e);
    } finally {
      if (valid(c)) {
        loading = false;
        $('pfRefresh').disabled = false;
        if (pendingLoad) {
          pendingLoad = false;
          load();
        }
      }
    }
  }
  function render() {
    const isAdmin = admin();
    $('pfManageTab').classList.toggle('hidden', !isAdmin);
    $('pfNewSale').classList.toggle('hidden', !canSell() || preview);
    for (const b of document.querySelectorAll('[data-pf-page]'))
      b.setAttribute('aria-selected', String(b.dataset.pfPage === page));
    for (const [p, id] of [
      ['browse', 'pfBrowse'],
      ['sales', 'pfSales'],
      ['manage', 'pfManage'],
    ])
      $(id).classList.toggle('hidden', p !== page);
    $('pfCategories').replaceChildren();
    for (const item of categories.filter((x) => !x.archived || page === 'manage')) {
      const b = button('', 'pf-category', () => {
        selected = item.id;
        saleLimit = 100;
        records = [];
        render();
        if (page === 'sales') loadSales();
      });
      b.setAttribute('aria-pressed', String(item.id === selected));
      b.append(icon(item.icon), node('strong', item.name));
      if (item.archived) b.append(node('small', 'ARCHIVED'));
      else if (item.availability === 'coming_soon') b.append(node('small', 'COMING SOON'));
      $('pfCategories').append(b);
    }
    renderBrowse();
    if (page === 'manage') renderManage();
    if (page === 'sales') renderSalesShell();
  }
  function renderBrowse() {
    const root = $('pfBrowse'),
      cat = category();
    root.replaceChildren();
    if (!cat) {
      root.append(
        empty(
          'Your portfolio access',
          'An administrator can assign the service categories you may view and use.',
        ),
      );
      return;
    }
    const head = node('div', undefined, 'pf-section-head'),
      intro = node('div');
    intro.append(node('h2', cat.name), node('p', cat.description));
    head.append(intro);
    const drive = safeDrive(cat.drive_url);
    if (drive && cat.show_portfolio && cat.availability === 'available' && !cat.archived) {
      const link = node('a', 'Open Google Drive', 'primary');
      link.href = drive;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.setAttribute(
        'aria-label',
        'Open ' + cat.name + ' Google Drive folder (opens a new tab)',
      );
      head.append(link);
    }
    root.append(head);
    if (cat.archived) {
      root.append(
        empty(
          'Category archived',
          'Restore this category in Manage to make it available again.',
          cat.icon,
        ),
      );
      return;
    }
    if (cat.availability === 'coming_soon') {
      root.append(
        empty(
          'Coming soon',
          'This service is on the way. Available services and portfolio work will appear here when it opens.',
          cat.icon,
        ),
      );
      return;
    }
    if (cat.show_portfolio) {
      const list = folders.filter((f) => f.category_id === selected && !f.archived),
        grid = node('div', undefined, 'pf-folder-grid');
      for (const [i, f] of list.entries()) {
        const card = node('article', undefined, 'pf-folder'),
          art = node('div', undefined, 'pf-folder-art'),
          type = /video|reel/i.test(f.name)
            ? 'video'
            : /web/i.test(f.name)
              ? 'it'
              : /flyer|design/i.test(f.name)
                ? 'flyer'
                : 'folder';
        const cover = /video|reel/i.test(f.name)
          ? 'video'
          : /flyer|pic.*ad/i.test(f.name)
            ? 'flyers'
            : /commercial/i.test(f.name)
              ? 'commercial'
              : null;
        if (cover) {
          const image = node('img', undefined, 'pf-cover-image');
          image.src = 'assets/portfolio/' + cover + '-cover.jpg';
          image.alt = '';
          image.loading = 'lazy';
          image.decoding = 'async';
          image.width = 1024;
          image.height = 560;
          art.classList.add('has-cover');
          image.onerror = () => {
            image.remove();
            art.classList.remove('has-cover');
          };
          art.append(image);
        }
        art.append(node('span', String(i + 1).padStart(2, '0'), 'pf-folder-number'), icon(type));
        const body = node('div', undefined, 'pf-folder-body');
        body.append(
          node('h3', f.name),
          node('p', f.description || 'Explore examples of our work.'),
        );
        const url = safeDrive(f.drive_url);
        if (url) {
          const link = node('a', undefined, 'pf-folder-link');
          link.href = url;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.append(node('span', 'View samples'), icon('arrow'));
          link.setAttribute('aria-label', 'View ' + f.name + ' in Google Drive (opens a new tab)');
          body.append(link);
        } else body.append(node('span', 'Samples will be added here', 'pf-unlinked'));
        card.append(art, body);
        grid.append(card);
      }
      root.append(
        list.length
          ? grid
          : empty(
              'Portfolio folders',
              'Samples will appear here once the administrator adds folders and their Drive links.',
              cat.icon,
            ),
      );
    }
    const rates = services.filter((s) => s.category_id === selected && !s.archived),
      section = node('section', undefined, 'pf-services');
    section.append(node('h3', 'Services & pricing'));
    const list = node('div', undefined, 'pf-price-list');
    for (const s of rates) {
      const row = node('article', undefined, 'pf-price'),
        info = node('div');
      info.append(node('h4', s.name));
      if (s.description) info.append(node('p', s.description));
      row.append(info, node('strong', s.pricing || 'Ask for a quote'));
      if (cat.slug === 'government' && canSell() && !preview) {
        const match = window.PortfolioGovDocs.services.find(
          (service) => service[1].toLowerCase() === s.name.trim().toLowerCase(),
        );
        if (match) {
          row.setAttribute('role', 'button');
          row.setAttribute('tabindex', '0');
          row.setAttribute('aria-label', 'Record a sale · ' + s.name);
          row.classList.add('pf-price-action');
          row.onclick = () => openSale(match[0]);
          row.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              openSale(match[0]);
            }
          });
        }
      }
      list.append(row);
    }
    section.append(
      rates.length
        ? list
        : empty(
            'Services are being prepared',
            'Services and rates will be published here once they are added.',
            cat.icon,
          ),
    );
    root.append(section);
  }
  function safeDrive(value) {
    try {
      const u = new URL(value);
      return u.protocol === 'https:' &&
        u.hostname === 'drive.google.com' &&
        /^\/drive\/(?:u\/\d+\/)?folders\/[A-Za-z0-9_-]+$/.test(u.pathname)
        ? u.href
        : null;
    } catch {
      return null;
    }
  }
  function setPage(value) {
    if (saving) return;
    if (value === 'manage' && !admin()) return;
    page = value;
    render();
    if (page === 'sales') loadSales();
  }
  function manageCard(title, hint) {
    const card = node('section', undefined, 'pf-manage-card');
    card.append(node('h3', title), node('p', hint, 'muted'));
    return card;
  }
  function renderManage() {
    const root = $('pfManage');
    root.replaceChildren();
    if (!admin()) return;
    const cat = category(),
      categoryCard = manageCard(
        'Categories',
        'Choose a category above to manage its services, folders and staff access.',
      );
    const actions = node('div', undefined, 'pf-actions');
    actions.append(button('+ Add category', 'secondary', () => edit('category')));
    if (cat)
      actions.append(
        button('Edit ' + cat.name, 'secondary', () => edit('category', cat)),
        button(cat.archived ? 'Restore category' : 'Archive category', 'text-button', () =>
          archive('category', cat),
        ),
      );
    categoryCard.append(actions);
    root.append(categoryCard);
    if (!cat) return;
    const folderCard = manageCard(
      'Portfolio folders',
      'Each folder has its own Google Drive folder link. Drive sharing permissions are managed in Google Drive.',
    );
    const folderActions = node('div', undefined, 'pf-actions');
    folderActions.append(button('+ Add folder', 'secondary', () => edit('folder')));
    if (!cat.show_portfolio)
      folderCard.append(
        node(
          'p',
          'Portfolio links are hidden for this category. Enable them in Edit category if needed.',
          'pf-pill',
        ),
      );
    folderCard.append(folderActions);
    for (const f of folders.filter((f) => f.category_id === selected))
      folderCard.append(manageRow(f, 'folder'));
    root.append(folderCard);
    const serviceCard = manageCard(
      'Services & rates',
      'Publish service descriptions and pricing. Rates are displayed as text, so you can specify packages, currency and billing periods.',
    );
    serviceCard.append(button('+ Add service', 'secondary', () => edit('service')));
    for (const s of services.filter((s) => s.category_id === selected))
      serviceCard.append(manageRow(s, 'service'));
    root.append(serviceCard);
    const contracts = manageCard(
      'Contract template',
      'Each sale saves the contract version used. Replace the mock wording here when your approved contract is ready.',
    );
    contracts.append(
      button('Edit contract template', 'secondary', () =>
        window.PortfolioContracts.editTemplate(cat),
      ),
    );
    root.append(contracts);
    const accessCard = manageCard(
      'Staff access · ' + cat.name,
      'No access hides this category. View allows browsing. View & record sales also allows customer briefs. Administrators have full access.',
    );
    for (const person of staff) {
      const row = node('div', undefined, 'pf-manage-row pf-access-row'),
        who = node('div');
      who.append(node('strong', person.name), node('small', person.employee_id));
      if (person.role === 'admin') {
        row.append(who, node('span', 'Full access', 'pf-pill'));
        accessCard.append(row);
        continue;
      }
      const select = node('select');
      select.setAttribute('aria-label', cat.name + ' access for ' + person.name);
      for (const [value, label] of [
        ['none', 'No access'],
        ['view', 'View only'],
        ['sell', 'View & record sales'],
      ]) {
        const o = node('option', label);
        o.value = value;
        select.append(o);
      }
      const grant = access.find((a) => a.category_id === selected && a.user_id === person.id);
      select.value = grant ? (grant.can_sell ? 'sell' : 'view') : 'none';
      const save = button('Save', 'secondary', async () => {
        const c = context(),
          categoryId = cat.id;
        save.disabled = true;
        select.disabled = true;
        try {
          check(
            await c.client.rpc('pf_set_access', {
              category: categoryId,
              person: person.id,
              access_level: select.value,
            }),
          );
          if (valid(c)) {
            toast('Access saved for ' + person.name);
            await load();
          }
        } catch (e) {
          if (valid(c)) status(e);
        } finally {
          save.disabled = false;
          select.disabled = false;
        }
      });
      row.append(who, select, save);
      accessCard.append(row);
    }
    root.append(accessCard);
  }
  function manageRow(item, kind) {
    const row = node('div', undefined, 'pf-manage-row'),
      info = node('div'),
      actions = node('div', undefined, 'pf-actions');
    info.append(
      node('strong', item.name + (item.archived ? ' · Archived' : '')),
      node(
        'small',
        kind === 'folder'
          ? item.drive_url || 'No Drive folder linked'
          : item.pricing || 'No price published',
      ),
    );
    actions.append(
      button('Edit', 'text-button', () => edit(kind, item)),
      button(item.archived ? 'Restore' : 'Archive', 'text-button', () => archive(kind, item)),
    );
    row.append(info, actions);
    return row;
  }
  async function archive(kind, item) {
    const c = context();
    if (!admin() || saving) return;
    saving = true;
    try {
      check(
        await c.client.rpc('pf_admin_save', { kind, data: { ...item, archived: !item.archived } }),
      );
      if (valid(c)) {
        toast(item.archived ? 'Restored' : 'Archived. You can restore it in Manage.');
        await load();
      }
    } catch (e) {
      if (valid(c)) status(e);
    } finally {
      if (valid(c)) saving = false;
    }
  }
  function field(label, name, value = '', options = {}) {
    const l = node('label', label),
      input = node(options.textarea ? 'textarea' : options.select ? 'select' : 'input');
    input.name = name;
    if (options.select) {
      for (const [v, text] of options.select) {
        const o = node('option', text);
        o.value = v;
        input.append(o);
      }
    } else if (!options.textarea) input.type = options.type || 'text';
    else input.rows = options.rows || 3;
    input.value = value ?? '';
    if (options.required) input.required = true;
    if (options.max) input.maxLength = options.max;
    if (options.min !== undefined) input.min = options.min;
    if (options.step) input.step = options.step;
    l.append(input);
    return l;
  }
  function checkbox(label, name, value) {
    const l = node('label', undefined, 'pf-checkbox'),
      input = node('input');
    input.type = 'checkbox';
    input.name = name;
    input.checked = !!value;
    l.append(input, node('span', label));
    return l;
  }
  function edit(kind, item) {
    if (!admin() || saving) return;
    editorKind = kind;
    editorRecord = item || null;
    editorRequest = item?.id || crypto.randomUUID();
    const form = $('pfEditorForm');
    form.replaceChildren();
    $('pfEditorTitle').textContent = (item ? 'Edit ' : 'Add ') + kind;
    $('pfEditorError').textContent = '';
    form.append(
      field('Name', 'name', item?.name || '', {
        required: true,
        max: kind === 'category' ? 80 : kind === 'folder' ? 100 : 120,
      }),
      field('Description', 'description', item?.description || '', {
        textarea: true,
        max: kind === 'service' ? 1000 : 500,
      }),
    );
    if (kind === 'category') {
      form.append(
        field('Category Google Drive folder link', 'drive_url', item?.drive_url || '', {
          type: 'url',
          max: 2000,
        }),
        field('Icon', 'icon', item?.icon || 'folder', {
          select: [
            ['folder', 'Folder'],
            ['marketing', 'Marketing'],
            ['accounting', 'Accounting'],
            ['government', 'Government documents'],
            ['hr', 'People'],
            ['intelligence', 'Business intelligence'],
            ['it', 'Technology'],
          ],
        }),
        field('Availability', 'availability', item?.availability || 'coming_soon', {
          select: [
            ['available', 'Available'],
            ['coming_soon', 'Coming soon'],
          ],
        }),
        checkbox(
          'Show portfolio folders and Drive links',
          'show_portfolio',
          item ? item.show_portfolio : true,
        ),
      );
    } else if (kind === 'folder')
      form.append(
        field('Google Drive folder link', 'drive_url', item?.drive_url || '', {
          type: 'url',
          max: 2000,
        }),
      );
    else form.append(field('Pricing / rate', 'pricing', item?.pricing || '', { max: 150 }));
    const footer = node('div', undefined, 'pf-actions');
    footer.append(
      button('Cancel', 'text-button', () => {
        if (!saving) $('pfEditor').close();
      }),
    );
    const save = node('button', 'Save changes', 'primary');
    save.type = 'submit';
    footer.append(save);
    form.append(footer);
    $('pfEditor').showModal();
  }
  $('pfRefresh').onclick = () => load();
  $('pfNewSale').onclick = () => openSale();
  for (const b of document.querySelectorAll('[data-pf-page]'))
    b.onclick = () => setPage(b.dataset.pfPage);
  function dialog(id, title) {
    const d = node('dialog', undefined, 'pf-dialog');
    d.id = id;
    d.setAttribute('aria-labelledby', id + 'Title');
    const head = node('div', undefined, 'section-title'),
      h = node('h2', title);
    h.id = id + 'Title';
    head.append(
      h,
      button('Close', 'text-button', () => {
        if (!saving) d.close();
      }),
    );
    d.append(head);
    d.addEventListener('cancel', (e) => {
      if (saving) e.preventDefault();
    });
    document.body.append(d);
    return d;
  }
  const editDialog = dialog('pfEditor', 'Edit portfolio'),
    editorForm = node('form');
  editorForm.id = 'pfEditorForm';
  const editorError = node('p', undefined, 'error');
  editorError.id = 'pfEditorError';
  editorError.setAttribute('role', 'alert');
  editDialog.append(editorError, editorForm);
  editorForm.onsubmit = async (e) => {
    e.preventDefault();
    if (saving || !admin()) return;
    const values = Object.fromEntries(new FormData(editorForm));
    if (editorKind === 'category')
      values.show_portfolio = editorForm.elements.show_portfolio.checked;
    if (
      ['folder', 'category'].includes(editorKind) &&
      values.drive_url &&
      !safeDrive(values.drive_url)
    ) {
      $('pfEditorError').textContent =
        'Use a Google Drive folder link, such as https://drive.google.com/drive/folders/…';
      return;
    }
    values.category_id = editorRecord?.category_id || selected;
    values.id = editorRequest;
    values.archived = editorRecord?.archived || false;
    const c = context();
    saving = true;
    const save = editorForm.querySelector('[type=submit]');
    save.disabled = true;
    try {
      const id = check(await c.client.rpc('pf_admin_save', { kind: editorKind, data: values }));
      if (valid(c)) {
        if (editorKind === 'category') selected = id;
        editDialog.close();
        toast('Portfolio updated');
        await load();
      }
    } catch (e) {
      if (valid(c)) $('pfEditorError').textContent = e.message || 'Could not save';
    } finally {
      if (valid(c)) saving = false;
      save.disabled = false;
    }
  };
  function openSale(governmentService) {
    if (!canSell() || saving || preview) return;
    const before = { page, selected };
    window.PortfolioContracts.open({
      categories,
      selected,
      governmentService,
      client: clientForProfile(),
      allowed: (id) =>
        admin() || access.some((a) => a.category_id === id && a.user_id === owner && a.can_sell),
      onSaved: async () => {
        page = before.page;
        selected = before.selected;
        render();
        if (page === 'sales') await loadSales();
      },
    });
  }
  function salesQuery(c, from, to, cutoff, categoryId = selected, filter = salesFilter) {
    let q = c.client
      .from('pf_sales')
      .select('*')
      .eq('category_id', categoryId)
      .order('created_at', { ascending: false })
      .order('id');
    if (filter.search) q = q.ilike('customer_name', '%' + filter.search + '%');
    if (filter.from) q = q.gte('sale_date', filter.from);
    if (filter.to) q = q.lte('sale_date', filter.to);
    if (cutoff) q = q.lte('created_at', cutoff);
    return q.range(from, to);
  }
  function renderSalesShell() {
    const root = $('pfSales'),
      cat = category();
    root.replaceChildren();
    if (!cat) {
      root.append(
        empty('No sales categories', 'An administrator can assign your service categories.'),
      );
      return;
    }
    const toolbar = node('div', undefined, 'pf-sales-toolbar'),
      title = node('div');
    title.append(
      node('h2', cat.name + ' · Sales records'),
      node(
        'p',
        admin() ? 'All staff submissions in this category.' : 'Your submissions in this category.',
      ),
    );
    const actions = node('div', undefined, 'pf-actions');
    actions.append(
      button('Excel', 'secondary', () => exportSales('xlsx')),
      button('CSV', 'text-button', () => exportSales('csv')),
    );
    toolbar.append(title, actions);
    root.append(toolbar);
    const filters = node('form', undefined, 'pf-sales-filters');
    filters.append(
      field('Customer name', 'search', salesFilter.search, { type: 'search', max: 150 }),
      field('From', 'from', salesFilter.from, { type: 'date' }),
      field('To', 'to', salesFilter.to, { type: 'date' }),
    );
    const apply = node('button', 'Apply', 'secondary');
    apply.type = 'submit';
    filters.append(apply);
    filters.onsubmit = (e) => {
      e.preventDefault();
      salesFilter = Object.fromEntries(new FormData(filters));
      saleLimit = 100;
      loadSales();
    };
    root.append(filters);
    const result = node('div');
    result.id = 'pfSalesResults';
    root.append(result);
    renderSalesRows();
  }
  async function loadSales() {
    if (!selected || preview) {
      records = [];
      renderSalesRows();
      return;
    }
    const c = context(),
      version = ++salesVersion;
    const result = $('pfSalesResults');
    if (result) result.textContent = 'Loading sales…';
    try {
      if (salesFilter.from && salesFilter.to && salesFilter.from > salesFilter.to)
        throw Error('Choose an end date on or after the start date.');
      const rows = check(await salesQuery(c, 0, saleLimit));
      if (!valid(c) || version !== salesVersion) return;
      records = rows;
      status();
      renderSalesRows();
    } catch (e) {
      if (valid(c) && version === salesVersion) {
        status(e);
        if (result) result.textContent = 'Sales could not load. Please try again.';
      }
    }
  }
  function renderSalesRows() {
    const root = $('pfSalesResults');
    if (!root) return;
    root.replaceChildren();
    if (!records.length) {
      root.append(
        empty('No sales recorded', 'New customer briefs saved in this category will appear here.'),
      );
      return;
    }
    const wrap = node('div', undefined, 'pf-table-wrap'),
      table = node('table', undefined, 'pf-table'),
      thead = node('thead'),
      tr = node('tr');
    for (const t of ['CUSTOMER', 'SERVICE', 'AMOUNT', 'SALE DATE', '']) tr.append(node('th', t));
    thead.append(tr);
    const tbody = node('tbody');
    for (const sale of records.slice(0, saleLimit)) {
      const row = node('tr'),
        customer = node('td'),
        service = node('td'),
        action = node('td');
      customer.append(node('strong', sale.customer_name));
      if (sale.business) customer.append(node('small', sale.business));
      if (admin())
        customer.append(
          node('small', staff.find((p) => p.id === sale.user_id)?.name || 'Staff member'),
        );
      service.textContent = sale.service;
      action.append(button('View details', 'text-button', () => showSale(sale)));
      row.append(
        customer,
        service,
        node('td', money(sale)),
        node('td', date(sale.sale_date)),
        action,
      );
      tbody.append(row);
    }
    table.append(thead, tbody);
    wrap.append(table);
    root.append(wrap);
    if (records.length > saleLimit)
      root.append(
        button('Load more sales', 'secondary pf-load-more', () => {
          saleLimit += 100;
          loadSales();
        }),
      );
  }
  const detailDialog = dialog('pfDetailDialog', 'Sale details');
  function date(value) {
    return new Date(value + 'T12:00:00').toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }
  function money(s) {
    return (
      s.currency +
      ' ' +
      Number(s.amount).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    );
  }
  function contactLinks(sale) {
    const raw = String(sale.phone || '').trim();
    if (!raw || !/^[+\d\s().-]+$/.test(raw) || /\+/.test(raw.slice(1))) return null;
    let digits = raw.replace(/\D/g, '');
    if (raw.startsWith('00')) digits = digits.slice(2);
    else if (!raw.startsWith('+') && digits.length === 7) digits = '501' + digits;
    if (!/^[1-9]\d{7,14}$/.test(digits)) return null;
    const recipient =
        String(sale.business || '').trim() || String(sale.customer_name || '').trim() || 'there',
      message = 'Good Day, ' + recipient + '.';
    return {
      call: 'tel:+' + digits,
      whatsapp: 'https://wa.me/' + digits + '?text=' + encodeURIComponent(message),
      message,
    };
  }
  function showSale(sale) {
    detailDialog.querySelector('dl')?.remove();
    detailDialog.querySelectorAll('.pf-gov-sale-details').forEach((node) => node.remove());
    detailDialog.querySelectorAll('.pf-contract-download').forEach((n) => n.remove());
    const list = node('dl', undefined, 'pf-detail');
    for (const [label, value] of [
      ['Customer', sale.customer_name],
      ['Business', sale.business],
      ['Email', sale.email],
      ['Phone', sale.phone],
      ['Payment method', sale.payment_method],
      ['Service', sale.service],
      ['Requirements', sale.requirements],
      ['Amount charged', money(sale)],
      ['Sale date', date(sale.sale_date)],
      ['Contract date', sale.contract_date ? date(sale.contract_date) : '—'],
      [
        'Recorded by',
        sale.signature_snapshot?.signer_name ||
          sale.contract_snapshot?.signer_name ||
          staff.find((p) => p.id === sale.user_id)?.name ||
          currentProfile()?.name,
      ],
      ['Reference', sale.id],
    ]) {
      if (
        sale.service_details &&
        !sale.contract_snapshot &&
        ['Business', 'Requirements', 'Contract date'].includes(label)
      )
        continue;
      const entry = node('dd', value || '—'),
        links = label === 'Phone' ? contactLinks(sale) : null;
      if (links) {
        entry.replaceChildren();
        const actions = node('div', undefined, 'pf-contact-actions'),
          call = node('a', 'Call ' + sale.phone, 'pf-contact-call'),
          whatsapp = node('a', 'WhatsApp', 'pf-contact-whatsapp');
        call.href = links.call;
        call.setAttribute('aria-label', 'Call ' + sale.phone);
        whatsapp.href = links.whatsapp;
        whatsapp.target = '_blank';
        whatsapp.rel = 'noopener noreferrer';
        whatsapp.setAttribute('aria-label', 'Open WhatsApp with message: ' + links.message);
        actions.append(call, whatsapp);
        entry.append(actions);
      }
      list.append(node('dt', label), entry);
    }
    detailDialog.append(list);
    const govDetails = window.PortfolioGovDocs?.details(sale.service_details);
    if (govDetails) detailDialog.append(govDetails);
    if (sale.signature_snapshot) {
      const signed = node('section', undefined, 'pf-gov-sale-details');
      const image = node('img');
      image.src = sale.signature_snapshot.signature;
      image.alt = 'Saved staff signature';
      image.style.maxWidth = '220px';
      signed.append(
        node('h3', 'Staff signature'),
        image,
        node('p', sale.signature_snapshot.signer_name),
      );
      detailDialog.append(signed);
    }
    if (sale.contract_snapshot) {
      const download = button('Download contract PDF', 'primary pf-contract-download', () =>
        window.PortfolioContracts.download(sale, download),
      );
      const editable = button('Download editable copy', 'text-button pf-contract-download', () =>
        window.PortfolioContracts.download(sale, editable, true),
      );
      const help = node(
        'p',
        'The main PDF is ready to print. Use the editable copy only if you need PDF form fields.',
        'muted pf-contract-download',
      );
      detailDialog.append(download, editable, help);
    }
    detailDialog.showModal();
  }
  function csvCell(value) {
    let s = String(value ?? '');
    if (/^[\s]*[=+@-]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  }
  async function exportSales(type) {
    if (exporting || !selected || preview) return;
    exporting = true;
    const c = context(),
      cat = category(),
      cutoff = new Date().toISOString(),
      filter = { ...salesFilter };
    const buttons = [...$('pfSales').querySelectorAll('button')];
    buttons.forEach((b) => (b.disabled = true));
    $('pfStatus').textContent = 'Preparing ' + cat.name + ' export…';
    try {
      const all = [];
      for (let offset = 0; offset <= 20000; offset += 1000) {
        const rows = check(await salesQuery(c, offset, offset + 999, cutoff, cat.id, filter));
        if (!valid(c)) return;
        all.push(...rows);
        if (all.length > 20000)
          throw Error('More than 20,000 sales match. Narrow the date range before exporting.');
        if (rows.length < 1000) break;
      }
      const headings = [
        'Reference',
        'Category',
        'Sale date',
        'Customer',
        'Business',
        'Email',
        'Phone',
        'Service sold',
        'Requirements',
        'Amount charged',
        'Currency',
        'Recorded by',
        'Recorded at',
        'Payment method',
        'Contract date',
        'Contract version',
      ];
      const rows = all.map((s) => [
        s.id,
        cat.name,
        s.sale_date,
        s.customer_name,
        s.business,
        s.email,
        s.phone,
        s.service,
        s.requirements,
        Number(s.amount),
        s.currency,
        staff.find((p) => p.id === s.user_id)?.name || currentProfile()?.name,
        s.created_at,
        s.payment_method,
        s.contract_date,
        s.contract_snapshot?.version,
      ]);
      let blob;
      if (type === 'xlsx') {
        if (!window.ExcelJS)
          throw Error('Excel export could not load. Please use CSV or refresh the app.');
        const workbook = new ExcelJS.Workbook();
        workbook.creator = 'Esquiliano Consulting';
        const sheet = workbook.addWorksheet(cat.name.slice(0, 31).replace(/[\[\]*?:\/\\]/g, ' '));
        sheet.addRow(headings);
        sheet.addRows(rows);
        sheet.views = [{ state: 'frozen', ySplit: 1 }];
        sheet.autoFilter = { from: 'A1', to: 'P1' };
        sheet.getRow(1).eachCell((cell) => {
          cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF123E42' } };
        });
        sheet.columns.forEach(
          (col, i) =>
            (col.width = [38, 24, 14, 26, 26, 30, 20, 32, 55, 18, 12, 25, 28, 18, 16, 18][i]),
        );
        sheet.getColumn(10).numFmt = '#,##0.00';
        sheet.getColumn(9).alignment = { wrapText: true, vertical: 'top' };
        blob = new Blob([await workbook.xlsx.writeBuffer()], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        });
      } else
        blob = new Blob(
          ['\uFEFF' + [headings, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n')],
          { type: 'text/csv;charset=utf-8' },
        );
      if (!valid(c)) return;
      const url = URL.createObjectURL(blob),
        a = node('a');
      a.href = url;
      a.download = cat.name.replace(/[^A-Za-z0-9_-]/g, '-') + '-sales-' + dayKey() + '.' + type;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      status();
      toast(all.length + ' sale' + (all.length === 1 ? '' : 's') + ' exported');
    } catch (e) {
      if (valid(c)) status(e);
    } finally {
      exporting = false;
      buttons.forEach((b) => (b.disabled = false));
    }
  }
  async function show() {
    sync();
    await load();
  }
  $('openPortfolioAdmin')?.addEventListener('click', () => {
    window.Portfolio.openManagement();
  });
  setInterval(() => {
    if (
      activeView === 'portfolio' &&
      owner &&
      page === 'browse' &&
      !document.hidden &&
      navigator.onLine &&
      !saving &&
      !$('pfEditor').open &&
      document.getElementById('pfSalePage')?.classList.contains('hidden')
    )
      load();
  }, 30000);
  return {
    show,
    sync,
    openManagement() {
      window.show('portfolio');
      setPage('manage');
    },
    safeDrive,
    csvCell,
    contactLinks,
  };
})();
