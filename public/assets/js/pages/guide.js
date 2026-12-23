const SETTINGS = {
    startYear: 2026,
    iconsUrl: 'assets/img/icons.svg'
};

const STORAGE = {
    theme: 'atlas.theme',
    lang: 'atlas.lang'
};

const TITLES = {
    uk: 'API Atlas — Керівництво користувача',
    en: 'API Atlas — User Guide'
};

$(document).ready(function () {
    initTheme();
    initLanguage();
    initBack();
    initToc();

    const year = new Date().getFullYear();

    $('#guideYear').text(year > SETTINGS.startYear ? SETTINGS.startYear + '-' + year : String(SETTINGS.startYear));
});

/* ------------ THEME ------------ */

function initTheme() {
    setTheme($('html').attr('data-bs-theme'));

    $('#guideTheme').on('click', function () {
        setTheme($('html').attr('data-bs-theme') === 'dark' ? 'light' : 'dark');
    });
}

function setTheme(theme) {
    $('html').attr('data-bs-theme', theme);
    localStorage.setItem(STORAGE.theme, theme);

    $('#guideTheme use').attr('href', SETTINGS.iconsUrl + (theme === 'dark' ? '#sun' : '#moon'));
}

/* ------------ LANGUAGE (той самий список, що й на інших сторінках) ------------ */

const LANGUAGES = [
    { code: 'uk', name: 'Українська', short: 'UA' },
    { code: 'en', name: 'English', short: 'EN' }
];

function icon(name) {
    return '<svg class="icon" aria-hidden="true"><use href="' + SETTINGS.iconsUrl + '#' + name + '"></use></svg>';
}

function initLanguage() {
    $('#langSelect .dd-toggle').on('click', function (event) {
        event.stopPropagation();

        const dd = $('#langSelect');
        const isOpen = dd.hasClass('open');

        dd.toggleClass('open', !isOpen);
        $(this).attr('aria-expanded', String(!isOpen));
    });

    $('#langSelect').on('click', '.dd-item', function (event) {
        event.stopPropagation();
        setLanguage($(this).attr('data-value'));
        closeLanguageMenu();
    });

    $(document).on('click', closeLanguageMenu);
    $(document).on('keydown', function (event) {
        if (event.key === 'Escape') {
            closeLanguageMenu();
        }
    });

    setLanguage($('html').attr('lang') === 'en' ? 'en' : 'uk');
}

function closeLanguageMenu() {
    $('#langSelect').removeClass('open').find('.dd-toggle').attr('aria-expanded', 'false');
}

function setLanguage(code) {
    $('html').attr('lang', code);
    localStorage.setItem(STORAGE.lang, code);
    document.title = $('html').attr('data-title-' + code) || TITLES[code];

    const menu = $('#langSelect .dd-menu').empty();

    $.each(LANGUAGES, function (index, item) {
        const li = $('<li class="dd-item" role="option"></li>').attr('data-value', item.code).toggleClass('active', item.code === code);

        li.append($('<span></span>').text(item.name), icon('check'));
        menu.append(li);
    });

    $('#langSelect .dd-label').text(LANGUAGES.find(function (item) { return item.code === code; }).short);
}

/* ------------ TABLE OF CONTENTS ------------ */

function initToc() {
    const links = $('.guide-toc a');
    const observer = new IntersectionObserver(function (entries) {
        $.each(entries, function (index, entry) {
            if (entry.isIntersecting) {
                links.removeClass('active').filter('[href="#' + entry.target.id + '"]').addClass('active');
            }
        });
    }, { rootMargin: '-90px 0px -70% 0px' });

    $('.guide-section').each(function () {
        observer.observe(this);
    });
}

/* ------------ BACK BUTTON (залежить від того, звідки відкрито сторінку) ------------ */

const BACK = {
    login: { url: 'login.html', uk: 'До входу', en: 'Back to sign in' },
    docs: { url: 'docs.html', uk: 'До документації', en: 'Back to documentation' },
    admin: { url: 'admin.html', uk: 'До адмін-панелі', en: 'Back to admin panel' }
};

function initBack() {
    const from = new URLSearchParams(window.location.search).get('from');
    const target = BACK[from] || BACK.login;
    const hash = from === 'docs' ? (sessionStorage.getItem('atlas.docs.last') || '') : '';
    const button = $('#guideBack');

    button.attr('href', target.url + hash);
    button.find('.l-uk').text(target.uk);
    button.find('.l-en').text(target.en);
}
