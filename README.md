# TabletkaOn PWA

Офлайн-напоминания о приёме лекарств для браузера и iPhone с фоновыми Web Push-напоминаниями.

## Структура

- `pwa/` — PWA (React + TypeScript + Vite, офлайн, IndexedDB, установка на домашний экран, Web Push).
- `push-backend/` — серверный relay для Web Push: Yandex Cloud Functions + Object Storage + Timer trigger (раз в минуту).

Android-версия приложения развивается отдельно и в этот публичный репозиторий не входит.

## PWA онлайн

https://grizly911-crypto.github.io/TabletkaOn/

Установка на iPhone: открыть сайт в Safari → «Поделиться» → «На экран „Домой“», запустить с иконки, в Настройках включить «Фоновые напоминания» (iOS 16.4+).

## Приватность

Данные о лекарствах, приёмах и истории хранятся на устройстве. Сервер push-уведомлений получает только push-подписку, часовой пояс, язык и расписание (id лекарства, время, дни недели, дата окончания) — без названий, дозировок и заметок. Подробнее: `push-backend/README.md`.

## Сборка и деплой

PWA:

```bash
cd pwa
node /mnt/storage/QoderWorkspace/.toolchain/npm/bin/npm-cli.js install
node /mnt/storage/QoderWorkspace/.toolchain/npm/bin/npm-cli.js run test
VITE_BASE=/TabletkaOn/ VITE_PUSH_API=https://functions.yandexcloud.net/d4edkam6e3sd2p2s6tgg \
  node /mnt/storage/QoderWorkspace/.toolchain/npm/bin/npm-cli.js run build
```

Push-бэкенд:

```bash
cd push-backend
node /mnt/storage/QoderWorkspace/.toolchain/npm/bin/npm-cli.js install
node --test test/
YC=/mnt/storage/QoderWorkspace/.toolchain/yc/bin/yc FOLDER_ID=b1ghij72llfbucfcuk2o bash scripts/deploy.sh
```

Секреты (`push-backend/.vapid.json`, `.env`) в репозиторий не коммитятся. В GitHub Actions URL функции передаётся через переменную репозитория `VITE_PUSH_API`.
