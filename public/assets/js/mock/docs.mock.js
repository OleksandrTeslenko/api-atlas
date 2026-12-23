/* Mock-дані. Форма вузла відповідає майбутній моделі з БД.
   Вузол: { key, type, title, status, hidden, system, children | (m, folder, file, ...) }
   Системні вузли (system) є в кожному проєкті, не видаляються, а їх назви беруться з lang-файлів.
   Рядок поля: [глибина, назва, тип, required (1 | 0 | null), опис] */
const DOCS_MOCK = (function () {
    const J = function (value) { return JSON.stringify(value, null, 4); };
    const xml = function (root, body) { return '<?xml version="1.0" encoding="UTF-8"?>\n<' + root + '>\n' + body + '\n</' + root + '>'; };
    const today = '2026-12-15';
    const JSON_TYPE = 'application/json';
    const XML_TYPE = 'application/xml';

    const sec = function (key, title, children, type, system) {
        const node = { key: key, type: type || 'section', title: title, children: children };

        if (system) {
            node.system = system;
        }

        return node;
    };

    const sys = function (key, title, system) {
        return { key: key, type: 'page', title: title, status: 'published', system: system };
    };

    const ep = function (key, title, m, folder, file, status, data) {
        return Object.assign({ key: key, type: 'endpoint', title: title, status: status, m: m, folder: folder, file: file }, data);
    };

    const lite = function (desc, codes) {
        return {
            desc: desc,
            content_types: [JSON_TYPE],
            accept: [JSON_TYPE, XML_TYPE],
            ok: {
                status: 200,
                examples: { json: J({ status: 'ok' }), xml: xml('RESULT', '    <STATUS>ok</STATUS>') }
            },
            err: {
                status: 401,
                examples: {
                    json: J({ error: { code: 'unauthorized', message: 'Токен відсутній або недійсний' } }),
                    xml: xml('ERROR', '    <CODE>unauthorized</CODE>\n    <MESSAGE>Токен відсутній або недійсний</MESSAGE>')
                }
            },
            codes: codes || [[200, 'Запит виконано'], [401, 'Токен відсутній або недійсний'], [429, 'Перевищено ліміт запитів']],
            notes: ''
        };
    };

    const defaultTree = function () {
        return [
            sec('general', 'Загальна інформація', [
                sys('intro', 'Вступ', 'intro'),
                sys('auth', 'Авторизація', 'auth'),
                sys('formats', 'Формати даних', 'formats'),
                sys('errors', 'Коди помилок', 'errors')
            ], 'section', 'general')
        ];
    };

    const createOrder = {
        desc: 'Створює замовлення на перевезення. Ідентифікатор замовлення передається рядком, ведучі нулі зберігаються.',
        content_types: [JSON_TYPE],
        accept: [JSON_TYPE, XML_TYPE],
        req: {
            fields: [
                [0, 'orderId', 'string', 1, 'Ідентифікатор замовлення у вашій системі'],
                [0, 'clientId', 'integer', 1, 'Ідентифікатор клієнта'],
                [0, 'comment', 'string', 0, 'Коментар для диспетчера'],
                [0, 'cargo', 'object', 1, 'Вантаж'],
                [1, 'weightKg', 'number', 1, 'Вага, кг'],
                [1, 'volumeM3', 'number', null, 'Об’єм, м³'],
                [0, 'stops', 'array', 1, 'Список зупинок'],
                [1, 'type', 'string', 1, 'pickup або delivery'],
                [1, 'cityId', 'integer', 1, 'Довідник міст'],
                [1, 'date', 'string', 1, 'Дата у форматі YYYY-MM-DD']
            ],
            examples: {
                json: J({
                    orderId: 'TF-2026-000123',
                    clientId: 4821,
                    comment: 'Крихкий вантаж',
                    cargo: { weightKg: 18450.5, volumeM3: 52.97 },
                    stops: [
                        { type: 'pickup', cityId: 12, date: '2026-12-20' },
                        { type: 'delivery', cityId: 48, date: '2026-12-22' }
                    ]
                })
            }
        },
        ok: {
            status: 201,
            fields: [
                [0, 'id', 'string', null, 'Ідентифікатор у TransitFlow'],
                [0, 'orderId', 'string', null, 'Ваш ідентифікатор'],
                [0, 'status', 'string', null, 'Початковий статус: new'],
                [0, 'createdAt', 'string', null, 'Час створення, ISO 8601']
            ],
            examples: {
                json: J({ id: 'ord_7f3a91', orderId: 'TF-2026-000123', status: 'new', createdAt: '2026-12-15T09:30:00Z' }),
                xml: xml('RESULT', '    <ID>ord_7f3a91</ID>\n    <ORDER_ID>TF-2026-000123</ORDER_ID>\n    <STATUS>new</STATUS>\n    <CREATED_AT>2026-12-15T09:30:00Z</CREATED_AT>')
            }
        },
        err: {
            status: 422,
            examples: {
                json: J({ error: { code: 'validation_failed', message: 'Поле clientId обов’язкове', fields: [{ field: 'clientId', reason: 'required' }] } }),
                xml: xml('ERROR', '    <CODE>validation_failed</CODE>\n    <MESSAGE>Поле CLIENT_ID обов’язкове</MESSAGE>\n    <FIELDS>\n        <FIELD>\n            <NAME>CLIENT_ID</NAME>\n            <REASON>required</REASON>\n        </FIELD>\n    </FIELDS>')
            }
        },
        codes: [[201, 'Замовлення створено'], [401, 'Токен відсутній або недійсний'], [409, 'Замовлення з таким orderId вже існує'], [422, 'Помилка валідації']],
        notes: 'Повторний запит із тим самим orderId повертає 409 і не створює дубль.'
    };

    const getOrder = {
        desc: 'Повертає замовлення за ідентифікатором разом із поточним статусом.',
        content_types: ['none'],
        accept: [JSON_TYPE, XML_TYPE],
        params: [
            ['id', 'string', 1, 'Ідентифікатор замовлення', 'query'],
            ['include', 'string', 0, 'Додаткові блоки: stops, tracking', 'query']
        ],
        ok: {
            status: 200,
            fields: [
                [0, 'id', 'string', null, 'Ідентифікатор у TransitFlow'],
                [0, 'status', 'string', null, 'new, in_transit, delivered, cancelled'],
                [0, 'stops', 'array', null, 'Зупинки (якщо include=stops)'],
                [1, 'city', 'string', null, 'Назва міста'],
                [1, 'eta', 'string', null, 'Очікуваний час прибуття']
            ],
            examples: {
                json: J({ id: 'ord_7f3a91', status: 'in_transit', stops: [{ city: 'Львів', eta: '2026-12-20T08:00:00Z' }, { city: 'Одеса', eta: '2026-12-22T14:30:00Z' }] }),
                xml: xml('RESULT', '    <ID>ord_7f3a91</ID>\n    <STATUS>in_transit</STATUS>\n    <STOPS>\n        <STOP>\n            <CITY>Львів</CITY>\n            <ETA>2026-12-20T08:00:00Z</ETA>\n        </STOP>\n        <STOP>\n            <CITY>Одеса</CITY>\n            <ETA>2026-12-22T14:30:00Z</ETA>\n        </STOP>\n    </STOPS>')
            }
        },
        err: {
            status: 404,
            examples: {
                json: J({ error: { code: 'not_found', message: 'Замовлення не знайдено' } }),
                xml: xml('ERROR', '    <CODE>not_found</CODE>\n    <MESSAGE>Замовлення не знайдено</MESSAGE>')
            }
        },
        codes: [[200, 'Замовлення знайдено'], [401, 'Токен відсутній або недійсний'], [404, 'Замовлення не знайдено']],
        notes: ''
    };

    const createVehicle = {
        desc: 'Додає транспортні засоби до автопарку. Тіло запиту передається у форматі XML.',
        content_types: [XML_TYPE],
        accept: [XML_TYPE],
        req: {
            fields: [
                [0, 'CARS', 'object', null, 'Кореневий елемент'],
                [1, 'CAR', 'array', null, 'Транспортний засіб, елемент повторюється'],
                [2, 'NUMBER_CAR', 'string', 1, 'Державний номер'],
                [2, 'WEIGHT_CAR', 'float', null, 'Вантажопідйомність, кг'],
                [2, 'VOLUME_CAR', 'float', null, 'Об’єм кузова, м³'],
                [2, 'GAS_CAR', 'integer', null, 'Газове обладнання: 1 — так, 0 — ні']
            ],
            examples: {
                xml: xml('CARS', '    <CAR>\n        <NUMBER_CAR>АІ1401ЕІ</NUMBER_CAR>\n        <WEIGHT_CAR>20000</WEIGHT_CAR>\n        <VOLUME_CAR>52.97675</VOLUME_CAR>\n        <GAS_CAR>1</GAS_CAR>\n    </CAR>')
            }
        },
        ok: {
            status: 200,
            fields: [[0, 'RESULT', 'object', null, 'Результат'], [1, 'ACCEPTED', 'integer', null, 'Кількість прийнятих записів']],
            examples: { xml: xml('RESULT', '    <ACCEPTED>1</ACCEPTED>') }
        },
        err: {
            status: 400,
            examples: { xml: xml('ERROR', '    <CODE>invalid_xml</CODE>\n    <MESSAGE>Рядок 3: елемент NUMBER_CAR не закрито</MESSAGE>') }
        },
        codes: [[200, 'Записи прийнято'], [400, 'XML не пройшов розбір'], [401, 'Токен відсутній або недійсний']],
        notes: ''
    };

    const transitTree = defaultTree().concat([
        sec('export', 'Експорт', [
            sec('export-orders', 'Замовлення', [
                ep('orders-create', 'Створення замовлення', 'POST', '/orders/', 'create.php', 'published', createOrder),
                ep('orders-get', 'Отримання замовлення', 'GET', '/orders/', 'get.php', 'published', getOrder),
                ep('orders-update', 'Оновлення замовлення', 'POST', '/orders/', 'update.php', 'pending', lite('Змінює дані замовлення до початку перевезення.')),
                ep('orders-cancel', 'Скасування замовлення', 'DELETE', '/orders/', 'cancel.php', 'published', lite('Скасовує замовлення, яке ще не передано водієві.'))
            ], 'group'),
            sec('export-fleet', 'Транспорт', [
                ep('vehicles-create', 'Додавання транспорту', 'POST', '/vehicles/', 'create.php', 'published', createVehicle),
                ep('vehicles-get', 'Список транспорту', 'GET', '/vehicles/', 'get.php', 'published', lite('Повертає автопарк компанії з постраничним виведенням.'))
            ], 'group'),
            sec('export-dir', 'Довідники', [
                ep('directories-cities', 'Міста', 'GET', '/directories/', 'cities.php', 'published', lite('Довідник міст із їхніми ідентифікаторами.')),
                ep('directories-terminals', 'Термінали', 'GET', '/directories/', 'terminals.php', 'published', lite('Довідник вантажних терміналів.'))
            ], 'group')
        ]),
        sec('import', 'Імпорт', [
            sec('import-orders', 'Замовлення', [
                ep('orders-import', 'Пакетний імпорт замовлень', 'POST', '/orders/', 'import.php', 'published', lite('Приймає до 500 замовлень в одному запиті.')),
                ep('orders-status', 'Зміна статусу', 'POST', '/orders/', 'status.php', 'published', lite('Оновлює статус замовлення за подією від перевізника.'))
            ], 'group'),
            sec('import-tracking', 'Відстеження', [
                ep('tracking-events', 'Події відстеження', 'POST', '/tracking/', 'events.php', 'published', lite('Приймає координати і події рейсу від бортових пристроїв.')),
                ep('tracking-subscribe', 'Підписка на події', 'POST', '/tracking/', 'subscribe.php', 'draft', lite('Реєструє адресу для сповіщень про зміну статусу.'))
            ], 'group')
        ])
    ]);

    const project = function (id, key, name, description, domain, basePath, version, code, auth) {
        return {
            id: id,
            key: key,
            name: name,
            description: description,
            domain: domain,
            base_path: basePath,
            version: version,
            date: today,
            code: code,
            auth: Object.assign({ type: 'bearer', note: '', header: 'X-API-Key', param: 'api_key' }, auth || {}),
            tree: id === 1 ? transitTree : defaultTree()
        };
    };

    return {
        defaultTree: defaultTree,
        projects: [
            project(1, 'transitflow-api', 'TransitFlow API', 'REST API для передачі замовлень на перевезення, керування автопарком і відстеження вантажів у реальному часі.', 'api.transitflow.example', '/v3', '3.02.1', 'TF.API.00001'),
            project(2, 'logistics-web-api', 'Logistics Web API', 'Web API для інтеграції логістичних систем і обміну даними між перевізниками.', 'api.logistics.example', '/v1', '1.00.0', 'LG.API.00001', { type: 'basic' }),
            project(3, 'warehousehub-api', 'WarehouseHub API', 'API складського обліку: залишки, приймання та відвантаження товарів.', 'api.warehousehub.example', '/v2', '1.00.0', 'WH.API.00001', { type: 'api_key_header' })
        ],
        // role: 1 - адміністратор, 2 - редактор, 3 - читач; projects: [] у адміністратора означає «усі»
        users: [
            { id: 1, login: 'admin', name: 'Адміністратор', role: 1, active: true, projects: [] },
            { id: 2, login: 'editor', name: 'Редактор', role: 2, active: true, projects: [1, 2] },
            { id: 3, login: 'client', name: 'Клієнт', role: 3, active: true, projects: [1] }
        ]
    };
})();
