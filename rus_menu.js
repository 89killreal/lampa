/*
 * «Русское» — раздел с российскими фильмами и сериалами для Lampa.
 * Только каталог (данные TMDB), видео плагин не содержит.
 * Работает с обычной Lampa, источник данных — TMDB.
 * Версия 18.2: разделение кино и анимации, новинки сервисов, запасные постеры,
 * календарь сериалов, цифровые премьеры, рекомендации и фильтры.
 */
(function () {
    'use strict';

    if (window.rus_menu_plugin) return;
    window.rus_menu_plugin = true;

    var COMPONENT = 'rus_menu';
    var VERSION = '18.2';
    // Российское ищем по языку оригинала: у многих российских фильмов и сериалов
    // в TMDB не заполнена страна, а язык заполнен почти всегда.
    var RU = 'with_original_language=ru';
    var MIN_RESULTS = 1; // не скрываем редкие подборки
    var SU = 'with_origin_country=SU';

    // ---------- даты ----------

    function fmt(d) {
        return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    }

    function daysAgo(n) {
        var d = new Date();
        d.setDate(d.getDate() - n);
        return fmt(d);
    }

    function daysAhead(n) {
        var d = new Date();
        d.setDate(d.getDate() + n);
        return fmt(d);
    }

    function range(from, to) {
        return '&primary_release_date.gte=' + from + '-01-01&primary_release_date.lte=' + to + '-12-31';
    }

    // ---------- настройки ----------

    function opt(name, def) {
        try {
            var v = Lampa.Storage.get(name, def);
            if (v === undefined || v === null || v === '') return def;
            if (typeof def === 'boolean') return v === true || v === 'true';
            return v;
        } catch (e) {
            return def;
        }
    }

    var SECTIONS = [
        ['continue', 'Недавно смотрели'],
        ['episodes', 'Календарь моих сериалов'],
        ['recommend', 'Рекомендовано для меня'],
        ['popularmovies', 'Популярные российские фильмы'],
        ['populartv', 'Популярные российские сериалы'],
        ['newmovies', 'Новые российские фильмы'],
        ['newtv', 'Новые российские сериалы'],
        ['soontv', 'Скоро — новые сериалы'],
        ['digital', 'Цифровые премьеры в России'],
        ['tools', 'Подбор фильма'],
        ['soon', 'Скоро выйдет'],
        ['now', 'Популярное сейчас'],
        ['mycinemas', 'Мои онлайн-кинотеатры'],
        ['cinemas', 'Онлайн-кинотеатры'],
        ['channels', 'Телеканалы'],
        ['animatedmovies', 'Популярные мультфильмы'],
        ['animatedtv', 'Популярные мультсериалы'],
        ['cartoons', 'Мультфильмы и мультсериалы'],
        ['films', 'Фильмы и сериалы'],
        ['picks', 'Подборки'],
        ['years', 'По годам'],
        ['genres', 'Жанры']
    ];

    function sectionOn(key) {
        return opt('rus_menu_sec_' + key, true);
    }

    function cinemaOn(id) {
        return opt('rus_menu_cin_' + id, true);
    }

    // ---------- значки (простые, собственные) ----------

    function svg(inner) {
        return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
            'stroke-linecap="round" stroke-linejoin="round">' + inner + '</svg>';
    }

    var ICONS = {
        fire: svg('<path d="M12 3c1 3 4 5 4 9a4 4 0 0 1-8 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 0-8z"/>'),
        film: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/>'),
        series: svg('<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M8 3l4 3 4-3"/>'),
        play: svg('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9l5 3-5 3z"/>'),
        tv: svg('<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/>'),
        smile: svg('<circle cx="12" cy="12" r="9"/><path d="M8 14c1 2 7 2 8 0"/><path d="M9 9h.01M15 9h.01"/>'),
        star: svg('<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>'),
        news: svg('<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/>'),
        clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>'),
        calendar: svg('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
        timer: svg('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M10 2h4"/>'),
        check: svg('<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>'),
        list: svg('<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'),
        laugh: svg('<circle cx="12" cy="12" r="9"/><path d="M7 13h10a5 5 0 0 1-10 0z"/>'),
        drama: svg('<circle cx="12" cy="12" r="9"/><path d="M8 16c1-2 7-2 8 0"/><path d="M9 9h.01M15 9h.01"/>'),
        bolt: svg('<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>'),
        shield: svg('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>'),
        lock: svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
        search: svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>'),
        eye: svg('<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
        rocket: svg('<path d="M5 15c-1 1-2 4-2 6 2 0 5-1 6-2M9 15l-3-3c2-6 7-9 14-9 0 7-3 12-9 14z"/><circle cx="15" cy="9" r="1.5"/>'),
        column: svg('<path d="M4 21h16M6 18V9M10 18V9M14 18V9M18 18V9M3 9l9-5 9 5z"/>'),
        home: svg('<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'),
        heart: svg('<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>'),
        hammer: svg('<path d="M4 20l9-9M12 4l8 8-3 3-8-8z"/>'),
        flame: svg('<path d="M12 21a6 6 0 0 1-6-6c0-4 6-8 6-12 0 4 6 8 6 12a6 6 0 0 1-6 6z"/>'),
        adult: '<span class="rus-tile__badge">18+</span>'
    };

    // ---------- кинотеатры и каналы ----------
    // Номера сетей проверены по страницам themoviedb.org/network/<id>.
    // У Амедиатеки своей сети в TMDB нет — для неё берём только данные «где посмотреть».

    var CINEMAS = [
        { id: 3827, name: 'Кинопоиск', c1: '#ff5c00', c2: '#ffa31a', match: /кинопоиск|kinopoisk/i },
        { id: 3871, name: 'Okko', c1: '#4b1ad6', c2: '#8c5cff', match: /^okko/i },
        { id: 3923, name: 'Иви', c1: '#e3003b', c2: '#ff4a76', match: /^ivi|^иви/i },
        { id: 5806, name: 'Wink', c1: '#ff4a1c', c2: '#ff8a3d', match: /^wink/i },
        { id: 2493, name: 'START', c1: '#121214', c2: '#3a3a42', match: /^start(\.ru)?$/i },
        { id: 2859, name: 'PREMIER', c1: '#f5c400', c2: '#ffe066', light: true, match: /^premier/i },
        { id: 4085, name: 'KION', c1: '#6b1fd1', c2: '#d83aa0', match: /^kion|^кион/i },
        { id: 3882, name: 'more.tv', c1: '#0a4dff', c2: '#3f9bff', match: /^more\.?\s?tv/i },
        { id: 'amediateka', name: 'Амедиатека', c1: '#0d0d0d', c2: '#3b2a1a', match: /amediateka|амедиатека/i, noNetwork: true }
    ];

    var CHANNELS = [
        [558, 'Первый канал', '#0b3d91', '#1e7be0'],
        [1199, 'НТВ', '#1a5f1f', '#3fa046'],
        [1191, 'ТНТ', '#3f0f86', '#8a2bc2'],
        [806, 'СТС', '#e04e00', '#ffae00']
    ];

    var GENRES = [
        [35, 'Комедии', 'laugh'], [18, 'Драмы', 'drama'], [28, 'Боевики', 'bolt'],
        [10752, 'Военные', 'shield'], [80, 'Криминал', 'lock'], [9648, 'Детективы', 'search'],
        [53, 'Триллеры', 'eye'], [878, 'Фантастика', 'rocket'], [36, 'Исторические', 'column'],
        [10751, 'Семейные', 'home'], [10749, 'Мелодрамы', 'heart']
    ];

    // Языки оригинала для «Эротики» и «18+»
    var WEST_LANGS = ['en', 'ru', 'uk', 'fr', 'de', 'it', 'es', 'pt', 'nl', 'sv', 'da', 'no', 'fi',
        'pl', 'cs', 'sk', 'hu', 'ro', 'el', 'sr', 'hr', 'bg'].join('|');

    // ---------- данные TMDB, которые ищем при первом открытии ----------

    var tmdbErrors = 0;
    var requests = [], running = 0;
    function pump() {
        while (running < 3 && requests.length) {
            running++;
            requests.shift()(function () { running--; pump(); });
        }
    }
    function queued(execute, ok, fail) {
        requests.push(function (release) {
            var settled = false;
            var timer = setTimeout(function () { finish(false); }, 10000);
            function finish(success, data) {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                try { (success ? ok : fail)(data); } finally { release(); }
            }
            try { execute(function (data) { finish(true, data); }, function () { finish(false); }); }
            catch (e) { finish(false); }
        });
        pump();
    }

    function tmdbGet(path, ok, fail) {
        try {
            var net = new Lampa.Reguest();
            var sep = path.indexOf('?') >= 0 ? '&' : '?';
            var url = Lampa.TMDB.api(path + sep + 'api_key=' + Lampa.TMDB.key());

            net.timeout(8000);
            net.silent(url, function (json) {
                tmdbErrors = 0;
                ok(json);
            }, function () {
                tmdbErrors++;
                fail();
            });
        } catch (e) {
            tmdbErrors++;
            fail();
        }
    }

    // Кэш найденных номеров на неделю, чтобы не спрашивать TMDB при каждом запуске
    var CACHE_KEY = 'rus_menu_cache';
    var CACHE_DAYS = 7;

    function cacheGet() {
        try {
            var c = Lampa.Storage.get(CACHE_KEY, '{}');
            if (typeof c === 'string') c = JSON.parse(c || '{}');
            if (c && c.time && Date.now() - c.time < CACHE_DAYS * 864e5) return c;
        } catch (e) {}
        return {};
    }

    function cacheSave() {
        try {
            Lampa.Storage.set(CACHE_KEY, { time: Date.now(), providers: providers, trueStory: trueStory });
        } catch (e) {}
    }

    var cached = {};

    // Провайдеры «где посмотреть» в России: id кинотеатра -> id провайдера
    var providers = null;
    var providersFallback = {};

    function loadProviders(done) {
        if (providers) return done();

        tmdbGet('watch/providers/movie?watch_region=RU&language=ru', function (json) {
            var found = {};

            ((json && json.results) || []).forEach(function (p) {
                CINEMAS.forEach(function (c) {
                    if (!found[c.id] && c.match.test(String(p.provider_name || ''))) found[c.id] = p.provider_id;
                });
            });

            providers = found;
            providersFallback = found;
            cacheSave();
            done();
        }, function () {
            done(); // при ошибке не запоминаем — в следующий раз попробуем снова
        });
    }

    function prov(id) {
        return (providers || providersFallback)[id];
    }

    function provAll() {
        var map = providers || providersFallback;
        var list = [];
        CINEMAS.forEach(function (c) { if (cinemaOn(c.id) && map[c.id]) list.push(map[c.id]); });
        return list.join('|');
    }

    // Ключевое слово «основано на реальных событиях»; 9672 — запасной вариант
    var TRUE_STORY_FALLBACK = '9672';
    var trueStory = null;

    function loadTrueStory(done) {
        if (trueStory) return done();

        tmdbGet('search/keyword?query=' + encodeURIComponent('based on true story'), function (json) {
            var ids = [];

            ((json && json.results) || []).forEach(function (k) {
                var name = String(k.name || '').toLowerCase();
                if (name === 'based on true story' || name === 'based on a true story') ids.push(k.id);
            });

            trueStory = ids.length ? ids.join('|') : TRUE_STORY_FALLBACK;
            cacheSave();
            done();
        }, function () {
            done();
        });
    }

    function trueStoryIds() {
        return trueStory || TRUE_STORY_FALLBACK;
    }

    function listOf(tile, ok, fail) {
        var src = (Lampa.Api.sources[tile.source || 'tmdb']) || Lampa.Api.sources.tmdb;
        queued(function (yes, no) { src.list({ url: tile.url, page: 1 }, yes, no); }, ok, fail);
    }

    // У TMDB анимация — жанр 16 и для фильмов, и для сериалов.
    // Не меняем явные подборки анимации, а также личную историю.
    function regularUrl(url) {
        if (!url || !/^discover\/(movie|tv)\?/.test(url)) return url;
        var genres = /[?&]with_genres=([^&]+)/.exec(url);
        if (genres && genres[1].split(/[|,]/).indexOf('16') >= 0) return url;
        var exclusion = /([?&]without_genres=)([^&]*)/;
        if (exclusion.test(url)) return url.replace(exclusion,function(all,prefix,ids){
            return ids.split(/[|,]/).indexOf('16') >= 0 ? all : prefix + (ids ? ids+',' : '') + '16';
        });
        return url + '&without_genres=16';
    }

    function isAnimatedCard(c) {
        if (!c) return false;
        if (Array.isArray(c.genre_ids) && c.genre_ids.some(function(g){return Number(g)===16;})) return true;
        return Array.isArray(c.genres) && c.genres.some(function(g){return Number(g && g.id !== undefined ? g.id : g)===16;});
    }

    // ---------- случайный фильм ----------

    function openRandom() {
        var url = regularUrl('discover/movie?' + RU + '&vote_average.gte=7&vote_count.gte=100&with_runtime.gte=60&sort_by=popularity.desc');
        var tmdb = Lampa.Api.sources.tmdb;

        function fail() {
            try { Lampa.Noty.show('Не получилось выбрать фильм, попробуйте ещё раз'); } catch (e) {}
        }

        tmdb.list({ url: url, page: 1 }, function (first) {
            var pages = Math.min((first && first.total_pages) || 1, 20);
            var page = 1 + Math.floor(Math.random() * pages);

            tmdb.list({ url: url, page: page }, function (json) {
                var items = (json && json.results) || [];
                if (!items.length) return fail();

                var card = items[Math.floor(Math.random() * items.length)];

                Lampa.Activity.push({
                    url: '',
                    component: 'full',
                    id: card.id,
                    method: 'movie',
                    card: card,
                    source: 'tmdb'
                });
            }, fail);
        }, fail);
    }

    // ---------- личное: история и закладки Lampa ----------

    var MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

    function plural(n, forms) {
        var a = Math.abs(n) % 100, b = a % 10;
        if (a > 10 && a < 20) return forms[2];
        if (b > 1 && b < 5) return forms[1];
        if (b === 1) return forms[0];
        return forms[2];
    }

    function dayDiff(dateStr) {
        var d = new Date(dateStr + 'T00:00:00');
        var t = new Date();
        t.setHours(0, 0, 0, 0);
        return Math.round((d - t) / 864e5);
    }

    function humanDate(dateStr) {
        var d = new Date(dateStr + 'T00:00:00');
        return d.getDate() + ' ' + MONTHS[d.getMonth()];
    }

    function whenText(dateStr) {
        var n = dayDiff(dateStr);
        if (n === 0) return 'сегодня';
        if (n === 1) return 'завтра';
        if (n === -1) return 'вчера';
        if (n > 0) return 'через ' + n + ' ' + plural(n, ['день', 'дня', 'дней']);
        return Math.abs(n) + ' ' + plural(-n, ['день', 'дня', 'дней']) + ' назад';
    }

    function isTvCard(c) {
        return !!(c && (c.media_type === 'tv' || (c.media_type !== 'movie' && (c.original_name || c.first_air_date || c.number_of_seasons || (c.name && !c.title)))));
    }

    // Карточки из «Избранного» Lampa: история, закладки, «смотрю» и т.п.
    function favoriteCards(types) {
        var out = [];
        var seen = {};

        function push(c) {
            if (!c || !c.id || seen[cardKey(c)]) return;
            if (c.source && c.source !== 'tmdb') return; // нужны карточки с номерами TMDB
            seen[cardKey(c)] = true;
            out.push(c);
        }

        types.forEach(function (type) {
            var list = [];

            try {
                if (Lampa.Favorite && Lampa.Favorite.get) list = Lampa.Favorite.get({ type: type }) || [];
            } catch (e) {}

            if (!list.length) {
                try {
                    var fav = Lampa.Storage.get('favorite', {});
                    if (typeof fav === 'string') fav = JSON.parse(fav || '{}');
                    var ids = (fav && fav[type]) || [];
                    var cards = (fav && fav.card) || [];
                    list = ids.map(function (id) {
                        for (var i = 0; i < cards.length; i++) if (String(cards[i].id) === String(id)) return cards[i];
                        return null;
                    });
                } catch (e) {}
            }

            if (Array.isArray(list)) list.forEach(push);
        });

        return out;
    }

    function cardKey(c) { return (isTvCard(c) ? 'tv:' : 'movie:') + c.id; }
    var POSTER_KEY = 'rus_menu_posters_v17';

    // Новые и ближайшие серии для сериалов из закладок и истории (кэш на 6 часов)
    var episodeCache = {};

    function loadEpisodes(done) {
        var shows = favoriteCards(['look', 'book', 'like', 'scheduled', 'wath', 'history']).filter(isTvCard).slice(0, 15);
        var result = [];
        var left = shows.length;

        if (!left) return done(result);

        shows.forEach(function (card) {
            function handle(info) {
                if (info) {
                    var last = info.last_episode_to_air;
                    var next = info.next_episode_to_air;
                    if (last && last.air_date && dayDiff(last.air_date) >= -7 && dayDiff(last.air_date) <= 0) {
                        result.push({ card: card, date: last.air_date, upcoming: false, sub: 'Вышла: S' + last.season_number + ' E' + last.episode_number + ' · ' + whenText(last.air_date) });
                    }
                    if (next && next.air_date && dayDiff(next.air_date) >= 0 && dayDiff(next.air_date) <= 30) {
                        result.push({ card: card, date: next.air_date, upcoming: true, sub: 'S' + next.season_number + ' E' + next.episode_number + ' · ' + humanDate(next.air_date) + ', ' + whenText(next.air_date) });
                    }
                }


                if (--left === 0) {
                    // сначала самые свежие вышедшие, потом ближайшие
                    result.sort(function (a, b) { return Number(b.upcoming) - Number(a.upcoming) || (a.upcoming ? dayDiff(a.date) - dayDiff(b.date) : dayDiff(b.date) - dayDiff(a.date)); });
                    done(result);
                }
            }

            var c = episodeCache[card.id];
            if (c && Date.now() - c.time < 6 * 36e5) return handle(c.info);

            queued(function (yes, no) { tmdbGet('tv/' + card.id + '?language=ru', yes, no); }, function (info) {
                episodeCache[card.id] = { time: Date.now(), info: info };
                handle(info);
            }, function () {
                handle(null);
            });
        });
    }

    // Ближайшие российские премьеры
    function loadSoon(done) {
        var from = daysAhead(1);
        var to = daysAhead(120);
        var url = regularUrl('discover/movie?' + RU + '&region=RU&with_release_type=2|3&release_date.gte=' + from + '&release_date.lte=' + to + '&sort_by=popularity.desc');

        try {
            queued(function (yes, no) { Lampa.Api.sources.tmdb.list({ url: url, page: 1 }, yes, no); }, function (json) {
                var items = ((json && json.results) || []).filter(function (c) { return c.release_date && !isAnimatedCard(c); }).slice(0, 10);
                items.sort(function (a, b) { return String(a.release_date).localeCompare(String(b.release_date)); });
                done(items);
            }, function () {
                done([]);
            });
        } catch (e) {
            done([]);
        }
    }

    // Рекомендации TMDB по избранному и истории; исключаем уже известные карточки.
    function loadRecommendations(done) {
        var known = favoriteCards(['like', 'look', 'book', 'history', 'wath', 'viewed']);
        var seeds = known.filter(function (c) { return c.original_language === 'ru' || !c.original_language; }).slice(0, 4);
        var seen = {}, scores = {}, cards = {}, left = seeds.length;
        known.forEach(function (c) { seen[cardKey(c)] = true; });
        if (!left) return done([]);
        function complete() {
            if (--left) return;
            var keys = Object.keys(cards).sort(function (a, b) { return scores[b] - scores[a]; });
            done(keys.slice(0, 12).map(function (k) { return cards[k]; }));
        }
        seeds.forEach(function (c) {
            queued(function (yes, no) {
                tmdbGet((isTvCard(c) ? 'tv/' : 'movie/') + c.id + '/recommendations?language=ru', yes, no);
            }, function (json) {
                ((json && json.results) || []).forEach(function (r, index) {
                    if (!r.id || r.adult || r.original_language !== 'ru') return;
                    var key = cardKey(r);
                    if (seen[key]) return;
                    cards[key] = r;
                    scores[key] = (scores[key] || 0) + 30 - Math.min(index, 20);
                });
                complete();
            }, complete);
        });
    }

    function choose(title, items, next) {
        if (!Lampa.Select || !Lampa.Select.show) return Lampa.Noty.show('Выбор недоступен в этой версии Lampa');
        Lampa.Select.show({
            title: title, items: items,
            onSelect: function (item) { Lampa.Select.close(); next(item); },
            onBack: function () { Lampa.Controller.toggle('content'); }
        });
    }

    function openDiscover(url, title) {
        Lampa.Activity.push({url: url, title: title, component: 'category_full', source: 'tmdb', card_type: true, page: 1, rus_origin: true});
    }

    function openFilters() {
        choose('Что посмотреть?', [{title:'Фильмы', value:'movie'}, {title:'Сериалы', value:'tv'}, {title:'Мультфильмы', value:'animatedmovie'}, {title:'Мультсериалы', value:'animatedtv'}], function (type) {
            var tv = type.value === 'tv' || type.value === 'animatedtv';
            var animated = type.value === 'animatedtv' || type.value === 'animatedmovie';
            var genres = tv ? [[35,'Комедии'],[18,'Драмы'],[10759,'Боевики и приключения'],[80,'Криминал'],[9648,'Детективы'],[10765,'Фантастика и фэнтези'],[10751,'Семейные']] : GENRES;
            choose('Жанр', [{title:'Любой', value:''}].concat(genres.map(function (g) { return {title:g[1], value:g[0]}; })), function (genre) {
                var y = new Date().getFullYear();
                choose('Год выхода', [{title:'Любой', value:0}, {title:String(y), value:y}, {title:String(y-1), value:y-1}, {title:'Последние 5 лет', value:-5}], function (year) {
                    choose('Минимальный рейтинг TMDB', [{title:'Любой', value:0}, {title:'6+', value:6}, {title:'7+', value:7}, {title:'8+', value:8}], function (rating) {
                        var field = tv ? 'first_air_date' : 'primary_release_date';
                        var url = 'discover/' + (tv?'tv':'movie') + '?' + RU + '&include_adult=false&sort_by=popularity.desc&' + field + '.lte=' + fmt(new Date());
                        if (animated) url += '&with_genres=16' + (genre.value ? ','+genre.value : '');
                        else {
                            url = regularUrl(url);
                            if (genre.value) url += '&with_genres=' + genre.value;
                        }
                        if (year.value > 0) url += '&' + (tv ? 'first_air_date_year' : 'primary_release_year') + '=' + year.value;
                        if (year.value < 0) url += '&' + field + '.gte=' + (y-4) + '-01-01';
                        if (rating.value) url += '&vote_average.gte=' + rating.value + '&vote_count.gte=20';
                        if (tv) return openDiscover(url, 'Умный подбор — ' + (animated?'мультсериалы':'сериалы'));
                        choose('Продолжительность', [{title:'Любая', value:0}, {title:'До 90 минут', value:90}, {title:'До 120 минут', value:120}], function (runtime) {
                            if (runtime.value) url += '&with_runtime.gte=40&with_runtime.lte=' + runtime.value;
                            openDiscover(url, 'Умный подбор — ' + (animated?'мультфильмы':'фильмы'));
                        });
                    });
                });
            });
        });
    }

    // Плитка-карточка конкретного фильма или сериала
    function cardTile(card, sub, icon) {
        var tv = isTvCard(card);
        return {
            title: card.title || card.name || card.original_title || card.original_name || '',
            sub: sub || (tv ? 'Сериал' : 'Фильм'),
            icon: icon || (tv ? 'series' : 'film'),
            card: card,
            c1: '#263238', c2: '#455a64'
        };
    }

    // Ленты загружаются независимо, с небольшим кэшем каталога.
    var FEED_CACHE_KEY = 'rus_menu_feed_v182';
    var HERO_CACHE_KEY = 'rus_menu_hero_daily_v182';
    var FEED_KEYS = ['popularmovies','populartv','newmovies','newtv','soontv','digital','animatedmovies','animatedtv'];
    var feedCache = {};
    try {
        feedCache = Lampa.Storage.get(FEED_CACHE_KEY, {}) || {};
        if (typeof feedCache === 'string') feedCache = JSON.parse(feedCache);
        if (!feedCache || typeof feedCache !== 'object' || Array.isArray(feedCache)) feedCache = {};
    } catch (e) { feedCache = {}; }

    function feedUrl(key) {
        var date = fmt(new Date());
        var movie = regularUrl('discover/movie?' + RU + '&include_adult=false&with_runtime.gte=60&primary_release_date.lte=' + date);
        var tv = regularUrl('discover/tv?' + RU + '&include_adult=false');
        if (key === 'animatedmovies') return 'discover/movie?' + RU + '&include_adult=false&with_genres=16&primary_release_date.lte=' + date + '&sort_by=popularity.desc';
        if (key === 'animatedtv') return 'discover/tv?' + RU + '&include_adult=false&with_genres=16&first_air_date.lte=' + date + '&sort_by=popularity.desc';
        if (key === 'populartv') return tv + '&first_air_date.gte=1992-01-01&first_air_date.lte=' + date + '&sort_by=popularity.desc';
        if (key === 'newtv') return tv + '&first_air_date.gte=' + daysAgo(120) + '&first_air_date.lte=' + date + '&sort_by=first_air_date.desc';
        if (key === 'soontv') return tv + '&first_air_date.gte=' + daysAhead(1) + '&first_air_date.lte=' + daysAhead(120) + '&sort_by=first_air_date.asc';
        if (key === 'digital') return regularUrl('discover/movie?' + RU + '&include_adult=false&with_runtime.gte=60&region=RU&with_release_type=4&release_date.gte=' + daysAgo(30) + '&release_date.lte=' + date + '&sort_by=popularity.desc');
        if (key === 'newmovies') return movie + '&primary_release_date.gte=' + daysAgo(120) + '&vote_count.gte=3&sort_by=primary_release_date.desc';
        return movie + '&primary_release_date.gte=1992-01-01&vote_count.gte=10&sort_by=popularity.desc';
    }

    function validFeedCard(c) {
        // Discover уже фильтрует язык; некоторые сборки Lampa не сохраняют это поле.
        return c && c.id && !c.adult && (!c.original_language || c.original_language === 'ru') && (c.title || c.name);
    }

    function cachedFeed(key) {
        var record = feedCache[key];
        return record && Array.isArray(record.items) && Date.now() - record.time < 12 * 36e5 ? record.items : [];
    }

    function loadFeed(key, done) {
        var cached = cachedFeed(key);
        if (cached.length) return done(cached);
        listOf({url:feedUrl(key)}, function (json) {
            var animated = key === 'animatedmovies' || key === 'animatedtv';
            var cards = ((json && json.results) || []).filter(function(c) {
                if (!validFeedCard(c)) return false;
                if (!animated) return !isAnimatedCard(c);
                // Если прокси сохранил жанры, проверяем и ответ. Иначе доверяем Discover.
                var hasGenres = (Array.isArray(c.genre_ids) && c.genre_ids.length) || (Array.isArray(c.genres) && c.genres.length);
                return !hasGenres || isAnimatedCard(c);
            }).slice(0,12);
            feedCache[key] = {time:Date.now(), items:cards};
            try { Lampa.Storage.set(FEED_CACHE_KEY, feedCache); } catch (e) {}
            done(cards);
        }, function () { done([]); });
    }

    function cardMeta(card) {
        var date = String(card.release_date || card.first_air_date || '');
        var year = /^\d{4}/.test(date) ? date.slice(0,4) : '';
        var rating = Number(card.vote_average);
        return {year:year, rating:rating > 0 && rating <= 10 && (card.vote_count === undefined || Number(card.vote_count) > 0) ? rating.toFixed(1) : '', type:isTvCard(card) ? 'Сериал' : 'Фильм'};
    }

    function heroCard(personal) {
        var candidates = (personal.recommend || []).concat(personal.popularmovies || [], personal.populartv || [], personal.newmovies || [], personal.newtv || []);
        var known = {}, eligible = [], seen = {};
        var today = fmt(new Date());
        (personal.history || []).forEach(function (c) { known[cardKey(c)] = true; });
        try {
            var saved = Lampa.Storage.get(HERO_CACHE_KEY, {});
            if (typeof saved === 'string') saved = JSON.parse(saved);
            if (saved && saved.date === today && validFeedCard(saved.card) && !isAnimatedCard(saved.card) && !known[cardKey(saved.card)] && saved.card.backdrop_path) return saved.card;
        } catch (e) {}
        for (var i = 0; i < candidates.length; i++) {
            var c = candidates[i];
            if (validFeedCard(c) && !isAnimatedCard(c) && !known[cardKey(c)] && !seen[cardKey(c)] && c.backdrop_path) {
                eligible.push(c); seen[cardKey(c)] = true;
            }
        }
        if (!eligible.length) return null;
        var picked = eligible[Math.floor(Math.random() * eligible.length)];
        try { Lampa.Storage.set(HERO_CACHE_KEY, {date:today, card:picked}); } catch (e) {}
        return picked;
    }

    // ---------- как отсортирована подборка ----------

    function sortLabel(url) {
        if (/sort_by=popularity/.test(url)) return 'популярные';
        if (/sort_by=(primary_release_date|first_air_date)\.desc/.test(url)) return 'новинки';
        if (/sort_by=(primary_release_date|first_air_date)\.asc/.test(url)) return 'по дате выхода';
        if (/sort_by=vote_average/.test(url)) return 'лучшие по оценкам';
        if (/sort_by=vote_count/.test(url)) return 'известные';
        return '';
    }

    function tileSub(tile) {
        var sub = tile.sub || '';
        var label = tile.url ? sortLabel(tile.url) : '';

        if (tile.service || tile.noSort || !label || /популяр|новинк|лучш|известн/i.test(sub + ' ' + tile.title)) return sub;
        return sub ? sub + ' · ' + label : label.charAt(0).toUpperCase() + label.slice(1);
    }

    // ---------- плитки ----------

    function cinemaSeriesUrl(c, sort) {
        var t = fmt(new Date());
        var by = sort === 'new' ? '&sort_by=first_air_date.desc&first_air_date.lte=' + t : '&sort_by=popularity.desc';

        if (!c.noNetwork) return regularUrl('discover/tv?with_networks=' + c.id + by);

        var pid = prov(c.id);
        return pid ? regularUrl('discover/tv?with_watch_providers=' + pid + '&watch_region=RU' + by) : '';
    }

    function cinemaSections(c) {
        var t = fmt(new Date());
        var tiles = [];
        var pid = prov(c.id);

        function add(title, sub, icon, url) {
            if (url) tiles.push({ title: title, sub: sub, icon: icon, url: url, c1: c.c1, c2: c.c2, light: c.light });
        }

        add('Сериалы', 'Популярные', 'series', cinemaSeriesUrl(c, 'popular'));
        add('Сериалы', 'Новинки', 'clock', cinemaSeriesUrl(c, 'new'));

        if (pid) {
            var base = regularUrl('discover/movie?with_watch_providers=' + pid + '&watch_region=RU');
            add('Фильмы', 'Популярные', 'film', base + '&sort_by=popularity.desc');
            add('Фильмы', 'Новинки', 'clock', base + '&sort_by=primary_release_date.desc&primary_release_date.lte=' + t);
            add('Русские фильмы', 'Популярные', 'star', base + '&' + RU + '&sort_by=popularity.desc');
        }

        return [{ title: c.name, tiles: tiles }];
    }

    function kidsSections() {
        var t = fmt(new Date());
        var A = '&with_genres=16';

        return [
            {
                title: 'Мультфильмы',
                tiles: [
                    { title: 'Мультфильмы', sub: 'Популярные', icon: 'smile', url: 'discover/movie?' + RU + A + '&sort_by=popularity.desc', c1: '#00897b', c2: '#3dd6b5' },
                    { title: 'Мультфильмы', sub: 'Новинки', icon: 'clock', url: 'discover/movie?' + RU + A + '&sort_by=primary_release_date.desc&primary_release_date.lte=' + t + '&vote_count.gte=3', c1: '#00695c', c2: '#26a69a' },
                    { title: 'Мультфильмы', sub: 'Лучшие', icon: 'star', url: 'discover/movie?' + RU + A + '&sort_by=vote_average.desc&vote_count.gte=50', c1: '#f2b705', c2: '#ffd95a', light: true },
                    { title: 'Со всего мира', sub: 'Мультфильмы', icon: 'smile', url: 'discover/movie?' + A + '&sort_by=popularity.desc&vote_count.gte=200', c1: '#1565c0', c2: '#42a5f5' }
                ]
            },
            {
                title: 'Мультсериалы',
                tiles: [
                    { title: 'Мультсериалы', sub: 'Популярные', icon: 'series', url: 'discover/tv?' + RU + A + '&sort_by=popularity.desc', c1: '#0077a8', c2: '#35c3e8' },
                    { title: 'Мультсериалы', sub: 'Новинки', icon: 'clock', url: 'discover/tv?' + RU + A + '&sort_by=first_air_date.desc&first_air_date.lte=' + t, c1: '#01579b', c2: '#0288d1' },
                    { title: 'Со всего мира', sub: 'Мультсериалы', icon: 'series', url: 'discover/tv?' + A + '&sort_by=popularity.desc&vote_count.gte=100', c1: '#4527a0', c2: '#7e57c2' }
                ]
            },
            {
                title: 'Классика и семейное',
                tiles: [
                    { title: 'Советские', sub: 'Мультфильмы', icon: 'star', url: 'discover/movie?' + SU + A + '&sort_by=vote_count.desc', c1: '#b23a00', c2: '#ff7a3d' },
                    { title: 'Советские', sub: 'Мультсериалы', icon: 'star', url: 'discover/tv?' + SU + A + '&sort_by=vote_count.desc', c1: '#8e2f00', c2: '#e0652a' },
                    { title: 'Семейные', sub: 'Фильмы', icon: 'home', url: 'discover/movie?' + RU + '&with_genres=10751&without_genres=16&sort_by=popularity.desc', c1: '#6a1b9a', c2: '#ab47bc' },
                    { title: 'Сказки', sub: 'Фильмы', icon: 'rocket', url: 'discover/movie?' + RU + '&with_genres=14|10751&without_genres=16,27,53&sort_by=popularity.desc', c1: '#283593', c2: '#5c6bc0' }
                ]
            }
        ];
    }

    function sections(personal) {
        var t = fmt(new Date());
        var year = new Date().getFullYear();
        var allNetworks = CINEMAS.filter(function (c) { return !c.noNetwork && cinemaOn(c.id); }).map(function (c) { return c.id; }).join('|');
        var list = [];

        function section(key, tiles) {
            if (sectionOn(key)) {
                if (['now','mycinemas','films','picks','genres','years','channels','cinemas','digital','soon'].indexOf(key) >= 0) {
                    tiles.forEach(function (tile) { if (tile.url) tile.url = regularUrl(tile.url); });
                }
                SECTIONS.forEach(function (s) { if (s[0] === key) list.push({ key: key, title: s[1], tiles: tiles }); });
            }
        }

        // Личное: продолжить, новые серии, скоро выйдет
        section('continue', personal.history.map(function (c) { return cardTile(c); }));

        section('episodes', personal.episodes.map(function (e) { return cardTile(e.card, e.sub, 'clock'); }));
        section('recommend', personal.recommend.map(function (c) { return cardTile(c, 'На основе ваших интересов', 'star'); }));
        ['popularmovies','populartv','newmovies','newtv','soontv'].forEach(function (key) {
            var cards = (personal[key] || []).map(function (c) {
                return key === 'soontv' && c.first_air_date ? cardTile(c, 'Премьера '+humanDate(c.first_air_date)+' · '+whenText(c.first_air_date), 'calendar') : cardTile(c);
            });
            cards.push({ title:'Весь каталог', sub:'Открыть подборку', icon:'list', noSort:true, noCover:true, more:cards.length>0, url:feedUrl(key), c1:'#243344', c2:'#365d70' });
            section(key, cards);
        });
        var digital = 'discover/movie?' + RU + '&include_adult=false&region=RU&with_release_type=4';
        var digitalCards = (personal.digital || []).map(function(c){return cardTile(c);});
        section('digital', digitalCards.concat([
            { title: 'Вышли в цифре', sub: 'Последние 30 дней', icon: 'play', noSort:true, more:digitalCards.length>0, url: feedUrl('digital'), c1:'#14365c', c2:'#286ca0' },
            { title: 'Скоро онлайн', sub: 'Ближайшие 60 дней', icon:'calendar', noSort:true, more:digitalCards.length>0, url: digital + '&release_date.gte=' + daysAhead(1) + '&release_date.lte=' + daysAhead(60) + '&sort_by=primary_release_date.asc', c1:'#244b39', c2:'#47885c' }
        ]));
        section('tools', [
            { title:'Умный подбор', sub:'Жанр, год, рейтинг, длительность', icon:'search', action:openFilters, c1:'#24344a', c2:'#496484' }
        ]);

        var soon = personal.soon.map(function (c) {
            return cardTile(c, 'В кино ' + whenText(c.release_date) + ' · ' + humanDate(c.release_date), 'calendar');
        });
        {
            soon.push({ title: 'Все премьеры', sub: 'Ближайшие 4 месяца', icon: 'calendar', noSort: true, url: 'discover/movie?' + RU + '&region=RU&with_release_type=2|3&release_date.gte=' + daysAhead(1) + '&release_date.lte=' + daysAhead(120) + '&sort_by=primary_release_date.asc', c1: '#1b2a4a', c2: '#3a5a9a' });
        }
        section('soon', soon);

        // Сейчас смотрят
        var now = [
            { title: 'Фильмы', sub: 'Популярно сейчас', icon: 'fire', url: 'discover/movie?' + RU + '&sort_by=popularity.desc&primary_release_date.gte=' + daysAgo(180) + '&primary_release_date.lte=' + t, c1: '#b3122a', c2: '#ff4d4d' },
            { title: 'Сериалы', sub: 'Популярно сейчас', icon: 'fire', url: 'discover/tv?' + RU + '&sort_by=popularity.desc&air_date.gte=' + daysAgo(30) + '&air_date.lte=' + t, c1: '#8a0f5c', c2: '#e83e8c' },
            { title: 'Новинки кинотеатров', sub: 'Сериалы', icon: 'news', url: 'discover/tv?with_networks=' + allNetworks + '&sort_by=first_air_date.desc&first_air_date.lte=' + t, c1: '#1f2a44', c2: '#4b6cb7' }
        ];
        if (!allNetworks) now.pop();
        now.push({ title: 'Выходят сейчас', sub: 'Новые серии на этой неделе', icon: 'calendar', url: 'discover/tv?' + RU + '&air_date.gte=' + t + '&air_date.lte=' + daysAhead(7) + '&sort_by=popularity.desc', c1: '#004d40', c2: '#26a69a', noSort: true });
        now.push({ title: 'Случайный фильм', sub: 'Российский, рейтинг 7+', icon: 'star', random: true, c1: '#37474f', c2: '#78909c' });

        if (provAll()) {
            now.push({ title: 'Новинки кинотеатров', sub: 'Фильмы', icon: 'news', url: 'discover/movie?with_watch_providers=' + provAll() + '&watch_region=RU&sort_by=primary_release_date.desc&primary_release_date.lte=' + t + '&vote_count.gte=1', c1: '#14365c', c2: '#2f80c9' });
        }
        section('now', now);

        var myCinemas = [];
        if (provAll()) {
            var combined = 'discover/movie?watch_region=RU&with_watch_providers=' + provAll() + '&' + RU;
            myCinemas.push({title:'Фильмы моих кинотеатров',sub:'Популярные',icon:'film',url:combined+'&sort_by=popularity.desc',c1:'#1e3e52',c2:'#367b9b'});
            myCinemas.push({title:'Новые фильмы моих кинотеатров',sub:'По дате выхода',icon:'news',url:combined+'&primary_release_date.lte='+t+'&sort_by=primary_release_date.desc',c1:'#25344d',c2:'#526b99'});
        }
        if (allNetworks) {
            var combinedTv = 'discover/tv?'+RU+'&with_networks='+allNetworks+'&include_adult=false&first_air_date.lte='+t;
            myCinemas.push({title:'Сериалы моих кинотеатров',sub:'Российские · популярные',icon:'series',url:combinedTv+'&sort_by=popularity.desc',c1:'#253d30',c2:'#43805e'});
            myCinemas.push({title:'Новые сериалы моих кинотеатров',sub:'По дате премьеры',icon:'calendar',url:combinedTv+'&sort_by=first_air_date.desc',c1:'#234157',c2:'#3b758b'});
        }
        section('mycinemas', myCinemas);

        // Онлайн-кинотеатры
        section('cinemas', CINEMAS.filter(function (c) {
            if (!cinemaOn(c.id)) return false;
            return !c.noNetwork || prov(c.id); // Амедиатеку показываем, только если TMDB о ней знает
        }).map(function (c) {
            return {
                title: c.name, sub: prov(c.id) ? 'Фильмы и сериалы' : 'Сериалы', icon: 'play',
                service: c.id, url: cinemaSeriesUrl(c, 'popular'), c1: c.c1, c2: c.c2, light: c.light
            };
        }));

        // Телеканалы
        section('channels', CHANNELS.map(function (n) {
            return { title: n[1], sub: 'Сериалы', icon: 'tv', url: 'discover/tv?with_networks=' + n[0] + '&sort_by=popularity.desc', c1: n[2], c2: n[3] };
        }));

        // Анимация в собственных лентах и категориях.
        ['animatedmovies','animatedtv'].forEach(function(key) {
            var cards = (personal[key] || []).map(function(c){return cardTile(c);});
            cards.push({title:'Весь каталог',sub:'Открыть подборку',icon:'list',noSort:true,noCover:true,more:cards.length>0,url:feedUrl(key),c1:'#21464d',c2:'#34727b'});
            section(key,cards);
        });
        section('cartoons', [
            { title: 'Мультфильмы', sub: 'Популярные', icon: 'smile', url: 'discover/movie?' + RU + '&with_genres=16&sort_by=popularity.desc', c1: '#00897b', c2: '#3dd6b5' },
            { title: 'Мультсериалы', sub: 'Популярные', icon: 'smile', url: 'discover/tv?' + RU + '&with_genres=16&sort_by=popularity.desc', c1: '#0077a8', c2: '#35c3e8' },
            { title: 'Мультфильмы', sub: 'Новинки', icon: 'clock', url: 'discover/movie?' + RU + '&with_genres=16&primary_release_date.lte=' + t + '&sort_by=primary_release_date.desc', c1:'#13635b',c2:'#389486' },
            { title: 'Мультсериалы', sub: 'Новинки', icon: 'clock', url: 'discover/tv?' + RU + '&with_genres=16&first_air_date.lte=' + t + '&sort_by=first_air_date.desc', c1:'#205578',c2:'#448ec4' },
            { title: 'Советские', sub: 'Мультфильмы', icon: 'star', url: 'discover/movie?' + SU + '&with_genres=16&sort_by=vote_count.desc', c1: '#b23a00', c2: '#ff7a3d' }
        ]);

        // Фильмы и сериалы
        section('films', [
            { title: 'Фильмы', sub: 'Популярные', icon: 'film', url: 'discover/movie?' + RU + '&sort_by=popularity.desc', c1: '#23308f', c2: '#5868d6' },
            { title: 'Фильмы', sub: 'Новинки', icon: 'clock', url: 'discover/movie?' + RU + '&sort_by=primary_release_date.desc&primary_release_date.lte=' + t + '&vote_count.gte=5', c1: '#0f5fb8', c2: '#3fa7f5' },
            { title: 'Фильмы', sub: 'Лучшие', icon: 'star', light: true, url: 'discover/movie?' + RU + '&sort_by=vote_average.desc&vote_count.gte=200', c1: '#f2b705', c2: '#ffd95a' },
            { title: 'Сериалы', sub: 'Популярные', icon: 'series', url: 'discover/tv?' + RU + '&sort_by=popularity.desc', c1: '#3e2196', c2: '#7b55d6' },
            { title: 'Сериалы', sub: 'Новинки', icon: 'clock', url: 'discover/tv?' + RU + '&sort_by=first_air_date.desc&first_air_date.lte=' + t + '&vote_count.gte=3', c1: '#651a95', c2: '#b24ad1' },
            { title: 'Сериалы', sub: 'Лучшие', icon: 'star', url: 'discover/tv?' + RU + '&sort_by=vote_average.desc&vote_count.gte=100', c1: '#d65a00', c2: '#ffa13d' },
            { title: 'Советское кино', sub: 'Фильмы', icon: 'hammer', url: 'discover/movie?' + SU + '&sort_by=vote_count.desc', c1: '#7a1010', c2: '#c62828' }
        ]);

        // Подборки по качеству и формату
        section('picks', [
            { title: 'Рейтинг 7+', sub: 'Фильмы', icon: 'star', url: 'discover/movie?' + RU + '&vote_average.gte=7&vote_count.gte=50&sort_by=popularity.desc', c1: '#6b5300', c2: '#c9a400' },
            { title: 'Рейтинг 7+', sub: 'Сериалы', icon: 'star', url: 'discover/tv?' + RU + '&vote_average.gte=7&vote_count.gte=30&sort_by=popularity.desc', c1: '#5c4700', c2: '#b08f00' },
            { title: 'Короткие', sub: 'До 90 мин', icon: 'timer', url: 'discover/movie?' + RU + '&with_runtime.gte=40&with_runtime.lte=90&sort_by=popularity.desc', c1: '#004d40', c2: '#00897b' },
            { title: 'Мини-сериалы', sub: 'Популярные', icon: 'list', url: 'discover/tv?' + RU + '&with_type=2&sort_by=popularity.desc', c1: '#263238', c2: '#546e7a' },
            { title: 'Сериалы', sub: 'Завершённые', icon: 'check', url: 'discover/tv?' + RU + '&with_status=3&sort_by=popularity.desc', c1: '#1b3a2a', c2: '#2e7d4f' },
            { title: 'Недооценённые', sub:'Фильмы с рейтингом 7+', icon:'star', url:'discover/movie?' + RU + '&vote_average.gte=7&vote_count.gte=20&vote_count.lte=150&sort_by=vote_average.desc', c1:'#46412e', c2:'#817647' },
            { title: 'Лучшие за месяц', sub:'Фильмы', icon:'star', url:'discover/movie?' + RU + '&primary_release_date.gte=' + daysAgo(30) + '&primary_release_date.lte=' + t + '&vote_count.gte=10&sort_by=vote_average.desc', c1:'#403a76', c2:'#796ab6' }
        ]);

        // По годам
        var years = [
            { title: String(year), sub: 'Фильмы', icon: 'calendar', url: 'discover/movie?' + RU + '&primary_release_year=' + year + '&sort_by=popularity.desc', c1: '#283593', c2: '#3f51b5' },
            { title: String(year - 1), sub: 'Фильмы', icon: 'calendar', url: 'discover/movie?' + RU + '&primary_release_year=' + (year - 1) + '&sort_by=popularity.desc', c1: '#1a237e', c2: '#3949ab' },
            { title: '2010-е', sub: 'Фильмы', icon: 'calendar', url: 'discover/movie?' + RU + range(2010, 2019) + '&sort_by=popularity.desc', c1: '#311b92', c2: '#5e35b1' },
            { title: '2000-е', sub: 'Фильмы', icon: 'calendar', url: 'discover/movie?' + RU + range(2000, 2009) + '&sort_by=popularity.desc', c1: '#4a148c', c2: '#7b1fa2' },
            { title: '90-е', sub: 'Фильмы', icon: 'calendar', url: 'discover/movie?' + RU + range(1990, 1999) + '&sort_by=popularity.desc', c1: '#880e4f', c2: '#c2185b' },
            { title: 'СССР: 80-е', sub: 'Фильмы', icon: 'hammer', url: 'discover/movie?' + SU + range(1980, 1991) + '&sort_by=vote_count.desc', c1: '#7f1d1d', c2: '#b91c1c' },
            { title: 'СССР: 70-е', sub: 'Фильмы', icon: 'hammer', url: 'discover/movie?' + SU + range(1970, 1979) + '&sort_by=vote_count.desc', c1: '#6b1a1a', c2: '#a31f1f' },
            { title: 'СССР: 60-е', sub: 'Фильмы', icon: 'hammer', url: 'discover/movie?' + SU + range(1960, 1969) + '&sort_by=vote_count.desc', c1: '#5a1616', c2: '#8c1c1c' }
        ];
        section('years', years);



        // Жанры
        var genres = GENRES.map(function (g, i) {
            var hue = Math.round(i * 360 / GENRES.length);
            return {
                title: g[1], sub: 'Фильмы', icon: g[2],
                url: 'discover/movie?' + RU + '&with_genres=' + g[0] + '&sort_by=popularity.desc',
                c1: 'hsl(' + hue + ',60%,28%)', c2: 'hsl(' + hue + ',65%,46%)'
            };
        }).concat([
            { title: 'Реальные события', sub: 'Фильмы', icon: 'news', url: 'discover/movie?' + RU + '&with_keywords=' + trueStoryIds() + '&sort_by=popularity.desc', c1: '#3e4a1a', c2: '#7d8f2e' },
            { title: 'Реальные события', sub: 'Сериалы', icon: 'news', url: 'discover/tv?' + RU + '&with_keywords=' + trueStoryIds() + '&sort_by=popularity.desc', c1: '#2f3d14', c2: '#6a7d25' }
        ]);

        if (opt('rus_menu_adult', false)) {
            // Ключевые слова TMDB: 190370 — erotic movie, 155477 — softcore, 445 — pornography.
            // Фильтр по языку оригинала: английский, русский и европейские языки.
            genres.push(
                { title: 'Эротика', sub: 'Фильмы', icon: 'flame', adult: true, url: 'discover/movie?with_keywords=190370|155477&with_original_language=' + WEST_LANGS + '&sort_by=popularity.desc', c1: '#4a0d1f', c2: '#9b1f42' },
                { title: '18+', sub: 'Фильмы', icon: 'adult', adult: true, url: 'discover/movie?include_adult=true&with_keywords=445&with_original_language=' + WEST_LANGS + '&sort_by=popularity.desc', c1: '#1a0008', c2: '#5c0a1e' }
            );
        }
        section('genres', genres);

        return list;
    }

    // ---------- оформление ----------

    var SIZES = { s: 12, m: 15, l: 18 };

    function addStyle() {
        $('#rus-menu-style').remove();

        var w = SIZES[opt('rus_menu_size', 'm')] || SIZES.m;
        var h = Math.round(w * 0.60 * 10) / 10;
        var pw = Math.round(w * 0.71 * 10) / 10;

        var css =
            '.rus-menu{padding:1.3em 1.5em 4em;color:#fff;max-width:100%;box-sizing:border-box}' +
            '.rus-menu__section{min-width:0;margin-bottom:1.1em}' +
            '.rus-menu__section:empty{display:none}' +
            '.rus-menu__title{font-size:1.55em;font-weight:700;margin:1.2em 0 .35em;letter-spacing:-.02em;color:#f5f5f5}' +
            '.rus-menu__section:first-child .rus-menu__title{margin-top:.3em}' +
            '.rus-menu__grid{position:relative;display:flex;flex-wrap:nowrap;overflow-x:auto;overflow-y:hidden;max-width:100%;padding:.4em .24em .7em;scrollbar-width:none;-ms-overflow-style:none;box-sizing:border-box;overscroll-behavior-x:contain;scroll-behavior:auto}' +
            '.rus-menu__grid::-webkit-scrollbar{display:none}' +
            '.rus-tile{position:relative;overflow:hidden;width:' + w + 'em;min-width:' + w + 'em;height:' + h + 'em;margin:0 .7em 0 0;border-radius:.72em;' +
            'padding:.8em .9em;box-sizing:border-box;display:flex;flex:none;flex-direction:column;justify-content:flex-end;' +
            'color:#fff;border:.2em solid transparent;background-size:cover;background-position:center}' +
            '.rus-tile:last-child{margin-right:0}' +
            '.rus-tile--light{color:#1b1b1b}' +
            '.rus-tile--poster{color:#fff}' +
            '.rus-tile__bar{position:absolute;left:0;right:0;bottom:0;height:.22em;opacity:.8}' +
            '.rus-tile__icon{position:absolute;top:.65em;right:.65em;width:2.3em;height:2.3em;opacity:.85}' +
            '.rus-tile__icon svg{width:100%;height:100%}' +
            '.rus-tile__badge{display:inline-block;font-size:1.2em;font-weight:800;border:.15em solid currentColor;' +
            'border-radius:.4em;padding:.05em .3em}' +
            '.rus-tile__name{position:relative;font-size:1.42em;font-weight:750;line-height:1.12;letter-spacing:-.01em;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}' +
            '.rus-tile--poster .rus-tile__name,.rus-tile--poster .rus-tile__sub{text-shadow:0 .08em .25em rgba(0,0,0,.7)}' +
            '.rus-tile__sub{position:relative;font-size:.95em;font-weight:500;opacity:.9;margin-top:.28em;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}' +
            '.rus-tile.focus{border-color:#f6cb86;box-shadow:0 0 0 .10em #f6cb86}' +
            '.rus-tile--content{width:'+pw+'em;min-width:'+pw+'em;height:'+Math.round(pw*1.5+4.8)+'em;padding:0;background:#171e28;justify-content:flex-start;border-radius:.66em}' +
            '.rus-tile__art{display:none;position:relative;flex:0 0 auto;background-repeat:no-repeat;background-size:cover;background-position:center;background-color:#273341}' +
            '.rus-tile--content .rus-tile__art{display:block;width:100%;height:'+Math.round(pw*1.5*10)/10+'em}' +
            '.rus-tile__placeholder{position:absolute;top:0;left:0;right:0;bottom:0;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:1em;box-sizing:border-box;color:#c9d7e5;background:radial-gradient(ellipse at 70% 15%,rgba(107,151,179,.25),transparent 58%),linear-gradient(145deg,#293b4c,#16212d)}' +
            '.rus-tile__placeholder-icon{width:3.5em;height:3.5em;padding:.65em;border:.09em solid rgba(202,225,244,.28);border-radius:1em;box-sizing:border-box;margin-bottom:.6em;color:#a8c4db}' +
            '.rus-tile__placeholder-icon svg{width:100%;height:100%}' +
            '.rus-tile__placeholder-text{font-size:.84em;font-weight:600;line-height:1.25}' +
            '.rus-tile__image{position:absolute;top:0;left:0;width:100%;height:100%;object-fit:cover;opacity:0}' +
            '.rus-tile__image.rus-img-loaded{opacity:1}' +
            '.rus-tile__info{position:relative;min-width:0}' +
            '.rus-tile--content .rus-tile__info{padding:.52em .58em;flex:1;min-height:0;overflow:hidden}' +
            '.rus-tile--content.focus .rus-tile__info{position:absolute;left:0;right:0;bottom:0;background:#171e28;min-height:4.7em;max-height:100%;box-sizing:border-box;overflow:hidden}' +
            '.rus-tile--content.focus .rus-tile__name{display:block;-webkit-line-clamp:unset;overflow-wrap:break-word;min-height:0}' +
            '.rus-tile--content.focus .rus-tile__sub{display:block;-webkit-line-clamp:unset;overflow-wrap:break-word}' +
            '.rus-tile--content .rus-tile__name{font-size:1.03em;line-height:1.12;min-height:2.18em;color:#f8f8f8}' +
            '.rus-tile--content .rus-tile__sub{font-size:.77em;color:#c1cad4;line-height:1.15}' +
            '.rus-tile--content .rus-tile__icon,.rus-tile--content .rus-tile__bar{display:none}' +
            '.rus-tile__rating{position:absolute;z-index:2;top:.45em;left:.45em;background:#173c31;color:#c8f6df;border-radius:.34em;padding:.22em .4em;font-size:.92em;font-weight:700}' +
            '.rus-tile__rating:empty{display:none}' +
            '.rus-tile__year{font-size:.72em;color:#aab8c5;margin-top:.22em}' +
            '.rus-tile__year:empty{display:none}' +
            '.rus-tile--more{width:'+pw+'em;min-width:'+pw+'em;height:'+Math.round(pw*1.5+4.8)+'em;justify-content:center;text-align:center;padding:.85em}' +
            '.rus-tile--more .rus-tile__icon{position:relative;top:auto;right:auto;align-self:center;margin-bottom:1em}' +
            '.rus-menu__hero-row{padding:.3em .15em .6em}' +
            '.rus-hero{position:relative;width:100%;min-width:100%;height:19em;border:.2em solid transparent;border-radius:1em;overflow:hidden;box-sizing:border-box;background:#192934;display:flex;align-items:flex-end;flex:none}' +
            '.rus-hero.focus{border-color:#f6cb86;box-shadow:0 0 0 .10em #f6cb86}' +
            '.rus-hero__art{position:absolute;inset:0;top:0;left:0;right:0;bottom:0;background-size:cover;background-position:center;background-repeat:no-repeat}' +
            '.rus-hero__shade{position:absolute;top:0;left:0;right:0;bottom:0;background:linear-gradient(90deg,rgba(13,20,29,.97),rgba(13,20,29,.84) 38%,rgba(13,20,29,.1) 90%),linear-gradient(0deg,#111a23,transparent 58%)}' +
            '.rus-hero__content{position:relative;padding:1.7em 2em 1.8em;max-width:70%;box-sizing:border-box}' +
            '.rus-hero__eyebrow{font-size:.92em;font-weight:700;color:#e7c491;margin-bottom:.6em;letter-spacing:.03em}' +
            '.rus-hero__title{font-size:2.75em;font-weight:800;line-height:1.04;letter-spacing:-.035em;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}' +
            '.rus-hero__meta{font-size:1.06em;margin:.55em 0;color:#e4c384;font-weight:600}' +
            '.rus-hero__overview{font-size:1.05em;line-height:1.4;color:#c9d2dc;max-width:34em;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}' +
            '.rus-hero__cta{display:inline-flex;align-items:center;margin-top:1.15em;border-radius:.44em;background:#f1d4a0;color:#20242a;padding:.7em 1.1em;font-size:1.12em;font-weight:700}' +
            '.rus-menu__calendar .rus-tile--content{width:'+w+'em;min-width:'+w+'em;height:'+(h+6.6)+'em}' +
            '.rus-menu__calendar .rus-tile__art{height:'+h+'em}' +
            '.rus-menu__calendar .rus-tile__name{min-height:initial;font-size:1.15em}' +
            '.rus-menu__calendar .rus-tile__sub{font-size:.9em;color:#f1d4a0}' +
            '.rus-menu__calendar .rus-tile--content.focus .rus-tile__info{min-height:6.4em}' +
            '.rus-menu__calendar .rus-tile--more{width:'+w+'em;min-width:'+w+'em;height:'+(h+6.6)+'em}' +
            '.rus-menu__trouble{margin:.3em 0 1em;padding:1em 1.2em;border-radius:1em;background:rgba(255,80,80,.15)}' +
            '.rus-menu__trouble-text{font-size:1.2em;line-height:1.35;margin-bottom:.8em}' +
            '.rus-menu__retry{display:inline-block;padding:.5em 1.4em;border-radius:.6em;background:rgba(255,255,255,.15);font-size:1.1em}' +
            '.rus-menu__retry.focus{background:#fff;color:#000}' +
            // На телефоне ленты листаются горизонтальным жестом.
            '@media (max-width:720px){.rus-menu{padding:1em .8em 3em}' +
            '.rus-tile:not(.rus-tile--content):not(.rus-tile--more){width:11em;min-width:11em;height:7em;padding:.6em .7em}' +
            '.rus-tile__name{font-size:1.15em}.rus-tile__icon{width:1.8em;height:1.8em}' +
            '.rus-hero{height:17em}.rus-hero__content{max-width:95%;padding:1.05em}.rus-hero__title{font-size:1.9em}.rus-hero__overview{font-size:.93em}.rus-hero__cta{margin-top:.65em;padding:.5em .8em}}';

        $('<style id="rus-menu-style">' + css + '</style>').appendTo('head');
    }

    // ---------- обложки на плитках ----------
    // Берём фон самого популярного фильма подборки. Грузим по очереди, по 3 запроса,
    // уже после того как страница показана, — чтобы не тормозить открытие.

    function imageUrl(path, size) {
        size = size || 'w500';
        try {
            if (Lampa.Api && Lampa.Api.img) return Lampa.Api.img(path, size);
        } catch (e) {}
        return 'https://image.tmdb.org/t/p/' + size + path;
    }

    var posterCache = {};
    try {
        posterCache = Lampa.Storage.get(POSTER_KEY, {}) || {};
        if (typeof posterCache === 'string') posterCache = JSON.parse(posterCache);
        if (!posterCache || typeof posterCache !== 'object' || Array.isArray(posterCache)) posterCache = {};
    } catch (e) { posterCache = {}; }

    function posterSave(key, path) {
        posterCache[key] = { time:Date.now(), path:path };
        var keys = Object.keys(posterCache).sort(function (a,b) { return posterCache[b].time - posterCache[a].time; });
        keys.slice(120).forEach(function (k) { delete posterCache[k]; });
        try { Lampa.Storage.set(POSTER_KEY, posterCache); } catch (e) {}
    }

    function PosterLoader(onTrouble) {
        var queue = [], active = 0, stopped = false, started = false, ok = 0, failed = 0;
        function next() {
            if (stopped || !started) return;
            while (active < 2 && queue.length) {
                (function (job) {
                    var key = job.tile.url;
                    var cached = posterCache[key];
                    if (cached && Date.now() - cached.time < (cached.path ? 12 : 1) * 36e5) {
                        if (cached.path && job.apply) job.apply(imageUrl(cached.path));
                        return;
                    }
                    active++;
                    function done() { active--; next(); }
                    function fail() {
                        if (!stopped && ++failed >= 3 && !ok && onTrouble) onTrouble();
                        done();
                    }
                    try {
                        listOf(job.tile, function (json) {
                            try {
                                if (stopped) return;
                                var items = (json && json.results) || [];
                                var pick = '';
                                for (var i = 0; i < items.length && !pick; i++) pick = items[i].backdrop_path || '';
                                if (!pick) for (var j = 0; j < items.length && !pick; j++) pick = items[j].poster_path || '';
                                posterSave(key, pick);
                                if (pick && job.apply) job.apply(imageUrl(pick));
                                ok++;
                            } finally { done(); }
                        }, fail);
                    } catch (e) { fail(); }
                })(queue.shift());
            }
        }
        this.add = function (tile, apply) { if (!stopped) { queue.push({tile:tile, apply:apply}); next(); } };
        this.start = function () { started = true; next(); };
        this.stop = function () { stopped = true; queue = []; };
    }

    // ---------- страница с плитками ----------

    function Page(object) {
        var self = this;
        var scroll = new Lampa.Scroll({ mask: true, over: true, step: 300 });
        var html = $('<div></div>');
        var body = $('<div class="rus-menu"></div>');
        var posters = new PosterLoader(showTrouble);
        var last;
        var trouble = false;
        var destroyed = false;
        var personal = {history:[], episodes:[], soon:[], recommend:[], popularmovies:[], populartv:[], newmovies:[], newtv:[], soontv:[], digital:[], animatedmovies:[], animatedtv:[]};
        var hero = null, featured = null;
        var focusTimers = [];

        // Картинку ставим, только когда плитка попала на экран, — бережём слабые телевизоры
        var observer = null;
        try {
            if (window.IntersectionObserver) {
                observer = new IntersectionObserver(function (entries) {
                    entries.forEach(function (en) {
                        if (en.isIntersecting && en.target.rusShow) {
                            en.target.rusShow();
                            en.target.rusShow = null;
                            observer.unobserve(en.target);
                        }
                    });
                }, { rootMargin: '300px' });
            }
        } catch (e) {
            observer = null;
        }

        function whenVisible(el, fn) {
            if (!observer) return fn();
            el[0].rusShow = fn;
            observer.observe(el[0]);
        }

        // Сообщение, если TMDB не отвечает
        function showTrouble() {
            if (trouble || destroyed) return;
            trouble = true;

            var box = $('<div class="rus-menu__trouble">' +
                '<div class="rus-menu__trouble-text">Не удаётся получить данные TMDB. Проверьте интернет или включите ' +
                'проксирование TMDB: Настройки → TMDB.</div>' +
                '<div class="rus-menu__retry selector">Повторить</div></div>');

            box.find('.rus-menu__retry').on('hover:enter', function () {
                tmdbErrors = 0;
                try {
                    Lampa.Activity.replace({ url: '', title: object.title, component: COMPONENT, rus_service: object.rus_service, rus_kids: object.rus_kids, page: 1 });
                } catch (e) {
                    Lampa.Activity.backward();
                }
            });

            body.prepend(box);

            try {
                if (Lampa.Activity.active() === object) Lampa.Controller.collectionSet(scroll.render());
            } catch (e) {}
        }

        function tileTitle(tile) {
            var sub = tileSub(tile);
            return tile.title + (sub ? ' — ' + sub.toLowerCase() : '');
        }

        function openCard(card) {
            Lampa.Activity.push({url:'', component:'full', id:card.id, method:isTvCard(card)?'tv':'movie', card:card, source:'tmdb'});
        }

        function ensureTileVisible(node) {
            var row = node && node.parentNode;
            if (!row || !row.classList || !row.classList.contains('rus-menu__grid')) return;
            // offsetLeft/offsetWidth и scrollLeft используют одни CSS-единицы,
            // даже если Lampa масштабирует экран CSS transform/zoom.
            if (node.offsetParent !== row || !row.clientWidth) return;
            var pad = 5, left = node.offsetLeft, right = left + node.offsetWidth;
            var current = row.scrollLeft, next = current;
            if (left - pad < current) next = left - pad;
            else if (right + pad > current + row.clientWidth) next = right + pad - row.clientWidth;
            row.scrollLeft = Math.max(0, Math.min(next, row.scrollWidth - row.clientWidth));
        }

        function clearFocusTimers() {
            focusTimers.forEach(function (id) { clearTimeout(id); });
            focusTimers = [];
        }

        function focusTile(el) {
            last = el[0];
            var row = last && last.parentNode;
            if (row && row.classList && row.classList.contains('rus-menu__grid')) row.rusLast = last;
            scroll.update(el, false);
            clearFocusTimers();
            var node = last;
            ensureTileVisible(node);
            // Lampa/браузер может дополнительно изменить прокрутку после hover:focus.
            [0,70,200].forEach(function (ms) {
                focusTimers.push(setTimeout(function () { if (!destroyed && last === node) ensureTileVisible(node); },ms));
            });
        }

        function focusElement(el) {
            if (!el) return false;
            ensureTileVisible(el);
            Lampa.Controller.collectionFocus(el, scroll.render());
            ensureTileVisible(el);
            return true;
        }

        function attachCardImage(el, card, calendar, enabled) {
            var art = el.find('.rus-tile__art');
            var placeholder = $('<div class="rus-tile__placeholder"><div class="rus-tile__placeholder-icon"></div><div class="rus-tile__placeholder-text"></div></div>');
            placeholder.find('.rus-tile__placeholder-icon').html(ICONS[isAnimatedCard(card)?'smile':isTvCard(card)?'series':'film'] || '');
            placeholder.find('.rus-tile__placeholder-text').text(enabled ? 'Нет изображения' : 'Обложки отключены');
            art.append(placeholder);
            if (!enabled) return;
            var paths = calendar ? [card.backdrop_path,card.poster_path] : [card.poster_path,card.backdrop_path];
            paths = paths.filter(function(p,i){return p && paths.indexOf(p)===i;});
            if (!paths.length) return;
            whenVisible(el,function(){
                if (destroyed) return;
                var index = 0;
                var img = $('<img class="rus-tile__image" alt="">');
                function loadNext() {
                    if (destroyed || index >= paths.length) return;
                    img.attr('src',imageUrl(paths[index++],calendar?'w500':'w342'));
                }
                img.on('load',function(){ if (!destroyed) img.addClass('rus-img-loaded'); });
                img.on('error',function(){ if (!destroyed) { img.removeClass('rus-img-loaded'); loadNext(); } });
                art.append(img);
                loadNext();
            });
        }

        function horizontal(dir) {
            if (!last || !last.parentNode || !last.parentNode.classList || !last.parentNode.classList.contains('rus-menu__grid')) return false;
            var next = dir < 0 ? last.previousElementSibling : last.nextElementSibling;
            return focusElement(next);
        }

        function vertical(dir) {
            if (!last || !last.parentNode) return false;
            var rows = body.find('.rus-menu__grid');
            var index = -1;
            for (var i = 0; i < rows.length; i++) if (rows[i] === last.parentNode) { index = i; break; }
            if (index < 0) return false;
            var row = rows[index + dir];
            if (!row) return false;
            return focusElement(row.rusLast && row.contains(row.rusLast) ? row.rusLast : row.firstElementChild);
        }

        function updateHero() {
            if (!hero || destroyed) return;
            var c = heroCard(personal);
            featured = c;
            var m = c ? cardMeta(c) : null;
            hero.find('.rus-hero__eyebrow').text(c ? 'Выбор на сегодня' : 'Русское кино и сериалы');
            hero.find('.rus-hero__title').text(c ? (c.title || c.name) : 'Что посмотреть сегодня?');
            hero.find('.rus-hero__meta').text(c ? [m.rating ? 'TMDB '+m.rating : '',m.year,m.type].filter(function(x){return x;}).join('  ·  ') : '');
            hero.find('.rus-hero__overview').text(c && c.overview ? c.overview : (c ? '' : 'Подберите фильм по жанру, году и рейтингу.'));
            hero.find('.rus-hero__cta').text(c ? 'Открыть карточку' : 'Подобрать фильм');
            hero.find('.rus-hero__art').css('background-image', c && c.backdrop_path && opt('rus_menu_posters',true) ? 'url("' + imageUrl(c.backdrop_path,'w780') + '")' : 'none');
        }

        function buildHero() {
            if (!opt('rus_menu_hero',true)) return;
            var group = $('<div class="rus-menu__section"></div>');
            var row = $('<div class="rus-menu__grid rus-menu__hero-row"></div>');
            hero = $('<div class="rus-hero selector"><div class="rus-hero__art"></div><div class="rus-hero__shade"></div><div class="rus-hero__content"><div class="rus-hero__eyebrow"></div><div class="rus-hero__title"></div><div class="rus-hero__meta"></div><div class="rus-hero__overview"></div><div class="rus-hero__cta"></div></div></div>');
            hero.on('hover:focus',function(){ focusTile(hero); });
            hero.on('hover:enter',function(){ if (featured) openCard(featured); else openFilters(); });
            row.append(hero);
            group.append(row);
            body.append(group);
            updateHero();
        }

        function build(list, target) {
            target = target || body;
            var withPosters = opt('rus_menu_posters', true);

            list.forEach(function (section) {
                var group = $('<div class="rus-menu__section"></div>');
                if (section.key) group.attr('data-rus-section', section.key);
                if (section.key === 'episodes' || section.key === 'soon' || section.key === 'soontv') group.addClass('rus-menu__calendar');
                target.append(group);
                if (!section.tiles.length) return;
                group.append($('<div class="rus-menu__title"></div>').text(section.title));

                var grid = $('<div class="rus-menu__grid"></div>');

                section.tiles.forEach(function (tile) {
                    var el = $('<div class="rus-tile selector">' +
                        '<div class="rus-tile__art"><div class="rus-tile__rating"></div></div>' +
                        '<div class="rus-tile__icon"></div>' +
                        '<div class="rus-tile__info"><div class="rus-tile__name"></div>' +
                        '<div class="rus-tile__sub"></div><div class="rus-tile__year"></div></div>' +
                        '<div class="rus-tile__bar"></div></div>');

                    var gradient = 'linear-gradient(135deg,' + tile.c1 + ',' + tile.c2 + ')';
                    el.attr('data-rus-key', tile.card ? cardKey(tile.card)+'|'+(tile.sub || '') : (tile.service ? 'service:'+tile.service : tile.url || tile.title));
                    el.attr('title', tile.title + (tile.sub ? ' — '+tile.sub : ''));

                    if (tile.light) el.addClass('rus-tile--light');
                    if (tile.more) el.addClass('rus-tile--more');

                    el.find('.rus-tile__icon').html(ICONS[tile.icon] || '');
                    el.find('.rus-tile__name').text(tile.title);
                    el.find('.rus-tile__sub').text(tileSub(tile));
                    el.find('.rus-tile__bar').css('background', gradient);
                    el.css('background', gradient);

                    if (tile.card) {
                        var meta = cardMeta(tile.card);
                        var calendar = section.key === 'episodes' || section.key === 'soon' || section.key === 'soontv';
                        el.addClass('rus-tile--content').css('background','#171e28');
                        el.find('.rus-tile__rating').text(meta.rating);
                        if (!calendar) el.find('.rus-tile__sub').text([meta.year,meta.type].filter(function(x){return x;}).join(' · '));
                        attachCardImage(el,tile.card,calendar,withPosters);
                    }

                    // Запрос обложки только в зоне видимости; при отключении обложек запросов нет.
                    if (tile.url && withPosters && !tile.adult && !tile.noCover) {
                        whenVisible(el, function () {
                            posters.add(tile, function (src) {
                                if (destroyed || !el[0].parentNode) return;
                                el.removeClass('rus-tile--light').addClass('rus-tile--poster');
                                el.css('background', 'linear-gradient(to top,rgba(0,0,0,.85),rgba(0,0,0,.25)),url("' + src + '") center/cover');
                            });
                        });
                    }


                    el.on('hover:focus', function () {
                        focusTile(el);
                    });

                    el.on('hover:enter', function () {
                        if (tile.action) return tile.action();
                        if (tile.random) return openRandom();

                        if (tile.card) {
                            return openCard(tile.card);
                        }

                        if (tile.service) {
                            Lampa.Activity.push({
                                url: '',
                                title: tile.title,
                                component: COMPONENT,
                                rus_service: tile.service,
                                page: 1
                            });
                            return;
                        }

                        Lampa.Activity.push({
                            url: tile.url,
                            title: tileTitle(tile),
                            component: 'category_full',
                            source: tile.source || 'tmdb',
                            card_type: true,
                            rus_origin: true,
                            page: 1
                        });
                    });

                    grid.append(el);
                });

                group.append(grid);
            });
        }

        function refreshSections(keys) {
            if (destroyed) return;
            var restore = null;
            sections(personal).forEach(function (section) {
                if (keys.indexOf(section.key) < 0) return;
                var old = body.find('[data-rus-section="' + section.key + '"]');
                if (!old.length) return;
                var wasFocused = last && old[0].contains(last);
                var oldKey = wasFocused ? last.getAttribute('data-rus-key') : '';
                var oldRow = old.find('.rus-menu__grid')[0];
                var rowScroll = oldRow ? oldRow.scrollLeft : 0;
                var oldRowKey = oldRow && oldRow.rusLast && oldRow.contains(oldRow.rusLast) ? oldRow.rusLast.getAttribute('data-rus-key') : '';
                if (observer) old.find('.rus-tile').each(function () { observer.unobserve(this); });
                var temp = $('<div></div>');
                build([section], temp);
                var replacement = temp.children();
                var elements = replacement.find('.rus-tile');
                var newRow = replacement.find('.rus-menu__grid')[0];
                if (newRow && oldRowKey) {
                    for (var j = 0; j < elements.length; j++) {
                        if (elements[j].getAttribute('data-rus-key') === oldRowKey) { newRow.rusLast = elements[j]; break; }
                    }
                }
                if (wasFocused) {
                    restore = elements[0] || null;
                    for (var i = 0; i < elements.length; i++) {
                        if (elements[i].getAttribute('data-rus-key') === oldKey) { restore = elements[i]; break; }
                    }
                    last = restore;
                }
                old.replaceWith(replacement);
                if (newRow) {
                    newRow.scrollLeft = rowScroll;
                    if (newRow.rusLast) ensureTileVisible(newRow.rusLast);
                }
            });
            try {
                if (Lampa.Activity.active() === object && Lampa.Controller.enabled().name === 'content') {
                    Lampa.Controller.collectionSet(scroll.render());
                    if (restore) focusElement(restore);
                }
            } catch (e) {}
        }

        this.create = function () {
            addStyle();
            var service = object && object.rus_service;
            var cinema = null;
            CINEMAS.forEach(function (c) { if (c.id === service) cinema = c; });
            this.activity.loader(true);

            if (object && object.rus_kids) {
                build(kidsSections());
                return finishCreate();
            }
            if (cinema) {
                build(cinemaSections(cinema));
                finishCreate();
                if (!providers) loadProviders(function () {
                    if (destroyed || !providers || last) return;
                    if (observer) body.find('.rus-tile').each(function () { observer.unobserve(this); });
                    body.empty();
                    build(cinemaSections(cinema));
                    try { if (Lampa.Activity.active() === object) Lampa.Controller.collectionSet(scroll.render()); } catch (e) {}
                });
                return;
            }

            personal.history = sectionOn('continue') ? favoriteCards(['history']).slice(0,10) : [];
            FEED_KEYS.forEach(function (key) {
                if (sectionOn(key)) personal[key] = cachedFeed(key);
            });
            buildHero();
            build(sections(personal));
            finishCreate();

            // Кадры и сеть не блокируют открытие. Каждый блок приходит независимо.
            FEED_KEYS.forEach(function (key) {
                if (sectionOn(key) || (key === 'popularmovies' && opt('rus_menu_hero',true))) loadFeed(key,function (cards) {
                    if (destroyed) return;
                    personal[key] = cards;
                    updateHero();
                    refreshSections([key]);
                });
            });
            if (!providers) loadProviders(function () { refreshSections(['now','mycinemas','cinemas']); });
            if (!trueStory) loadTrueStory(function () { refreshSections(['genres']); });
            if (sectionOn('soon')) loadSoon(function (list) {
                personal.soon = list; refreshSections(['soon']);
            });
            if (sectionOn('recommend')) loadRecommendations(function (list) {
                personal.recommend = list; updateHero(); refreshSections(['recommend']);
            });
            if (sectionOn('episodes')) loadEpisodes(function (list) {
                personal.episodes = list; refreshSections(['episodes']);
            });
        };

        function finishCreate() {
            // minus() ограничивает высоту области под шапкой — без этого Lampa не прокручивает страницу.
            if (scroll.minus) scroll.minus();

            scroll.append(body);
            html.append(scroll.render());

            if (Lampa.Layer && Lampa.Layer.update) Lampa.Layer.update(html);

            self.activity.loader(false);
            self.activity.toggle();

            posters.start();

            // если TMDB не ответил ни на один служебный запрос и кэша нет — сразу говорим об этом
            if (tmdbErrors >= 2 && !providers) showTrouble();
        }

        this.start = function () {
            Lampa.Controller.add('content', {
                toggle: function () {
                    Lampa.Controller.collectionSet(scroll.render());
                    if (last && body[0].contains(last)) focusElement(last);
                    else { last = null; Lampa.Controller.collectionFocus(false, scroll.render()); }
                },
                left: function () {
                    if (horizontal(-1)) return;
                    if (last && last.parentNode && last.parentNode.classList && last.parentNode.classList.contains('rus-menu__grid')) return Lampa.Controller.toggle('menu');
                    if (Navigator.canmove('left')) Navigator.move('left');
                    else Lampa.Controller.toggle('menu');
                },
                right: function () {
                    if (!horizontal(1) && (!last || !last.parentNode || !last.parentNode.classList || !last.parentNode.classList.contains('rus-menu__grid')) && Navigator.canmove('right')) Navigator.move('right');
                },
                up: function () {
                    if (vertical(-1)) return;
                    if (Navigator.canmove('up')) Navigator.move('up');
                    else Lampa.Controller.toggle('head');
                },
                down: function () {
                    if (vertical(1)) return;
                    if (Navigator.canmove('down')) Navigator.move('down');
                },
                back: function () {
                    Lampa.Activity.backward();
                }
            });

            Lampa.Controller.toggle('content');
        };

        this.pause = function () {};
        this.stop = function () {};

        this.render = function () {
            return html;
        };

        this.destroy = function () {
            destroyed = true;
            clearFocusTimers();
            posters.stop();
            try { if (observer) observer.disconnect(); } catch (e) {}
            scroll.destroy();
            html.remove();
        };
    }

    // ---------- сброс настроек и кэша ----------

    function settingKeys() {
        var keys = ['rus_menu_size', 'rus_menu_posters', 'rus_menu_hero', 'rus_menu_kids', 'rus_menu_adult', 'rus_menu_nonav', CACHE_KEY, POSTER_KEY, FEED_CACHE_KEY, HERO_CACHE_KEY];
        SECTIONS.forEach(function (s) { keys.push('rus_menu_sec_' + s[0]); });
        CINEMAS.forEach(function (c) { keys.push('rus_menu_cin_' + c.id); });
        return keys;
    }

    function resetAll() {
        try {
            settingKeys().forEach(function (k) {
                try { window.localStorage.removeItem(k); } catch (e) {}
            });

            providers = null;
            providersFallback = {};
            trueStory = null;
            posterCache = {};
            episodeCache = {};
            feedCache = {};

            Lampa.Noty.show('Настройки «Русского» сброшены. Перезапустите Lampa');
        } catch (e) {
            console.log('[RusMenu] reset:', e);
        }
    }

    // ---------- раздел «Русское» в Настройках Lampa ----------

    function addSettings() {
        if (!Lampa.SettingsApi || !Lampa.SettingsApi.addComponent) return;

        try {
            Lampa.SettingsApi.addComponent({
                component: COMPONENT,
                name: 'Русское',
                icon: ICONS.play
            });

            function trigger(name, title, descr, def) {
                Lampa.SettingsApi.addParam({
                    component: COMPONENT,
                    param: { name: name, type: 'trigger', 'default': def === undefined ? true : def },
                    field: { name: title, description: descr || '' }
                });
            }

            Lampa.SettingsApi.addParam({
                component: COMPONENT,
                param: { name: 'rus_menu_size', type: 'select', values: { s: 'Маленькие', m: 'Обычные', l: 'Крупные' }, 'default': 'm' },
                field: { name: 'Размер плиток' }
            });

            trigger('rus_menu_posters', 'Обложки на плитках', 'Постеры фильмов, кадры подборок и фон рекомендации');
            trigger('rus_menu_hero', 'Главная рекомендация', 'Большая карточка фильма в верхней части экрана');
            trigger('rus_menu_kids', 'Пункт «Детское» в меню', 'Каталог мультфильмов и семейного кино; не заменяет родительский контроль. Нужен перезапуск');
            trigger('rus_menu_adult', 'Показывать 18+', 'Плитки «Эротика» и «18+» в жанрах. По умолчанию скрыты', false);
            trigger('rus_menu_nonav', '«Назад» без окна страниц', 'Только в подборках «Русского»; не меняет навигацию других плагинов', false);

            SECTIONS.forEach(function (s) {
                trigger('rus_menu_sec_' + s[0], 'Блок «' + s[1] + '»');
            });

            CINEMAS.forEach(function (c) {
                trigger('rus_menu_cin_' + c.id, 'Кинотеатр ' + c.name);
            });

            Lampa.SettingsApi.addParam({
                component: COMPONENT,
                param: { name: 'rus_menu_reset', type: 'button' },
                field: { name: 'Сбросить настройки и кэш', description: 'Версия плагина: ' + VERSION },
                onChange: resetAll
            });
        } catch (e) {
            console.log('[RusMenu] settings:', e);
        }
    }

    // ---------- без окна «Навигация» ----------
    // В полном списке подборки кнопка «Назад» сразу возвращает обратно,
    // без окна выбора страниц.

    function skipNavigation() {
        if (!Lampa.Select || !Lampa.Select.show) return;
        var original = Lampa.Select.show;

        Lampa.Select.show = function (params) {
            try {
                if (!opt('rus_menu_nonav', false)) return original.apply(this, arguments);

                var active = Lampa.Activity.active();
                var items = params && params.items;

                var isPages = active && active.rus_origin && active.component === 'category_full' && /навигац|navigation/i.test(String(params.title || '')) &&
                    items && items.length > 1 &&
                    items.every(function (i) { return /\d+$/.test(String(i.title || '')); });

                if (isPages) {
                    Lampa.Activity.backward();
                    return;
                }
            } catch (e) {}

            return original.apply(this, arguments);
        };
    }

    // ---------- пункт в левом меню ----------

    function openPage() {
        Lampa.Activity.push({
            url: '',
            title: 'Русское',
            component: COMPONENT,
            page: 1
        });
    }

    function openKids() {
        Lampa.Activity.push({
            url: '',
            title: 'Детское',
            component: COMPONENT,
            rus_kids: true,
            page: 1
        });
    }

    function versionNotice() {
        try {
            var prev = Lampa.Storage.get('rus_menu_version', '');
            if (String(prev) === VERSION) return;

            Lampa.Storage.set('rus_menu_version', VERSION);

            setTimeout(function () {
                Lampa.Noty.show(prev ? 'Плагин «Русское» обновлён до версии ' + VERSION : 'Плагин «Русское» установлен. Раздел — в левом меню');
            }, 3000);
        } catch (e) {}
    }

    var started = false;
    function start() {
        if (started) return;
        started = true;
        skipNavigation();
        addSettings();
        versionNotice();

        var icon = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="currentColor">' +
            '<path d="M18 4l2 4h-3l-2-4h-2l2 4h-3l-2-4H8l2 4H7L5 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V4h-4z"/></svg>';

        var item = $('<li class="menu__item selector" data-action="rus_menu">' +
            '<div class="menu__ico">' + icon + '</div>' +
            '<div class="menu__text">Русское</div></li>');

        item.on('hover:enter', openPage);

        var menu = (Lampa.Menu && Lampa.Menu.render) ? Lampa.Menu.render() : $('.menu');
        var after = menu.find('[data-action="tv"]');

        if (after.length) after.eq(0).after(item);
        else menu.find('.menu__list').eq(0).append(item);

        if (opt('rus_menu_kids', true)) {
            var kidsIcon = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">' +
                '<circle cx="12" cy="12" r="9"/><path d="M8 14c1 2 7 2 8 0M9 9h.01M15 9h.01"/></svg>';

            var kids = $('<li class="menu__item selector" data-action="rus_kids">' +
                '<div class="menu__ico">' + kidsIcon + '</div>' +
                '<div class="menu__text">Детское</div></li>');

            kids.on('hover:enter', openKids);
            item.after(kids);
        }
    }

    // Компонент регистрируем сразу, чтобы Lampa могла открыть страницу при восстановлении истории.
    Lampa.Component.add(COMPONENT, Page);

    // Данные из кэша — страница откроется без ожидания TMDB
    cached = cacheGet();
    if (cached.providers) { providers = cached.providers; providersFallback = cached.providers; }
    if (cached.trueStory) trueStory = cached.trueStory;

    if (window.appready) start();
    else {
        Lampa.Listener.follow('app', function (e) {
            if (e.type === 'ready') start();
        });
    }
})();
