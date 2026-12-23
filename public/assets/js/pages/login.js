const SETTINGS = {
    useBackend: false,
    redirectUrl: 'docs.html',
    redirectDelay: 1900,
    defaultLang: 'uk',
    version: '0.1.0',
    startYear: 2026,
    backgroundUrl: 'assets/img/background.png',
    iconsUrl: 'assets/img/icons.svg',
    revealTimeout: 2500,
    support: {
        phone: '+380 00 000 00 00',
        email: 'support@example.com'
    }
};

const STORAGE = {
    theme: 'atlas.theme',
    lang: 'atlas.lang',
    project: 'atlas.login.project',
    remember: 'atlas.login.remember',
    user: 'atlas.user'
};

const LANGUAGES = [
    { code: 'uk', name: 'Українська', short: 'UA' },
    { code: 'en', name: 'English', short: 'EN' }
];

let currentLang = SETTINGS.defaultLang;
let isSubmitting = false;

$(document).ready(function () {
    initDropdowns();
    initTheme();
    initLanguage();
    initProjects();
    initPassword();
    initRemember();
    initSupport();
    initVersion();
    initForm();
    revealPage();
});

/* ------------ HELPERS ------------ */

function revealPage() {
    const root = $('html');
    const reveal = function () { root.removeClass('is-loading'); };
    const background = new Promise(function (resolve) {
        const image = new Image();

        image.onload = image.onerror = resolve;
        image.src = SETTINGS.backgroundUrl;
    });
    const fonts = document.fonts ? document.fonts.ready : Promise.resolve();

    Promise.all([background, fonts]).then(function () {
        requestAnimationFrame(reveal);
    });

    setTimeout(reveal, SETTINGS.revealTimeout);
}

function t(key) {
    const dictionary = LANG_LOGIN[currentLang] || LANG_LOGIN[SETTINGS.defaultLang];

    return dictionary[key] || LANG_LOGIN[SETTINGS.defaultLang][key] || key;
}

function icon(name, extraClass) {
    return `<svg class="icon${extraClass ? ' ' + extraClass : ''}" aria-hidden="true"><use href="${SETTINGS.iconsUrl}#${name}"></use></svg>`;
}

function apiPost(url, data, callback) {
    $.ajax({
        url: url,
        type: 'POST',
        data: data,
        dataType: 'json',
        success: callback,
        error: function () {
            callback({ success: false, error: 1, message: t('err_network'), result: {} });
        }
    });
}

function showError(message) {
    const notice = $(`<div class="notice" role="alert">${icon('x-circle')}<span></span></div>`);

    notice.find('span').text(message);
    $('#notices').empty().append(notice);

    setTimeout(function () {
        notice.addClass('hide');
        setTimeout(function () { notice.remove(); }, 320);
    }, 4000);
}

function getCopyrightYears() {
    const year = new Date().getFullYear();

    return year > SETTINGS.startYear ? SETTINGS.startYear + '-' + year : String(SETTINGS.startYear);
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

        $(this).closest('.dd').trigger('dd:select', [$(this).attr('data-value')]);
        closeDropdowns();
    });

    $(document).on('click', closeDropdowns);
    $(document).on('keydown', function (event) {
        if (event.key === 'Escape') {
            closeDropdowns();
            closeOverlay($('#supportOverlay'));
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

/* ------------ THEME ------------ */

function initTheme() {
    setTheme(localStorage.getItem(STORAGE.theme) || 'light');

    $('#themeSwitch button').on('click', function () {
        setTheme($(this).attr('data-theme'));
    });
}

function setTheme(theme) {
    $('html').attr('data-bs-theme', theme);
    localStorage.setItem(STORAGE.theme, theme);

    $('#themeSwitch button').each(function () {
        const active = $(this).attr('data-theme') === theme;

        $(this).toggleClass('active', active).attr('aria-pressed', active);
    });
}

/* ------------ LANGUAGE ------------ */

function initLanguage() {
    const saved = localStorage.getItem(STORAGE.lang);
    const exists = LANGUAGES.some(function (item) { return item.code === saved; });

    $('#langSelect').on('dd:select', function (event, value) {
        setLanguage(value);
    });

    setLanguage(exists ? saved : SETTINGS.defaultLang);
}

function setLanguage(code) {
    currentLang = code;
    localStorage.setItem(STORAGE.lang, code);

    $('html').attr('lang', code);
    document.title = t('page_title');

    const items = LANGUAGES.map(function (item) { return { value: item.code, name: item.name }; });
    const current = LANGUAGES.find(function (item) { return item.code === code; });

    renderDropdown($('#langSelect'), items, code);
    $('#langSelect .dd-label').text(current.short);

    applyTexts();
    refreshProjectLabel();
}

function applyTexts() {
    $('[data-lang-text]').each(function () {
        $(this).text(t($(this).attr('data-lang-text')));
    });

    $('[data-lang-ph]').each(function () {
        $(this).attr('placeholder', t($(this).attr('data-lang-ph')));
    });

    $('[data-lang-title]').each(function () {
        const title = t($(this).attr('data-lang-title'));

        $(this).attr({ title: title, 'aria-label': title });
    });
}

/* ------------ PROJECTS ------------ */

function initProjects() {
    $('#projectSelect').on('dd:select', function (event, value) {
        selectProject(value);
        $('#projectField').removeClass('invalid');
    });

    if (SETTINGS.useBackend) {
        apiPost('app/ajax.php?getProjects=true', {}, function (data) {
            if (data.success) {
                setProjects(data.result);
            } else {
                showError(data.message);
            }
        });
    } else {
        setProjects(DocsStore.getProjectList());
    }
}

function setProjects(data) {
    const saved = localStorage.getItem(STORAGE.project);
    const exists = data.some(function (item) { return String(item.id) === saved; });

    $('#projectSelect').data('items', data);

    if (data.length) {
        selectProject(exists ? saved : String(data[0].id));
    } else {
        refreshProjectLabel();
    }
}

function selectProject(value) {
    $('#projectSelect').data('value', String(value));
    refreshProjectLabel();
}

function refreshProjectLabel() {
    const dd = $('#projectSelect');
    const items = dd.data('items') || [];
    const value = dd.data('value');
    const current = items.find(function (item) { return String(item.id) === value; });
    const label = dd.find('.dd-label');

    renderDropdown(dd, items.map(function (item) { return { value: item.id, name: item.name }; }), value);

    label.text(current ? current.name : t('project_placeholder')).toggleClass('placeholder', !current);
}

/* ------------ PASSWORD & REMEMBER ------------ */

function initPassword() {
    $('#togglePassword').on('click', function () {
        const input = $('#passwordInput');
        const show = input.attr('type') === 'password';

        input.attr('type', show ? 'text' : 'password');
        $(this).find('use').attr('href', SETTINGS.iconsUrl + (show ? '#eye-off' : '#eye'));
        $(this).attr('data-lang-title', show ? 'hide_password' : 'show_password');

        applyTexts();
    });
}

function initRemember() {
    const saved = localStorage.getItem(STORAGE.remember);

    if (saved) {
        $('#loginInput').val(saved);
        $('#rememberInput').prop('checked', true);
        $('#passwordInput').trigger('focus');
    }

    $('#rememberInput').on('change', saveRemember);
    $('#loginInput').on('input', function () {
        if ($('#rememberInput').is(':checked')) {
            saveRemember();
        }
    });
}

function saveRemember() {
    const login = $('#loginInput').val().trim();

    if ($('#rememberInput').is(':checked') && login !== '') {
        localStorage.setItem(STORAGE.remember, login);
    } else {
        localStorage.removeItem(STORAGE.remember);
    }
}

/* ------------ SUPPORT ------------ */

function initSupport() {
    const phone = SETTINGS.support.phone;
    const email = SETTINGS.support.email;

    $('#supportPhone').attr('href', 'tel:' + phone.replace(/[^\d+]/g, '')).find('b').text(phone);
    $('#supportEmail').attr('href', 'mailto:' + email).find('b').text(email);

    $('#openSupport').on('click', function (event) {
        event.stopPropagation();
        openOverlay($('#supportOverlay'));
    });

    $('#closeSupport').on('click', function () {
        closeOverlay($('#supportOverlay'));
    });

    $('#supportOverlay').on('click', function (event) {
        if (event.target === this) {
            closeOverlay($(this));
        }
    });
}

function openOverlay(overlay) {
    overlay.addClass('show');
}

function closeOverlay(overlay) {
    overlay.removeClass('show');
}

/* ------------ VERSION ------------ */

function initVersion() {
    $('#appYear').text(getCopyrightYears());

    if (SETTINGS.useBackend) {
        apiPost('app/ajax.php?getVersion=true', {}, function (data) {
            if (data.success) {
                $('#appVersion').text('v' + data.result.version);
            }
        });
    } else {
        $('#appVersion').text('v' + SETTINGS.version);
    }
}

/* ------------ FORM ------------ */

function initForm() {
    $('#loginForm').on('submit', function (event) {
        event.preventDefault();

        if (isSubmitting) {
            return;
        }

        $('.field').removeClass('invalid');

        if (validateForm()) {
            submitLogin();
        }
    });

    $('#loginInput, #passwordInput').on('input', function () {
        $(this).closest('.field').removeClass('invalid');
    });
}

function validateForm() {
    const errors = [];

    if (!$('#projectSelect').data('value')) {
        errors.push({ field: '#projectField', message: 'err_project' });
    }

    if ($('#loginInput').val().trim() === '') {
        errors.push({ field: '#loginField', message: 'err_login' });
    }

    if ($('#passwordInput').val() === '') {
        errors.push({ field: '#passwordField', message: 'err_password' });
    }

    $.each(errors, function (index, error) {
        $(error.field).addClass('invalid');
    });

    if (errors.length) {
        showError(t(errors[0].message));
        $(errors[0].field).find('input').first().trigger('focus');
    }

    return errors.length === 0;
}

function submitLogin() {
    const data = {
        project_id: $('#projectSelect').data('value'),
        login: $('#loginInput').val().trim(),
        password: $('#passwordInput').val()
    };

    setButtonState('loading');

    if (SETTINGS.useBackend) {
        apiPost('app/ajax.php?login=true', data, handleLoginResponse);
    } else {
        // Mock: користувачі беруться зі сховища (адмін-панель, вкладка «Доступ»), пароль від 4 символів
        setTimeout(function () {
            handleLoginResponse(checkMockUser(data));
        }, 900);
    }
}

function handleLoginResponse(data) {
    if (data.success) {
        loginSuccess(data);
    } else {
        setButtonState('default');
        $('#passwordField').addClass('invalid');
        showError(data.message || t('err_credentials'));
    }
}

function loginSuccess(data) {
    const login = $('#loginInput').val().trim();
    const role = Number(data.result.role);

    saveRemember();
    localStorage.setItem(STORAGE.user, JSON.stringify({ login: data.result.login || login, role: role }));
    localStorage.setItem(STORAGE.project, $('#projectSelect').data('value'));

    openOverlay($('#welcomeOverlay'));

    setTimeout(function () { window.location.href = SETTINGS.redirectUrl; }, SETTINGS.redirectDelay);
}

function checkMockUser(data) {
    const user = DocsStore.userByLogin(data.login);
    const fail = function (key) { return { success: false, error: 2, message: t(key), result: {} }; };

    if (!user || data.password.length < 4) {
        return fail('err_credentials');
    }

    if (!user.active) {
        return fail('err_inactive');
    }

    if (!DocsStore.canAccess(user.login, user.role, data.project_id)) {
        return fail('err_no_project');
    }

    return { success: true, error: 0, message: 'Ok', result: { role: user.role, login: user.login } };
}

function setButtonState(state) {
    const button = $('#loginButton');
    const key = state === 'loading' ? 'signing_in' : 'sign_in';

    isSubmitting = state !== 'default';

    button.toggleClass('loading', isSubmitting).prop('disabled', isSubmitting);
    button.find('.btn-text').attr('data-lang-text', key).text(t(key));
}
