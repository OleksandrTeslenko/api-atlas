const APP = {
    iconsUrl: 'assets/img/icons.svg',
    version: '0.1.0',
    startYear: 2026,
    defaultLang: 'uk',
    loginUrl: 'login.html',
    docsUrl: 'docs.html',
    adminUrl: 'admin.html',
    revealTimeout: 2500,
    storage: {
        theme: 'atlas.theme',
        lang: 'atlas.lang',
        user: 'atlas.user',
        project: 'atlas.login.project'
    },
    languages: [
        { code: 'uk', name: 'Українська', short: 'UA' },
        { code: 'en', name: 'English', short: 'EN' }
    ]
};

let currentLang = APP.defaultLang;

/* ------------ HELPERS ------------ */

function t(key) {
    const page = typeof PAGE_LANG !== 'undefined' ? PAGE_LANG : {};
    const sources = [page[currentLang], COMMON_LANG[currentLang], page[APP.defaultLang], COMMON_LANG[APP.defaultLang]];

    for (const source of sources) {
        if (source && source[key] !== undefined) {
            return source[key];
        }
    }

    return key;
}

function icon(name, extraClass) {
    return '<svg class="icon' + (extraClass ? ' ' + extraClass : '') + '" aria-hidden="true"><use href="' + APP.iconsUrl + '#' + name + '"></use></svg>';
}

function nodeTitle(node) {
    return node.system ? t('sys_' + node.system) : node.title;
}

function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
        return navigator.clipboard.writeText(text);
    }

    return new Promise(function (resolve, reject) {
        const area = $('<textarea readonly style="position:fixed;top:0;left:0;opacity:0"></textarea>').val(text).appendTo('body');

        area[0].select();

        const done = document.execCommand('copy');

        area.remove();
        done ? resolve() : reject();
    });
}

function getYears() {
    const year = new Date().getFullYear();

    return year > APP.startYear ? APP.startYear + '-' + year : String(APP.startYear);
}

function revealPage(extraPromise) {
    const root = $('html');
    const reveal = function () { root.removeClass('is-loading'); };
    const background = new Promise(function (resolve) {
        const image = new Image();

        image.onload = image.onerror = resolve;
        image.src = 'assets/img/background.png';
    });
    const fonts = document.fonts ? document.fonts.ready : Promise.resolve();

    Promise.all([background, fonts, extraPromise || Promise.resolve()]).then(function () {
        requestAnimationFrame(reveal);
    });

    setTimeout(reveal, APP.revealTimeout);
}

/* ------------ USER & ROLES (1 - admin, 2 - editor, 3 - viewer) ------------ */

function getUser() {
    try {
        return JSON.parse(localStorage.getItem(APP.storage.user));
    } catch (error) {
        return null;
    }
}

function isStaff(user) {
    return !!user && (user.role === 1 || user.role === 2);
}

function requireUser(roles) {
    const user = getUser();

    if (!user) {
        window.location.replace(APP.loginUrl);

        return null;
    }

    if (roles && roles.indexOf(user.role) === -1) {
        window.location.replace(APP.docsUrl);

        return null;
    }

    return user;
}

/* ------------ THEME ------------ */

function initTheme() {
    setTheme(localStorage.getItem(APP.storage.theme) || 'light');

    $(document).on('click', '#btnTheme', function () {
        setTheme($('html').attr('data-bs-theme') === 'dark' ? 'light' : 'dark');
    });
}

function setTheme(theme) {
    $('html').attr('data-bs-theme', theme);
    localStorage.setItem(APP.storage.theme, theme);

    $('#btnTheme use').attr('href', APP.iconsUrl + (theme === 'dark' ? '#sun' : '#moon'));
}

/* ------------ LANGUAGE ------------ */

function initLanguage() {
    const saved = localStorage.getItem(APP.storage.lang);
    const exists = APP.languages.some(function (item) { return item.code === saved; });

    currentLang = exists ? saved : APP.defaultLang;
    $('html').attr('lang', currentLang);
}

function setLanguage(code) {
    currentLang = code;
    localStorage.setItem(APP.storage.lang, code);
    $('html').attr('lang', code);

    renderLanguageSelect();
    applyTexts();
    $(document).trigger('app:lang');
}

function renderLanguageSelect() {
    const items = APP.languages.map(function (item) { return { value: item.code, name: item.name }; });
    const current = APP.languages.find(function (item) { return item.code === currentLang; });

    renderDropdown($('#langSelect'), items, currentLang);
    $('#langSelect .dd-label').text(current.short);
}

function applyTexts(root) {
    const scope = root ? $(root) : $(document);

    scope.find('[data-lang-text]').each(function () {
        $(this).text(t($(this).attr('data-lang-text')));
    });

    scope.find('[data-lang-ph]').each(function () {
        $(this).attr('placeholder', t($(this).attr('data-lang-ph')));
    });

    scope.find('[data-lang-title]').each(function () {
        const title = t($(this).attr('data-lang-title'));

        $(this).attr({ title: title, 'aria-label': title });
    });
}

/* ------------ DROPDOWNS ------------ */

function initDropdowns() {
    $(document).on('click', '.dd-toggle', function (event) {
        event.preventDefault();
        event.stopPropagation();

        const dd = $(this).closest('.dd');
        const isOpen = dd.hasClass('open');

        closeDropdowns();

        if (!isOpen) {
            dd.addClass('open');
            $(this).attr('aria-expanded', 'true');
        }
    });

    $(document).on('click', '.dd-item', function (event) {
        event.stopPropagation();

        const dd = $(this).closest('.dd');

        dd.trigger('dd:select', [$(this).attr('data-value')]);

        if (!dd.is('[data-multi]')) {
            closeDropdowns();
        }
    });

    $(document).on('click', closeDropdowns);
    $(document).on('keydown', function (event) {
        if (event.key === 'Escape') {
            closeDropdowns();
            $('.overlay.show').removeClass('show');
        }
    });
}

function closeDropdowns() {
    $('.dd.open').removeClass('open').find('.dd-toggle').attr('aria-expanded', 'false');
}

function renderDropdown(dd, items, value) {
    const menu = dd.find('.dd-menu').empty();

    $.each(items, function (index, item) {
        const li = $('<li class="dd-item" role="option"></li>')
            .attr('data-value', item.value)
            .toggleClass('active', String(item.value) === String(value));

        li.append($('<span></span>').text(item.name), icon('check'));
        menu.append(li);
    });
}

/* ------------ OVERLAYS & TOASTS ------------ */

function openOverlay(overlay) {
    overlay.addClass('show');
}

function closeOverlay(overlay) {
    overlay.removeClass('show');
}

function showToast(type, message) {
    const toast = $('<div class="notice notice-' + type + '" role="status">' + icon(type === 'success' ? 'check-circle' : 'x-circle') + '<span></span></div>');

    toast.find('span').text(message);

    if (!$('#notices').length) {
        $('body').append('<div class="notices" id="notices" aria-live="polite"></div>');
    }

    $('#notices').empty().append(toast);

    setTimeout(function () {
        toast.addClass('hide');
        setTimeout(function () { toast.remove(); }, 320);
    }, 3500);
}

/* ------------ HEADER & FOOTER ------------ */

function mountHeader(options) {
    const user = getUser();
    const staff = isStaff(user);
    let tools = '';

    if (options.page === 'docs') {
        tools += '<button type="button" class="ibtn" id="btnPdf" data-lang-title="pdf">' + icon('download') + '</button>';

        if (staff) {
            tools += '<a class="ibtn" href="' + APP.adminUrl + '" data-lang-title="admin">' + icon('sliders') + '</a>';
        }
    } else {
        tools += '<a class="ibtn" href="' + APP.docsUrl + '" data-lang-title="docs">' + icon('book') + '</a>';
    }

    $('#appHeader').addClass('app-header').html(
        (options.withMenu ? '<button type="button" class="ibtn" id="btnMenu" data-lang-title="menu">' + icon('sidebar') + '</button>' : '') +
        '<a class="app-brand" href="' + APP.docsUrl + '"><img src="assets/img/logo.png" alt=""><span>API Atlas</span></a>' +
        '<span class="app-sep"></span>' +
        '<span class="app-project" id="headerProject"></span>' +
        '<span class="chip" id="headerVersion"></span>' +
        '<div class="app-tools">' +
            '<div class="dd dd-compact" id="langSelect">' +
                '<button type="button" class="dd-toggle" aria-haspopup="listbox" aria-expanded="false" data-lang-title="language">' + icon('globe') + '<span class="dd-label"></span>' + icon('chevron-down', 'dd-caret') + '</button>' +
                '<ul class="dd-menu" role="listbox"></ul>' +
            '</div>' +
            '<button type="button" class="ibtn" id="btnTheme" data-lang-title="theme">' + icon('moon') + '</button>' +
            tools +
            '<a class="ibtn" id="btnLogout" href="' + APP.loginUrl + '" data-lang-title="logout">' + icon('logout') + '</a>' +
        '</div>'
    );

    $('#langSelect').on('dd:select', function (event, value) {
        setLanguage(value);
    });

    $('#btnLogout').on('click', function (event) {
        event.preventDefault();

        confirmDialog({
            title: t('logout_title'),
            text: t('logout_text'),
            confirm: t('logout_confirm'),
            onConfirm: function () {
                localStorage.removeItem(APP.storage.user);
                window.location.href = APP.loginUrl;
            }
        });
    });

    renderLanguageSelect();
    setTheme($('html').attr('data-bs-theme'));
    applyTexts($('#appHeader'));
}

function setHeaderProject(project) {
    $('#headerProject').text(project.name);
    $('#headerVersion').text('v' + project.version);
}

function mountFooter(options) {
    const from = options && options.footerFrom ? options.footerFrom : 'docs';
    let links = '<a href="guide.html?from=' + from + '" data-lang-text="footer_guide"></a>';

    if (from === 'admin') {
        links += '<span class="footer-sep"></span><a href="rules.html?from=admin" data-lang-text="footer_rules"></a>';
    }

    $('#appFooter').addClass('app-footer').html(
        '<div class="footer-info">' +
            '<span class="footer-brand"><img src="assets/img/logo.png" alt="">API Atlas</span>' +
            '<span class="footer-sep"></span><span>v' + APP.version + '</span>' +
            '<span class="footer-sep footer-sep-copy"></span>' +
            '<span class="footer-copy">© ' + getYears() + '. <span data-lang-text="rights"></span></span>' +
        '</div>' +
        '<div class="footer-links">' + links + '</div>'
    );

    applyTexts($('#appFooter'));
}

/* ------------ CONFIRM DIALOG ------------ */

function confirmDialog(options) {
    let overlay = $('#confirmOverlay');

    if (!overlay.length) {
        overlay = $('<div class="overlay" id="confirmOverlay" role="dialog" aria-modal="true"><div class="modal-card"><button type="button" class="modal-close" data-close data-lang-title="close">' + icon('close') + '</button><h3 id="confirmTitle"></h3><p id="confirmText"></p><div class="modal-actions"><button type="button" class="btn-line" data-close data-lang-text="cancel"></button><button type="button" class="btn-main" id="confirmOk"></button></div></div></div>');
        $('body').append(overlay);

        overlay.on('click', function (event) {
            if (event.target === this || $(event.target).closest('[data-close]').length) {
                closeOverlay(overlay);
            }
        });
    }

    overlay.find('#confirmTitle').text(options.title);
    overlay.find('#confirmText').text(options.text || '').toggle(!!options.text);
    overlay.find('#confirmOk').text(options.confirm || t('yes')).off('click').on('click', function () {
        closeOverlay(overlay);
        options.onConfirm();
    });

    applyTexts(overlay);
    openOverlay(overlay);
}

/* ------------ FOOTER REVEAL (з'являється лише внизу прокрутки) ------------ */

const footerScrollers = [];

function bindFooterReveal(selectors) {
    $.each(selectors, function (index, selector) {
        footerScrollers.push(selector);

        $(selector).on('scroll', function () {
            updateFooter(this);
        });
    });

    $(window).on('resize', refreshFooter);
    refreshFooter();
}

function updateFooter(element) {
    if (!element) {
        return;
    }

    const atBottom = element.scrollTop + element.clientHeight >= element.scrollHeight - 6;

    $('#appFooter').toggleClass('show', atBottom);
}

function refreshFooter() {
    setTimeout(function () {
        updateFooter($(footerScrollers[0])[0]);
    }, 80);
}

function initApp(options) {
    initLanguage();
    initTheme();
    initDropdowns();
    mountHeader(options);
    mountFooter(options);
    applyTexts();
}
