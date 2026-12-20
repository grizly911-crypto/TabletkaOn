# TabletkaOn Web Push backend (Yandex Cloud serverless)

Минимальный серверный relay для фоновых Web Push-напоминаний PWA TabletkaOn.
Работает в Yandex Cloud: Cloud Functions (Node.js 22) + Timer trigger (раз в минуту) + Object Storage (S3 API).

## Приватность

На сервере хранятся только:

- push-подписка браузера (endpoint + ключи шифрования);
- часовой пояс, язык интерфейса;
- для каждого лекарства: `id`, времена приёма (`times`), дни недели (`weekdays`), дата окончания курса (`endsOn`), `createdAt`;
- служебный список уже отправленных приёмов (для защиты от дублей, хранится ~3 дня).

Названия лекарств, дозировки, заметки и история приёмов **не отправляются и не хранятся на сервере**. Payload пуша содержит только `medId`, `occurrenceKey`, время и дату; текст уведомления service worker собирает на устройстве из локальной IndexedDB.

## API

Базовый URL — публичный URL функции: `https://functions.yandexcloud.net/<function-id>`.
Действие выбирается query-параметром `?action=...` (либо последним сегментом пути).

| Метод | Действие | Назначение |
| --- | --- | --- |
| `GET` | `?action=config` | `{ v, vapidPublicKey }` |
| `POST` | `?action=sync` | тело `{ subscription, schedule }` — создать/обновить подписку и расписание |
| `POST` | `?action=unsubscribe` | тело `{ endpoint }` — удалить подписку |
| `POST` | `?action=test` | тело `{ subscription, lang }` — отправить тестовый push |
| Timer trigger | без `httpMethod` | проверяет подписки и рассылает наступившие приёмы |

CORS: запросы с браузерных Origin разрешены только из `ALLOWED_ORIGINS`. Endpoint push-подписки проверяется по списку известных push-сервисов (Apple APNs, FCM, Mozilla, WNS).

## Переменные окружения функции

| Переменная | Описание |
| --- | --- |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | ключи VAPID (генерируются `npm run vapid`, приватный ключ не коммитить) |
| `VAPID_SUBJECT` | контакт, `mailto:...` или `https://...` |
| `S3_BUCKET` | бакет Object Storage для записей подписок |
| `S3_ENDPOINT`, `S3_REGION`, `S3_PREFIX` | по умолчанию `https://storage.yandexcloud.net`, `ru-central1`, `subs/` |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | статический ключ сервисного аккаунта с доступом к бакету |
| `ALLOWED_ORIGINS` | список Origin через `,` или `;`, можно `*` |
| `ALLOW_ANY_PUSH_HOST=1` | только для локальной отладки: разрешить любые HTTPS-endpoint'ы |

Записи подписок лежат в `S3_PREFIX<sha256(endpoint)>.json`, а служебный индекс ключей — в `S3_PREFIX_index.json`. Таймер читает индекс через GET вместо LIST бакета; если индекса ещё нет, функция один раз получает список объектов через LIST, создаёт индекс и дальше использует только GET. В индексе хранятся только sha256-хеши endpoint'ов.

## Локальные проверки

```bash
cd push-backend
node /mnt/storage/QoderWorkspace/.toolchain/npm/bin/npm-cli.js install
node --test test/
node scripts/build.mjs
```

## Деплой в Yandex Cloud

Требуется авторизованный `yc` CLI с доступом к каталогу.

```bash
cd push-backend
FOLDER_ID=b1ghij72llfbucfcuk2o ./scripts/deploy.sh
```

Скрипт:

1. собирает бандл `dist/index.js` (esbuild, CJS);
2. генерирует VAPID-ключи в локальный `.vapid.json` (gitignored) при первом запуске;
3. создаёт сервисный аккаунт `tabletkaon-push-sa` и выдаёт роли `storage.editor` и `functions.functionInvoker`;
4. создаёт бакет `tabletkaon-push-<folder-id>` и статический S3-ключ;
5. создаёт/обновляет функцию `tabletkaon-push` (runtime `nodejs22`, точка входа `index.handler`, 256 МБ, таймаут 30 с);
6. открывает публичный вызов функции;
7. создаёт Timer trigger `tabletkaon-push-timer` с cron `* * * * ? *` (каждую минуту).

В конце скрипт печатает `Function URL` — его нужно указать PWA при сборке:

```bash
VITE_PUSH_API=https://functions.yandexcloud.net/<function-id> npm run build
```

Для GitHub Pages значение задаётся переменной репозитория `VITE_PUSH_API` (Settings → Secrets and variables → Actions → Variables), workflow `.github/workflows/pages.yml` подставит его при сборке.

Проверка после деплоя:

```bash
curl -s "https://functions.yandexcloud.net/<function-id>?action=config"
# {"v":1,"vapidPublicKey":"..."}
```

## Как считаются приёмы

- Время приёма хранится в минутах от полуночи и интерпретируется в часовом поясе подписки (`schedule.timezone`, IANA).
- Timer срабатывает каждую минуту; функция ищет приёмы в окне `[now - 150 c, now]`, чтобы пережить задержку триггера, и не отправляет дубли (ключ `medId|YYYY-MM-DD|HH:MM`).
- Учитываются `weekdays` (1 = Пн … 7 = Вс, пусто = каждый день), `endsOn` (включительно) и `createdAt`.
- Ответы push-сервиса `404`/`410` удаляют подписку; остальные ошибки оставляют её для повтора в пределах окна.
- Фоновый push приходит в момент приёма; предупреждения (`preAlerts`), звук будильника, повтор и snooze работают в foreground-режиме при открытом приложении. Если приём уже отмечен «Принял/Пропустил/Отложено» на устройстве, service worker не показывает уведомление.
