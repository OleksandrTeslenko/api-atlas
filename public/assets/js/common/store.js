/* Mock-backend: зберігає зміни адмінки в localStorage, щоб їх бачила сторінка документації.
   Після підключення PHP замінюється викликами app/ajax.php. */
const DocsStore = (function () {
    const KEY = 'atlas.mock.docs.v2';
    let data = load();

    function load() {
        try {
            const saved = JSON.parse(localStorage.getItem(KEY));

            if (saved && saved.projects && saved.projects.length && saved.users) {
                return saved;
            }
        } catch (error) {
            // пошкоджені дані ігноруємо і беремо демо-дані
        }

        return JSON.parse(JSON.stringify({ projects: DOCS_MOCK.projects, users: DOCS_MOCK.users }));
    }

    function save() {
        localStorage.setItem(KEY, JSON.stringify(data));
    }

    function today() {
        return new Date().toISOString().slice(0, 10);
    }

    function slugify(text) {
        const map = { а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ie', ж: 'zh', з: 'z', и: 'y', і: 'i', ї: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ь: '', ю: 'iu', я: 'ia' };
        const latin = text.toLowerCase().split('').map(function (char) { return map[char] !== undefined ? map[char] : char; }).join('');

        return latin.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'project';
    }

    return {
        /* ---- проєкти ---- */

        projects: function () {
            return data.projects;
        },

        project: function (id) {
            return data.projects.find(function (item) { return String(item.id) === String(id); }) || data.projects[0];
        },

        getProjectList: function () {
            return data.projects.map(function (item) { return { id: item.id, key: item.key, name: item.name }; });
        },

        createProject: function (name, description) {
            const id = data.projects.reduce(function (max, item) { return Math.max(max, item.id); }, 0) + 1;
            const project = {
                id: id,
                key: slugify(name) + '-' + id,
                name: name,
                description: description,
                domain: 'api.example.com',
                base_path: '/v1',
                version: '1.00.0',
                date: today(),
                code: '',
                auth: { type: 'bearer', note: '', header: 'X-API-Key', param: 'api_key' },
                tree: DOCS_MOCK.defaultTree()
            };

            data.projects.push(project);
            save();

            return project;
        },

        publishBump: function (project) {
            const parts = project.version.split('.');
            const last = parts.length - 1;

            parts[last] = String(+parts[last] + 1).padStart(parts[last].length, '0');
            project.version = parts.join('.');
            project.date = today();
        },

        save: save,

        reset: function () {
            localStorage.removeItem(KEY);
            data = load();
        },

        /* ---- користувачі та доступ ---- */

        users: function () {
            return data.users;
        },

        userByLogin: function (login) {
            return data.users.find(function (item) { return item.login.toLowerCase() === String(login).toLowerCase(); }) || null;
        },

        saveUser: function (user) {
            if (user.id) {
                const index = data.users.findIndex(function (item) { return item.id === user.id; });

                data.users[index] = user;
            } else {
                user.id = data.users.reduce(function (max, item) { return Math.max(max, item.id); }, 0) + 1;
                data.users.push(user);
            }

            save();

            return user;
        },

        removeUser: function (id) {
            data.users = data.users.filter(function (item) { return item.id !== id; });
            save();
        },

        canAccess: function (login, role, projectId) {
            if (role === 1) {
                return true;
            }

            const user = DocsStore.userByLogin(login);

            return !!user && user.active && user.projects.indexOf(Number(projectId)) !== -1;
        },

        userProjects: function (login, role) {
            return data.projects.filter(function (item) { return DocsStore.canAccess(login, role, item.id); });
        },

        /* ---- дерево ---- */

        find: function (nodes, key, parent) {
            for (const node of nodes) {
                if (node.key === key) {
                    return { node: node, parent: parent || null, list: nodes };
                }

                if (node.children) {
                    const found = DocsStore.find(node.children, key, node);

                    if (found) {
                        return found;
                    }
                }
            }

            return null;
        },

        flat: function (nodes) {
            return nodes.reduce(function (list, node) {
                return list.concat(node.children ? DocsStore.flat(node.children) : [node]);
            }, []);
        },

        url: function (project, node) {
            const path = (project.base_path + '/' + (node.folder || '/') + '/' + (node.file || '')).replace(/\/+/g, '/');

            return 'https://' + project.domain + path;
        }
    };
})();
