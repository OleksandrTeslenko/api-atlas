const HTTP_NAMES = {
    200: 'OK', 201: 'Created', 202: 'Accepted', 204: 'No Content',
    301: 'Moved Permanently', 302: 'Found', 304: 'Not Modified',
    400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 405: 'Method Not Allowed',
    409: 'Conflict', 415: 'Unsupported Media Type', 422: 'Unprocessable Entity', 429: 'Too Many Requests',
    500: 'Internal Server Error', 502: 'Bad Gateway', 503: 'Service Unavailable', 504: 'Gateway Timeout'
};

const ERROR_GROUPS = {
    2: [200, 201, 202, 204],
    3: [301, 302, 304],
    4: [400, 401, 403, 404, 405, 409, 415, 422, 429],
    5: [500, 502, 503, 504]
};

const HTTP_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
const NODE_ICONS = { section: 'folder', group: 'layers', page: 'file', endpoint: 'code' };
const QUICK_ICONS = { auth: 'lock', formats: 'code', errors: 'info' };

const SAMPLES = {
    requestJson: '{\n    "orderId": "000123",\n    "clientId": 4821,\n    "filialCode": "KY-01",\n    "comment": "Handle with care"\n}',
    requestXml: '<?xml version="1.0" encoding="UTF-8"?>\n<ORDER>\n    <ORDER_ID>000123</ORDER_ID>\n    <CLIENT_ID>4821</CLIENT_ID>\n    <FILIAL_CODE>KY-01</FILIAL_CODE>\n    <COMMENT>Handle with care</COMMENT>\n</ORDER>',
    responseJson: '{\n    "id": "ord_7f3a91",\n    "orderId": "000123",\n    "status": "new"\n}',
    responseXml: '<?xml version="1.0" encoding="UTF-8"?>\n<RESULT>\n    <ID>ord_7f3a91</ID>\n    <ORDER_ID>000123</ORDER_ID>\n    <STATUS>new</STATUS>\n</RESULT>',
    errorJson: '{\n    "error": {\n        "code": "validationFailed",\n        "message": "Field clientId is required"\n    }\n}',
    errorXml: '<?xml version="1.0" encoding="UTF-8"?>\n<ERROR>\n    <CODE>validation_failed</CODE>\n    <MESSAGE>Field CLIENT_ID is required</MESSAGE>\n</ERROR>'
};

const state = {
    user: null,
    project: null,
    preview: false,
    query: '',
    active: null
};

const treeOpen = new Set();
let tabCounter = 0;
let spy = null;

$(document).ready(function () {
    state.user = requireUser();

    if (!state.user) {
        return;
    }

    initApp({ page: 'docs', withMenu: true, footerFrom: 'docs' });
    loadProject();
    initSidebar();
    initEvents();
    route();
    bindFooterReveal(['#docsScroll']);
    revealPage();
});

/* ------------ PROJECT ------------ */

function loadProject() {
    const projectId = localStorage.getItem(APP.storage.project);

    if (!DocsStore.canAccess(state.user.login, state.user.role, projectId)) {
        localStorage.removeItem(APP.storage.user);
        window.location.replace(APP.loginUrl);

        return;
    }

    state.project = DocsStore.project(projectId);

    const saved = localStorage.getItem(openKey());
    const open = saved ? JSON.parse(saved) : state.project.tree.map(function (node) { return node.key; });

    open.forEach(function (key) { treeOpen.add(key); });

    setHeaderProject(state.project);
    $('#previewSwitch').prop('hidden', !isStaff(state.user));
}

function openKey() {
    return 'atlas.tree.open.' + state.project.id;
}

function saveOpen() {
    localStorage.setItem(openKey(), JSON.stringify(Array.from(treeOpen)));
}

/* ------------ VISIBILITY ------------ */

function canSee(node) {
    if (state.preview) {
        return true;
    }

    if (node.hidden) {
        return false;
    }

    if (node.children) {
        return node.children.some(canSee);
    }

    return node.status !== 'draft';
}

function isPending(node) {
    return node.status === 'pending' && !state.preview;
}

/* ------------ TREE ------------ */

function nodeIcon(node) {
    return node.m ? '<span class="mtag ' + node.m.toLowerCase() + '">' + node.m + '</span>' : icon(NODE_ICONS[node.type]);
}

function matches(node, query) {
    return [nodeTitle(node), node.key, node.m, node.file, node.folder].some(function (value) {
        return value && String(value).toLowerCase().indexOf(query) !== -1;
    });
}

function keepNode(node, query) {
    return matches(node, query) || (node.children && node.children.some(function (child) { return keepNode(child, query); }));
}

function renderNode(node, depth) {
    if (!canSee(node) || (state.query && !keepNode(node, state.query))) {
        return '';
    }

    const isContainer = !!node.children;
    const pending = isPending(node);
    const isOpen = state.query ? true : treeOpen.has(node.key);
    const label = '<span class="lbl">' + escapeHtml(nodeTitle(node)) + '</span>';
    let mark = '';
    let link;

    if (node.status === 'draft') {
        mark = '<span class="st-mark draft">draft</span>';
    } else if (node.status === 'pending' && state.preview) {
        mark = '<span class="st-mark">!</span>';
    }

    if (isContainer) {
        link = '<button type="button" class="t-link" data-toggle="' + node.key + '">' + nodeIcon(node) + label + '</button>';
    } else if (pending) {
        link = '<span class="t-link" title="' + escapeHtml(t('updating')) + '">' + nodeIcon(node) + label + icon('hourglass', 'ms-auto') + '</span>';
    } else {
        link = '<a class="t-link" href="#' + node.key + '">' + nodeIcon(node) + label + mark + '</a>';
    }

    const toggle = isContainer
        ? '<button type="button" class="t-toggle" data-toggle="' + node.key + '" aria-label="toggle">' + icon('chevron-right') + '</button>'
        : '<span class="t-toggle"></span>';
    const children = isContainer ? '<ul class="t-children">' + node.children.map(function (child) { return renderNode(child, depth + 1); }).join('') + '</ul>' : '';

    return '<li class="t-item' + (isOpen ? ' open' : '') + '"><div class="t-row' + (state.active === node.key ? ' active' : '') + (pending ? ' pending' : '') + '" style="--d:' + depth + '">' + toggle + link + '</div>' + children + '</li>';
}

function renderTree() {
    const html = state.project.tree.map(function (node) { return renderNode(node, 0); }).join('');

    $('#tree').html(html ? '<ul class="tree">' + html + '</ul>' : '<div class="t-empty">' + escapeHtml(t('no_results')) + '</div>');

    const active = $('#tree .t-row.active')[0];

    if (active) {
        active.scrollIntoView({ block: 'nearest' });
    }
}

function pathTo(key, nodes, trail) {
    for (const node of nodes) {
        if (node.key === key) {
            return trail;
        }

        if (node.children) {
            const found = pathTo(key, node.children, trail.concat(node.key));

            if (found) {
                return found;
            }
        }
    }

    return null;
}

function setActive(key) {
    state.active = key;

    (key ? pathTo(key, state.project.tree, []) || [] : []).forEach(function (parent) { treeOpen.add(parent); });
    saveOpen();
    renderTree();
}

function allContainerKeys(nodes) {
    return nodes.reduce(function (keys, node) {
        return node.children ? keys.concat(node.key, allContainerKeys(node.children)) : keys;
    }, []);
}

/* ------------ SIDEBAR ------------ */

function initSidebar() {
    $('#tree').on('click', '[data-toggle]', function () {
        const key = $(this).attr('data-toggle');

        treeOpen.has(key) ? treeOpen.delete(key) : treeOpen.add(key);
        saveOpen();
        renderTree();
    });

    $('#treeSearch').on('input', function () {
        state.query = $(this).val().trim().toLowerCase();
        renderTree();
    });

    $('#expandAll').on('click', function () {
        allContainerKeys(state.project.tree).forEach(function (key) { treeOpen.add(key); });
        saveOpen();
        renderTree();
    });

    $('#collapseAll').on('click', function () {
        treeOpen.clear();
        saveOpen();
        renderTree();
    });

    $('#previewToggle').on('change', function () {
        state.preview = $(this).is(':checked');
        renderTree();
        route();
    });

    $(document).on('click', '#btnMenu', function () {
        if (window.matchMedia('(max-width: 991.98px)').matches) {
            $('body').toggleClass('nav-open');
        } else {
            $('body').toggleClass('nav-hidden');
            localStorage.setItem('atlas.nav.hidden', $('body').hasClass('nav-hidden') ? '1' : '');
        }
    });

    $('#docsBackdrop').on('click', function () {
        $('body').removeClass('nav-open');
    });

    if (localStorage.getItem('atlas.nav.hidden')) {
        $('body').addClass('nav-hidden');
    }

    const width = localStorage.getItem('atlas.side.w');

    if (width) {
        document.documentElement.style.setProperty('--side-w', width + 'px');
    }

    initResizer();
}

function initResizer() {
    const handle = document.getElementById('resizer');

    handle.addEventListener('pointerdown', function (event) {
        handle.setPointerCapture(event.pointerId);
        handle.classList.add('drag');

        const move = function (moveEvent) {
            const width = Math.min(520, Math.max(260, moveEvent.clientX));

            document.documentElement.style.setProperty('--side-w', width + 'px');
            localStorage.setItem('atlas.side.w', width);
        };
        const up = function () {
            handle.classList.remove('drag');
            handle.removeEventListener('pointermove', move);
            handle.removeEventListener('pointerup', up);
        };

        handle.addEventListener('pointermove', move);
        handle.addEventListener('pointerup', up);
    });
}

/* ------------ EVENTS ------------ */

function initEvents() {
    $(window).on('hashchange', route);

    $(document).on('app:lang', function () {
        renderTree();
        route();
    });

    $(document).on('click', '#btnPdf', function () {
        showToast('success', t('pdf_soon'));
    });

    $(document).on('click', '[data-copy]', function () {
        const button = $(this);
        const text = button.closest('.code').find('pre').text();

        copyText(text);
        button.text(t('copied'));
        setTimeout(function () { button.text(t('copy')); }, 1200);
    });

    $(document).on('click', '[data-tab]', function () {
        const id = $(this).attr('data-tab');
        const group = id.split('-')[0];

        $(this).siblings().removeClass('active');
        $(this).addClass('active');
        $('[id^="' + group + '-"]').removeClass('active');
        $('#' + id).addClass('active');
    });

    $(document).on('click', '[data-goto]', function () {
        document.getElementById($(this).attr('data-goto')).scrollIntoView({ behavior: 'smooth' });
    });

    $(document).on('keydown', function (event) {
        const typing = /INPUT|TEXTAREA/.test(document.activeElement.tagName);

        if ((event.key === '/' && !typing) || (event.key === 'k' && (event.ctrlKey || event.metaKey))) {
            event.preventDefault();
            $('body').removeClass('nav-hidden');
            $('#treeSearch').trigger('focus');
        }
    });
}

/* ------------ ROUTER ------------ */

function route() {
    const key = decodeURIComponent(window.location.hash.slice(1)) || 'home';
    const found = key === 'home' ? null : DocsStore.find(state.project.tree, key);

    $('body').removeClass('nav-open');
    document.title = state.project.name + ' — API Atlas';

    if (key === 'home') {
        setActive(null);
        renderHome();
    } else if (!found || found.node.children || !canSee(found.node)) {
        setActive(null);
        renderStatus('compass', t('nf_t'), t('nf_d'));
    } else {
        const node = found.node;

        setActive(key);
        document.title = nodeTitle(node) + ' — ' + state.project.name;

        if (isPending(node)) {
            renderStatus('hourglass', t('unavail_t'), t('unavail_d'));
        } else if (node.type === 'endpoint') {
            renderEndpoint(node, found);
        } else {
            renderPage(node, found);
        }
    }

    $('#docsScroll').scrollTop(0);
    sessionStorage.setItem('atlas.docs.last', window.location.hash);
    refreshFooter();
    applyTexts($('#view'));
}

function renderStatus(iconName, title, text) {
    $('#view').html('<div class="status-page card-glass">' + icon(iconName) + '<h1>' + escapeHtml(title) + '</h1><p>' + escapeHtml(text) + '</p><a class="btn-main" href="#home">' + escapeHtml(t('home')) + '</a></div>');
}

/* ------------ COMPONENTS ------------ */

function codeBlock(text, lang, label) {
    const language = lang || detectLang(text);

    return '<div class="code"><div class="code-head"><span>' + escapeHtml(label || language.toUpperCase()) + '</span><button type="button" data-copy>' + escapeHtml(t('copy')) + '</button></div><pre><code>' + highlightCode(text, language) + '</code></pre></div>';
}

function tabs(items) {
    const id = 't' + (++tabCounter);

    return '<div class="tabs">' + items.map(function (item, index) {
        return '<button type="button" class="' + (index ? '' : 'active') + '" data-tab="' + id + '-' + index + '">' + escapeHtml(item[0]) + '</button>';
    }).join('') + '</div>' + items.map(function (item, index) {
        return '<div class="pane' + (index ? '' : ' active') + '" id="' + id + '-' + index + '">' + item[1] + '</div>';
    }).join('');
}

function requiredCell(value) {
    if (value === 1) {
        return '<span class="req">' + escapeHtml(t('yes')) + '</span>';
    }

    return value === 0 ? '<span class="opt">' + escapeHtml(t('no')) + '</span>' : '<span class="opt">—</span>';
}

function fieldsTable(rows) {
    return '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>' + t('field') + '</th><th>' + t('type') + '</th><th>' + t('required') + '</th><th>' + t('description') + '</th></tr></thead><tbody>' + rows.map(function (row) {
        return '<tr><td><span class="fname" style="--d:' + row[0] + '">' + escapeHtml(row[1]) + '</span></td><td><code class="ty">' + escapeHtml(row[2]) + '</code></td><td>' + requiredCell(row[3]) + '</td><td>' + escapeHtml(row[4] || '') + '</td></tr>';
    }).join('') + '</tbody></table></div>';
}

function paramsTable(rows) {
    return '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>' + t('field') + '</th><th>' + t('location') + '</th><th>' + t('type') + '</th><th>' + t('required') + '</th><th>' + t('description') + '</th></tr></thead><tbody>' + rows.map(function (row) {
        return '<tr><td><span class="fname">' + escapeHtml(row[0]) + '</span></td><td><code class="ty">' + escapeHtml(row[4]) + '</code></td><td><code class="ty">' + escapeHtml(row[1]) + '</code></td><td>' + requiredCell(row[2]) + '</td><td>' + escapeHtml(row[3]) + '</td></tr>';
    }).join('') + '</tbody></table></div>';
}

function bodyBlock(block) {
    const hasFields = block.fields && block.fields.length;

    if (hasFields && block.example) {
        return tabs([[t('fields'), fieldsTable(block.fields)], [t('example'), codeBlock(block.example)]]);
    }

    return block.example ? codeBlock(block.example) : (hasFields ? fieldsTable(block.fields) : '');
}

function statusRow(code, text) {
    const group = String(code).charAt(0);

    return '<tr><td><span class="sc sc-code sc-' + group + '">' + code + '</span></td><td><span class="sc sc-text sc-' + group + '">' + escapeHtml(HTTP_NAMES[code] || '') + '</span></td><td>' + escapeHtml(text) + '</td></tr>';
}

function multiline(text) {
    return escapeHtml(text).split(/\n{2,}/).map(function (paragraph) {
        return '<p>' + paragraph.replace(/\n/g, '<br>') + '</p>';
    }).join('');
}

function sampleEndpoint(project) {
    const found = DocsStore.flat(project.tree).find(function (node) { return node.type === 'endpoint'; });

    return found || { m: 'POST', folder: '/orders/', file: 'create.php', content_types: ['application/json'] };
}

function basePath(project) {
    return '/' + project.base_path.replace(/^\/+|\/+$/g, '');
}

/* ------------ HOME ------------ */

function renderHome() {
    const project = state.project;
    const general = project.tree.find(function (node) { return node.key === 'general'; });
    const quick = general ? general.children.filter(function (node) { return node.system && node.system !== 'intro' && canSee(node); }) : [];
    const toc = function (nodes) {
        const items = nodes.filter(canSee).map(function (node) {
            if (node.children) {
                return '<li><div class="grp">' + escapeHtml(nodeTitle(node)) + '</div>' + toc(node.children) + '</li>';
            }

            return '<li><a href="#' + node.key + '">' + nodeIcon(node) + escapeHtml(nodeTitle(node)) + '</a></li>';
        });

        return '<ul>' + items.join('') + '</ul>';
    };

    $('#view').html(
        '<div class="doc-page solo"><div>' +
            '<section class="hero card-glass">' +
                '<h1>' + escapeHtml(project.name) + '</h1>' +
                '<p class="lead">' + escapeHtml(project.description) + '</p>' +
                '<div class="hero-meta">' +
                    '<span>' + t('version_label') + ': <b>' + escapeHtml(project.version) + '</b></span>' +
                    '<span>' + t('updated') + ': <b>' + escapeHtml(project.date) + '</b></span>' +
                    (project.code ? '<span>' + t('doc_code') + ': <b>' + escapeHtml(project.code) + '</b></span>' : '') +
                '</div>' +
                '<a class="btn-main" href="#intro">' + escapeHtml(t('start')) + '</a>' +
            '</section>' +
            (quick.length ? '<section class="blk"><h2>' + t('quick') + '</h2><div class="grid">' + quick.map(function (node) {
                const key = 'quick_' + node.system;

                return '<a class="qcard card-glass" href="#' + node.key + '"><div class="qcard-head">' + icon(QUICK_ICONS[node.system] || 'file') + '<b>' + escapeHtml(nodeTitle(node)) + '</b></div><span>' + escapeHtml(t(PAGE_LANG[currentLang][key] ? key : 'quick_open')) + '</span></a>';
            }).join('') + '</div></section>' : '') +
            '<section class="blk"><h2>' + t('contents') + '</h2><div class="toc-home card-glass">' + toc(project.tree) + '</div></section>' +
        '</div></div>'
    );
}

/* ------------ PAGES ------------ */

function renderPage(node, found) {
    let content;

    switch (node.system) {
        case 'intro':
            content = introContent();
            break;
        case 'auth':
            content = authContent();
            break;
        case 'formats':
            content = formatsContent();
            break;
        case 'errors':
            content = errorsContent();
            break;
        default:
            content = '<div class="prose">' + multiline(node.body || '') + '</div>';
    }

    $('#view').html('<div class="doc-page solo"><article>' + breadcrumbs(found) + '<h1>' + escapeHtml(nodeTitle(node)) + '</h1>' + (node.status === 'draft' ? '<div class="callout">' + icon('info') + '<div>' + t('draft_note') + '</div></div>' : '') + content + '</article></div>');
}

function breadcrumbs(found) {
    const names = [];

    for (let parent = found.parent; parent; parent = DocsStore.find(state.project.tree, parent.key).parent) {
        names.unshift(nodeTitle(parent));
    }

    return '<div class="crumbs">' + names.map(function (name) { return '<span>' + escapeHtml(name) + '</span>' + icon('chevron-right'); }).join('') + '</div>';
}

function introContent() {
    const project = state.project;
    const sample = sampleEndpoint(project);
    const base = basePath(project);
    const parts = [
        ['https://', t('part_protocol'), t('part_protocol_d')],
        [project.domain, t('part_domain'), t('part_domain_d')],
        [base, t('part_base'), t('part_base_d')],
        [sample.folder, t('part_folder'), t('part_folder_d')],
        [sample.file, t('part_file'), t('part_file_d')]
    ];

    return '<div class="prose"><p><b>' + escapeHtml(project.name) + '</b></p><p>' + escapeHtml(project.description) + '</p><p>' + t('intro_https') + '</p></div>' +
        '<section class="blk"><h2>' + t('intro_url_title') + '</h2><div class="prose"><p>' + t('intro_url_text') + '</p></div>' +
        '<p style="margin:16px 0 8px"><b>' + t('intro_example') + '</b></p>' +
        '<div class="url-line">' + parts.map(function (part, index) { return '<span class="url-' + (index + 1) + '">' + escapeHtml(part[0]) + '</span>'; }).join('') + '</div>' +
        '<div class="tbl-wrap" style="margin-top:16px"><table class="tbl"><thead><tr><th>' + t('col_part') + '</th><th>' + t('col_example') + '</th><th>' + t('col_desc') + '</th></tr></thead><tbody>' + parts.map(function (part, index) {
            return '<tr><td><span class="url-' + (index + 1) + '"><b>' + part[1] + '</b></span></td><td><code class="ty">' + escapeHtml(part[0]) + '</code></td><td>' + part[2] + '</td></tr>';
        }).join('') + '</tbody></table></div></section>';
}

function authContent() {
    const project = state.project;
    const auth = project.auth;
    const sample = sampleEndpoint(project);
    const path = (basePath(project) + sample.folder + sample.file).replace(/\/+/g, '/');
    const url = 'https://' + project.domain + path;
    const contentType = (sample.content_types || []).find(function (type) { return type !== 'none'; });
    const headers = [];
    let query = '';
    let text = t('auth_' + auth.type).replace('{header}', escapeHtml(auth.header)).replace('{param}', escapeHtml(auth.param));

    if (auth.type === 'bearer') {
        headers.push('Authorization: Bearer <token>');
        text = '<p>' + text + '</p><p>' + t('auth_bearer_2') + '</p>';
    } else {
        text = '<p>' + text + '</p>';
    }

    if (auth.type === 'basic') {
        headers.push('Authorization: Basic <base64(login:password)>');
    } else if (auth.type === 'api_key_header') {
        headers.push(auth.header + ': <key>');
    } else if (auth.type === 'api_key_query') {
        query = '?' + auth.param + '=<key>';
    }

    if (contentType) {
        headers.push('Content-Type: ' + contentType);
    }

    const http = sample.m + ' ' + path + query + ' HTTP/1.1\nHost: ' + project.domain + (headers.length ? '\n' + headers.join('\n') : '');
    const curl = 'curl -X ' + sample.m + ' "' + url + query + '"' + headers.map(function (header) { return ' \\\n    -H "' + header + '"'; }).join('');
    const example = auth.type === 'none' ? codeBlock(http, 'http', 'HTTP') : tabs([['HTTP', codeBlock(http, 'http', 'HTTP')], ['cURL', codeBlock(curl, 'sh', 'cURL')]]);

    return '<div class="prose">' + text + (auth.note ? multiline(auth.note) : '') + '</div><section class="blk"><h2>' + t('auth_example') + '</h2>' + example + '</section>';
}

function formatsContent() {
    const methods = HTTP_METHODS.map(function (method) {
        return '<tr><td><span class="mtag ' + method.toLowerCase() + '">' + method + '</span></td><td>' + escapeHtml(t('fmt_' + method)) + '</td></tr>';
    }).join('');

    return '<div class="prose"><p>' + t('fmt_intro') + '</p></div>' +
        '<section class="blk"><h2>' + t('fmt_request_title') + '</h2><div class="prose"><p>' + t('fmt_request_text') + '</p></div>' +
            tabs([[t('fmt_tab_req_json'), codeBlock(SAMPLES.requestJson, 'json', 'application/json')], [t('fmt_tab_req_xml'), codeBlock(SAMPLES.requestXml, 'xml', 'application/xml')]]) + '</section>' +
        '<section class="blk"><h2>' + t('fmt_response_title') + '</h2><div class="prose"><p>' + t('fmt_response_text') + '</p></div>' +
            '<div class="tbl-wrap" style="margin-top:12px"><table class="tbl"><thead><tr><th>' + t('fmt_col_header') + '</th><th>' + t('fmt_col_format') + '</th></tr></thead><tbody>' +
                '<tr><td><code class="ty">Accept: application/json</code></td><td>' + t('fmt_json') + '</td></tr>' +
                '<tr><td><code class="ty">Accept: application/xml</code></td><td>' + t('fmt_xml') + '</td></tr>' +
                '<tr><td>' + t('fmt_any') + '</td><td>JSON</td></tr></tbody></table></div>' +
            tabs([[t('fmt_tab_res_json'), codeBlock(SAMPLES.responseJson, 'json', 'application/json')], [t('fmt_tab_res_xml'), codeBlock(SAMPLES.responseXml, 'xml', 'application/xml')]]) + '</section>' +
        '<section class="blk"><h2>' + t('fmt_methods_title') + '</h2><div class="prose"><p>' + t('fmt_methods_text') + '</p></div>' +
            '<div class="tbl-wrap" style="margin-top:12px"><table class="tbl"><thead><tr><th>' + t('col_method') + '</th><th>' + t('col_usage') + '</th></tr></thead><tbody>' + methods + '</tbody></table></div></section>';
}

function errorsContent() {
    const groups = [2, 3, 4, 5].map(function (group) {
        return '<tr class="group-row"><td colspan="3"><span class="sc sc-' + group + '">' + group + 'xx — ' + escapeHtml(t('err_g' + group)) + '</span></td></tr>' + ERROR_GROUPS[group].map(function (code) {
            return statusRow(code, t('hd_' + code));
        }).join('');
    }).join('');

    return '<div class="prose"><p>' + t('err_intro') + '</p></div>' +
        '<div class="tbl-wrap" style="margin-top:16px"><table class="tbl"><thead><tr><th>' + t('col_code') + '</th><th>' + t('col_status_text') + '</th><th>' + t('description') + '</th></tr></thead><tbody>' + groups + '</tbody></table></div>' +
        '<section class="blk"><h2>' + t('err_body_title') + '</h2><div class="prose"><p>' + t('err_body_text') + '</p></div>' +
            tabs([['JSON', codeBlock(SAMPLES.errorJson, 'json', 'application/json')], ['XML', codeBlock(SAMPLES.errorXml, 'xml', 'application/xml')]]) + '</section>';
}

/* ------------ ENDPOINT ------------ */

function formatsOf(types) {
    const list = [];

    if (types.indexOf('application/json') !== -1) {
        list.push('json');
    }

    if (types.indexOf('application/xml') !== -1) {
        list.push('xml');
    }

    return list;
}

function bodyBlock(block, formats, withFields) {
    const items = [];

    if (withFields && block.fields && block.fields.length) {
        items.push([t('fields'), fieldsTable(block.fields)]);
    }

    formats.forEach(function (format) {
        const example = block.examples && block.examples[format];

        if (example && example.trim() !== '') {
            items.push([format.toUpperCase(), codeBlock(example, format, 'application/' + format)]);
        }
    });

    if (!items.length) {
        return '';
    }

    return items.length === 1 ? items[0][1] : tabs(items);
}

function renderEndpoint(node, found) {
    const project = state.project;
    const blocks = [];
    const inputTypes = (node.content_types || []).filter(function (type) { return type !== 'none'; });
    const inputFormats = formatsOf(inputTypes);
    const outputFormats = formatsOf(node.accept || []);
    const note = node.status === 'pending' ? t('pending_note') : (node.status === 'draft' ? t('draft_note') : '');

    blocks.push({
        id: 'overview',
        title: t('overview'),
        html: '<div class="prose">' + multiline(node.desc || '') + '</div><div class="meta">' +
            '<div class="card-glass"><small>' + t('content_type') + '</small><code>' + escapeHtml(inputTypes.length ? inputTypes.join(', ') : t('none')) + '</code></div>' +
            '<div class="card-glass"><small>' + t('accept') + '</small><code>' + escapeHtml((node.accept || []).join(', ') || t('none')) + '</code></div></div>'
    });

    if (node.params && node.params.length) {
        blocks.push({ id: 'params', title: t('params'), html: paramsTable(node.params) });
    }

    const requestHtml = node.req ? bodyBlock(node.req, inputFormats, true) : '';
    const okHtml = node.ok ? bodyBlock(node.ok, outputFormats, true) : '';
    const errHtml = node.err ? bodyBlock(node.err, outputFormats, false) : '';

    if (requestHtml) {
        blocks.push({ id: 'request', title: t('request'), html: requestHtml });
    }

    if (okHtml) {
        blocks.push({ id: 'ok', title: t('response_ok') + ' ' + node.ok.status, html: okHtml });
    }

    if (errHtml) {
        blocks.push({ id: 'err', title: t('response_err') + ' ' + node.err.status, html: errHtml });
    }

    if (node.codes && node.codes.length) {
        blocks.push({
            id: 'codes',
            title: t('status_codes'),
            html: '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>' + t('col_code') + '</th><th>' + t('col_status_text') + '</th><th>' + t('description') + '</th></tr></thead><tbody>' + node.codes.map(function (row) {
                return statusRow(row[0], row[1]);
            }).join('') + '</tbody></table></div>'
        });
    }

    if (node.notes) {
        blocks.push({ id: 'notes', title: t('notes'), html: '<div class="callout">' + icon('info') + '<div>' + multiline(node.notes) + '</div></div>' });
    }

    $('#view').html(
        '<div class="doc-page"><article>' + breadcrumbs(found) + '<h1>' + escapeHtml(node.title) + '</h1>' +
            (note ? '<div class="callout">' + icon('info') + '<div>' + note + '</div></div>' : '') +
            '<div class="ep card-glass"><span class="mtag ' + node.m.toLowerCase() + '">' + node.m + '</span><code>' + escapeHtml(DocsStore.url(project, node)) + '</code></div>' +
            blocks.map(function (block) { return '<section class="blk" id="b-' + block.id + '"><h2>' + block.title + '</h2>' + block.html + '</section>'; }).join('') +
        '</article><nav class="doc-toc"><b>' + t('on_page') + '</b>' + blocks.map(function (block, index) {
            return '<button type="button" class="' + (index ? '' : 'active') + '" data-goto="b-' + block.id + '">' + block.title + '</button>';
        }).join('') + '</nav></div>'
    );

    initSpy();
}

function initSpy() {
    if (spy) {
        spy.disconnect();
    }

    spy = new IntersectionObserver(function (entries) {
        $.each(entries, function (index, entry) {
            if (entry.isIntersecting) {
                $('.doc-toc button').each(function () {
                    $(this).toggleClass('active', $(this).attr('data-goto') === entry.target.id);
                });
            }
        });
    }, { root: document.getElementById('docsScroll'), rootMargin: '-20px 0px -70% 0px' });

    $('.blk[id]').each(function () { spy.observe(this); });
}
