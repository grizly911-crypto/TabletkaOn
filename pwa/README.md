# TabletkaOn PWA

Офлайн-версия TabletkaOn для браузера и установки на домашний экран (iPhone/Safari, Android/Chrome, десктоп).
Данные (лекарства, приёмы, история, настройки) хранятся только на устройстве: IndexedDB (`tabletkaon`), fallback — `localStorage`.

## Что внутри

- React 19 + TypeScript + Vite, PWA-манифест и service worker через `vite-plugin-pwa` (Workbox).
- Экраны: Приёмы, Лекарства, История, Настройки, форма добавления/редактирования, полноэкранный экран будильника.
- Локальный движок напоминаний, пока приложение открыто на экране: предупреждения, будильник, звук (WebAudio), вибрация, браузерные уведомления, «Принял / Отложил / Пропустил».
- Фоновые Web Push-напоминания через серверный relay в Yandex Cloud (см. `../push-backend`): системное уведомление в момент приёма, даже если PWA закрыта или экран заблокирован.
- Экспорт и импорт JSON, совместимый с резервными копиями APK-версии (можно переносить данные между APK и PWA).
- Тёмная/светлая/системная тема, русский и английский по языку системы.
- Установка на домашний экран: подсказка в Настройках (Chrome/Android — кнопка «Установить», iPhone — инструкция через «Поделиться» → «На экран „Домой“»).

## Фоновые напоминания и приватность

На сервере (функция + Object Storage) хранятся только:

- push-подписка браузера (endpoint и ключи шифрования);
- часовой пояс и язык интерфейса;
- для каждого лекарства: `id`, времена приёма, дни недели, дата окончания курса, `createdAt`;
- служебные ключи уже отправленных приёмов (защита от дублей, ~3 дня).

Названия лекарств, дозировки и заметки на сервер не отправляются. Push-payload содержит только `medId`, ключ приёма, дату и время; текст уведомления service worker (`public/push-sw.js`) собирает на устройстве из IndexedDB. Если приём уже отмечен в приложении или окно приложения открыто на экране, уведомление не показывается (работает локальный будильник).

Ограничения Web Push:

- Нужен установленный PWA на домашний экран (на iOS — 16.4+, Safari; на Android/десктопе — поддерживающий браузер).
- На iOS push приходит как системное уведомление, а не полноэкранный будильник; звук и вибрация зависят от настроек iOS.
- Предупреждения (`preAlerts`), повтор, snooze и звук будильника работают в foreground-режиме при открытом приложении.
- Для работы фона нужен HTTPS (GitHub Pages подходит) и настроенный `VITE_PUSH_API`.

## Разработка

```bash
cd pwa
node /mnt/storage/QoderWorkspace/.toolchain/npm/bin/npm-cli.js install
node /mnt/storage/QoderWorkspace/.toolchain/npm/bin/npm-cli.js run dev
```

Проверки:

```bash
node /mnt/storage/QoderWorkspace/.toolchain/npm/bin/npm-cli.js run typecheck
node /mnt/storage/QoderWorkspace/.toolchain/npm/bin/npm-cli.js run test
node /mnt/storage/QoderWorkspace/.toolchain/npm/bin/npm-cli.js run build
node /mnt/storage/QoderWorkspace/.toolchain/npm/bin/npm-cli.js run preview
```

## Сборка для GitHub Pages

Адрес серверного relay задаётся переменной `VITE_PUSH_API` (URL функции Yandex Cloud, см. `../push-backend/README.md`). Без неё блок «Фоновые напоминания» показывается как не настроенный, остальная PWA работает офлайн.

```bash
VITE_BASE=/TabletkaOn/ \
VITE_PUSH_API=https://functions.yandexcloud.net/<function-id> \
node /mnt/storage/QoderWorkspace/.toolchain/npm/bin/npm-cli.js run build
```

Содержимое `pwa/dist/` публикуется на GitHub Pages workflow `.github/workflows/pages.yml`. Значение `VITE_PUSH_API` задаётся в Settings → Secrets and variables → Actions → Variables репозитория `TabletkaOn` (переменная `VITE_PUSH_API`). Workflow подставляет `VITE_BASE=/TabletkaOn/` автоматически.

Для локальной отладки push можно указать `VITE_PUSH_API=http://127.0.0.1:8787` (функция принимает localhost origin'ы из `ALLOWED_ORIGINS`).

## Установка на iPhone

1. Открыть сайт в Safari (именно Safari; из встроенных браузеров установка на домашний экран не работает).
2. «Поделиться» → «На экран „Домой“».
3. Запустить с иконки, открыть Настройки → «Фоновые напоминания» → «Включить» и разрешить уведомления.
4. Нажать «Тестовый push» для проверки; после изменения расписания лекарств подписка синхронизируется автоматически.
