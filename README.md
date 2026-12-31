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

## Местно

    python3 update.py --out site/schedule.json
    python3 -m http.server -d site

Програмата е от epgshare01.online, iptv-epg.org и tv.dir.bg. Логата са от tv-logo/tv-logos и tv.dir.bg и принадлежат на съответните телевизии.
