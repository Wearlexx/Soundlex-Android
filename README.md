# Soundlex Android

Мобильный музыкальный плеер на базе **React 19 + TypeScript + Tailwind CSS v4 + Capacitor 7 + Framer Motion** с облачным прокси **Cloud DE** (работает без VPN) и синхронизацией с десктопным [Soundlex](https://github.com/Wearlexx/Soundlex).

*A modern Android music player powered by React 19, TypeScript, Tailwind CSS v4, Capacitor 7, and Framer Motion — featuring Cloud DE streaming (no VPN required) and seamless sync with Soundlex Desktop.*

## Скачать / Download

- [Soundlex Android (`v1.0.0-android`, GitHub Releases)](https://github.com/Wearlexx/Soundlex-Android/releases/tag/v1.0.0-android) — готовый установочный файл `Soundlex-Android.apk`
- Telegram-бот [@Soundlex_bot](https://t.me/Soundlex_bot) — скачать APK прямо внутри Telegram по кнопке **«📱 Скачать Android APK»**

## Возможности / Features

- **Главная («Моя волна», «Рекомендации», «Топ чарт»):**
  - Персональная лента **«Моя волна»** с подборками настроений (`Для тебя`, `Phonk`, `Slowed`, `Lo-Fi`, `Hip-Hop`, `Nightcore`, `Chill`).
  - Переключатель **«Рекомендации | Топ чарт»** и сетка **«Плейлисты и миксы для вас»** в 2 колонки с мозаикой обложек 2×2, тегами, длительностью и кнопкой обновления каждого микса.
  - Топ-чарты РФ и Мира и **pull-to-refresh** (свайп сверху вниз) для обновления ленты.
- **Поиск и предложка:**
  - Поиск треков по **Яндекс Музыке**, **Deezer**, **iTunes**, **SoundCloud** и **YouTube**.
  - При пустом запросе сразу отображаются быстрые чипы жанров/артистов и список рекомендованных треков.
- **Плеер, Slowed + Reverb, Nightcore и 5-полосный EQ:**
  - Полноэкранная квадратная обложка и быстрые кнопки режимов **Normal / Slowed / Nightcore**.
  - Выдвижная панель **«Звук & EQ»** (плавная регулировка скорости/тона, глубины **Reverb** и 5-полосный эквалайзер).
  - Синхронизированный **текст песни** (LRCLIB) с fallback на обычный текст, точной подстройкой **`−0.5s / +0.5s`** и кнопкой **«Другой вариант»**.
  - Управление очередью, автоматический повтор при сбое потока и фоновая предзагрузка следующего трека.
- **Медиатека и синхронизация с ПК:**
  - Вкладки **«С ПК»**, **«Избранное»**, **«Плейлисты»** (создание, удаление, добавление треков кнопкой `+`), **«Недавние»** и **«Импорт»**.
  - Облачный импорт по ссылке без VPN: **YouTube / YouTube Music**, **SoundCloud**, **Яндекс Музыка**, **Spotify**, **Apple Music**, **Deezer** и публичные **Telegram-каналы/посты**.
  - Синхронизация библиотеки, избранного, плейлистов и рекомендаций с десктопным Soundlex через Supabase.
- **Профиль и комнаты (Listen Together):**
  - Единый аккаунт с ПК: вход по `@username` + паролю, а также через **Telegram**, **Discord**, **Google**, **VK ID** и **Яндекс ID** (с переходом в установленные приложения).
  - Список друзей с онлайн-статусами, подключение к комнатам совместного прослушивания по коду/ссылке.
  - Переключение языка **RU / EN** и плавные анимации интерфейса.

## Быстрый старт / Quick Start

### Требования / Prerequisites
- **Node.js** 18+
- **Android Studio / JDK 17+** (для локальной сборки APK)

### Установка и разработка / Setup & Dev

```bash
# 1. Установка зависимостей
npm install

# 2. Запуск веб-версии в режиме разработки
npm run dev

# 3. Проверка типов и сборка
npx tsc --noEmit
npm run build

# 4. Синхронизация с Android-проектом Capacitor
npx cap sync android
```

### Сборка APK / Build APK

```bash
cd android
./gradlew assembleDebug
```

## Стек технологий / Tech Stack

- **Frontend:** React 19, Vite 6, TypeScript, Tailwind CSS v4, Zustand, Framer Motion, Lucide Icons
- **Mobile:** Capacitor 7 (`com.soundlex.app`)
- **Cloud & Auth:** Supabase Auth & Realtime, Cloud DE FastAPI proxy (`yt-dlp`, `lrclib`, `ffmpeg`)
