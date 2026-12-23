const NODE_RULES = {
    root: ['section'],
    section: ['section', 'group', 'page', 'endpoint'],
    group: ['page', 'endpoint'],
    page: [],
    endpoint: []
};

// До яких батьків може належати елемент (root - кореневий рівень)
const PARENT_RULES = {
    section: ['root', 'section'],
    group: ['section'],
    page: ['section', 'group'],
    endpoint: ['section', 'group']
};

const NODE_ICONS = { section: 'folder', group: 'layers', page: 'file', endpoint: 'code' };
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
const AUTH_TYPES = ['none', 'bearer', 'basic', 'api_key_header', 'api_key_query'];
const INPUT_TYPES = ['none', 'application/json', 'application/xml', 'application/x-www-form-urlencoded', 'multipart/form-data'];
const OUTPUT_TYPES = ['application/json', 'application/xml'];
const MAX_FILE_SIZE = 1024 * 1024;

// Політика пароля: мінімум 8 символів, велика й мала літера, цифра, спецсимвол, лише латиниця
const PASSWORD_RULES = [
    { key: 'len', test: function (value) { return value.length >= 8; } },
    { key: 'upper', test: function (value) { return /[A-Z]/.test(value); } },
    { key: 'lower', test: function (value) { return /[a-z]/.test(value); } },
    { key: 'digit', test: function (value) { return /\d/.test(value); } },
    { key: 'special', test: function (value) { return /[\x21-\x2F\x3A-\x40\x5B-\x60\x7B-\x7E]/.test(value); } },
    { key: 'latin', test: function (value) { return /^[\x21-\x7E]*$/.test(value); } }
];

const EXAMPLE_SECTIONS = [
    { key: 'req', label: 'f_req_example', source: 'content_type', status: false },
    { key: 'ok', label: 'f_ok_example', source: 'accept', status: true },
    { key: 'err', label: 'f_err_example', source: 'accept', status: true }
];

const state = {
    user: null,
    project: null,
    tab: 'projects',
    selected: 'project',
    selectedUser: null,
    closed: new Set(),
    drag: null,
    dirty: false,
    seq: 1,
    ex: null,
    status: { ok: 200, err: 400 }
};

$(document).ready(function () {
    state.user = requireUser([1, 2]);

    if (!state.user) {
        return;
    }

    const projects = DocsStore.userProjects(state.user.login, state.user.role);

    if (!projects.length) {
        window.location.replace(APP.docsUrl);

        return;
    }

    initApp({ page: 'admin', withMenu: false, footerFrom: 'admin' });

    const isAdmin = state.user.role === 1;
    const saved = projects.find(function (item) { return String(item.id) === localStorage.getItem(APP.storage.project); });

    state.project = saved || projects[0];

    $('#tabAccessBtn, #btnNewProject').prop('hidden', !isAdmin);

    initTabs();
    initProjectSelect();
    initProjectModal();
    initTreeEditor();
    initUsers();
    initPanelEvents();
    renderRoles();

    $('#btnProjectSettings').on('click', function () {
        selectNode('project');
    });

    $('#btnReset').on('click', function () {
        confirmDialog({
            title: t('confirm_title'),
            text: t('reset_confirm'),
            confirm: t('reset_demo'),
            onConfirm: function () {
                DocsStore.reset();
                window.location.reload();
            }
        });
    });

    $(document).on('app:lang', function () {
        renderProjectSelect();
        renderTree();
        renderUsers();
        renderRoles();

        if (!state.dirty) {
            renderPanel();
        }
    });

    renderAll();
    bindFooterReveal(['#editPanel', '.adm-tree .panel-scroll']);
    revealPage();
});

/* ------------ HELPERS ------------ */

function renderAll() {
    setHeaderProject(state.project);
    renderProjectSelect();
    renderTree();
    renderUsers();
    renderPanel();
}

function currentNode() {
    const found = state.selected === 'project' ? null : DocsStore.find(state.project.tree, state.selected);

    return found ? found.node : null;
}

function persist() {
    DocsStore.save();
    state.dirty = false;
}

function groupHtml(label, control, hint, forId) {
    return '<div class="f-group"><label class="f-label"' + (forId ? ' for="' + forId + '"' : '') + '>' + label + '</label>' + control + (hint ? '<small class="f-hint">' + hint + '</small>' : '') + '</div>';
}

function inputHtml(id, value, extra) {
    return '<input class="f-input" id="' + id + '" value="' + escapeHtml(value) + '" autocomplete="off" ' + (extra || '') + '>';
}

function textareaHtml(id, value, rows, extraClass) {
    return '<textarea class="f-input ' + (extraClass || '') + '" id="' + id + '" rows="' + rows + '" spellcheck="false">' + escapeHtml(value) + '</textarea>';
}

function checkHtml(id, label, checked, attrs) {
    return '<label class="f-check"><input type="checkbox" id="' + id + '" ' + (attrs || '') + (checked ? ' checked' : '') + '><span class="box">' + icon('check') + '</span><span>' + label + '</span></label>';
}

function actionsHtml(withPublish, withDelete) {
    return '<div class="form-actions"><button type="button" class="btn-main" id="btnSave">' + escapeHtml(t('save')) + '</button>' +
        (withPublish ? '<button type="button" class="btn-line" id="btnPublish">' + icon('send') + '<span>' + escapeHtml(t('publish')) + '</span></button>' : '') +
        (withDelete ? '<button type="button" class="btn-line" id="btnDeleteUser">' + icon('trash') + '<span>' + escapeHtml(t('delete')) + '</span></button>' : '') + '</div>';
}

function statusBadgeHtml(node) {
    return node.type === 'endpoint' && node.status ? '<span class="st st-' + node.status + '">' + escapeHtml(t('st_' + node.status)) + '</span>' : '';
}

function previewUrl(domain, base, folder, file) {
    return 'https://' + domain + ('/' + base + '/' + folder + '/' + file).replace(/\/+/g, '/');
}

function normalizeBase(value) {
    const clean = value.trim().replace(/^\/+|\/+$/g, '');

    return clean ? '/' + clean : '';
}

function normalizeFolder(value) {
    const clean = value.trim().replace(/^\/+|\/+$/g, '');

    return clean ? '/' + clean + '/' : '/';
}

function cleanDomain(value) {
    return value.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
}

function sampleEndpoint() {
    const found = DocsStore.flat(state.project.tree).find(function (node) { return node.type === 'endpoint'; });

    return found || { folder: '/orders/', file: 'create.php' };
}

function allKeys(nodes) {
    return nodes.reduce(function (keys, node) {
        return keys.concat(node.key, node.children ? allKeys(node.children) : []);
    }, []);
}

function containsSystem(node) {
    return !!node.system || (node.children || []).some(containsSystem);
}

/* ------------ DROPDOWN FIELDS (одиночний і множинний вибір) ------------ */

function ddFieldHtml(field, value, multi) {
    return '<div class="dd f-dd" data-field="' + field + '"' + (multi ? ' data-multi data-values="' + escapeHtml(value.join(',')) + '"' : ' data-value="' + escapeHtml(value) + '"') + '><button type="button" class="dd-toggle" aria-haspopup="listbox" aria-expanded="false"><span class="dd-label"></span>' + icon('chevron-down', 'dd-caret') + '</button><ul class="dd-menu" role="listbox"></ul></div>';
}

function setupDd(field, items, value) {
    const dd = $('.f-dd[data-field="' + field + '"]');

    dd.data('items', items);
    setDdValue(dd, value);
}

function setDdValue(dd, value) {
    const items = dd.data('items') || [];
    const current = items.find(function (item) { return String(item.value) === String(value); });

    dd.attr('data-value', value);
    dd.find('.dd-label').text(current ? current.name : '');
    renderDropdown(dd, items, value);
}

function ddValue(field) {
    return $('.f-dd[data-field="' + field + '"]').attr('data-value');
}

function setupMultiDd(field, items, values) {
    const dd = $('.f-dd[data-field="' + field + '"]');

    dd.data('items', items);
    setMultiValues(dd, values);
}

function setMultiValues(dd, values) {
    const items = dd.data('items') || [];
    const names = items.filter(function (item) { return values.indexOf(item.value) !== -1; }).map(function (item) { return item.name; });
    const menu = dd.find('.dd-menu').empty();

    dd.attr('data-values', values.join(','));
    dd.find('.dd-label').text(names.length ? names.join(', ') : t('f_select_types')).toggleClass('placeholder', !names.length);

    $.each(items, function (index, item) {
        const li = $('<li class="dd-item" role="option"></li>').attr('data-value', item.value).toggleClass('active', values.indexOf(item.value) !== -1);

        li.append($('<span></span>').text(item.name), icon('check'));
        menu.append(li);
    });
}

function multiValues(field) {
    return ($('.f-dd[data-field="' + field + '"]').attr('data-values') || '').split(',').filter(Boolean);
}

/* ------------ TABS ------------ */

function initTabs() {
    $('.adm-tab').on('click', function () {
        setTab($(this).attr('data-view'));
    });
}

function setTab(tab) {
    state.tab = tab;
    state.dirty = false;

    $('.adm-tab').each(function () {
        $(this).toggleClass('active', $(this).attr('data-view') === tab);
    });

    $('#viewProjects').prop('hidden', tab !== 'projects');
    $('#viewAccess').prop('hidden', tab !== 'access');

    renderPanel();
}

/* ------------ PROJECTS ------------ */

function initProjectSelect() {
    $('#projectSelect').on('dd:select', function (event, value) {
        localStorage.setItem(APP.storage.project, value);

        state.project = DocsStore.project(value);
        state.selected = 'project';
        state.closed.clear();
        state.dirty = false;

        renderAll();
    });
}

function renderProjectSelect() {
    const dd = $('#projectSelect');
    const items = DocsStore.userProjects(state.user.login, state.user.role).map(function (item) { return { value: item.id, name: item.name }; });

    renderDropdown(dd, items, state.project.id);
    dd.find('.dd-label').text(state.project.name);
}

function initProjectModal() {
    $('#btnNewProject').on('click', function () {
        $('#projectForm .f-input').removeClass('invalid').val('');
        openOverlay($('#projectOverlay'));
        $('#npName').trigger('focus');
    });

    $('#closeProject').on('click', function () {
        closeOverlay($('#projectOverlay'));
    });

    $('#projectOverlay').on('click', function (event) {
        if (event.target === this) {
            closeOverlay($(this));
        }
    });

    $('#projectForm').on('submit', function (event) {
        event.preventDefault();

        const name = $('#npName').val().trim();

        if (name === '') {
            $('#npName').addClass('invalid').trigger('focus');
            showToast('error', t('err_name'));

            return;
        }

        const project = DocsStore.createProject(name, $('#npDescription').val().trim());

        localStorage.setItem(APP.storage.project, project.id);
        state.project = project;
        state.selected = 'project';
        state.closed.clear();

        closeOverlay($('#projectOverlay'));
        showToast('success', t('saved'));
        setTab('projects');
        renderAll();
    });
}

/* ------------ TREE EDITOR ------------ */

function treeRow(node, depth) {
    const isContainer = !!node.children;
    const open = !state.closed.has(node.key);
    const locked = !!node.system;
    const lead = node.m ? '<span class="mtag ' + node.m.toLowerCase() + '">' + node.m + '</span>' : icon(NODE_ICONS[node.type], 'e-ico');
    const toggle = isContainer
        ? '<button type="button" class="ibtn e-toggle" data-act="toggle">' + icon(open ? 'chevron-down' : 'chevron-right') + '</button>'
        : '<span class="e-toggle"></span>';
    const actions = locked
        ? '<span class="e-lock" title="' + escapeHtml(t('sys_locked')) + '">' + icon('lock') + '</span>'
        : '<span class="e-acts"><button type="button" class="ibtn" data-act="hide" title="' + escapeHtml(t('hide')) + '">' + icon(node.hidden ? 'eye-off' : 'eye') + '</button><button type="button" class="ibtn" data-act="delete" title="' + escapeHtml(t('delete')) + '">' + icon('trash') + '</button></span>';

    return '<li><div class="e-row' + (state.selected === node.key ? ' sel' : '') + '"' + (locked ? '' : ' draggable="true"') + ' data-key="' + node.key + '" style="--d:' + depth + '">' +
        icon('grip', 'grip' + (locked ? ' off' : '')) + toggle + lead +
        '<span class="e-title' + (node.hidden ? ' is-hidden' : '') + '">' + escapeHtml(nodeTitle(node)) + '</span>' +
        statusBadgeHtml(node) + actions + '</div>' +
        (isContainer && open ? '<ul class="e-list">' + node.children.map(function (child) { return treeRow(child, depth + 1); }).join('') + '</ul>' : '') + '</li>';
}

function renderTree() {
    $('#editorTree').html('<ul class="e-list">' + state.project.tree.map(function (node) { return treeRow(node, 0); }).join('') + '</ul>');
}

function selectNode(key) {
    state.selected = key;
    state.dirty = false;

    if (state.tab !== 'projects') {
        setTab('projects');
    }

    renderTree();
    renderPanel();
}

function initTreeEditor() {
    const tree = $('#editorTree');

    tree.on('click', '.e-row', function (event) {
        const key = $(this).attr('data-key');
        const action = $(event.target).closest('[data-act]').attr('data-act');

        if (action === 'toggle') {
            state.closed.has(key) ? state.closed.delete(key) : state.closed.add(key);
            renderTree();
        } else if (action === 'hide') {
            const node = DocsStore.find(state.project.tree, key).node;

            node.hidden = !node.hidden;
            persist();
            renderTree();

            if (state.selected === key) {
                renderPanel();
            }
        } else if (action === 'delete') {
            deleteNode(key);
        } else {
            selectNode(key);
        }
    });

    tree.on('dragstart', '.e-row', function (event) {
        state.drag = $(this).attr('data-key');
        event.originalEvent.dataTransfer.effectAllowed = 'move';
        event.originalEvent.dataTransfer.setData('text/plain', state.drag);
    });

    tree.on('dragover', '.e-row', function (event) {
        if (!state.drag) {
            return;
        }

        event.preventDefault();
        tree.find('.e-row').removeClass('drop-before drop-after drop-in');
        $(this).addClass('drop-' + dropZone(event.originalEvent, this));
    });

    tree.on('dragleave', function (event) {
        if (!tree[0].contains(event.originalEvent.relatedTarget)) {
            tree.find('.e-row').removeClass('drop-before drop-after drop-in');
        }
    });

    tree.on('drop', '.e-row', function (event) {
        if (!state.drag) {
            return;
        }

        event.preventDefault();
        moveNode(state.drag, $(this).attr('data-key'), dropZone(event.originalEvent, this));
        state.drag = null;
    });

    tree.on('dragend', function () {
        state.drag = null;
        renderTree();
    });

    $('[data-add]').on('click', function () {
        addNode($(this).attr('data-add'));
    });
}

function dropZone(event, element) {
    const rect = element.getBoundingClientRect();
    const y = (event.clientY - rect.top) / rect.height;

    return y < 0.3 ? 'before' : (y > 0.7 ? 'after' : 'in');
}

function moveNode(key, targetKey, zone) {
    const source = DocsStore.find(state.project.tree, key);
    const target = DocsStore.find(state.project.tree, targetKey);

    if (!source || !target || source.node.system || key === targetKey || DocsStore.find(source.node.children || [], targetKey)) {
        showToast('error', t('not_allowed'));

        return;
    }

    let list;
    let parentType;
    let index;

    if (zone === 'in' && target.node.children) {
        list = target.node.children;
        parentType = target.node.type;
    } else {
        list = target.list;
        parentType = target.parent ? target.parent.type : 'root';
    }

    if (NODE_RULES[parentType].indexOf(source.node.type) === -1) {
        showToast('error', t('not_allowed'));

        return;
    }

    source.list.splice(source.list.indexOf(source.node), 1);

    if (zone === 'in' && target.node.children) {
        index = list.length;
        state.closed.delete(target.node.key);
    } else {
        index = list.indexOf(target.node) + (zone === 'after' ? 1 : 0);
    }

    list.splice(index, 0, source.node);
    persist();
    renderTree();
    showToast('success', t('moved'));
}

function addNode(type) {
    const tree = state.project.tree;
    const found = state.selected === 'project' ? null : DocsStore.find(tree, state.selected);
    let list = null;
    let index = 0;

    if (found && found.node.children && NODE_RULES[found.node.type].indexOf(type) !== -1) {
        list = found.node.children;
        index = list.length;
        state.closed.delete(found.node.key);
    } else if (found) {
        const siblingParent = found.parent ? found.parent.type : 'root';

        if (NODE_RULES[siblingParent].indexOf(type) !== -1) {
            list = found.list;
            index = list.indexOf(found.node) + 1;
        }
    }

    if (!list && type === 'section') {
        list = tree;
        index = tree.length;
    }

    if (!list) {
        showToast('error', t('select_parent_first'));

        return;
    }

    let key;

    do {
        key = 'new-' + type + '-' + (state.seq++);
    } while (allKeys(tree).indexOf(key) !== -1);

    const node = { key: key, type: type, title: t('new_item') };

    if (type === 'section' || type === 'group') {
        node.children = [];
    } else if (type === 'page') {
        node.status = 'published';
        node.body = '';
    } else {
        Object.assign(node, {
            status: 'draft',
            m: 'POST',
            folder: '/',
            file: 'method.php',
            desc: '',
            content_types: ['application/json'],
            accept: ['application/json'],
            req: { examples: { json: '', xml: '' } },
            ok: { status: 200, examples: { json: '', xml: '' } },
            err: { status: 400, examples: { json: '', xml: '' } },
            codes: [[200, '']],
            notes: ''
        });
    }

    list.splice(index, 0, node);
    persist();
    selectNode(key);
    $('#eTitle, #fTitle').first().trigger('focus').trigger('select');
}

function deleteNode(key) {
    const found = DocsStore.find(state.project.tree, key);

    if (!found || containsSystem(found.node)) {
        showToast('error', t('system_page'));

        return;
    }

    confirmDialog({
        title: t('confirm_title'),
        text: t('confirm_delete'),
        confirm: t('delete'),
        onConfirm: function () {
            found.list.splice(found.list.indexOf(found.node), 1);

            if (state.selected === key || DocsStore.find(found.node.children || [], state.selected)) {
                state.selected = 'project';
            }

            persist();
            renderTree();
            renderPanel();
        }
    });
}

/* ------------ PARENT (обов'язковий батьківський розділ або група) ------------ */

function parentItems(node) {
    const allowed = PARENT_RULES[node.type];
    const excluded = node.children ? allKeys(node.children).concat(node.key) : [node.key];
    const items = [];

    if (allowed.indexOf('root') !== -1) {
        items.push({ value: 'root', name: t('f_parent_root') });
    }

    (function walk(nodes, trail) {
        nodes.forEach(function (item) {
            if (!item.children) {
                return;
            }

            const path = trail.concat(nodeTitle(item));

            if (allowed.indexOf(item.type) !== -1 && excluded.indexOf(item.key) === -1) {
                items.push({ value: item.key, name: path.join(' / ') });
            }

            walk(item.children, path);
        });
    })(state.project.tree, []);

    return items;
}

function parentFieldHtml(node) {
    if (node.system) {
        return '';
    }

    return '<div class="f-group"><label class="f-label">' + escapeHtml(t('f_parent')) + '</label>' + ddFieldHtml('parent', '') + '</div>';
}

function setupParentField(node) {
    if (node.system) {
        return;
    }

    const found = DocsStore.find(state.project.tree, node.key);

    setupDd('parent', parentItems(node), found.parent ? found.parent.key : 'root');
}

function checkParent(node) {
    if (node.system) {
        return true;
    }

    const value = ddValue('parent');
    const valid = parentItems(node).some(function (item) { return item.value === value; });

    if (!valid) {
        showToast('error', t('err_parent'));
    }

    return valid;
}

function moveToParent(node) {
    if (node.system) {
        return;
    }

    const value = ddValue('parent');
    const found = DocsStore.find(state.project.tree, node.key);
    const current = found.parent ? found.parent.key : 'root';

    if (value === current) {
        return;
    }

    const target = value === 'root' ? state.project.tree : DocsStore.find(state.project.tree, value).node.children;

    found.list.splice(found.list.indexOf(node), 1);
    target.push(node);
    state.closed.delete(value);
}

/* ------------ PANEL ROUTER ------------ */

function initPanelEvents() {
    const panel = $('#editPanel');

    panel.on('input change', function () {
        state.dirty = true;
    });

    $(document).on('field:change', function () {
        state.dirty = true;
    });

    $(document).on('dd:select', '.f-dd[data-field]:not([data-multi])', function (event, value) {
        setDdValue($(this), value);
        $(this).trigger('field:change');
    });

    $(document).on('dd:select', '.f-dd[data-multi]', function (event, value) {
        const dd = $(this);
        let values = multiValues(dd.attr('data-field'));

        if (value === 'none') {
            values = values.indexOf('none') !== -1 ? [] : ['none'];
        } else {
            values = values.filter(function (item) { return item !== 'none'; });

            const index = values.indexOf(value);

            index === -1 ? values.push(value) : values.splice(index, 1);
        }

        setMultiValues(dd, values);
        dd.trigger('field:change');
    });

    panel.on('click', '#btnSave', function () {
        saveCurrent(false);
    });

    panel.on('click', '#btnPublish', function () {
        saveCurrent(true);
    });

    panel.on('click', '#btnOpenSettings', function () {
        selectNode('project');
    });

    panel.on('click', '#btnDeleteUser', deleteUser);
}

function renderPanel() {
    state.dirty = false;

    if (state.tab === 'access') {
        renderUserForm();
    } else {
        const node = currentNode();

        if (state.selected !== 'project' && !node) {
            state.selected = 'project';
        }

        if (!node) {
            renderProjectForm();
        } else if (node.type === 'endpoint') {
            renderEndpointForm(node);
        } else if (node.type === 'page') {
            renderPageForm(node);
        } else {
            renderContainerForm(node);
        }
    }

    applyTexts($('#editPanel'));
    refreshFooter();
}

function saveCurrent(publish) {
    if (state.tab === 'access') {
        saveUser();

        return;
    }

    const node = currentNode();

    if (!node) {
        saveProject();
    } else if (node.type === 'endpoint') {
        saveEndpoint(node, publish);
    } else if (node.type === 'page') {
        savePage(node);
    } else {
        saveContainer(node);
    }
}

/* ------------ PROJECT FORM ------------ */

function renderProjectForm() {
    const project = state.project;

    $('#editPanel').html(
        '<h2>' + icon('sliders') + escapeHtml(t('project_settings')) + '</h2>' +
        groupHtml(escapeHtml(t('f_name')), inputHtml('pName', project.name), '', 'pName') +
        groupHtml(escapeHtml(t('f_description')), textareaHtml('pDescription', project.description, 4), escapeHtml(t('f_description_hint')), 'pDescription') +
        '<div class="f-grid">' +
            groupHtml(escapeHtml(t('f_domain')), inputHtml('pDomain', project.domain), escapeHtml(t('f_domain_hint')), 'pDomain') +
            groupHtml(escapeHtml(t('f_base')), inputHtml('pBase', project.base_path), escapeHtml(t('f_base_hint')), 'pBase') +
        '</div>' +
        '<div class="f-grid">' +
            groupHtml(escapeHtml(t('f_code')), inputHtml('pCode', project.code), '', 'pCode') +
            groupHtml(escapeHtml(t('f_version')), inputHtml('pVersion', project.version + ' (' + project.date + ')', 'readonly'), escapeHtml(t('f_version_hint')), 'pVersion') +
        '</div>' +
        groupHtml(escapeHtml(t('f_example')), '<div class="url-preview" id="pExample"></div>') +
        actionsHtml(false)
    );

    $('#pDomain, #pBase').on('input', updateProjectExample);
    updateProjectExample();
}

function updateProjectExample() {
    const sample = sampleEndpoint();

    $('#pExample').text(previewUrl(cleanDomain($('#pDomain').val()), normalizeBase($('#pBase').val()), sample.folder, sample.file));
}

function saveProject() {
    const project = state.project;
    const name = $('#pName').val().trim();
    const domain = cleanDomain($('#pDomain').val());

    $('.f-input').removeClass('invalid');

    if (name === '') {
        $('#pName').addClass('invalid').trigger('focus');
        showToast('error', t('err_name'));

        return;
    }

    if (!/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:\d+)?$/i.test(domain)) {
        $('#pDomain').addClass('invalid').trigger('focus');
        showToast('error', t('err_domain'));

        return;
    }

    project.name = name;
    project.description = $('#pDescription').val().trim();
    project.domain = domain;
    project.base_path = normalizeBase($('#pBase').val());
    project.code = $('#pCode').val().trim();

    persist();
    showToast('success', t('saved'));
    renderAll();
}

/* ------------ CONTAINER & PAGE FORMS ------------ */

function nameFieldsHtml(node, prefix, keyEditable) {
    return '<div class="f-grid">' +
        groupHtml(escapeHtml(t('f_title')), inputHtml(prefix + 'Title', nodeTitle(node), node.system ? 'readonly' : ''), '', prefix + 'Title') +
        groupHtml(escapeHtml(t('f_key')), inputHtml(prefix + 'Key', node.key, keyEditable ? '' : 'readonly'), escapeHtml(t('f_key_hint')), prefix + 'Key') +
    '</div>';
}

function hiddenFieldHtml(node) {
    return node.system ? '<div class="note-box">' + escapeHtml(t('sys_locked')) + '</div>' : '<div class="f-group">' + checkHtml('fHidden', escapeHtml(t('f_hidden')), node.hidden) + '</div>';
}

function renderContainerForm(node) {
    $('#editPanel').html(
        '<h2>' + icon(NODE_ICONS[node.type]) + escapeHtml(nodeTitle(node)) + '</h2>' +
        nameFieldsHtml(node, 'f', false) + parentFieldHtml(node) + hiddenFieldHtml(node) +
        (node.system ? '' : actionsHtml(false))
    );

    setupParentField(node);
}

function saveContainer(node) {
    const title = $('#fTitle').val().trim();

    if (title === '') {
        $('#fTitle').addClass('invalid');
        showToast('error', t('err_name'));

        return;
    }

    if (!checkParent(node)) {
        return;
    }

    node.title = title;
    node.hidden = $('#fHidden').is(':checked');
    moveToParent(node);

    persist();
    showToast('success', t('saved'));
    renderTree();
    renderPanel();
}

function renderPageForm(node) {
    let content = '';

    if (node.system === 'intro') {
        content = '<div class="note-box">' + escapeHtml(t('note_intro')) + '</div><div class="form-actions"><button type="button" class="btn-line" id="btnOpenSettings">' + icon('sliders') + '<span>' + escapeHtml(t('sys_open_settings')) + '</span></button></div>';
    } else if (node.system === 'auth') {
        content = authFormHtml();
    } else if (node.system) {
        content = '<div class="note-box">' + escapeHtml(t(node.system === 'formats' ? 'note_formats' : 'note_errors')) + '</div>';
    } else {
        content = groupHtml(escapeHtml(t('f_body')), textareaHtml('fBody', node.body || '', 12), escapeHtml(t('f_body_hint')), 'fBody');
    }

    $('#editPanel').html(
        '<h2>' + icon('file') + escapeHtml(nodeTitle(node)) + '</h2>' +
        nameFieldsHtml(node, 'f', false) + parentFieldHtml(node) + hiddenFieldHtml(node) +
        content + (node.system && node.system !== 'auth' ? '' : actionsHtml(false))
    );

    setupParentField(node);

    if (node.system === 'auth') {
        initAuthForm();
    }
}

function savePage(node) {
    const title = $('#fTitle').val().trim();

    if (title === '') {
        $('#fTitle').addClass('invalid');
        showToast('error', t('err_name'));

        return;
    }

    if (!checkParent(node)) {
        return;
    }

    if (!node.system) {
        node.title = title;
        node.hidden = $('#fHidden').is(':checked');
        node.body = $('#fBody').val();
        moveToParent(node);
    } else if (node.system === 'auth') {
        const auth = state.project.auth;

        auth.type = ddValue('auth_type');
        auth.header = $('#aHeader').val().trim() || 'X-API-Key';
        auth.param = $('#aParam').val().trim() || 'api_key';
        auth.note = $('#aNote').val().trim();
    }

    persist();
    showToast('success', t('saved'));
    renderTree();
    renderPanel();
}

/* ------------ AUTH FORM ------------ */

function authFormHtml() {
    const auth = state.project.auth;

    return '<div class="f-group"><label class="f-label">' + escapeHtml(t('f_auth_type')) + '</label>' + ddFieldHtml('auth_type', auth.type) + '</div>' +
        '<div class="f-grid">' +
            '<div id="aHeaderGroup">' + groupHtml(escapeHtml(t('f_auth_header')), inputHtml('aHeader', auth.header), '', 'aHeader') + '</div>' +
            '<div id="aParamGroup">' + groupHtml(escapeHtml(t('f_auth_param')), inputHtml('aParam', auth.param), '', 'aParam') + '</div>' +
        '</div>' +
        groupHtml(escapeHtml(t('f_auth_note')), textareaHtml('aNote', auth.note, 3), escapeHtml(t('f_auth_note_hint')), 'aNote') +
        '<div class="f-group"><label class="f-label">' + escapeHtml(t('auth_preview')) + '</label><div class="preview-box" id="aPreview"></div></div>';
}

function initAuthForm() {
    setupDd('auth_type', AUTH_TYPES.map(function (type) { return { value: type, name: t('auth_t_' + type) }; }), state.project.auth.type);

    $('#aHeader, #aParam, #aNote').on('input', updateAuthPreview);
    $('.f-dd[data-field="auth_type"]').on('field:change', updateAuthPreview);
    updateAuthPreview();
}

function updateAuthPreview() {
    const type = ddValue('auth_type');
    const note = $('#aNote').val().trim();
    let html = '<p>' + t('auth_' + type).replace('{header}', escapeHtml($('#aHeader').val())).replace('{param}', escapeHtml($('#aParam').val())) + '</p>';

    if (type === 'bearer') {
        html += '<p>' + t('auth_bearer_2') + '</p>';
    }

    if (note) {
        html += '<p>' + escapeHtml(note).replace(/\n/g, '<br>') + '</p>';
    }

    $('#aHeaderGroup').toggle(type === 'api_key_header');
    $('#aParamGroup').toggle(type === 'api_key_query');
    $('#aPreview').html(html);
}

/* ------------ ENDPOINT FORM ------------ */

function exampleFormats(types) {
    const list = [];

    if (types.indexOf('application/json') !== -1) {
        list.push('json');
    }

    if (types.indexOf('application/xml') !== -1) {
        list.push('xml');
    }

    return list;
}

function exampleBlockHtml(section, format, first) {
    const id = 'ex-' + section.key + '-' + format;
    const label = t(section.label) + ' ' + format.toUpperCase();
    const status = section.status && first
        ? '<input class="f-input ex-status" data-status="' + section.key + '" inputmode="numeric" maxlength="3" value="' + escapeHtml(state.status[section.key]) + '" title="' + escapeHtml(t('f_status')) + '">'
        : '';

    return '<div class="f-group ex-group" data-section="' + section.key + '" data-format="' + format + '">' +
        '<div class="example-head"><label class="f-label" for="' + id + '">' + escapeHtml(label) + '</label>' + status +
        '<span class="pill" hidden></span>' +
        '<button type="button" class="ibtn-field" data-upload title="' + escapeHtml(t('upload_file')) + '" aria-label="' + escapeHtml(t('upload_file')) + '">' + icon('upload') + '</button>' +
        '<input type="file" hidden accept=".json,.xml,.txt,application/json,application/xml,text/xml,text/plain"></div>' +
        '<div class="ex-wrap">' + textareaHtml(id, state.ex[section.key][format], 9, 'f-code ex-input') +
        '<button type="button" class="ex-copy" data-copy-example title="' + escapeHtml(t('copy')) + '" aria-label="' + escapeHtml(t('copy')) + '">' + icon('copy') + '</button></div>' +
        '<div class="f-error" hidden></div></div>';
}

function renderExamples() {
    const html = EXAMPLE_SECTIONS.map(function (section) {
        const formats = exampleFormats(multiValues(section.source));

        if (!formats.length) {
            return section.key === 'req' ? '<div class="note-box">' + escapeHtml(t('f_no_example')) + '</div>' : '';
        }

        return formats.map(function (format, index) { return exampleBlockHtml(section, format, index === 0); }).join('');
    }).join('');

    $('#exampleSection').html(html);
    $('#exampleSection .ex-group').each(function () { validateExample($(this)); });
}

function codeRowHtml(code, text) {
    return '<div class="code-row"><input class="f-input" inputmode="numeric" maxlength="3" data-code placeholder="' + escapeHtml(t('f_code_ph')) + '" value="' + escapeHtml(code) + '">' +
        '<input class="f-input" data-text placeholder="' + escapeHtml(t('f_code_text_ph')) + '" value="' + escapeHtml(text) + '">' +
        '<button type="button" class="ibtn" data-remove-code>' + icon('trash') + '</button></div>';
}

function renderEndpointForm(node) {
    const accept = node.accept || [];
    const inputs = node.content_types || [];

    state.ex = {};
    ['req', 'ok', 'err'].forEach(function (key) {
        const examples = node[key] && node[key].examples ? node[key].examples : {};

        state.ex[key] = { json: examples.json || '', xml: examples.xml || '' };
    });
    state.status = { ok: (node.ok && node.ok.status) || 200, err: (node.err && node.err.status) || 400 };

    $('#editPanel').html(
        '<h2>' + icon('code') + escapeHtml(node.title) + statusBadgeHtml(node) + '</h2>' +
        nameFieldsHtml(node, 'e', node.status === 'draft') + parentFieldHtml(node) +
        '<div class="f-grid">' +
            '<div class="f-group"><label class="f-label">' + escapeHtml(t('f_method')) + '</label>' + ddFieldHtml('method', node.m) + '</div>' +
            groupHtml(escapeHtml(t('f_folder')), inputHtml('eFolder', node.folder), escapeHtml(t('f_folder_hint')), 'eFolder') +
            groupHtml(escapeHtml(t('f_file')), inputHtml('eFile', node.file), escapeHtml(t('f_file_hint')), 'eFile') +
        '</div>' +
        '<div class="f-group"><div class="url-preview" id="eUrl"></div></div>' +
        groupHtml(escapeHtml(t('f_desc')), textareaHtml('eDesc', node.desc || '', 4), '', 'eDesc') +
        '<div class="f-grid">' +
            '<div class="f-group"><label class="f-label">' + escapeHtml(t('f_ct')) + '</label>' + ddFieldHtml('content_type', inputs, true) + '</div>' +
            '<div class="f-group"><label class="f-label">' + escapeHtml(t('f_accept')) + '</label>' + ddFieldHtml('accept', accept, true) + '</div>' +
        '</div>' +
        '<div class="f-group"><label class="f-label">' + escapeHtml(t('f_codes')) + '</label><div id="codeRows">' + (node.codes || []).map(function (row) { return codeRowHtml(row[0], row[1]); }).join('') + '</div>' +
            '<button type="button" class="btn-line" id="btnAddCode">' + icon('plus') + '<span>' + escapeHtml(t('add_code')) + '</span></button><small class="f-hint">' + escapeHtml(t('f_codes_hint')) + '</small></div>' +
        groupHtml(escapeHtml(t('f_notes')), textareaHtml('eNotes', node.notes || '', 3), '', 'eNotes') +
        '<div id="exampleSection"></div>' +
        '<div class="note-box">' + escapeHtml(t('f_fields_note')) + '</div>' +
        '<div class="f-group">' + checkHtml('eHidden', escapeHtml(t('f_hidden')), node.hidden) + '</div>' +
        actionsHtml(true)
    );

    setupParentField(node);
    setupDd('method', METHODS.map(function (method) { return { value: method, name: method }; }), node.m);
    setupMultiDd('content_type', INPUT_TYPES.map(function (type) { return { value: type, name: type === 'none' ? t('f_ct_none') : type }; }), inputs);
    setupMultiDd('accept', OUTPUT_TYPES.map(function (type) { return { value: type, name: type }; }), accept);

    $('#eFolder, #eFile').on('input', updateEndpointUrl);
    $('.f-dd[data-field="content_type"], .f-dd[data-field="accept"]').on('field:change', renderExamples);

    updateEndpointUrl();
    renderExamples();
    initEndpointEvents();
}

function updateEndpointUrl() {
    const project = state.project;

    $('#eUrl').text(previewUrl(project.domain, normalizeBase(project.base_path), normalizeFolder($('#eFolder').val()), $('#eFile').val().trim()));
}

function initEndpointEvents() {
    const panel = $('#editPanel');

    panel.off('.endpoint');

    panel.on('click.endpoint', '#btnAddCode', function () {
        $('#codeRows').append(codeRowHtml('', ''));
        state.dirty = true;
    });

    panel.on('click.endpoint', '[data-remove-code]', function () {
        $(this).closest('.code-row').remove();
        state.dirty = true;
    });

    panel.on('input.endpoint', '.ex-input', function () {
        const group = $(this).closest('.ex-group');

        state.ex[group.attr('data-section')][group.attr('data-format')] = $(this).val();
        validateExample(group);
    });

    panel.on('input.endpoint', '.ex-status', function () {
        state.status[$(this).attr('data-status')] = $(this).val();
    });

    panel.on('click.endpoint', '[data-copy-example]', function () {
        const button = $(this);
        const text = button.closest('.ex-wrap').find('.ex-input').val();

        copyText(text).then(function () {
            button.addClass('done').html(icon('check'));
            setTimeout(function () { button.removeClass('done').html(icon('copy')); }, 1400);
        });
    });

    panel.on('click.endpoint', '[data-upload]', function () {
        $(this).closest('.ex-group').find('input[type="file"]').trigger('click');
    });

    panel.on('change.endpoint', '.ex-group input[type="file"]', function () {
        const file = this.files[0];
        const group = $(this).closest('.ex-group');
        const input = this;

        if (!file) {
            return;
        }

        if (file.size > MAX_FILE_SIZE) {
            showToast('error', t('file_too_big'));
            input.value = '';

            return;
        }

        const reader = new FileReader();

        reader.onload = function () {
            group.find('.ex-input').val(reader.result);
            state.ex[group.attr('data-section')][group.attr('data-format')] = reader.result;
            validateExample(group);
            state.dirty = true;
            input.value = '';
        };

        reader.readAsText(file, 'UTF-8');
    });
}

function checkExample(text, format) {
    const value = text.trim();

    if (value === '') {
        return null;
    }

    if (format === 'xml') {
        if (value.charAt(0) !== '<') {
            return { valid: false, message: t('not_xml') };
        }

        const doc = new DOMParser().parseFromString(value, 'application/xml');
        const error = doc.getElementsByTagName('parsererror')[0];

        if (!error) {
            return { valid: true };
        }

        const detail = error.getElementsByTagName('div')[0];
        const raw = (detail ? detail.textContent : error.textContent).replace(/\s+/g, ' ').trim();

        return { valid: false, message: raw.slice(0, 220) };
    }

    try {
        JSON.parse(value);

        return { valid: true };
    } catch (error) {
        return { valid: false, message: value.charAt(0) === '<' ? t('not_json') : error.message };
    }
}

function validateExample(group) {
    const format = group.attr('data-format');
    const result = checkExample(group.find('.ex-input').val(), format);
    const pill = group.find('.pill');
    const message = group.find('.f-error');

    group.find('.ex-input').toggleClass('invalid', !!result && !result.valid);

    if (!result) {
        pill.prop('hidden', true);
        message.prop('hidden', true);

        return true;
    }

    pill.prop('hidden', false)
        .toggleClass('ok', result.valid)
        .toggleClass('bad', !result.valid)
        .text(t((result.valid ? 'valid_' : 'invalid_') + format));

    message.prop('hidden', result.valid).text(result.valid ? '' : result.message);

    return result.valid;
}

function collectCodes() {
    const rows = [];

    $('#codeRows .code-row').each(function () {
        const code = Number($(this).find('[data-code]').val());

        if (code >= 100 && code <= 599) {
            rows.push([code, $(this).find('[data-text]').val().trim()]);
        }
    });

    return rows;
}

function saveEndpoint(node, publish) {
    const title = $('#eTitle').val().trim();
    const file = $('#eFile').val().trim();

    $('.f-input').removeClass('invalid');

    if (title === '') {
        $('#eTitle').addClass('invalid').trigger('focus');
        showToast('error', t('err_name'));

        return;
    }

    if (file === '') {
        $('#eFile').addClass('invalid').trigger('focus');
        showToast('error', t('err_file'));

        return;
    }

    if (!checkParent(node)) {
        return;
    }

    let examplesValid = true;

    $('#exampleSection .ex-group').each(function () {
        examplesValid = validateExample($(this)) && examplesValid;
    });

    if (publish && !examplesValid) {
        showToast('error', t('err_example'));

        return;
    }

    const newKey = $('#eKey').val().trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');

    if (node.status === 'draft' && newKey && newKey !== node.key && allKeys(state.project.tree).indexOf(newKey) === -1) {
        node.key = newKey;
        state.selected = newKey;
    }

    node.title = title;
    node.m = ddValue('method');
    node.folder = normalizeFolder($('#eFolder').val());
    node.file = file;
    node.desc = $('#eDesc').val();
    node.content_types = multiValues('content_type');
    node.accept = multiValues('accept');
    node.codes = collectCodes();
    node.notes = $('#eNotes').val();
    node.hidden = $('#eHidden').is(':checked');
    node.req = Object.assign(node.req || {}, { examples: Object.assign({}, state.ex.req) });
    node.ok = Object.assign(node.ok || {}, { status: Number(state.status.ok) || 200, examples: Object.assign({}, state.ex.ok) });
    node.err = Object.assign(node.err || {}, { status: Number(state.status.err) || 400, examples: Object.assign({}, state.ex.err) });
    delete node.req.example;
    delete node.ok.example;
    delete node.err.example;

    moveToParent(node);

    if (publish) {
        node.status = 'published';
        DocsStore.publishBump(state.project);
        setHeaderProject(state.project);
        showToast('success', t('published_toast') + ' ' + state.project.version);
    } else {
        if (node.status === 'published') {
            node.status = 'pending';
        }

        showToast('success', t('saved'));
    }

    persist();
    renderTree();
    renderPanel();
}

/* ------------ ACCESS (користувачі, ролі, доступ до проєктів) ------------ */

function initUsers() {
    $('#userList').on('click', '.u-row', function () {
        state.selectedUser = Number($(this).attr('data-id'));
        renderUsers();
        renderPanel();
    });

    $('#btnAddUser').on('click', function () {
        state.selectedUser = 'new';
        renderUsers();
        renderPanel();
    });

    $(document).on('field:change', '.f-dd[data-field="role"]', function () {
        syncProjectsField();
    });

    $('#editPanel').on('input', '#uPassword', updatePasswordRules);
}

function renderUsers() {
    const users = DocsStore.users();

    $('#userList').html(users.length ? users.map(function (user) {
        const initials = (user.name || user.login).trim().slice(0, 2).toUpperCase();

        return '<div class="u-row' + (state.selectedUser === user.id ? ' sel' : '') + '" data-id="' + user.id + '"><span class="u-avatar">' + escapeHtml(initials) + '</span>' +
            '<span class="u-main"><b>' + escapeHtml(user.name || user.login) + '</b><small>' + escapeHtml(user.login) + '</small></span>' +
            (user.active ? '' : '<span class="st st-draft">' + escapeHtml(t('inactive')) + '</span>') +
            '<span class="st st-role">' + escapeHtml(t('role_' + user.role)) + '</span></div>';
    }).join('') : '<p class="f-hint">' + escapeHtml(t('users_empty')) + '</p>');
}

function renderRoles() {
    $('#rolesLegend').html([1, 2, 3].map(function (role) {
        return '<div class="role-item"><b>' + escapeHtml(t('role_' + role)) + '</b><small>' + escapeHtml(t('role_' + role + '_d')) + '</small></div>';
    }).join(''));
}

function currentUserRecord() {
    if (state.selectedUser === 'new') {
        return { id: null, login: '', name: '', role: 3, active: true, projects: [] };
    }

    return DocsStore.users().find(function (user) { return user.id === state.selectedUser; }) || null;
}

function requiredLabel(text) {
    return escapeHtml(text) + ' <span class="req-mark">*</span>';
}

function renderUserForm() {
    const user = currentUserRecord();

    if (!user) {
        $('#editPanel').html('<div class="empty-hint">' + escapeHtml(t('select_user')) + '</div>');

        return;
    }

    $('#editPanel').html(
        '<h2>' + icon('user') + escapeHtml(user.id ? (user.name || user.login) : t('user_new')) + '</h2>' +
        '<div class="f-grid">' + groupHtml(requiredLabel(t('f_login')), inputHtml('uLogin', user.login), '', 'uLogin') + groupHtml(escapeHtml(t('f_user_name')), inputHtml('uName', user.name), '', 'uName') + '</div>' +
        groupHtml(user.id ? escapeHtml(t('f_password')) : requiredLabel(t('f_password')), inputHtml('uPassword', '', 'type="password" autocomplete="new-password"'), escapeHtml(t('f_password_hint')), 'uPassword') +
        '<ul class="pw-rules" id="pwRules" aria-label="' + escapeHtml(t('pw_title')) + '">' + PASSWORD_RULES.map(function (rule) {
            return '<li data-rule="' + rule.key + '">' + icon('check') + '<span>' + escapeHtml(t('pw_rule_' + rule.key)) + '</span></li>';
        }).join('') + '</ul>' +
        '<div class="f-grid">' +
            '<div class="f-group"><label class="f-label">' + escapeHtml(t('f_role')) + '</label>' + ddFieldHtml('role', String(user.role)) + '</div>' +
            '<div class="f-group"><label class="f-label">' + escapeHtml(t('f_user_projects')) + '</label>' + ddFieldHtml('user_projects', user.projects.map(String), true) + '</div>' +
        '</div>' +
        '<div class="f-group">' + checkHtml('uActive', escapeHtml(t('f_active')), user.active) + '</div>' +
        actionsHtml(false, !!user.id)
    );

    setupDd('role', [1, 2, 3].map(function (role) { return { value: String(role), name: t('role_' + role) }; }), String(user.role));
    setupMultiDd('user_projects', DocsStore.projects().map(function (project) { return { value: String(project.id), name: project.name }; }), user.projects.map(String));
    syncProjectsField();
    updatePasswordRules();
}

function syncProjectsField() {
    const all = ddValue('role') === '1';
    const dd = $('.f-dd[data-field="user_projects"]');

    dd.toggleClass('is-disabled', all);
    dd.find('.dd-label').text(all ? t('f_user_projects_all') : (multiValues('user_projects').length ? dd.find('.dd-label').text() : t('f_select_types')));

    if (!all) {
        setMultiValues(dd, multiValues('user_projects'));
    }
}

function passwordProblems(value) {
    return PASSWORD_RULES.filter(function (rule) { return !rule.test(value); }).map(function (rule) { return rule.key; });
}

function updatePasswordRules() {
    const value = $('#uPassword').val() || '';

    $('#pwRules li').each(function () {
        const key = $(this).attr('data-rule');
        const rule = PASSWORD_RULES.find(function (item) { return item.key === key; });

        $(this).toggleClass('ok', value !== '' && rule.test(value)).toggleClass('bad', value !== '' && !rule.test(value));
    });
}

function activeAdmins(excludeId, nextUser) {
    const users = DocsStore.users().filter(function (item) { return item.id !== excludeId; });

    if (nextUser) {
        users.push(nextUser);
    }

    return users.filter(function (item) { return item.role === 1 && item.active; }).length;
}

function saveUser() {
    const existing = currentUserRecord();
    const login = $('#uLogin').val().trim();

    $('.f-input').removeClass('invalid');

    if (!/^[a-z0-9._-]{3,}$/i.test(login)) {
        $('#uLogin').addClass('invalid').trigger('focus');
        showToast('error', t('err_login'));

        return;
    }

    const duplicate = DocsStore.users().some(function (item) { return item.login.toLowerCase() === login.toLowerCase() && item.id !== existing.id; });

    if (duplicate) {
        $('#uLogin').addClass('invalid').trigger('focus');
        showToast('error', t('err_login_exists'));

        return;
    }

    const password = $('#uPassword').val();

    if (!existing.id && password === '') {
        $('#uPassword').addClass('invalid').trigger('focus');
        showToast('error', t('err_password_required'));

        return;
    }

    if (password !== '' && passwordProblems(password).length) {
        $('#uPassword').addClass('invalid').trigger('focus');
        showToast('error', t('err_password_policy'));

        return;
    }

    const user = {
        id: existing.id,
        login: login,
        name: $('#uName').val().trim(),
        role: Number(ddValue('role')),
        active: $('#uActive').is(':checked'),
        projects: multiValues('user_projects').map(Number)
    };

    if (existing.id && existing.login.toLowerCase() === state.user.login.toLowerCase() && !user.active) {
        showToast('error', t('err_self'));

        return;
    }

    if (activeAdmins(existing.id, user) < 1) {
        showToast('error', t('err_last_admin'));

        return;
    }

    if (user.role === 1) {
        user.projects = [];
    }

    const saved = DocsStore.saveUser(user);

    if (existing.id && existing.login.toLowerCase() === state.user.login.toLowerCase()) {
        state.user = { login: saved.login, role: saved.role };
        localStorage.setItem(APP.storage.user, JSON.stringify(state.user));
    }

    state.selectedUser = saved.id;
    showToast('success', t('saved'));
    renderUsers();
    renderPanel();
}

function deleteUser() {
    const user = currentUserRecord();

    if (!user || !user.id) {
        return;
    }

    if (user.login.toLowerCase() === state.user.login.toLowerCase()) {
        showToast('error', t('err_self'));

        return;
    }

    if (user.role === 1 && activeAdmins(user.id) < 1) {
        showToast('error', t('err_last_admin'));

        return;
    }

    confirmDialog({
        title: t('confirm_title'),
        text: t('confirm_delete_user') + ' ' + (user.name || user.login),
        confirm: t('delete'),
        onConfirm: function () {
            DocsStore.removeUser(user.id);
            state.selectedUser = null;
            renderUsers();
            renderPanel();
        }
    });
}
