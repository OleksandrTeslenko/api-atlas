/* Підсвічування JSON і XML. Працює офлайн; за потреби замінюється на Prism.js (assets/vendor/prism/). */
function escapeHtml(text) {
    return String(text === null || text === undefined ? '' : text).replace(/[&<>"']/g, function (char) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
    });
}

function detectLang(text) {
    return String(text).trim().charAt(0) === '<' ? 'xml' : 'json';
}

function highlightCode(text, lang) {
    return (lang || detectLang(text)) === 'xml' ? highlightXml(text) : highlightJson(text);
}

function highlightJson(text) {
    const pattern = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g;
    let result = '';
    let last = 0;
    let match;

    while ((match = pattern.exec(text)) !== null) {
        result += escapeHtml(text.slice(last, match.index));

        if (match[1]) {
            result += '<span class="' + (match[2] ? 'tk-key' : 'tk-str') + '">' + escapeHtml(match[1]) + '</span>' + escapeHtml(match[2] || '');
        } else if (match[3]) {
            result += '<span class="tk-bool">' + match[3] + '</span>';
        } else {
            result += '<span class="tk-num">' + match[0] + '</span>';
        }

        last = pattern.lastIndex;
    }

    return result + escapeHtml(text.slice(last));
}

function highlightXml(text) {
    const pattern = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<\/?[\w:.-]+(?:\s[^<>]*)?\/?>/g;
    let result = '';
    let last = 0;
    let match;

    while ((match = pattern.exec(text)) !== null) {
        result += escapeHtml(text.slice(last, match.index));
        result += highlightXmlTag(match[0]);
        last = pattern.lastIndex;
    }

    return result + escapeHtml(text.slice(last));
}

function highlightXmlTag(tag) {
    if (tag.indexOf('<!--') === 0) {
        return '<span class="tk-com">' + escapeHtml(tag) + '</span>';
    }

    if (tag.indexOf('<?') === 0) {
        return '<span class="tk-com">' + escapeHtml(tag) + '</span>';
    }

    const parts = tag.match(/^(<\/?)([\w:.-]+)([\s\S]*?)(\/?>)$/);
    const attrs = escapeHtml(parts[3]).replace(/([\w:.-]+)=(&quot;[\s\S]*?&quot;|&#39;[\s\S]*?&#39;)/g, '<span class="tk-attr">$1</span>=<span class="tk-str">$2</span>');

    return escapeHtml(parts[1]) + '<span class="tk-tag">' + parts[2] + '</span>' + attrs + escapeHtml(parts[4]);
}
