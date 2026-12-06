# Веб-приложение Пипа

## Установка и подключение

- **Windows, macOS и Linux.** Откройте панель в Chrome или Edge, установите «Пипа» через меню браузера и запустите приложение со значка. Chrome и Edge поддерживают прямое подключение по USB на ПК. Bluetooth зависит от браузера и системы. В Safari на Mac можно установить приложение через «Файл» → «Добавить в Dock» и подключиться к Пипу через USB-шлюз.
- **iPhone и iPad.** Откройте HTTPS-адрес шлюза в Safari. Выберите «Поделиться» → «На экран Домой» и запустите «Пипа» с нового значка. Брелок подключается кабелем к компьютеру со шлюзом. После установки введите ключ шлюза в панели. Для Web Push нужен iOS или iPadOS 16.4+. [Документация WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)
- Обычная вкладка показывает установку. Настройки, журнал, прошивка и диагностика открываются в установленном окне. Встроенный режим PWA управляет интерфейсом. Доступ к USB и push API проверяется отдельно по ключу шлюза.

## USB-шлюз

На компьютере, к которому подключён Пип, установите зависимости и запустите сервер:

```sh
python -m pip install -r tools/pip-panel-requirements.txt
python tools/pip_panel.py --open
```

По умолчанию сервер доступен на `http://127.0.0.1:8765/` только этому компьютеру. Если `PIP_PANEL_TOKEN` отсутствует, при запуске шлюз печатает временный ключ. На Windows можно запустить `Pip-Windows.bat`, на Mac — `Pip-Mac.command`, на Linux — `Pip-Linux.sh`. Кнопка «Подключить через шлюз» использует подключённый к этому компьютеру USB. Если ОС не даёт доступ к COM или tty, закройте другие программы, которые держат порт. На Linux проверьте разрешения последовательного порта. При нескольких брелоках укажите `--serial-port COM3` или свой tty.

Для iPhone опубликуйте тот же сервер по HTTPS, доступному телефону. Сертификат должен быть доверенным на iPhone. Задайте постоянный случайный `PIP_PANEL_TOKEN` длиной от 24 ASCII-символов и запустите:

```sh
python tools/pip_panel.py --host 0.0.0.0 --http-port 8443 --cert fullchain.pem --key privkey.pem
```

Открывайте адрес, указанный в сертификате. Можно использовать обратный прокси с HTTPS перед локальным шлюзом, направляя на него и страницы, и `/api/`. Если на ПК нужен только прямой USB в Chromium, запустите локальный сервер с `--no-usb`, чтобы он не занимал порт. Статический хостинг может отдавать PWA для прямого подключения ПК. Для управления через шлюз и push открывайте адрес самого шлюза или прокси к нему.

## Push

Шлюз отправляет уведомления о низком заряде (15%), полной зарядке, потере USB-связи и завершении прошивки через шлюз. Он должен оставаться запущенным. Тестовая кнопка ставит уведомление в очередь для всех подписанных устройств этого шлюза.

**Web Push.** Сгенерируйте пару VAPID. Пример команды после установки зависимостей создаёт закрытый ключ и выводит только открытый:

```sh
python -c "from pathlib import Path; import base64; from cryptography.hazmat.primitives import serialization as s; from cryptography.hazmat.primitives.asymmetric import ec; key=ec.generate_private_key(ec.SECP256R1()); p=Path('pip-vapid.pem'); f=p.open('xb'); f.write(key.private_bytes(s.Encoding.PEM,s.PrivateFormat.PKCS8,s.NoEncryption())); f.close(); print(base64.urlsafe_b64encode(key.public_key().public_bytes(s.Encoding.X962,s.PublicFormat.UncompressedPoint)).decode().rstrip('='))"
```

Передайте шлюзу `PIP_VAPID_PUBLIC` (открытый ключ), `PIP_VAPID_PRIVATE` (путь к PEM) и `PIP_VAPID_SUBJECT` (контакт `mailto:` с вашим адресом). Храните закрытый PEM вне опубликованного каталога. В установленной PWA подключите шлюз и нажмите «Включить» в карточке push. Если меняете ключ, заново включите подписку.

**Android.** Зарегистрируйте Android-приложение `com.keypet.pip` в Firebase. Укажите шлюзу `PIP_FIREBASE_CLIENT` с путём к клиентскому `google-services.json` и настройте учётные данные Firebase Admin через `GOOGLE_APPLICATION_CREDENTIALS` либо штатные Application Default Credentials. В Pip откройте «Сервис» → «Push-уведомления», введите HTTPS-адрес и ключ шлюза. Нативный FCM требует устройство с Google Play Services. Закрытые учётные данные Admin остаются на шлюзе. [Настройка Firebase](https://firebase.google.com/docs/cloud-messaging/android/client)

Подписки хранятся в `~/.pip-panel/push.sqlite3`. Другой путь можно задать через `PIP_PANEL_DB`. FTP может передать статические файлы панели, а доставку push и управление USB выполняет запущенный шлюз.
