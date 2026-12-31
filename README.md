# BG TV Guide

Програмата на 100 телевизии като приложение за телефон и компютър.

- `site/`: приложението (статична страница, работи и без интернет)
- `update.py`: сваля програмата в `site/schedule.json`
- `check.py`: спира публикуването, ако данните са непълни
- `.github/workflows/pages.yml`: обновява и публикува всяка сутрин

## Пускане

Settings → Pages → Source: **GitHub Actions**. След това Actions → „Обновяване и публикуване“ → Run workflow.

## На телефона

Отворете адреса на страницата. iPhone (Safari): Споделяне → Към начален екран. Android (Chrome): ⋮ → Инсталиране на приложението.

## Известия при затворено приложение

`push/` е малък сървър за Cloudflare Workers (безплатният план стига). Пази само избраните напомняния и адреса за известия на телефона и ги изтрива след началото на предаването. Ключовете си създава сам.

1. Хранилището се свързва в Cloudflare (Workers & Pages) с команда за качване `npx wrangler deploy`; настройките са в `wrangler.toml`.
2. Полученият адрес се записва в `site/push.json`: `{"url":"https://bg-tv-guide.….workers.dev"}`.
3. По желание `ALLOWED_ORIGIN` в `wrangler.toml` се сменя с адреса на приложението.

Докато `url` е празен, приложението напомня само когато е отворено. На iPhone известията работят само след добавяне към началния екран (iOS 16.4 или по-нова). Проверка: `cd push && npm test`.

## Местно

    python3 update.py --out site/schedule.json
    python3 -m http.server -d site

Програмата е от epgshare01.online, iptv-epg.org и tv.dir.bg. Логата са от tv-logo/tv-logos и tv.dir.bg и принадлежат на съответните телевизии.
