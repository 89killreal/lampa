/*
 * «Русское» — раздел с российскими фильмами и сериалами для Lampa.
 * Только каталог (данные TMDB), видео плагин не содержит.
 * Работает с обычной Lampa, источник данных — TMDB.
 * Версия 21.0 Premium. Персональный экран, коллекции, актёры и контроль премьер.
 * Трейлер открывается на YouTube только после подтверждения.
 */
(function () {
    'use strict';

    if (window.rus_menu_plugin) return;
    window.rus_menu_plugin = true;

    var COMPONENT = 'rus_menu';
    var VERSION = '21.0 Premium';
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

    // Профили раздела. Основной сохраняет формат 20.0 и использует данные активного профиля Lampa.
    var PROFILE_KEY='rus21_profile', WATCH_KEY='rus21_watch', ACTOR_KEY='rus21_actors', MARK_KEY='rus21_marks';
    var PROFILES=[['main','Основной'],['family','Семья'],['guest','Гость']];
    var profile='main';
    try{var p0=Lampa.Storage.get(PROFILE_KEY,'main');if(PROFILES.some(function(p){return p[0]===p0;}))profile=p0;}catch(e){}
    function profileName(){return PROFILES.filter(function(p){return p[0]===profile;})[0][1];}
    function scoped(key){
        if(profile==='main')return key;
        return ['rus19_order','rus19_flags','rus19_books','rus20_episodes','rus20_genres','rus19_notified',
            'rus_menu_hero_daily_v19','rus_menu_hero_min','rus_menu_hide_seen',WATCH_KEY,ACTOR_KEY,MARK_KEY].indexOf(key)>=0?'rus21_'+profile+'_'+key:key;
    }
    function opt(name, def) {
        try {
            var v = Lampa.Storage.get(scoped(name), def);
            if (v === undefined || v === null || v === '') return def;
            if (typeof def === 'boolean') return v === true || v === 'true';
            return v;
        } catch (e) {
            return def;
        }
    }


    // Личные данные остаются в хранилище Lampa. В истории нет признака завершения.
    var ORDER_KEY = 'rus19_order', FLAGS_KEY = 'rus19_flags', ALERT_KEY = 'rus19_notified';
    var LOGO_KEY = 'rus19_logos', PIN_KEY = 'rus19_pin';
    var GROUPS = [
        ['resume','Продолжить просмотр'], ['next','Следующая серия'], ['moods','Что посмотреть вечером?'], ['fresh','Новые серии избранных сериалов'],
        ['tracking','Жду премьеру'], ['trend','В тренде за неделю'], ['gems','Скрытые шедевры'], ['actors','Любимые актёры'], ['yearbest','Лучшее по годам'],
        ['episodes','Мои сериалы'], ['premieres','Календарь премьер'], ['continue','Недавно смотрели'],
        ['topfilm','ТОП-10 фильмов'], ['toptv','ТОП-10 сериалов'], ['topmonth','ТОП-10 новинок месяца'],
        ['recommend','Рекомендовано для меня'], ['because','По истории просмотров'],
        ['digital','Цифровые премьеры в России'], ['newmovies','Новые российские фильмы'], ['newtv','Новые российские сериалы'],
        ['cinemas','Онлайн-кинотеатры'], ['mycinemas','Мои онлайн-кинотеатры'], ['seasonal','Сезонная подборка'],
        ['popularmovies','Популярные российские фильмы'], ['populartv','Популярные российские сериалы'],
        ['soon','Скоро в кино'], ['soontv','Скоро — новые сериалы'], ['now','Популярное сейчас'],
        ['soviet','Советское кино'], ['tools','Умный подбор'], ['channels','Телеканалы'],
        ['animatedmovies','Популярные мультфильмы'], ['animatedtv','Популярные мультсериалы'],
        ['cartoons','Мультфильмы и мультсериалы'], ['films','Фильмы и сериалы'], ['picks','Подборки'],
        ['years','По годам'], ['genres','Жанры']
    ];
    var SECTIONS = GROUPS;
    function lightMode() { return opt('rus_menu_lite',false); }
    function readObject(key, fallback) {
        try {
            var v = Lampa.Storage.get(scoped(key), fallback);
            if (typeof v === 'string') v = JSON.parse(v);
            return v && typeof v === 'object' && Array.isArray(v) === Array.isArray(fallback) ? v : fallback;
        } catch(e) { return fallback; }
    }
    function save(key, val) {
        try { Lampa.Storage.set(scoped(key),val); return true; } catch(e) { return false; }
    }
    function notify(s) { try { Lampa.Noty.show(escapeText(s)); } catch(e) {} }
    function escapeText(s) { return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
    function titleOf(c) { return String(c.title || c.name || c.original_title || c.original_name || 'Без названия'); }
    function kind(c) { return isTvCard(c)?'tv':'movie'; }
    function caption(key) {
        var s=GROUPS.filter(function(g){return g[0]===key;})[0];
        return s?s[1]:key;
    }
    function order() {
        var all=GROUPS.map(function(g){return g[0];}), r=[];
        var saved=readObject(ORDER_KEY,[]);
        // Встраиваем новые блоки рядом с родственными, сохраняя пользовательский порядок 19.x.
        if(saved.length){
            saved=saved.slice();
            [['resume','continue'],['next','resume'],['fresh','episodes'],['premieres','topfilm'],['tracking','premieres'],['trend','recommend'],['gems','because'],['actors','recommend'],['yearbest','years']].forEach(function(pair){
                var pos=saved.indexOf(pair[1]);
                if(saved.indexOf(pair[0])<0&&pos>=0)saved.splice(pos,0,pair[0]);
            });
        }
        saved.concat(all).forEach(function(k){ if (all.indexOf(k)>=0 && r.indexOf(k)<0) r.push(k); });
        return r;
    }
    function menu(title,items,next,back) {
        if (!Lampa.Select || !Lampa.Select.show) return notify('Меню недоступно в этой сборке Lampa');
        var closed=false;
        function ret(){try { Lampa.Controller.toggle('content'); } catch(e){}}
        Lampa.Select.show({
            title:escapeText(title), items:items,
            onSelect:function(x){
                if (closed) return;
                closed=true;
                try { Lampa.Select.close(); } catch(e) {}
                ret();
                next(x);
            },
            onBack:function(){if(closed)return;closed=true;ret();if(back)back();}
        });
    }
    function request(path,ok,fail,priority) {
        queued(function(yes,no){tmdbGet(path,yes,no);},ok,fail||function(){},priority);
    }
    function cleanCards(list) {
        var seen={};
        return (Array.isArray(list)?list:[]).filter(function(c){
            if(!c||!c.id||c.adult||seen[cardKey(c)])return false;
            seen[cardKey(c)]=true;return true;
        });
    }
    function scoreClass(v) {
        return !Number(v)?'none':v>=8?'emerald':v>=7?'green':v>=6?'gold':v>=5?'orange':'red';
    }
    // Состояние проигрывателя только читаем. Фильм и сериал с одним id не связаны.
    var flags=readObject(FLAGS_KEY,{}), watched={}, books={}, progress={}, localBooks=readObject('rus19_books',{});
    var stopped={}, resumes={}, linkedProgress={}, knownHistory=[], episodeMarks=readObject('rus20_episodes',[]);
    var lastCompleted={}, viewingRoads={}, markedCards=readObject(MARK_KEY,{});
    function percentOf(p) {
        if(typeof p==='number')p={percent:p};
        if(!p||typeof p!=='object')return 0;
        var n=Number(p.percent);
        if(!(n>0)&&Number(p.duration)>0)n=100*Number(p.time||p.position||0)/Number(p.duration);
        if(!(n>0&&isFinite(n)))return 0;
        return Math.max(1,Math.min(n<95?94:100,Math.round(n)));
    }
    function roadFor(c,ep){
        var api=profile==='main'?Lampa.Timeline:null, s=ep&&Number(ep.season_number), n=ep&&Number(ep.episode_number);
        var original=ep?(c.original_name||c.original_title):c.original_title;
        var tag=cardKey(c)+(ep?'|'+s+'|'+n:'');
        var linked=linkedProgress[tag];
        if(linked)return linked;
        if(api&&original&&(ep||!isTvCard(c))){
            try{
                if(ep&&api.watchedEpisode){
                    var result=api.watchedEpisode(c,s,n,true);
                    if(percentOf(result)||!c.original_title||c.original_title===original)return result;
                    original=c.original_title;
                }
                if(!ep&&api.watched&&!c.original_name)return api.watched(c,true);
                if(api.view&&Lampa.Utils&&Lampa.Utils.hash){
                    var key=ep?[s,s>10?':':'',n,original].join(''):original;
                    return api.view(Lampa.Utils.hash(key),api.link?api.link(c,s,n):undefined);
                }
            }catch(e){}
        }
        return null;
    }
    function progressOf(c,episode) {
        var road=roadFor(c,episode);
        return (road&&road.updated)?percentOf(road):percentOf(road)||(profile==='main'?percentOf(episode?episode.timeline:c.timeline):0);
    }
    function indexLibrary(){
        watched={}; books={}; progress={}; stopped={}; resumes={}; linkedProgress={};lastCompleted={};viewingRoads={};
        var wanted={}, newest={};
        favoriteCards(['viewed','view']).forEach(function(c){watched[cardKey(c)]=true;});
        favoriteCards(['thrown']).forEach(function(c){stopped[cardKey(c)]=true;});
        favoriteCards(['book']).forEach(function(c){books[cardKey(c)]=true;});
        knownHistory=favoriteCards(['history']);
        var candidates=cleanCards(knownHistory.slice(0,120).concat(favoriteCards(['continued','look']).slice(0,30)));
        candidates.forEach(function(c){wanted[cardKey(c)]=true;});
        // В новых сборках Lampa есть привязка записи к карточке и эпизоду.
        // Читаем единожды хранилище активного профиля и оставляем только нужные записи.
        var api=Lampa.Timeline, raw={}, recent=readObject('online_watched_last',{});
        try{if(profile==='main'&&api&&api.filename)raw=readObject(api.filename(),{});}catch(e){}
        Object.keys(raw).forEach(function(hash){
            var v=raw[hash], m=v&&/^(movie|tv)_(\d+)$/.exec(v.card);
            if(!m)return;
            var k=m[1]+':'+m[2], tv=m[1]==='tv';
            if(!wanted[k]||(tv&&!(Number(v.season)>0&&Number(v.episode)>0)))return;
            var tag=k+(tv?'|'+Number(v.season)+'|'+Number(v.episode):'');
            var order=Number(v.updated)||0;
            if(!linkedProgress[tag]||order>=(Number(linkedProgress[tag].updated)||0))linkedProgress[tag]=v;
            if(!newest[k]||order>=(Number(newest[k].updated)||0))newest[k]=v;
        });
        candidates.forEach(function(c){
            var k=cardKey(c), tv=isTvCard(c), road=newest[k]||(!tv&&roadFor(c)), ep=null;
            if(tv&&road)ep={season_number:Number(road.season),episode_number:Number(road.episode)};
            if(!road&&tv&&profile==='main'){ 
                // Старый формат: номер последней серии хранится отдельно от процентной отметки.
                var last, hint=null;
                try{
                    if(Lampa.Utils&&Lampa.Utils.hash&&(c.original_title||c.original_name)){
                        hint=recent[Lampa.Utils.hash(c.original_title||c.original_name)]||
                            (c.original_name&&recent[Lampa.Utils.hash(c.original_name)]);
                    }
                }catch(e){}
                last=hint&&hint.season>0&&hint.episode>0?
                    {season_number:Number(hint.season),episode_number:Number(hint.episode)}:c.last_episode_to_air;
                if(last){
                    var r=roadFor(c,last);
                    if(percentOf(r)){road=r;ep=last;}
                }
            }
            if(profile==='main'&&!percentOf(road)&&!(road&&road.updated)&&c.timeline){
                road=c.timeline;
                if(tv&&road.season>0&&road.episode>0)ep={season_number:road.season,episode_number:road.episode};
            }
            var pct=percentOf(road);
            if(!pct)return;
            progress[k]=pct;viewingRoads[k]=road;
            if(tv&&ep&&ep.season_number>0&&ep.episode_number>0&&pct>=95)lastCompleted[k]={card:c,ep:ep,updated:Number(road.updated)||0};
            if(!tv&&pct>=95)watched[k]=true;
            if(pct>=95||stopped[k]||isSeen(c))return;
            var seconds=Number(road.duration)-Number(road.time||road.position||0);
            var remaining=seconds>0&&isFinite(seconds)&&(road.time>0||road.position>0)?Math.ceil(seconds/60):0;
            resumes[k]={card:c,ep:ep,pct:pct,minutes:remaining,updated:Number(road.updated)||0};
        });
    }
    function resumeTiles(){
        return Object.keys(resumes).map(function(k){return resumes[k];}).filter(function(r){
            return allowed(r.card,true)&&!isSeen(r.card)&&(!r.ep||episodeMarks.indexOf(episodeId(r.card,r.ep))<0);
        }).sort(function(a,b){return b.updated-a.updated;}).slice(0,lightMode()?8:16).map(function(r){
            var detail=r.ep?'Сезон '+r.ep.season_number+' · Серия '+r.ep.episode_number:cardMeta(r.card).type;
            if(r.minutes)detail+=' · ещё '+r.minutes+' мин';
            var tile=cardTile(r.card,detail);
            tile.resume=r;
            return tile;
        });
    }
    function isSeen(c) {
        var k=cardKey(c);
        return flags[k]==='seen'||(flags[k]!=='again'&&!!watched[k]);
    }
    function allowed(c,personal){
        if(!c || c.adult || flags[cardKey(c)]==='skip')return false;
        return personal || !opt('rus_menu_hide_seen',true) || !isSeen(c);
    }
    function isBook(c){return !!(books[cardKey(c)] || localBooks[cardKey(c)]);}
    function toggleBook(c) {
        var k=cardKey(c), remove=isBook(c);
        try {
            var fav=Lampa.Favorite, method=remove?'remove':'add';
            if(profile!=='main'||localBooks[k]||!fav||typeof fav[method]!=='function'){
                if(books[k]&&!localBooks[k])return notify('Измените закладку в карточке Lampa');
                var next={};
                Object.keys(localBooks).forEach(function(key){if(key!==k)next[key]=localBooks[key];});
                if(!remove)next[k]=compactCard(c);
                if(!save('rus19_books',next))return notify('Не удалось сохранить закладки');
                localBooks=next;
                if(remove)delete books[k];
                notify(remove?'Убрано из закладок раздела':'Сохранено в закладках раздела');
            }else{
                fav[method]('book',c);
                if(remove)delete books[k];else books[k]=true;
                notify(remove?'Удалено из избранного':'Добавлено в избранное');
            }
        } catch(e){notify('Не удалось изменить избранное в Lampa');}
    }
    function setFlag(c,state) {
        var k=cardKey(c);
        if(state)flags[k]=state;else delete flags[k];
        if(state==='seen')markedCards[k]=compactCard(c);else delete markedCards[k];save(MARK_KEY,markedCards);
        if (!save(FLAGS_KEY,flags))notify('Изменение действует до перезапуска');
    }

    // Защита действует в границах раздела. Клавиатуру рисует диалог выбора Lampa.
    function pinRecord(){return readObject(PIN_KEY,{});}
    function cryptoReady(){return !!(window.crypto&&window.crypto.subtle&&window.crypto.getRandomValues);}
    function pinDigest(pin,salt,done){
        if(!cryptoReady())return notify('Для PIN нужен Web Crypto. Откройте Lampa по HTTPS');
        var api=window.crypto.subtle;
        var data=new Uint8Array(pin.split('').map(function(n){return n.charCodeAt(0);}));
        api.importKey('raw',data,'PBKDF2',false,['deriveBits']).then(function(key){
            return api.deriveBits({name:'PBKDF2',salt:new Uint8Array(salt),iterations:120000,hash:'SHA-256'},key,256);
        }).then(function(bytes){done(Array.prototype.join.call(new Uint8Array(bytes),'.'));},function(){notify('Браузер не поддерживает защиту PIN');});
    }
    function askDigits(label,ok,cancel){
        var digits='';
        function step(){
            var opts='1234567890'.split('').map(function(v){return {title:v,digit:v};});
            if(digits)opts.push({title:'Стереть цифру',erase:true});
            menu(label+'   '+('••••'.slice(0,digits.length)+'○○○○'.slice(digits.length)),opts,function(x){
                digits=x.erase?digits.slice(0,-1):digits+x.digit;
                if(digits.length===4)ok(digits);else step();
            },cancel);
        }
        step();
    }
    var failedPin=0, retryAt=0;
    function challenge(ok,required){
        var r=pinRecord();
        if(!r.digest) { if(required)notify('Сначала задайте PIN в меню «Мой экран»');else ok(); return; }
        if(Date.now()<retryAt)return notify('Подождите минуту и попробуйте снова');
        askDigits('Родительский PIN',function(p){
            pinDigest(p,r.salt,function(d){
                if(d===r.digest){failedPin=0;ok();}
                else {if(++failedPin>=5){retryAt=Date.now()+60000;failedPin=0;}notify('Неверный PIN');}
            });
        });
    }
    function configurePin(changed) {
        if(!cryptoReady())return notify('Для PIN нужен Web Crypto. Откройте Lampa по HTTPS');
        function setup(){
            askDigits('Задайте 4 цифры',function(first){
                askDigits('Повторите PIN',function(second){
                    if(first!==second)return notify('Цифры не совпали. PIN не изменён');
                    var salt=Array.prototype.slice.call(window.crypto.getRandomValues(new Uint8Array(16)));
                    pinDigest(first,salt,function(d){
                        if(save(PIN_KEY,{salt:salt,digest:d})&&pinRecord().digest===d){notify('PIN включён для «Русского» и подборок 18+');changed();}
                        else notify('PIN не сохранён');
                    });
                });
            });
        }
        if(!pinRecord().digest)return setup();
        challenge(function(){
            menu('Родительский PIN',[{title:'Изменить PIN'},{title:'Отключить PIN',off:true}],function(x){
                if(!x.off)return setup();
                if(save(PIN_KEY,{})&&!pinRecord().digest){notify('PIN отключён');changed();}
            });
        });
    }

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
        while (running < (lightMode()?2:3) && requests.length) {
            running++;
            requests.shift()(function () { running--; pump(); });
        }
    }
    function queued(execute, ok, fail, priority) {
        requests[priority?'unshift':'push'](function (release) {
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
                    if (!found[c.id] && c.match.test(String(p.provider_name || ''))) { found[c.id] = p.provider_id; rememberLogo(c.id, p.logo_path); }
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
                var items = cleanCards(json && json.results).filter(function(c){return allowed(c,false)&&!isAnimatedCard(c);});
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
        return !!(c && (c.media_type === 'tv' || c.type === 'tv' || (c.media_type !== 'movie' && (c.original_name || c.first_air_date || c.number_of_seasons || (c.name && !c.title)))));
    }

    // Карточки из «Избранного» Lampa: история, закладки, «смотрю» и т.п.
    function favoriteCards(types) {
        var out = [];
        var seen = {};

        function push(c) {
            if (!c || !c.id || seen[cardKey(c)]) return;
            if (c.source && c.source !== 'tmdb' && c.source !== 'cub') return; // Совместимые с TMDB id.
            seen[cardKey(c)] = true;
            out.push(c);
        }

        types.forEach(function (type) {
            var list = [], loaded=profile!=='main';
            try {
                if(profile==='main'&&Lampa.Favorite&&Lampa.Favorite.get){
                    list=Lampa.Favorite.get({type:type});
                    loaded=Array.isArray(list);
                }
            } catch(e){}
            if (!loaded) {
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
            if(type==='book')Object.keys(localBooks||{}).forEach(function(k){push(localBooks[k]);});
            if(type==='viewed')Object.keys(markedCards||{}).forEach(function(k){if(flags[k]==='seen')push(markedCards[k]);});
        });

        return out;
    }

    function cardKey(c) { return (isTvCard(c) ? 'tv:' : 'movie:') + c.id; }
    var POSTER_KEY = 'rus_menu_posters_v17';


    var episodeCache={}, pendingShows={}, upTo=15;
    function seriesDetails(card,callback) {
        var key=card.id, old=episodeCache[key], day=fmt(new Date());
        if(old && old.day===day && Date.now()-old.time<3*36e5)return callback(old.info);
        if(pendingShows[key])return pendingShows[key].push(callback);
        pendingShows[key]=[callback];
        function finish(info){
            if(info){
                var keys=Object.keys(episodeCache);
                if(keys.length>=40&&!episodeCache[key])delete episodeCache[keys.sort(function(a,b){return episodeCache[a].time-episodeCache[b].time;})[0]];
                episodeCache[key]={time:Date.now(),day:day,info:{
                    next_episode_to_air:info.next_episode_to_air,last_episode_to_air:info.last_episode_to_air,
                    seasons:info.seasons,rusWeek:info.rusWeek,partial:info.partial
                }};
            }
            var callbacks=pendingShows[key];delete pendingShows[key];
            callbacks.forEach(function(fn){fn(info);});
        }
        request('tv/'+key+'?language=ru',function(info){
            if(!info||info.success===false)return finish(null);
            var ids=[];
            function consider(n){n=Number(n);if(n>0&&ids.indexOf(n)<0&&ids.length<2)ids.push(n);}
            [info.next_episode_to_air,info.last_episode_to_air].forEach(function(e){
                if(e && e.air_date && dayDiff(e.air_date)>=-7 && dayDiff(e.air_date)<=7)consider(e.season_number);
            });
            if(!Array.isArray(info.seasons))info.seasons=[];
            info.seasons.forEach(function(s){if(s&&s.air_date&&Math.abs(dayDiff(s.air_date))<=7)consider(s.season_number);});
            info.rusWeek=[];
            var pending=ids.length;
            if(!pending)return finish(info);
            function complete(){if(!--pending)finish(info);}
            ids.forEach(function(n){
                request('tv/'+key+'/season/'+n+'?language=ru',function(detail){
                    if (detail && Array.isArray(detail.episodes))info.rusWeek=info.rusWeek.concat(detail.episodes.filter(function(e){
                        return e && e.air_date && Math.abs(dayDiff(e.air_date))<=7;
                    }));
                    complete();
                },function(){info.partial=true;complete();});
            });
        },function(){finish(null);});
    }
    function episodeId(c,ep){return c.id+'-'+ep.season_number+'-'+ep.episode_number;}
    function episodeVisible(e){
        return !!e&&allowed(e.card,true)&&episodeMarks.indexOf(e.id)<0;
    }
    function episodeEnabled(){return sectionOn('episodes')||sectionOn('fresh');}
    function loadEpisodes(done,limit,offset) {
        var favorite={}, types=['book','like'];
        favoriteCards(types).forEach(function(c){favorite[cardKey(c)]=true;});
        if(sectionOn('episodes'))types=types.concat(['look','scheduled','wath','continued','history']);
        var all=favoriteCards(types).filter(function(c){return isTvCard(c)&&allowed(c,true);});
        var start=offset||0,shows=all.slice(start,start+(limit||upTo));
        var result=[], left=shows.length, seen={}, failures=0;
        if(!left)return done([],0,0,all.length);
        shows.forEach(function(card){
            seriesDetails(card,function(info){
                function add(ep,premiere,future){
                    if(!ep || !ep.air_date || !ep.season_number || !ep.episode_number)return;
                    var d=dayDiff(ep.air_date);
                    if(!isFinite(d)||d< -7||(d>30&&!premiere))return;
                    var id=episodeId(card,ep);
                    if(seen[id])return;
                    var pct=progressOf(card,ep);
                    if(pct>=95 && d<=0)return;
                    seen[id]=true;
                    var sub=(premiere?'Сезон '+ep.season_number:'S'+ep.season_number+' E'+ep.episode_number)+' · '+humanDate(ep.air_date);
                    if(d>=-1&&d<=1)sub+=' · '+whenText(ep.air_date);
                    if(d>0&&ep.air_date.slice(0,4)!==String(new Date().getFullYear()))sub+=' '+ep.air_date.slice(0,4);
                    result.push({card:card,date:ep.air_date,sub:sub,id:id,episode:ep,progress:pct,premiere:premiere,
                        favorite:!!favorite[cardKey(card)],upcoming:d>0||(d===0&&future)});
                }
                if(info){
                    if(info.partial)failures++;
                    var next=info.next_episode_to_air,last=info.last_episode_to_air;
                    add(last,!!(last&&last.season_number>1&&last.episode_number===1),false);
                    add(next,!!(next&&next.episode_number===1&&next.season_number>1),true);
                    (info.seasons||[]).forEach(function(s){
                        if(s&&s.season_number>1&&s.air_date&&dayDiff(s.air_date)>=0)add({season_number:s.season_number,episode_number:1,air_date:s.air_date},true,true);
                    });
                    (info.rusWeek||[]).forEach(function(e){add(e,e.season_number>1&&e.episode_number===1&&dayDiff(e.air_date)>=0,dayDiff(e.air_date)>0);});
                }else failures++;
                if(!--left){
                    result.sort(function(a,b){
                        var ad=dayDiff(a.date),bd=dayDiff(b.date);
                        return (ad<0?100000-ad:ad)-(bd<0?100000-bd:bd) || a.episode.episode_number-b.episode.episode_number;
                    });
                    done(result,failures,shows.length,all.length);
                }
            });
        });
    }
    function alertEpisodes(list){
        if(!opt('rus_menu_alerts',false)||pinRecord().digest||profile!=='main')return;
        var seen=readObject(ALERT_KEY,[]), fresh=list.filter(function(e){
            var n=dayDiff(e.date);return n>=-1&&n<=0&&!e.upcoming&&episodeVisible(e)&&seen.indexOf(e.id)<0;
        });
        if(!fresh.length)return;
        notify('Серии по расписанию · '+titleOf(fresh[0].card)+' — '+fresh[0].sub+(fresh.length>1?' и ещё '+(fresh.length-1):''));
        save(ALERT_KEY,seen.concat(fresh.map(function(e){return e.id;})).slice(-160));
    }
    function program(list,mode){
        return list.filter(function(e){
            var d=dayDiff(e.date);
            if(mode==='today')return d===0;
            if(mode==='tomorrow')return d===1;
            if(mode==='week')return d>=0&&d<=6;
            if(mode==='season')return e.premiere&&d>=0;
            if(mode==='past')return d>=-7&&d<=0&&!e.upcoming;
            return true;
        });
    }
    function episodeTile(e){
        var tile=cardTile(e.card,e.sub,'clock');
        tile.ep=e;return tile;
    }
    function freshTiles(entries){
        return entries.filter(function(e){
            var n=dayDiff(e.date);
            return e.favorite&&!e.upcoming&&n>=-6&&n<=0&&episodeVisible(e)&&allowed(e.card,false);
        }).sort(function(a,b){
            return b.date.localeCompare(a.date)||a.card.id-b.card.id||a.episode.season_number-b.episode.season_number||a.episode.episode_number-b.episode.episode_number;
        }).map(function(e){
            var t=episodeTile(e);
            t.sub='Сезон '+e.episode.season_number+' · Серия '+e.episode.episode_number;
            t.tag=dayDiff(e.date)>=-1?whenText(e.date):humanDate(e.date);
            return t;
        });
    }

    // Два независимых запроса на семь дат. Повторный выбор дня не обращается к TMDB.
    var premiereCache={};
    var weekdays=['Вс','Пн','Вт','Ср','Чт','Пт','Сб'];
    function premiereDate(c){return isTvCard(c)?c.first_air_date:c.release_date;}
    function dayName(value){return weekdays[new Date(value+'T00:00:00').getDay()];}
    function weekDays(offset){
        var dates=[];
        for(var i=0;i<7;i++)dates.push(daysAhead(offset+i));
        return dates;
    }
    function loadWeek(offset,done){
        var dates=weekDays(offset), key=dates[0], hit=premiereCache[key], all=[], pending=2, errors=0, limited=false;
        if(hit&&Date.now()-hit.time<3600000)return done(hit.cards,0,hit.limited);
        function finish(){
            if(--pending)return;
            var list=cleanCards(all).filter(function(c){
                return validFeedCard(c)&&dates.indexOf(premiereDate(c))!==-1;
            }).sort(function(a,b){return premiereDate(a).localeCompare(premiereDate(b))||titleOf(a).localeCompare(titleOf(b));});
            if(!errors){
                if(Object.keys(premiereCache).length>=2)premiereCache={};
                premiereCache[key]={cards:list,time:Date.now(),limited:limited};
            }
            done(list,errors,limited);
        }
        ['movie','tv'].forEach(function(kind){
            var tv=kind==='tv', field=tv?'first_air_date':'release_date';
            var url='discover/'+kind+'?'+RU+'&include_adult=false'+(tv?'':'&region=RU&with_release_type=3|2')+
                '&'+field+'.gte='+key+'&'+field+'.lte='+dates[6]+'&sort_by='+(tv?'first_air_date.asc':'popularity.desc');
            function part(page){
                queued(function(yes,no){Lampa.Api.sources.tmdb.list({url:url,page:page},yes,no);},function(json){
                    if(!json||!Array.isArray(json.results)){errors++;finish();return;}
                    all=all.concat(json.results);
                    if(json.total_pages>page){
                        if(page<(lightMode()?1:3))return part(page+1);
                        limited=true;
                    }
                    finish();
                },function(){errors++;finish();});
            }
            part(1);
        });
    }
    function calendarModel(personal){
        var dates=weekDays(personal.offset||0), selected=personal.day||'', counts={};
        var tiles=(personal.week||[]).filter(function(c){
            var date=premiereDate(c);
            if(!allowed(c,false)||dates.indexOf(date)<0)return false;
            counts[date]=(counts[date]||0)+1;
            return !selected||selected===date;
        }).map(function(c){
            var date=premiereDate(c), t=cardTile(c,isTvCard(c)?'Сериал':'В кино');
            t.tag=(dayDiff(date)===0?'Сегодня':dayName(date))+' · '+humanDate(date);
            return t;
        });
        return {tiles:tiles,dates:dates,counts:counts,selected:selected,offset:personal.offset||0,
            loading:personal.weekLoading,errors:personal.weekErrors,limited:personal.weekLimited};
    }

    // Один срок на изображении, полная дата под названием.
    function premiereTile(c,date){
        if(!date||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!isFinite(dayDiff(date)))return cardTile(c,'Дата уточняется','calendar');
        var label=humanDate(date)+' '+date.slice(0,4);
        var relative=whenText(date);
        var item=cardTile(c,label,'calendar');
        item.countdown=relative.charAt(0).toUpperCase()+relative.slice(1);
        return item;
    }

    // Ближайшие российские премьеры
    function loadSoon(done) {
        var from = daysAhead(1);
        var to = daysAhead(120);
        var url = regularUrl('discover/movie?' + RU + '&region=RU&with_release_type=2|3&release_date.gte=' + from + '&release_date.lte=' + to + '&sort_by=popularity.desc');

        try {
            queued(function (yes, no) { Lampa.Api.sources.tmdb.list({ url: url, page: 1 }, yes, no); }, function (json) {
                var items = cleanCards(json && json.results).filter(function (c) { return c.release_date && !isAnimatedCard(c); }).slice(0, 10);
                items.sort(function (a, b) { return String(a.release_date).localeCompare(String(b.release_date)); });
                done(items);
            }, function () {
                done([]);
            });
        } catch (e) {
            done([]);
        }
    }

    // Личные предпочтения хранятся локально. Для Discover передаются только номера жанров.
    var GENRE_KEY='rus20_genres';
    var interests=[
        [35,'Комедии',35],[18,'Драмы',18],[28,'Боевики',10759],[9648,'Детективы',9648],
        [80,'Криминал',80],[878,'Фантастика',10765],[10751,'Семейные',10751],
        [53,'Триллеры',0],[10749,'Мелодрамы',0],[36,'Исторические',0],[10752,'Военные',10768],
        [99,'Документальные',99],[12,'Приключения',10759],[27,'Ужасы',0],[16,'Мультфильмы',16]
    ];
    function genreIds(c){
        var ids=Array.isArray(c.genre_ids)&&c.genre_ids.length?c.genre_ids:(Array.isArray(c.genres)?c.genres:[]);
        return ids.map(function(g){return Number(g&&g.id!==undefined?g.id:g);}).filter(function(id){return id>0;});
    }
    function genreNames(c){
        return genreIds(c).map(function(id){
            if(id===10759)return 'Боевики и приключения';
            if(id===10765)return 'Фантастика и фэнтези';
            var pair=interests.filter(function(g){return g[0]===id||g[2]===id;})[0];
            return pair?pair[1]:'';
        }).filter(Boolean).slice(0,2).join(' · ');
    }
    function favoritesGenres(){
        var values=readObject(GENRE_KEY,[]);
        return interests.filter(function(g){return values.indexOf(g[0])>=0;});
    }
    function tasteProfile(){
        var weights={}, explicit=favoritesGenres();
        function weigh(id,n){if(id)weights[id]=(weights[id]||0)+n;}
        function learn(list,base){
            list.slice(0,35).forEach(function(c,i){
                if(!allowed(c,true)||stopped[cardKey(c)])return;
                genreIds(c).forEach(function(id){
                    var pair=interests.filter(function(g){return g[0]===id||g[2]===id;})[0];
                    if(pair)weigh(pair[0],base*(i<10?2:1));
                });
            });
        }
        learn(knownHistory,1);learn(favoriteCards(['viewed']),2);
        learn(favoriteCards(['like','book']),3);
        explicit.forEach(function(g){weigh(g[0],250);});
        var top=interests.filter(function(g){return weights[g[0]];}).sort(function(a,b){return weights[b[0]]-weights[a[0]];}).slice(0,3);
        function ids(tv){
            var out=[];
            (explicit.length?explicit:top).forEach(function(g){
                var id=g[tv?2:0];
                if(id&&out.indexOf(id)<0)out.push(id);
            });
            return out;
        }
        function bonus(c){
            var genres=genreIds(c), value=0, pos=isTvCard(c)?2:0;
            interests.forEach(function(g){
                if(g[pos]&&genres.indexOf(g[pos])>=0&&weights[g[0]])value+=Math.min(18,weights[g[0]]*2)+(explicit.indexOf(g)>=0?85:0);
            });
            return value;
        }
        return {ids:ids,bonus:bonus,labels:(explicit.length?explicit:top).map(function(g){return g[1];})};
    }

    var recCache={};
    function recData(url,list,done){
        var hit=recCache[url];
        if(hit&&Date.now()-hit.time<1800000)return done(hit.items);
        function complete(json){
            var items=json&&json.results;
            if(Array.isArray(items)){
                if(Object.keys(recCache).length>=12)delete recCache[Object.keys(recCache)[0]];
                recCache[url]={time:Date.now(),items:items};
                done(items);
            }else done([]);
        }
        if(list)listOf({url:url},complete,complete);
        else request(url,complete,complete);
    }
    function loadRecommendations(done) {
        var known=favoriteCards(['history','like','look','book','wath','viewed','continued','thrown']), reasons=[];
        var seeds=known.filter(function(c){
            return allowed(c,true)&&!stopped[cardKey(c)]&&(!c.original_language||c.original_language==='ru');
        }).slice(0,lightMode()?2:4);
        var profile=tasteProfile(), jobs=[], seen={}, scores={}, cards={};
        known.forEach(function(c){seen[cardKey(c)]=true;});
        seeds.forEach(function(c){jobs.push({url:kind(c)+'/'+c.id+'/recommendations?language=ru',seed:c});});
        if(sectionOn('recommend'))['movie','tv'].forEach(function(type){
            var tv=type==='tv', ids=profile.ids(tv);
            if(!ids.length)return;
            jobs.push({discover:true,url:'discover/'+type+'?'+RU+'&include_adult=false&with_genres='+ids.join('|')+
                '&'+(tv?'first_air_date':'primary_release_date')+'.lte='+fmt(new Date())+
                '&vote_count.gte=5&vote_average.gte=6&sort_by=popularity.desc'});
        });
        var left=jobs.length;
        if(!left)return done([],null,[],profile.labels);
        function complete(){
            if(--left)return;
            var keys=Object.keys(cards);
            keys.forEach(function(k){scores[k]+=profile.bonus(cards[k]);});
            keys.sort(function(a,b){return scores[b]-scores[a]||a.localeCompare(b);});
            var similar=cleanCards(reasons).slice(0,8),picks=keys.map(function(k){return cards[k];});
            if(sectionOn('because')&&sectionOn('recommend')){
                if(picks.length<5)similar=[];
                else {
                    similar=similar.filter(function(c){return !picks.slice(0,3).some(function(v){return cardKey(v)===cardKey(c);});}).slice(0,Math.floor(picks.length/2));
                    picks=picks.filter(function(c){return !similar.some(function(v){return cardKey(c)===cardKey(v);});});
                }
            }
            done(picks.slice(0,12),seeds[0],similar,profile.labels);
        }
        jobs.forEach(function(job){
            recData(job.url,!!job.discover,function(list){
                cleanCards(list).forEach(function(r,i){
                    if(!validFeedCard(r)||(!job.discover&&r.original_language!=='ru')||!allowed(r,false))return;
                    var key=cardKey(r);
                    if(seen[key])return;
                    if(!cards[key]||!job.discover)cards[key]=r;
                    if(job.seed&&job.seed===seeds[0])reasons.push(r);
                    scores[key]=(scores[key]||0)+(job.discover?20:30)-Math.min(i,19);
                });
                complete();
            });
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
    var FEED_CACHE_KEY = 'rus_menu_feed_v19';
    var HERO_CACHE_KEY = 'rus_menu_hero_daily_v19';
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
            var cards = cleanCards(json && json.results).filter(function(c) {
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

    // Настройка действует только для автоматического выбора. В каталоге остаются все оценки.
    var HERO_RATING_KEY='rus_menu_hero_min', HERO_LEVELS=[6,6.5,7,7.5,8,0];
    function heroMinimum(){
        var n=Number(opt(HERO_RATING_KEY,'7'));
        return HERO_LEVELS.indexOf(n)===-1?7:n;
    }
    function heroLevelText(n){return n?'От '+n.toFixed(1).replace('.',','):'Без ограничений';}
    function heroSlides(personal){
        var min=heroMinimum(), seen={}, day=fmt(new Date());
        var saved=readObject(HERO_CACHE_KEY,{}), pool=[], byKey={};
        (personal.history||[]).concat(knownHistory).forEach(function(c){seen[cardKey(c)]=true;});
        function eligible(c){
            if(!validFeedCard(c)||!c.backdrop_path||isAnimatedCard(c)||!allowed(c,false)||seen[cardKey(c)])return false;
            var rating=Number(c.vote_average), votes=Number(c.vote_count);
            return !min || (rating>=min&&rating<=10&&votes>=10&&isFinite(votes));
        }
        // Используем только уже полученные данные. ТОП дополняет ленты, когда в них мало кандидатов.
        ['recommend','popularmovies','populartv','newmovies','newtv','topfilm','toptv','topmonth'].forEach(function(key){
            (personal[key]||[]).forEach(function(c){
                if(!c||!c.id)return;
                var k=cardKey(c);
                if(byKey[k])return;
                byKey[k]=c;
                if(eligible(c))pool.push(c);
            });
        });
        var first=null, previous=saved.date===day&&saved.card;
        if(previous){
            var latest=byKey[cardKey(previous)]||previous;
            if(eligible(latest))first=latest;
        }
        if(!first&&pool.length){
            first=pool[Math.floor(Math.random()*pool.length)];
            save(HERO_CACHE_KEY,{date:day,card:first});
        }
        if(!first)return [];
        var result=[first], movies=[], series=[];
        pool.forEach(function(c){
            if(cardKey(c)!==cardKey(first))(isTvCard(c)?series:movies).push(c);
        });
        while(result.length<5&&(movies.length||series.length)){
            var wantMovie=isTvCard(result[result.length-1]);
            result.push(wantMovie?(movies.shift()||series.shift()):(series.shift()||movies.shift()));
        }
        return result;
    }

    // Ранжируем кандидатов TMDB с поправкой на малое число оценок.
    function topUrl(k){
        var tv=k==='toptv', month=k==='topmonth';
        var field=tv?'first_air_date':'primary_release_date';
        var first=month?fmt(new Date()).slice(0,7)+'-01':'1992-01-01';
        return regularUrl('discover/'+(tv?'tv':'movie')+'?'+RU+'&include_adult=false&'+field+'.gte='+first+'&'+field+'.lte='+fmt(new Date())+
            '&sort_by=vote_average.desc&vote_count.gte='+(month?1:tv?15:50)+(tv?'':'&with_runtime.gte=60'));
    }
    function topCards(list,k) {
        var weight=k==='topmonth'?8:k==='toptv'?30:80;
        function weighted(c){return (Number(c.vote_average)*Number(c.vote_count)+6*weight)/(Number(c.vote_count)+weight);}
        return cleanCards(list).filter(function(c){
            return validFeedCard(c)&&!isAnimatedCard(c)&&allowed(c,false)&&Number(c.vote_count)>0&&Number(c.vote_average)>0;
        }).sort(function(a,b){return weighted(b)-weighted(a)||b.vote_count-a.vote_count;}).slice(0,10);
    }
    function curatedUrl(key){
        if(key==='soviet')return regularUrl('discover/movie?'+SU+'&primary_release_date.lte=1991-12-31&sort_by=vote_count.desc');
        return topUrl(key);
    }
    function loadRank(key,done){
        var url=curatedUrl(key), old=rankCache[key], rows=[];
        if(old&&old.url===url&&Date.now()-old.time<3*36e5)return done(old.items);
        function finish(){
            if(rows.length)rankCache[key]={url:url,time:Date.now(),items:rows};
            done(rows);
        }
        function part(page){
            queued(function(yes,no){Lampa.Api.sources.tmdb.list({url:url,page:page},yes,no);},function(json){
                rows=cleanCards(rows.concat((json&&json.results)||[]));
                if(page===1 && !lightMode() && key!=='soviet'&&json&&json.total_pages>1)return part(2);
                finish();
            },finish);
        }
        part(1);
    }
    var rankCache={};
    function moodTiles(){
        var base='discover/movie?'+RU+'&include_adult=false&primary_release_date.lte='+fmt(new Date())+'&sort_by=popularity.desc';
        function mood(title,sub,icon,filter,colors){
            return {title:title,sub:sub,icon:icon,url:filter,noSort:true,noCover:true,mood:true,c1:colors[0],c2:colors[1]};
        }
        function film(g){return regularUrl(base+'&with_genres='+g+'&with_runtime.gte=60');}
        var surprise=mood('Удиви меня','Случайный фильм 7+','star','',['#443453','#925579']);surprise.random=true;
        return [
            mood('Хочу посмеяться','Комедии','laugh',film('35'),['#743d25','#bb7644']),
            mood('Хочу драйва','Боевики и приключения','bolt',film('28|12'),['#67263b','#c0433f']),
            mood('Хочу подумать','Детективы и триллеры','search',film('9648|53'),['#173d50','#186883']),
            mood('Вечер вдвоём','Мелодрамы','heart',film('10749'),['#682c56','#a34969']),
            mood('Семейный вечер','Семейное кино','home',base+'&with_genres=10751&without_genres=27,53',['#1a4b41','#43866b']),
            mood('Есть час','До 60 минут','timer',regularUrl(base+'&with_runtime.gte=10&with_runtime.lte=60'),['#3c4467','#677dae']),
            mood('На выходные','Завершённые мини-сериалы','series',regularUrl('discover/tv?'+RU+'&include_adult=false&with_type=2&with_status=3&sort_by=popularity.desc'),['#372b68','#6559ac']),
            surprise
        ];
    }
    function seasonalTiles(){
        var m=new Date().getMonth()+1, base='discover/movie?'+RU+'&include_adult=false&primary_release_date.lte='+fmt(new Date())+'&sort_by=popularity.desc';
        var defs=m===12||m<=2?[['Под Новый год','Музыкальные комедии','&with_genres=10402,35'],['Зимние сказки','Фэнтези для семьи','&with_genres=14,10751'],['В каникулы','Семейные комедии','&with_genres=35,10751']]:
        m<=5?[['Весеннее настроение','Романтические комедии','&with_genres=35,10749'],['Ко Дню Победы','Военное кино','&with_genres=10752'],['Майские выходные','Семейные приключения','&with_genres=12,10751']]:
        m<=8?[['Летние каникулы','Семейные приключения','&with_genres=12,10751'],['Лёгкое кино','Комедии до 90 минут','&with_genres=35&with_runtime.lte=90'],['В дорогу','Приключения','&with_genres=12']]:
        [['Осенний вечер','Камерные драмы','&with_genres=18&with_runtime.lte=110'],['Тайны октября','Детективы','&with_genres=9648'],['Когда за окном дождь','Романтика','&with_genres=10749']];
        return defs.map(function(d,i){return {title:d[0],sub:d[1],url:base+d[2],noSort:true,icon:['calendar','film','home'][i],c1:'#1e3843',c2:'#477884'};});
    }

    var detailsCache={}, detailWait={}, logos=readObject(LOGO_KEY,{}), logoWait={};
    function enrich(c,done) {
        var k=cardKey(c), entry=detailsCache[k];
        if(entry && Date.now()-entry.time<3*36e5)return done(entry.info);
        if(detailWait[k])return detailWait[k].push(done);
        detailWait[k]=[done];
        function finish(info){
            if(info){
                if(Object.keys(detailsCache).length>=50)delete detailsCache[Object.keys(detailsCache)[0]];
                detailsCache[k]={time:Date.now(),info:info};
            }
            var waiting=detailWait[k];delete detailWait[k];waiting.forEach(function(fn){fn(info||{});});
        }
        request(kind(c)+'/'+c.id+'?language=ru-RU&include_image_language=ru,null&append_to_response=videos,images,'+(isTvCard(c)?'content_ratings':'release_dates'),finish,function(){finish(null);},true);
    }
    function ruCertificate(d){
        var list=(d.content_ratings||d.release_dates||{}).results||[], ages=[];
        if(!Array.isArray(list))return '';
        list.forEach(function(area){
            if(!area||area.iso_3166_1!=='RU')return;
            function take(v){var m=String(v||'').trim().match(/^(0|6|12|16|18)\+?$/);if(m)ages.push(Number(m[1]));}
            take(area.rating);
            if(Array.isArray(area.release_dates))area.release_dates.forEach(function(v){if(v)take(v.certification);});
        });
        return ages.length?Math.max.apply(Math,ages)+'+':'';
    }
    function heroMeta(c,d){
        var m=cardMeta(c), tv=isTvCard(c), r=tv?(d.episode_run_time||[])[0]||((d.last_episode_to_air||{}).runtime):d.runtime;
        var rawGenres=Array.isArray(d.genres)?d.genres:Array.isArray(c.genres)?c.genres:[];
        var genres=rawGenres.map(function(g){return g&&(typeof g==='string'?g:g.name);}).filter(Boolean).slice(0,2);
        var length=r>0?(tv?'серия ':'')+(r>=60?Math.floor(r/60)+' ч ':'')+(r%60?r%60+' мин':''):'';
        return [m.year,m.type,genres.join(', '),length.trim(),ruCertificate(d)].filter(Boolean).join('   ·   ');
    }
    function youtubeKey(videos){
        var list=(videos&&Array.isArray(videos.results)?videos.results:[]).filter(function(x){
            return x && x.site==='YouTube' && x.type==='Trailer' && /^[a-zA-Z0-9_-]{11}$/.test(x.key);
        });
        function rank(v){return (v.iso_639_1==='ru'?2:0)+(v.official?1:0);}
        list.sort(function(a,b){return rank(b)-rank(a);});
        return list.length?list[0].key:'';
    }
    function openTrailer(c,active){
        function launch(key){
            if(!active())return;
            if(!key)return notify('Для этой карточки в TMDB нет доступного трейлера');
            var url='https://www.youtube.com/watch?v='+key;
            // После сетевого запроса браузеру требуется новое действие пользователя.
            function open(){
                if(!active())return;
                try {
                    var tab=window.open(url,'_blank');
                    if(tab){try{tab.opener=null;}catch(e){}return;}
                }catch(e){}
                notify('Не удалось открыть YouTube. Проверьте разрешение на открытие ссылок');
            }
            menu(titleOf(c),[{title:'Открыть трейлер на YouTube',play:true},{title:'Отмена'}],function(x){if(x.play)open();});
        }
        enrich(c,function(d){
            if(!active())return;
            var key=youtubeKey(d.videos);
            if(key)return launch(key);
            request(kind(c)+'/'+c.id+'/videos?language=en-US',function(v){launch(youtubeKey(v));},function(){if(active())notify('Не удалось запросить трейлер');},true);
        });
    }
    function rememberLogo(id,path){
        if(!path)return;
        logos[id]={path:path,time:Date.now()};save(LOGO_KEY,logos);
    }
    function brandLogo(c,el,alive){
        function show(path){
            if(!path||!alive())return;
            var img=$('<img class="rus-brand-logo" alt="">');
            img.on('load',function(){if(alive())el.addClass('rus-logo-ready');});
            img.on('error',function(){img.remove();});
            el.append(img);img.attr('src',imageUrl(path,'w185'));
        }
        var record=logos[c.id];
        if(record&&Date.now()-record.time<6048e5)return show(record.path);
        if(c.noNetwork||lightMode())return;
        if(logoWait[c.id])return logoWait[c.id].push(show);
        logoWait[c.id]=[show];
        function finish(res){
            var path=res&&res.logo_path;
            if(path)rememberLogo(c.id,path);
            var fns=logoWait[c.id];delete logoWait[c.id];fns.forEach(function(f){f(path);});
        }
        request('network/'+c.id,finish,function(){finish(null);});
    }
    function blendArtwork(target,path,size,alive){
        if(!target||!target.length)return;
        var node=target[0];
        if(node.rusPath===path)return;
        node.rusPath=path;
        var serial=node.rusSerial=(node.rusSerial||0)+1;
        if(!path){target.empty();return;}
        var img=$(document.createElement('img')).addClass('rus-backdrop').attr('alt','');
        img.on('load',function(){
            if(!alive()||node.rusSerial!==serial)return;
            var old=target.children();
            target.append(img);
            if(lightMode()){img.addClass('visible');old.remove();return;}
            setTimeout(function(){if(alive()&&node.rusSerial===serial)img.addClass('visible');},20);
            setTimeout(function(){old.remove();},580);
        });
        img.on('error',function(){if(alive()&&node.rusSerial===serial){target.empty();node.rusPath='';}});
        img.attr('src',imageUrl(path,size));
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
                tiles=tiles.filter(function(tile){return !tile.card || allowed(tile.card,key==='continue'||key==='episodes'||key==='resume'||key==='next'||key==='tracking');});
                var heading=caption(key);
                if(key==='because'&&personal.reason&&!allowed(personal.reason,true))tiles=[];
                if(key==='because'&&personal.reason){
                    var fromHistory=personal.history.some(function(c){return cardKey(c)===cardKey(personal.reason);});
                    heading=(fromHistory?'Потому что вы смотрели «':'Похоже на «')+titleOf(personal.reason)+'»';
                }
                if(key.indexOf('top')===0&&tiles.length<10)heading=({topfilm:'Лучшие фильмы',toptv:'Лучшие сериалы',topmonth:'Лучшие новинки месяца'})[key];
                var item={key:key,title:heading,tiles:tiles};
                if(key==='premieres')item.week=week;
                if(key==='fresh')item.note='За последние 7 дней';
                if(key==='trend')item.note='Российские по языку · тренды TMDB за неделю';
                if(key==='gems')item.note='7,5+ · от 15 до 200 оценок';
                if(key==='tracking')item.note='Даты по TMDB';
                if(key==='recommend'&&personal.taste&&personal.taste.length)item.note=personal.taste.slice(0,3).join(' · ');
                list.push(item);
            }
        }

        var active=sectionOn('resume')?resumeTiles():[], activeIds={};
        active.forEach(function(tile){activeIds[cardKey(tile.card)]=true;});
        section('resume',active);
        section('next',(personal.next||[]).filter(function(t){return t.ep&&episodeVisible(t.ep)&&progressOf(t.card,t.ep.episode)<95;}));
        section('tracking',watchTiles().concat([{title:'Мои премьеры',sub:'Добавить через меню фильма или сериала',icon:'calendar',watchHelp:true,c1:'#223d48',c2:'#345c6a'}]));
        section('trend',(personal.trend||[]).slice(0,12).map(function(c){return cardTile(c);}));
        section('gems',(personal.gems||[]).slice(0,12).map(function(c){return cardTile(c);}));
        section('actors',actorTiles().concat([{title:'Добавить актёра',sub:'Через меню фильма или сериала',icon:'star',actorHelp:true,c1:'#223347',c2:'#3c5b6c'}]));
        section('yearbest',yearTiles());
        section('continue',personal.history.filter(function(c){return !activeIds[cardKey(c)];}).map(function(c){return cardTile(c);}));
        var week=calendarModel(personal);
        section('premieres',week.tiles);
        var fresh=freshTiles(personal.episodes);
        var modes=program(personal.episodes,personal.calendarMode||'all').filter(episodeVisible);
        if(sectionOn('fresh')&&!personal.calendarMode){
            var displayed={};fresh.forEach(function(t){displayed[t.ep.id]=true;});
            modes=modes.filter(function(e){return !displayed[e.id];});
        }
        var episodeTiles=modes.map(episodeTile);
        if(personal.calendarTotal>personal.calendarCount){
            var moreShows={title:'Ещё сериалы',sub:'Проверено '+personal.calendarCount+' из '+personal.calendarTotal,
                moreShows:true,icon:'series',c1:'#1e3341',c2:'#35647c'};
            (sectionOn('episodes')?episodeTiles:fresh).push(moreShows);
        }
        section('fresh',fresh);
        var hint='Сегодня, завтра, неделя';
        if(personal.calendarLoading)hint='Загружаем даты…';
        else if(personal.calendarErrors)hint='Часть дат недоступна';
        else if(personal.calendarCount===0)hint='Добавьте сериал в избранное';
        else if(!modes.length&&!personal.calendarMode&&fresh.length)hint='Новые серии в отдельной ленте';
        else if(!modes.length)hint='Нет серий на эти даты';
        episodeTiles.unshift({title:personal.calendarLabel||'Расписание',sub:hint,calendarAction:true,icon:'calendar',c1:'#1e3341',c2:'#35647c'});
        if(!modes.length){
            episodeTiles.push({title:'Серии недели',sub:'Все российские сериалы',icon:'series',noSort:true,noCover:true,
                url:regularUrl('discover/tv?'+RU+'&air_date.gte='+t+'&air_date.lte='+daysAhead(6)+'&sort_by=popularity.desc'),c1:'#243051',c2:'#594a86'});
            episodeTiles.push({title:'Скоро премьера',sub:'Новые сериалы',icon:'clock',noSort:true,noCover:true,url:feedUrl('soontv'),c1:'#2f4655',c2:'#316560'});
        }
        section('episodes',episodeTiles);
        section('moods',moodTiles());
        ['topfilm','toptv','topmonth'].forEach(function(k){
            var ranked=topCards(personal[k]||[],k);
            section(k,ranked.map(function(c,n){var t=cardTile(c);t.rank=n+1;return t;}));
        });
        var recs=personal.recommend.map(function(c){return cardTile(c);});
        recs.push({title:'Любимые жанры',sub:recs.length?'Изменить подборку':'Настроить рекомендации',
            genreAction:true,icon:'heart',more:recs.length>0,c1:'#352337',c2:'#764254'});
        section('recommend',recs);
        section('because',(personal.related||[]).map(function(c){return cardTile(c);}));
        section('soviet',(personal.soviet||[]).filter(function(c){return !isAnimatedCard(c);}).slice(0,12).map(function(c){return cardTile(c);}).concat([{title:'Весь каталог',sub:'Советское кино',more:!!(personal.soviet||[]).length,noCover:true,noSort:true,url:curatedUrl('soviet'),icon:'film',c1:'#622929',c2:'#9a4a35'}]));
        section('seasonal',seasonalTiles());

        ['popularmovies','populartv','newmovies','newtv','soontv'].forEach(function (key) {
            var cards = (personal[key] || []).map(function (c) {
                return key==='soontv'?premiereTile(c,c.first_air_date):cardTile(c);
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
            { title:'Мой экран', sub:'Порядок, избранное, PIN', icon:'list', customizeAction:true, c1:'#3c3444', c2:'#645572' },
            { title:'Умный подбор', sub:'Жанр, год, рейтинг, длительность', icon:'search', action:openFilters, c1:'#24344a', c2:'#496484' }
        ]);

        var soon = personal.soon.map(function (c) {
            return premiereTile(c,c.release_date);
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
                service: c.id, noCover: true, url: cinemaSeriesUrl(c, 'popular'), c1: c.c1, c2: c.c2, light: c.light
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

        var sequence=order();
        var used={}, matchTaste=tasteProfile();
        ['recommend','because','trend','gems'].forEach(function(key){
            var row=list.filter(function(r){return r.key===key;})[0];if(!row)return;
            row.tiles=row.tiles.filter(function(t){
                if(!t.card)return true;
                var id=cardKey(t.card);
                if(opt('rus21_dedup',true)&&used[id])return false;
                used[id]=true;
                if(key==='recommend'||key==='because')t.match=matchScore(t.card,matchTaste);
                return true;
            });
        });
        return list.sort(function(a,b){return sequence.indexOf(a.key)-sequence.indexOf(b.key);});
    }


    function compactCard(c){
        var out={id:c.id,media_type:kind(c),source:'tmdb'};
        ['title','name','original_title','original_name','original_language','poster_path','backdrop_path','release_date','first_air_date','vote_average','vote_count','overview','adult','genre_ids','genres'].forEach(function(k){
            if(c[k]!==undefined)out[k]=c[k];
        });
        return out;
    }
    function matchScore(c,p){
        p=p||tasteProfile();var ids=p.ids(isTvCard(c)), actual=genreIds(c);
        if(!ids.length||!actual.length)return null;
        return Math.round(100*ids.filter(function(id){return actual.indexOf(id)>=0;}).length/ids.length);
    }
    function premiumCacheGet(key){var r=premiumCache[key];return r&&Date.now()-r.time<1800000?r.items:null;}
    function premiumCachePut(key,items){
        if(Object.keys(premiumCache).length>=24&&!premiumCache[key])delete premiumCache[Object.keys(premiumCache)[0]];
        premiumCache[key]={time:Date.now(),items:items};
    }
    var premiumCache={};
    function premiumList(url,done,direct,type){
        var hit=premiumCacheGet(url);
        if(hit)return done(hit);
        function complete(json){
            if(!json||!Array.isArray(json.results))return done([]);
            var items=cleanCards(json.results.map(function(c){
                if(!c)return c;
                if(type&&!c.media_type){var copy={};Object.keys(c).forEach(function(k){copy[k]=c[k];});copy.media_type=type;return copy;}
                return c;
            })).filter(function(c){return c.original_language==='ru'&&!c.adult;});
            premiumCachePut(url,items);done(items);
        }
        if(direct)request(url,complete,function(){done([]);});
        else listOf({url:url},complete,function(){done([]);});
    }
    function premiumMixed(key,done){
        var pages=key==='trend'&&!lightMode()?3:1,out=[],pending=2*pages;
        ['movie','tv'].forEach(function(type){
            var field=type==='tv'?'first_air_date':'primary_release_date';
            var url=key==='trend'?'trending/'+type+'/week?language=ru-RU':
                'discover/'+type+'?'+RU+'&include_adult=false&'+field+'.lte='+fmt(new Date())+'&vote_average.gte=7.5&vote_count.gte=15&vote_count.lte=200&sort_by=vote_average.desc';
            for(var page=1;page<=pages;page++)premiumList(url+'&page='+page,function(items){
                out=out.concat(items.filter(function(c){
                    var date=premiereDate(c);
                    return date&&date<=fmt(new Date())&&!isAnimatedCard(c)&&(key!=='gems'||Number(c.vote_average)>=7.5&&Number(c.vote_count)>=15&&Number(c.vote_count)<=200);
                }));
                if(!--pending)done(cleanCards(out).sort(function(a,b){
                    return key==='trend'?Number(b.popularity||0)-Number(a.popularity||0):Number(b.vote_average)-Number(a.vote_average)||Number(b.vote_count)-Number(a.vote_count);
                }));
            },true,type);
        });
    }
    function nextCards(done){
        var items=Object.keys(lastCompleted).map(function(k){return lastCompleted[k];}).filter(function(v){
            return allowed(v.card,true)&&!isSeen(v.card)&&!stopped[cardKey(v.card)];
        }).sort(function(a,b){return b.updated-a.updated;}).slice(0,lightMode()?3:6),left=items.length,result=[];
        if(!left)return done([]);
        function finish(){if(!--left)done(result);}
        items.forEach(function(v){
            var c=v.card, ep=v.ep, today=fmt(new Date());
            function season(n,callback){
                var key='season:'+c.id+':'+n, hit=premiumCacheGet(key);
                if(hit)return callback(hit);
                request('tv/'+c.id+'/season/'+n+'?language=ru-RU',function(json){
                    var list=json&&Array.isArray(json.episodes)?json.episodes:null;
                    if(list)premiumCachePut(key,list);callback(list);
                },function(){callback(null);});
            }
            function offer(e){
                if(e&&e.air_date&&e.air_date<=today&&e.season_number>0&&e.episode_number>0&&
                    progressOf(c,e)<95&&episodeMarks.indexOf(episodeId(c,e))<0){
                    var t=cardTile(c,'Сезон '+e.season_number+' · Серия '+e.episode_number);
                    t.ep={episode:e,progress:progressOf(c,e),id:episodeId(c,e),card:c,date:e.air_date};t.tag='Следующая серия';
                    result.push(t);
                }
                finish();
            }
            season(ep.season_number,function(list){
                if(!list||!list.length)return finish();
                var ordered=list.filter(function(e){return e&&e.season_number===ep.season_number&&e.episode_number>ep.episode_number;})
                    .sort(function(a,b){return a.episode_number-b.episode_number;});
                // Предлагаем только непосредственно следующую серию, не прыгаем через неизвестные эпизоды.
                var next=ordered[0];
                if(next)return next.episode_number===ep.episode_number+1?offer(next):finish();
                if(!list.some(function(e){return e.episode_number===ep.episode_number;}))return finish();
                request('tv/'+c.id+'?language=ru-RU',function(info){
                    var exists=info&&Array.isArray(info.seasons)&&info.seasons.some(function(s){
                        return s.season_number===ep.season_number+1&&s.air_date&&s.air_date<=today;
                    });
                    if(!exists)return finish();
                    season(ep.season_number+1,function(episodes){
                        offer((episodes||[]).filter(function(e){return e.episode_number===1;})[0]);
                    });
                },finish);
            });
        });
    }
    function watchList(){return readObject(WATCH_KEY,{});}
    function watchTiles(){
        var watches=watchList();
        return Object.keys(watches).map(function(k){var w=watches[k],c=w.card;
            if(!c||!allowed(c,true))return null;
            var t=cardTile(c,w.status==='released'?'Премьера состоялась':w.date?'Ожидается '+humanDate(w.date):'Дата уточняется');
            t.tag=w.status==='released'?'Вышло по расписанию':w.date?whenText(w.date):'Жду премьеру';
            return t;
        }).filter(Boolean);
    }
    function updateWatches(done){
        var watches=watchList(), keys=Object.keys(watches).slice(0,12),left=keys.length,updated={},activeProfile=profile,today=fmt(new Date());
        if(!left)return done();
        function finish(){
            if(--left)return;
            if(activeProfile!==profile)return;
            var current=watchList(), notices=[];
            Object.keys(updated).forEach(function(k){
                if(!current[k]||current[k].added!==updated[k].added)return;
                if(updated[k].status==='released'&&!current[k].notified){
                    notices.push(titleOf(updated[k].card));updated[k].notified=true;
                }
                current[k]=updated[k];
            });
            if(save(WATCH_KEY,current)&&notices.length&&opt('rus21_notify',true))notify('Премьера по TMDB: '+notices.join(', '));
            done();
        }
        keys.forEach(function(k){
            var w=watches[k];if(!w||!w.card||w.status==='released')return finish();
            var c=w.card;
            request(kind(c)+'/'+c.id+'?language=ru-RU'+(isTvCard(c)?'':'&append_to_response=release_dates'),function(info){
                if(!info||!info.id)return finish();
                var dates=[];
                if(isTvCard(c)){
                    if(w.season>0){
                        (info.seasons||[]).forEach(function(s){if(s.season_number===w.season&&s.air_date)dates.push(s.air_date);});
                    }else if(info.first_air_date)dates.push(info.first_air_date);
                }else{
                    var regions=(info.release_dates||{}).results||[];
                    regions.filter(function(r){return r.iso_3166_1==='RU';}).forEach(function(r){
                        (r.release_dates||[]).forEach(function(d){if((d.type===2||d.type===3||d.type===4)&&d.release_date)dates.push(d.release_date.slice(0,10));});
                    });
                }
                dates=dates.filter(function(d){return /^\d{4}-\d{2}-\d{2}$/.test(d);}).sort();
                var date=dates.filter(function(d){return d>=fmt(new Date(w.added));})[0]||'', item={card:w.card,added:w.added,season:w.season,date:date,notified:w.notified,status:date&&date<=today?'released':'waiting'};
                updated[k]=item;finish();
            },finish);
        });
    }
    function actorList(){return readObject(ACTOR_KEY,[]);}
    function actorTiles(){
        return actorList().map(function(a){return {title:a.name,sub:'Фильмография',icon:'star',actor:a,c1:'#233345',c2:'#4a596c'};});
    }
    function actorWorks(a,done){
        request('person/'+a.id+'/combined_credits?language=ru-RU',function(d){
            done(cleanCards(d&&d.cast).filter(function(c){return (kind(c)==='movie'||kind(c)==='tv')&&c.original_language==='ru'&&allowed(c,false);})
                .sort(function(a,b){return Number(b.popularity||0)-Number(a.popularity||0);}).slice(0,50));
        },function(){done([]);});
    }
    function movieYearUrl(y){return regularUrl('discover/movie?'+RU+'&include_adult=false&primary_release_year='+y+'&primary_release_date.lte='+fmt(new Date())+'&vote_count.gte=20&sort_by=vote_average.desc');}
    function yearTiles(){
        var y=new Date().getFullYear(),r=[];
        for(var i=0;i<12;i++)r.push({title:String(y-i),sub:'Высокие оценки TMDB',icon:'star',noSort:true,noCover:true,url:movieYearUrl(y-i),c1:'#263749',c2:'#3f6473'});
        return r;
    }
    function localStats(){
        var list=cleanCards(favoriteCards(['viewed']).concat(knownHistory.filter(function(c){return isSeen(c);})));
        list=list.filter(function(c){return isSeen(c);});
        var genres={},seconds=0;
        Object.keys(viewingRoads).forEach(function(k){
            var road=viewingRoads[k],time=Number(road.time||road.position||0);
            if(time>0&&isFinite(time))seconds+=time;
        });
        list.forEach(function(c){genreIds(c).forEach(function(id){genres[id]=(genres[id]||0)+1;});});
        return {films:list.filter(function(c){return !isTvCard(c);}).length,series:list.filter(isTvCard).length,books:favoriteCards(['book']).length,
            resume:resumeTiles().length,minutes:Math.floor(seconds/60),genres:Object.keys(genres).sort(function(a,b){return genres[b]-genres[a];}).slice(0,3).map(function(id){
                return interests.filter(function(g){return g[0]===Number(id)||g[2]===Number(id);})[0];
            }).filter(Boolean).map(function(g){return g[1];})};
    }
    function logoPath(info){
        var a=info&&info.images&&info.images.logos;
        if(!Array.isArray(a))return '';
        return (a.filter(function(l){return l&&l.iso_639_1==='ru'&&l.aspect_ratio>=1.5&&l.file_path&&/^\/[a-zA-Z0-9_.-]+\.png$/i.test(l.file_path);})
            .sort(function(a,b){return (b.vote_count||0)-(a.vote_count||0)||b.width-a.width;})[0]||{}).file_path||'';
    }
    function chooseEvening(cards,count,excluded){
        var seen={}, pool=cleanCards(cards).filter(function(c){
            if(isTvCard(c)||isAnimatedCard(c)||!validFeedCard(c)||!allowed(c,false)||isSeen(c)||Number(c.vote_average)<7||Number(c.vote_count)<10||
                !premiereDate(c)||premiereDate(c)>fmt(new Date())||(excluded||[]).indexOf(cardKey(c))>=0)return false;
            if(knownHistory.some(function(h){return cardKey(h)===cardKey(c);}))return false;
            return true;
        });
        var p=tasteProfile();
        pool.sort(function(a,b){return p.bonus(b)-p.bonus(a)||Number(b.vote_average)-Number(a.vote_average);});
        var result=[];
        while(pool.length&&result.length<count){
            var pick=pool.splice(Math.floor(Math.random()*Math.min(5,pool.length)),1)[0];
            if(!seen[cardKey(pick)]){seen[cardKey(pick)]=true;result.push(pick);}
        }
        return result;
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
            '.rus-menu__calendar .rus-premiere .rus-tile__name{min-height:2.24em}' +
            '.rus-menu__calendar .rus-premiere .rus-tile__sub{display:flex;align-items:center;margin-top:.58em;white-space:nowrap;line-height:1.28;opacity:1;font-size:.9em;color:#f6d69d}' +
            '.rus-menu__calendar .rus-premiere .rus-tile__sub i{display:flex;width:1em;height:1em;flex:none;margin-right:.46em}' +
            '.rus-premiere .rus-tile__sub svg{width:100%;height:100%}' +
            '.rus-premiere .rus-tile__placeholder-text{display:none}.rus-premiere .rus-tile__placeholder-icon{width:2.6em;height:2.6em;padding:.48em;margin-bottom:1.3em}' +
            '.rus-premiere .rus-tile__art{z-index:0}.rus-premiere .rus-tile__info{z-index:1}' +
            '.rus-countdown{position:absolute;z-index:1;left:.7em;bottom:.72em;white-space:nowrap;background:rgba(9,15,24,.88);color:#fff;font-size:.86em;font-weight:650;line-height:1.2;padding:.34em .67em;border-radius:1em}' +
            '.rus-menu__trouble{margin:.3em 0 1em;padding:1em 1.2em;border-radius:1em;background:rgba(255,80,80,.15)}' +
            '.rus-menu__trouble-text{font-size:1.2em;line-height:1.35;margin-bottom:.8em}' +
            '.rus-menu__retry{display:inline-block;padding:.5em 1.4em;border-radius:.6em;background:rgba(255,255,255,.15);font-size:1.1em}' +
            '.rus-menu__retry.focus{background:#fff;color:#000}' +
            // На телефоне ленты листаются горизонтальным жестом.
            '@media (max-width:720px){.rus-menu{padding:1em .8em 3em}' +
            '.rus-tile:not(.rus-tile--content):not(.rus-tile--more){width:11em;min-width:11em;height:7em;padding:.6em .7em}' +
            '.rus-tile__name{font-size:1.15em}.rus-tile__icon{width:1.8em;height:1.8em}' +
            '.rus-hero{height:17em}.rus-hero__content{max-width:95%;padding:1.05em}.rus-hero__title{font-size:1.9em}.rus-hero__overview{font-size:.93em}.rus-hero__cta{margin-top:.65em;padding:.5em .8em}}';

        css += ".rus-frame{position:relative;isolation:isolate;color:#f8f6f1;background:#0d1119;min-height:100%}" +
            ".rus-ambient{position:absolute;z-index:-1;top:0;left:0;bottom:0;right:0;overflow:hidden;pointer-events:none;opacity:.29}" +
            ".rus-ambient:after{content:\"\";position:absolute;inset:0;left:0;right:0;top:0;bottom:0;background:linear-gradient(180deg,rgba(13,17,25,.35),rgba(13,17,25,.87))}" +
            ".rus-backdrop{display:block;width:100%;height:100%;object-fit:cover;object-position:55% 40%;position:absolute;left:0;top:0;opacity:0;transition:opacity .52s ease}" +
            ".rus-backdrop.visible{opacity:1}" +
            ".rus-menu .rus-hero{height:22.4em;background:linear-gradient(125deg,#181e2e,#38394b);display:block;border:0;border-radius:1em;box-shadow:0 .7em 1.8em #06090f42}" +
            ".rus-menu .rus-hero__art{overflow:hidden;-webkit-mask-image:linear-gradient(to right,transparent,#000 37%);mask-image:linear-gradient(to right,transparent,#000 37%)}" +
            ".rus-hero__art .rus-backdrop{object-position:50% 18%}" +
            ".rus-menu .rus-hero__shade{background:linear-gradient(90deg,rgba(10,15,24,.98),rgba(10,15,24,.94) 27%,rgba(10,15,24,.66) 46%,rgba(10,15,24,.04) 84%),linear-gradient(0deg,#0c121ee6,transparent 58%)}" +
            ".rus-menu.rus-has-hero{padding-top:.62em}" +
            ".rus-hero .rus-hero__content{position:absolute;bottom:5.7em;left:0;padding:0 2.25em;max-width:71%;width:48em}" +
            ".rus-hero .rus-hero__eyebrow{display:flex;align-items:center;font-size:.81em;letter-spacing:.13em;text-transform:uppercase;margin-bottom:.88em;color:#ffda99}" +
            ".rus-hero__eyebrow:before{content:\"\";width:1.9em;height:2px;margin-right:.8em;background:#f8cf87}" +
            ".rus-hero .rus-hero__title{font-size:2.82em;line-height:1.06;font-weight:800;letter-spacing:-.03em}" +
            ".rus-hero .rus-hero__meta{display:flex;align-items:center;flex-wrap:wrap;font-size:1em;color:#edeff4;margin:.68em 0;line-height:1.35}" +
            ".rus-hero__score{font-weight:750;margin-right:.8em;padding:.14em .48em;border-radius:.32em;font-size:.92em;white-space:nowrap}" +
            ".rus-hero__score:empty{display:none}" +
            ".rus-hero .rus-hero__overview{font-size:1em;color:#d0d5df;max-width:35em}" +
            ".rus-hero .rus-actions{position:absolute;bottom:1.22em;left:2em;width:calc(100% - 13em);margin:0;padding:.28em;align-items:center}" +
            ".rus-button{box-sizing:border-box;display:flex;align-items:center;justify-content:center;flex:0 0 auto;min-height:2.95em;line-height:1;font-size:1em;border-radius:.6em;margin-right:.54em;padding:.65em 1.02em;color:#fff;background:rgba(60,70,88,.84);border:2px solid transparent;font-weight:650;transition:background .16s}" +
            ".rus-button i{display:flex;width:1.2em;height:1.2em;align-items:center;justify-content:center}" +
            ".rus-button i svg{width:100%;height:100%}" +
            ".rus-button span{margin-left:.55em}" +
            ".rus-button.rus-primary{background:#f5ce92;color:#1b1920}" +
            ".rus-button.rus-round{border-radius:50%;width:2.95em;padding:0}" +
            ".rus-round span{display:none}" +
            ".rus-button.focus{border-color:#fff;box-shadow:0 0 0 .11em #eac68c;background:#fff2d6;color:#181d25}" +
            ".rus-dots{position:absolute;right:2.25em;bottom:2.78em;display:flex;align-items:center}" +
            ".rus-dots i{border-radius:.5em;width:.43em;height:.43em;background:#fff8;margin-left:.42em}" +
            ".rus-dots .current{width:1.65em;background:#f9d69f;transition:width .25s}" +
            ".rus-frame [data-tone=\"emerald\"]{background:#00624b;color:#e3fff4}" +
            ".rus-frame [data-tone=\"green\"]{background:#38642c;color:#f0ffda}" +
            ".rus-frame [data-tone=\"gold\"]{background:#efc55b;color:#2d2209}" +
            ".rus-frame [data-tone=\"orange\"]{background:#c05619;color:#fff8f1}" +
            ".rus-frame [data-tone=\"red\"]{background:#a3233a;color:#fffafa}" +
            ".rus-tile__progress{z-index:2;position:absolute;left:0;right:0;bottom:0;height:.25em;background:#0009}" +
            ".rus-tile__progress i{display:block;height:100%;background:#ffcf80}" +
            ".rus-tile .rus-seen{z-index:2;position:absolute;top:.52em;right:.4em;font-size:.8em;color:white;background:#101722d9;padding:.16em .4em;border-radius:.35em}" +
            ".rus-menu .rus-mood{width:12.4em;min-width:12.4em;height:7.45em;padding:.85em;border-radius:.8em}" +
            ".rus-mood .rus-tile__bar,.rus-brand .rus-tile__bar,.rus-brand .rus-tile__icon{display:none}" +
            ".rus-mood .rus-tile__icon{top:.68em;left:.88em;opacity:.97;width:1.73em;height:1.73em}" +
            ".rus-mood .rus-tile__name{font-size:1.16em}.rus-menu .rus-tile.rus-mood{min-height:7.45em}" +
            ".rus-mood .rus-tile__sub{font-size:.84em}" +
            ".rus-brand{justify-content:center;align-items:center;text-align:center}" +
            ".rus-brand .rus-tile__name{font-size:1.68em;letter-spacing:-.045em}" +
            ".rus-brand-logo{display:block;position:absolute;max-width:76%;max-height:44%;width:auto;height:auto;left:50%;top:39%;transform:translate(-50%,-50%);border-radius:.35em;object-fit:contain;opacity:0}" +
            ".rus-logo-ready .rus-brand-logo{opacity:1}" +
            ".rus-logo-ready .rus-tile__name,.rus-logo-ready .rus-shop-name{display:none}" +
            ".rus-brand.rus-logo-ready .rus-tile__info{position:absolute;left:0;right:0;bottom:.62em;display:flex;justify-content:center;align-items:center}" +
            ".rus-menu .rus-brand .rus-tile__sub{opacity:1;font-weight:600;line-height:1.24;font-size:.86em}" +
            ".rus-brand.rus-logo-ready:not(.rus-tile--light) .rus-tile__sub{background:rgba(8,11,21,.58);color:#fff;display:inline-block;padding:.28em .7em;border-radius:1em}" +
            ".rus-shop{height:8em;display:flex;align-items:center;justify-content:center;position:relative;border-radius:.8em}" +
            ".rus-shop-name{font-weight:850;font-size:2.1em}" +
            ".rus-shop .rus-brand-logo{top:50%;max-height:68%}" +
            ".rus-menu .rus-ranked{position:relative;overflow:visible;margin-left:3.72em;margin-right:.85em}" +
            ".rus-menu .rus-ranked.rus-double{margin-left:5.12em;margin-right:.3em}" +
            ".rus-ranked .rus-tile__art{overflow:hidden;border-radius:.5em .5em 0 0}" +
            ".rus-rank{position:absolute;left:-3.86em;top:0;width:3.46em;height:"+Math.round(pw*1.5*10)/10+"em;display:flex;align-items:center;justify-content:center;pointer-events:none;color:#27344a}" +
            ".rus-rank span{font:800 5.25em/1 Arial,sans-serif;font-variant-numeric:tabular-nums;-webkit-text-stroke:.022em #bcc9da;color:#27344a}" +
            ".rus-double .rus-rank{left:-5.23em;width:4.82em}.rus-double .rus-rank span{font-size:4.05em;letter-spacing:-.047em}" +
            ".rus-ranked.focus .rus-rank span{-webkit-text-stroke-color:#f8ce86;color:#553d22}" +
            "@supports not (-webkit-text-stroke:1px black){.rus-rank span{color:#c3d0e0}.rus-ranked.focus .rus-rank span{color:#f8ce86}}" +
            ".rus-menu .rus-top-heading{display:flex;align-items:baseline;flex-wrap:wrap}" +
            ".rus-top-info{font-size:.54em;letter-spacing:0;font-weight:500;color:#b1bfce;margin:.28em 0 0 .45em;padding-left:.7em;border-left:1px solid #546173;line-height:1.15}" +
            "@media(max-width:740px){.rus-menu .rus-top-info{margin-left:0;flex-basis:100%;padding:0;border-left:0;font-size:.62em}}" +
            ".rus-menu__calendar .rus-tile.rus-schedule{width:11.2em;min-width:11.2em;align-self:stretch;min-height:8.6em;height:auto;justify-content:center;text-align:center}" +
            ".rus-schedule .rus-tile__name{font-size:1.15em}" +
            ".rus-schedule .rus-tile__icon{position:static;align-self:center;margin-bottom:.6em}" +
            ".rus-schedule .rus-tile__sub{font-size:.85em}" +
            ".rus-menu .rus-locked{min-height:12em;height:auto;width:100%;align-items:center;justify-content:center;text-align:center;background:#202d41}" +
            ".rus-locked .rus-tile__icon{position:static;margin-bottom:1em}" +
            ".rus-lite .rus-backdrop,.rus-lite .rus-button,.rus-lite .rus-dots i{transition:none!important}" +
            ".rus-lite .rus-ambient{display:none}" +
            ".rus-hero .rus-actions .rus-button:last-child{margin-right:0}" +
            ".rus-button.rus-settings{border-radius:.6em;padding:.6em .95em;width:auto}.rus-settings span{display:inline}" +
            ".rus-medium .rus-dots{bottom:auto;top:1.2em;right:1.4em}.rus-medium .rus-actions{width:calc(100% - 2.4em);left:1.2em}" +
            ".rus-medium .rus-settings span,.rus-narrow .rus-fav span,.rus-compact .rus-trailer span{display:none}" +
            ".rus-medium .rus-settings,.rus-narrow .rus-fav,.rus-compact .rus-trailer{width:2.95em;padding:0}" +
            ".rus-narrow .rus-hero__content{max-width:100%;padding:0 1.4em}.rus-narrow .rus-hero__title{font-size:2.05em}" +
            ".rus-narrow .rus-actions{font-size:.87em;left:.85em;width:calc(100% - 1.7em)}" +
            ".rus-narrow .rus-button{margin-right:.35em}.rus-narrow .rus-hero__meta{font-size:.9em}" +
            ".rus-compact .rus-hero__title{font-size:1.72em}.rus-compact .rus-hero__content{padding:0 .94em;bottom:4.7em}" +
            ".rus-compact .rus-hero__meta{font-size:.82em}.rus-compact .rus-actions{font-size:.82em;left:.45em;width:calc(100% - .9em)}" +
            ".rus-compact .rus-primary{padding:0 .65em}.rus-compact .rus-primary i{display:none}.rus-compact .rus-primary span{margin-left:0}" +
            ".rus-hero .rus-meta-text{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%}" +
            ".rus-frame .rus-hero__score{flex:none}.rus-frame .rus-hero__meta{flex-wrap:nowrap}" +
            ".rus-no-choice .rus-dots{display:none}.rus-no-choice .rus-round:not(.rus-settings){opacity:.42}" +
            ".rus-menu__section .rus-brand{justify-content:center}.rus-menu .rus-locked{justify-content:center}" +
            ".rus-hero .rus-button{white-space:nowrap}" +
            ".rus-menu .rus-hero.rus-tiny .rus-actions{font-size:.76em;left:.35em;width:calc(100% - .7em);bottom:1.28em}" +
            ".rus-menu .rus-hero.rus-tiny .rus-button{margin-right:.22em;padding:0;width:2.86em;min-height:2.86em}" +
            ".rus-menu .rus-hero.rus-tiny .rus-primary{width:auto;padding:0 .54em}.rus-tiny .rus-hero__title{font-size:1.68em}" +
            ".rus-menu .rus-hero.rus-tiny .rus-hero__eyebrow{font-size:.68em}.rus-menu .rus-hero.rus-tiny .rus-hero__overview{font-size:.9em}" +
            "@media(max-width:980px){" +
            ".rus-hero .rus-hero__content{max-width:91%}" +
            ".rus-hero .rus-actions{left:1.2em;width:calc(100% - 2.4em)}" +
            ".rus-hero .rus-dots{bottom:auto;top:1.3em;right:1.45em}" +
            ".rus-hero .rus-hero__content{padding:0 1.45em}" +
            "}" +
            "@media(max-width:720px){" +
            ".rus-menu .rus-hero{height:20em}" +
            ".rus-hero .rus-hero__content{max-width:100%;bottom:5.1em;padding:0 1em}" +
            ".rus-hero .rus-hero__title{font-size:1.88em}" +
            ".rus-hero .rus-hero__meta{font-size:.88em;line-height:1.35}" +
            ".rus-hero .rus-hero__overview{font-size:.94em}" +
            ".rus-hero .rus-dots{bottom:auto;top:.8em;right:1em}" +
            ".rus-hero .rus-actions{font-size:.9em;bottom:.9em;left:.72em;width:calc(100% - 1.45em)}" +
            ".rus-button{padding:.52em .72em;margin-right:.35em}" +
            ".rus-fav span{display:none}.rus-fav{width:2.95em}" +
            ".rus-menu .rus-menu__title{font-size:1.32em}" +
            ".rus-menu .rus-menu__calendar .rus-tile.rus-schedule{height:auto;min-height:8em}" +
            "}" +
            "@media(prefers-reduced-motion:reduce){.rus-frame .rus-backdrop,.rus-button,.rus-dots i{transition:none!important}}";
        if(w===SIZES.s)css+='.rus-menu .rus-tile:not(.rus-tile--content):not(.rus-tile--more):not(.rus-mood):not(.rus-brand):not(.rus-locked){min-height:8.2em}'+
            '.rus-menu .rus-tile:not(.rus-tile--content):not(.rus-brand):not(.rus-mood) .rus-tile__name{font-size:1.15em}'+
            '.rus-menu .rus-tile:not(.rus-tile--content):not(.rus-brand) .rus-tile__sub{font-size:.84em}'+
            '.rus-menu .rus-tile:not(.rus-tile--content) .rus-tile__icon{height:1.65em;width:1.65em}';
        css+=".rus-frame .rus-ambient{opacity:.57;transition:opacity .42s ease}"+
            ".rus-frame .rus-ambient:after{background:linear-gradient(100deg,rgba(8,13,22,.86),rgba(8,13,22,.32) 68%),linear-gradient(0deg,#0d1119,rgba(13,17,25,.22) 70%)}"+
            ".rus-frame .rus-ambient .rus-backdrop{filter:blur(14px);transform:scale(1.09)}"+
            ".rus-frame .rus-ambient.rus-dim{opacity:0}"+
            ".rus-tile__progress{height:.3em;background:#0d121be0}"+
            ".rus-tile__progress i{background:linear-gradient(90deg,#ffb555,#ffe0a2)}"+
            ".rus-tile .rus-tag{position:absolute;left:.66em;bottom:.78em;z-index:2;padding:.34em .62em;color:#ffe4b2;background:rgba(9,14,24,.91);font-size:.82em;line-height:1.22;border-radius:.43em;font-weight:700;max-width:95%;box-sizing:border-box}"+
            ".rus-tile.rus-resume .rus-tag{display:flex;align-items:center;color:#fff4d8}"+
            ".rus-tile.rus-resume .rus-tag:before{content:\"\";margin:0 .5em 0 .1em;border-left:.62em solid #ffcf82;border-top:.4em solid transparent;border-bottom:.4em solid transparent}"+
            ".rus-frame .rus-menu__calendar .rus-tile.rus-resume .rus-tile__name{min-height:2.24em}"+
            ".rus-frame .rus-menu__calendar .rus-tile.rus-resume .rus-tile__sub{font-size:.84em;line-height:1.24}"+
            ".rus-frame .rus-tile--content .rus-tile__art{overflow:hidden}"+
            ".rus-frame .rus-tile--content .rus-tile__info{z-index:4}"+
            ".rus-frame .rus-tile.focus .rus-tile__info{border-radius:0 0 .42em .42em}"+
            ".rus-frame .rus-peek{display:none;pointer-events:none;position:absolute;left:0;right:0;bottom:0;padding:2.7em .64em .7em;background:linear-gradient(transparent,rgba(10,15,23,.9) 33%,#0a0f17);z-index:3;box-sizing:border-box}"+
            ".rus-frame .rus-tile.focus.rus-peeking .rus-peek{display:block;animation:rusPeekIn .22s ease-out}"+
            ".rus-frame .rus-tile.focus.rus-peeking .rus-tag,.rus-frame .rus-tile.focus.rus-peeking .rus-countdown,.rus-frame .rus-tile.focus.rus-peeking .rus-tile__placeholder-text{display:none}"+
            ".rus-frame .rus-tile.rus-peeking .rus-tile__progress{z-index:4}.rus-frame .rus-peeking .rus-tile__placeholder-icon{transform:translateY(-65%)}"+
            ".rus-peek strong,.rus-peek div{overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;overflow-wrap:break-word}"+
            ".rus-peek strong{font-size:.78em;line-height:1.25;color:#ffda99;-webkit-line-clamp:2}"+
            ".rus-peek div{margin-top:.31em;font-size:.83em;line-height:1.32;color:#fff;-webkit-line-clamp:4}"+
            ".rus-menu__calendar .rus-peek{padding-top:1.2em;background:linear-gradient(transparent,rgba(10,15,23,.93) 25%,#0a0f17)}"+
            ".rus-menu__calendar .rus-peek strong{-webkit-line-clamp:1}"+
            ".rus-menu__calendar .rus-peek div{-webkit-line-clamp:2}"+
            ".rus-peek div:empty,.rus-peek strong:empty{display:none}"+
            "@keyframes rusPeekIn{from{opacity:0;transform:translateY(.48em)}to{opacity:1;transform:translateY(0)}}"+
            ".rus-frame .rus-days{padding:.35em .24em .46em}"+
            ".rus-frame .rus-day{box-sizing:border-box;display:flex;align-items:center;justify-content:center;flex:0 0 auto;min-width:5.7em;border-radius:.75em;padding:.6em .84em;margin-right:.46em;border:.14em solid transparent;background:#1a2535;color:#e3eaf3;line-height:1.2;white-space:nowrap;position:relative;font-size:1em}"+
            ".rus-frame .rus-day strong{font-weight:750;font-size:.96em}"+
            ".rus-day span{color:#bac7d9;margin-left:.48em;font-size:.88em}"+
            ".rus-day i{display:block;position:absolute;bottom:.18em;left:50%;width:.28em;height:.28em;background:#ffd48d;border-radius:50%}"+
            ".rus-frame .rus-day.is-selected{background:#ffdaa0;color:#171c28}"+
            ".rus-day.is-selected i{background:#755624}"+
            ".rus-day.is-selected span{color:#372a1b}"+
            ".rus-frame .rus-day.focus{border-color:white;box-shadow:0 0 0 .1em #ffcd7b}"+
            ".rus-frame .rus-day.rus-week-shift{color:#f7d596;background:#2e2b2c;min-width:8.2em}"+
            ".rus-frame .rus-week-note{font-size:.96em;padding:.65em .24em;color:#c5cfdd;line-height:1.35}"+
            ".rus-frame .rus-day:last-child{margin-right:0}"+
            ".rus-frame.rus-lite .rus-peek{display:none}"+
            "@media (prefers-reduced-motion:reduce){.rus-frame .rus-tile.focus.rus-peeking .rus-peek{animation:none}.rus-frame .rus-ambient{transition:none}}"+
            "@media(max-width:720px){.rus-frame .rus-day{font-size:.89em;min-width:4.7em}.rus-day span{margin-left:.32em}}";
        css += '.rus-premium-nav{padding:.55em .25em 1.15em;gap:.55em;}.rus-premium-button{flex:none;display:flex;align-items:center;gap:.48em;background:#202a38;border:2px solid transparent;border-radius:.65em;padding:.58em .85em;font-weight:700;white-space:nowrap;}.rus-premium-button i{display:flex;width:1.3em;height:1.3em;}.rus-premium-button i svg{width:100%;height:100%;}.rus-premium-button.focus{border-color:#f7d79a;background:#313a46;}.rus-match{position:absolute;bottom:.45em;left:.45em;background:#19453f;color:#d8ffea;border-radius:.3em;padding:.2em .38em;font-size:.68em;font-weight:700;z-index:2;}.rus-actor-art{position:absolute;right:0;top:0;height:100%;width:48%;object-fit:cover;opacity:.8;pointer-events:none;}.rus-actor-photo .rus-tile__info{background:linear-gradient(90deg,#142531 0%,rgba(20,37,49,.87) 55%,transparent);}.rus-hero-logo{display:block;max-width:100%;max-height:1.35em;object-fit:contain;object-position:left center;filter:drop-shadow(0 2px 5px #0008);}';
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
                                var items = cleanCards(json && json.results).filter(function(c){return allowed(c,false);});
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

    var grantedShop=null;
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
        var hero = null, featured = null, feedSuccess=0, feedFailures=0;
        var focusTimers = [];

        // Картинку ставим, только когда плитка попала на экран, — бережём слабые телевизоры
        var observer = null;
        try {
            if (window.IntersectionObserver) {
                observer = new IntersectionObserver(function (entries) {
                    entries.forEach(function (en) {
                        if(en.isIntersecting||en.intersectionRatio>0)reveal(en.target);
                    });
                }, { rootMargin: lightMode()?'85px':'220px' });
            }
        } catch (e) {
            observer = null;
        }

        // На старом телевизоре без IntersectionObserver загружаем видимые карточки порциями.
        var lazyTimer=0, lazyBound=false;
        function reveal(node){
            if(!node||!node.rusShow||destroyed)return;
            var fn=node.rusShow;node.rusShow=null;
            if(observer)observer.unobserve(node);
            fn();
        }
        function checkScreen(){
            if(observer||lazyTimer||destroyed||!body[0].querySelectorAll)return;
            lazyTimer=setTimeout(function(){
                lazyTimer=0;
                if(!inPage())return;
                var all=body[0].querySelectorAll('.rus-tile'), visible=[], margin=lightMode()?55:150;
                for(var i=0;i<all.length;i++){
                    if(!all[i].rusShow)continue;
                    var r=all[i].getBoundingClientRect();
                    if(r.width&&r.bottom>=-margin&&r.top<window.innerHeight+margin&&r.right>=-margin&&r.left<window.innerWidth+margin)visible.push(all[i]);
                    if(visible.length===8)break;
                }
                visible.forEach(reveal);
                if(visible.length===8)checkScreen();
            },65);
        }
        function whenVisible(el, fn) {
            el[0].rusShow=fn;
            if(observer)observer.observe(el[0]);
            else if(!el[0].getBoundingClientRect)reveal(el[0]);
            else {
                if(!lazyBound&&html[0].addEventListener){
                    html[0].addEventListener('scroll',checkScreen,true);
                    if(window.addEventListener)window.addEventListener('resize',checkScreen);
                    lazyBound=true;
                }
                checkScreen();
            }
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
            var pad=5, left=node.offsetLeft, right=left+node.offsetWidth;
            // Учитываем реальную ширину номера, в том числе у десятой позиции.
            if(node.rusRank)left=Math.max(0,left+node.rusRank.offsetLeft);
            if(right-left+2*pad>row.clientWidth)left=node.offsetLeft;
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
            var heroFocus=hero&&hero[0].contains(last);
            if(heroFocus){
                clearQuick();lastHeroAction=Date.now();
                if(previewCard){
                    savedPreview='';previewCard=null;blendArtwork(bg,'','w780',alive);
                    paintHero(slides[slideIndex],false);
                }
            }else if(!locked)updatePreview(last.rusTile);
            scroll.update(heroFocus?hero:el,false);
            clearFocusTimers();
            var node = last;
            ensureTileVisible(node);
            if(node.rusTile&&node.rusTile.card)reveal(node);
            checkScreen();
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
                    if(destroyed||index>=paths.length)return;
                    var path=paths[index++];
                    img.attr('decoding','async').attr('src',imageUrl(path,calendar?(lightMode()?'w342':'w500'):(lightMode()?'w185':'w342')));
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


        var slides=[], slideIndex=0, slideTimer=0, previewTimer=0, heroSerial=0, lastHeroAction=0;
        var paused=false, savedPreview='', previewCard=null, runningPage=false, locked=false;
        var bg=$('<div class="rus-ambient" aria-hidden="true"></div>');
        html.addClass('rus-frame').append(bg);
        if(lightMode())html.addClass('rus-lite');
        function alive(){return !destroyed;}
        function inPage(){
            if(destroyed||paused)return false;
            try{
                var a=Lampa.Activity.active();
                return !a || a===object || !!(self.activity && a.activity===self.activity) ||
                    (a.component===COMPONENT && a.rus_service===object.rus_service && !!a.rus_kids===!!object.rus_kids);
            }catch(e){return true;}
        }
        var peekNode=null, peekTimer=0, fadeTimer=0;
        function clearQuick(){
            clearTimeout(previewTimer);clearTimeout(peekTimer);
            if(peekNode){$(peekNode).removeClass('rus-peeking').find('.rus-peek').remove();peekNode=null;}
        }
        function showQuick(node,tile,detail){
            if(!node||last!==node||!inPage()||!body[0].contains(node))return;
            var c=tile.card, d=detail||{}, meta=cardMeta(c);
            var genres=genreNames(c)||(Array.isArray(d.genres)?d.genres.map(function(g){return g&&g.name;}).filter(Boolean).slice(0,2).join(' · '):'');
            var line=genres||[meta.year,meta.type].filter(Boolean).join(' · ');
            if(tile.resume)line='Просмотрено '+tile.resume.pct+'%';
            else if(tile.tag||tile.countdown)line=tile.tag||tile.countdown;
            else if(tile.ep)line=tile.ep.progress?'Просмотрено '+tile.ep.progress+'%':genres||'Сериал';
            var desc=c.overview||d.overview||'';
            var el=$(node), panel=el.find('.rus-peek');
            if(!panel.length){
                panel=$('<div class="rus-peek"><strong></strong><div></div></div>');
                el.find('.rus-tile__art').append(panel);
            }
            panel.find('strong').text(line);
            panel.find('div').text(desc);
            peekNode=node;el.addClass('rus-peeking');
        }
        function updatePreview(tile) {
            clearQuick();
            var node=last, c=tile&&tile.card;
            var ambient=opt('rus_menu_posters',true)&&opt('rus_menu_preview',true)&&!lightMode();
            var quick=opt('rus_menu_quick',true)&&!lightMode();
            if(!ambient&&!quick)return;
            previewTimer=setTimeout(function(){
                if(!inPage()||last!==node)return;
                try{if(Lampa.Controller.enabled().name!=='content')return;}catch(e){}
                var path=ambient&&c&&(c.backdrop_path||c.poster_path)||'';
                if(c&&quick){
                    var cached=detailsCache[cardKey(c)];
                    showQuick(node,tile,cached&&cached.info);
                    if(!c.overview&&!cached)peekTimer=setTimeout(function(){
                        if(!inPage()||peekNode!==node)return;
                        enrich(c,function(d){if(peekNode===node)showQuick(node,tile,d);});
                    },550);
                }
                if(!ambient)return;
                if(!c&&!savedPreview&&!previewCard)return;
                if(c&&previewCard&&cardKey(c)===cardKey(previewCard)&&path===savedPreview)return;
                previewCard=c||null;savedPreview=path;
                clearTimeout(fadeTimer);
                if(path){
                    bg.removeClass('rus-dim');
                    blendArtwork(bg,path,'w780',alive);
                }else{
                    bg.addClass('rus-dim');
                    fadeTimer=setTimeout(function(){if(alive()&&!savedPreview)blendArtwork(bg,'','w780',alive);},460);
                }
                if(hero)paintHero(c||slides[slideIndex],!!c);
            },440);
        }
        function stopSlides(){clearTimeout(slideTimer);slideTimer=0;}
        function armSlides(){
            stopSlides();
            if(lightMode()||!hero||paused||!opt('rus_menu_rotate',true)||slides.length<2)return;
            slideTimer=setTimeout(function(){
                var ready=inPage()&&(!last||hero[0].contains(last));
                try{if(Lampa.Controller.enabled().name!=='content')ready=false;}catch(e){}
                if(ready&&(!last||last===hero.find('.rus-primary')[0])&&Date.now()-lastHeroAction>=11000)moveSlide(1);
                else armSlides();
            },12000);
        }
        function moveSlide(n){
            if(!slides.length)return notify('Пока нет других рекомендаций');
            slideIndex=(slideIndex+n+slides.length)%slides.length;
            paintHero(slides[slideIndex],false);armSlides();
        }
        function paintHero(c,preview){
            if(!hero||destroyed)return;
            var revision=++heroSerial;
            featured=c||null;
            var m=c?cardMeta(c):{};
            hero.find('.rus-hero__eyebrow').text(preview?'В фокусе':c?'Выбор на сегодня':'Русское кино и сериалы');
            hero.find('.rus-hero__title').text(c?titleOf(c):'Что посмотреть вечером?');
            var colors={28:'#2d2635',35:'#49342b',18:'#263648',10749:'#422c3e',53:'#293a3c',80:'#2a303e',878:'#282e4c',27:'#372a34'};
            hero.css('background',opt('rus21_palette',true)&&!lightMode()&&c?'linear-gradient(115deg,#10151e,'+(colors[genreIds(c)[0]]||'#263644')+')':'');
            hero.find('.rus-meta-text').text(c?heroMeta(c,{}):'');
            hero.find('.rus-hero__score').attr('data-tone',scoreClass(m.rating)).text(m.rating?'TMDB '+m.rating:'');
            hero.find('.rus-hero__overview').text(c?(c.overview||''):'Выберите настроение или подберите фильм по жанру и году.');
            hero.find('.rus-primary span').text(c?'Подробнее':'Подобрать');
            hero.find('.rus-primary').attr('aria-label',c?'Подробнее':'Подобрать');
            hero.find('.rus-trailer span').text(c?'Трейлер':'Удиви меня');
            hero.find('.rus-trailer').attr('aria-label',c?'Трейлер':'Удиви меня');
            if(c)hero.removeClass('rus-no-choice');else hero.addClass('rus-no-choice');
            hero.find('.rus-fav span').text(c?(isBook(c)?'В избранном':'В избранное'):'Избранное');
            var indicators=hero.find('.rus-dots');indicators.empty();
            slides.forEach(function(x,i){
                indicators.append($('<i></i>').addClass(!preview&&slideIndex===i?'current':'other'));
            });
            var path=c&&opt('rus_menu_posters',true)&&(c.backdrop_path||c.poster_path);
            blendArtwork(hero.find('.rus-hero__art'),path||'',preview||lightMode()?'w780':'w1280',alive);
            if(!c||preview)return;
            enrich(c,function(d){
                if(destroyed||revision!==heroSerial)return;
                hero.find('.rus-meta-text').text(heroMeta(c,d));
                var logo=opt('rus21_logos',true)&&opt('rus_menu_posters',true)&&!lightMode()?logoPath(d):'';
                if(logo){
                    var img=$('<img class="rus-hero-logo">').attr('alt',titleOf(c));
                    img.on('load',function(){if(!destroyed&&revision===heroSerial)hero.find('.rus-hero__title').empty().append(img);});
                    img.attr('src',imageUrl(logo,'w500'));
                }
                if(!c.overview&&d.overview)hero.find('.rus-hero__overview').text(d.overview);
            });
        }
        function updateHero(){
            if(!hero||destroyed)return;
            var previous=slides[slideIndex];
            slides=heroSlides(personal);
            slideIndex=0;
            if(previous)slides.forEach(function(x,n){if(cardKey(x)===cardKey(previous))slideIndex=n;});
            if(!previewCard||!allowed(previewCard,false)){
                previewCard=null;
                paintHero(slides[slideIndex],false);
            }
            armSlides();
        }
        function fitHero(){
            if(!hero||destroyed||!hero[0].clientWidth)return;
            var unit=parseFloat(window.getComputedStyle(hero[0]).fontSize)||16;
            var width=hero[0].clientWidth/unit;
            // Уменьшаем растяжение фона на широком экране, оставляя место слева для текста.
            var ratio=hero[0].clientHeight?hero[0].clientWidth/hero[0].clientHeight:1;
            var inset=Math.min(.36,Math.max(0,1-2.14/ratio));
            hero.find('.rus-hero__art').css('left',(inset*100).toFixed(2)+'%');
            function apply(name,active){if(active)hero.addClass(name);else hero.removeClass(name);}
            apply('rus-medium',width<62);apply('rus-narrow',width<45);apply('rus-compact',width<33);apply('rus-tiny',width<24);
        }
        function buildHero(){
            if(!opt('rus_menu_hero',true))return;
            hero=$('<div class="rus-hero"><div class="rus-hero__art"></div><div class="rus-hero__shade"></div>'+
                '<div class="rus-hero__content"><div class="rus-hero__eyebrow"></div><div class="rus-hero__title"></div>'+
                '<div class="rus-hero__meta"><span class="rus-hero__score"></span><span class="rus-meta-text"></span></div>'+
                '<div class="rus-hero__overview"></div></div><div class="rus-dots"></div></div>');
            var row=$('<div class="rus-menu__grid rus-actions"></div>');
            function button(cls,icon,label,action){
                var b=$('<div class="selector rus-button '+cls+'"><i></i><span></span></div>');
                b.find('i').html(icon);b.find('span').text(label);
                b.attr('title',label).attr('aria-label',label).attr('role','button');
                b.on('hover:focus',function(){focusTile(b);});
                b.on('hover:enter',function(){lastHeroAction=Date.now();action();});
                b.on('hover:long',function(){if(featured)cardMenu(featured);});
                row.append(b);
            }
            button('rus-primary',ICONS.film,'Подробнее',function(){if(featured)openCard(featured);else openFilters();});
            button('rus-trailer',ICONS.play,'Трейлер',function(){if(featured)openTrailer(featured,inPage);else openRandom();});
            button('rus-fav',ICONS.heart,'В избранное',function(){if(featured)changeBook(featured);else showLibrary();});
            button('rus-round',svg('<path d="M15 5l-7 7 7 7"/>'),'Предыдущий',function(){moveSlide(-1);});
            button('rus-round',svg('<path d="M9 5l7 7-7 7"/>'),'Следующий',function(){moveSlide(1);});
            button('rus-round rus-settings',ICONS.list,'Мой экран',customize);
            hero.append(row);body.addClass('rus-has-hero').append(hero);updateHero();
            if(window.addEventListener)window.addEventListener('resize',fitHero);
        }

        var recommendationSerial=0, weekSerial=0, episodePage=lightMode()?8:upTo;
        function reloadRecommendations(){
            if(!sectionOn('recommend')&&!sectionOn('because'))return;
            var revision=++recommendationSerial;
            loadRecommendations(function(list,reason,related,labels){
                if(destroyed||revision!==recommendationSerial)return;
                personal.recommend=sectionOn('recommend')?list:[];
                personal.reason=reason;personal.related=related||[];personal.taste=labels;
                updateHero();refreshSections(['recommend','because']);
            });
        }
        function changeBook(c){
            toggleBook(c);
            if(!object.rus_service&&!object.rus_kids){
                if(isTvCard(c)&&episodeEnabled())reloadCalendar();
                reloadRecommendations();
            }
            if(featured&&hero)hero.find('.rus-fav span').text(isBook(featured)?'В избранном':'В избранное');
        }
        function genreMenu(){
            var ids=favoritesGenres().map(function(g){return g[0];});
            function pick(){
                var rows=[{title:'Применить',subtitle:ids.length?'Выбрано жанров — '+ids.length:'Подбор по избранному и истории',apply:true},
                    {title:'Автоматический подбор',subtitle:'Сбросить выбор жанров',auto:true}];
                interests.forEach(function(g){rows.push({title:(ids.indexOf(g[0])>=0?'✓  ':'')+g[1],id:g[0]});});
                menu('Любимые жанры',rows,function(item){
                    if(item.auto)ids=[];
                    else if(!item.apply){
                        var i=ids.indexOf(item.id);
                        if(i<0)ids.push(item.id);else ids.splice(i,1);
                        return pick();
                    }
                    if(!save(GENRE_KEY,ids))return notify('Не удалось сохранить жанры');
                    reloadRecommendations();notify(ids.length?'Любимые жанры сохранены':'Включён автоматический подбор');
                });
            }
            pick();
        }
        function refreshPersonal(){
            if(destroyed)return;
            indexLibrary();
            personal.history=sectionOn('continue')?knownHistory.slice(0,20):[];
            updateHero();
            if(object.rus_service){refreshShop();return;}
            if(!object.rus_kids){
                refreshSections(order().filter(function(k){
                    return FEED_KEYS.indexOf(k)>=0||['topfilm','toptv','topmonth','soviet','recommend','because','episodes','fresh','resume','premieres','continue','soon'].indexOf(k)>=0;
                }));
                reloadRecommendations();reloadPremium(false);
            }
        }
        // Premium: все действия остаются внутри каталога и стандартных диалогов Lampa.
        var premiumSerial=0, eveningHistory=[], watchBusy=false;
        function mainPage(){return !object.rus_kids&&!object.rus_service;}
        function reloadPremium(initial){
            if(destroyed||!mainPage())return;
            var serial=++premiumSerial;
            if(sectionOn('next'))nextCards(function(rows){
                if(!destroyed&&serial===premiumSerial){personal.next=rows;refreshSections(['next']);}
            });
            if(sectionOn('tracking')&&!watchBusy){watchBusy=true;updateWatches(function(){watchBusy=false;if(!destroyed)refreshSections(['tracking']);});}
            if(initial)['trend','gems'].forEach(function(k){
                if(sectionOn(k))premiumMixed(k,function(rows){if(!destroyed){personal[k]=rows;refreshSections([k]);}});
            });
        }
        function openChoice(count){
            if(!mainPage())return notify('Откройте раздел «Русское»');
            var pool=[].concat(personal.recommend||[],personal.trend||[],personal.gems||[],personal.popularmovies||[],personal.topfilm||[],personal.newmovies||[]);
            var items=chooseEvening(pool,count,eveningHistory);
            if(!items.length&&eveningHistory.length){eveningHistory=[];items=chooseEvening(pool,count,[]);}
            if(!items.length)return notify('Нет подходящих фильмов. Дождитесь загрузки подборок или измените фильтры');
            items.forEach(function(c){eveningHistory.push(cardKey(c));});eveningHistory=eveningHistory.slice(-50);
            menu(count===1?'Фильм на вечер':'План на вечер',items.map(function(c){
                var m=cardMeta(c);return {title:escapeText(titleOf(c)),subtitle:[m.year,m.rating?'TMDB '+m.rating:''].filter(Boolean).join(' · '),card:c};
            }).concat([{title:'Другие варианты',again:true}]),function(x){if(x.again)return openChoice(count);openCard(x.card);});
        }
        function jumpMenu(){
            var items=[];
            body.find('[data-rus-section]').each(function(){
                var el=$(this).find('.selector')[0],key=this.getAttribute('data-rus-section');
                if(el)items.push({title:caption(key),key:key});
            });
            if(!items.length)return notify('Разделы ещё загружаются');
            menu('Перейти к разделу',items,function(x){
                var target=body.find('[data-rus-section="'+x.key+'"]').find('.selector')[0];
                if(target){last=target;focusElement(target);}
            });
        }
        function refreshProfileData(){
            flags=readObject(FLAGS_KEY,{});localBooks=readObject('rus19_books',{});episodeMarks=readObject('rus20_episodes',[]);
            markedCards=readObject(MARK_KEY,{});indexLibrary();
        }
        function replaceMain(){
            if(!Lampa.Activity||typeof Lampa.Activity.replace!=='function')return notify('Перезапустите Lampa, чтобы применить изменения');
            Lampa.Activity.replace({url:'',title:'Русское',component:COMPONENT,page:1});
        }
        function profileMenu(){
            menu('Профиль раздела',PROFILES.map(function(p){return {title:p[1],subtitle:p[0]===profile?'Активный':p[0]==='main'?'История Lampa и личные настройки':'Локальные избранное и отметки',p:p[0]};}),function(x){
                if(x.p===profile)return;
                if(!save(PROFILE_KEY,x.p))return notify('Не удалось сохранить профиль');
                profile=x.p;refreshProfileData();replaceMain();
            });
        }
        function actorMenu(a){
            var saved=actorList(),found=saved.some(function(x){return x.id===a.id;});
            menu(a.name,[{title:'Фильмография',a:'works'},{title:found?'Убрать из любимых':'Добавить в любимые',a:'toggle'}],function(x){
                if(x.a==='toggle'){
                    if(!found&&saved.length>=20)return notify('В списке уже 20 актёров');
                    var list=found?saved.filter(function(v){return v.id!==a.id;}):saved.concat([{id:a.id,name:a.name,profile_path:a.profile_path||''}]);
                    if(!save(ACTOR_KEY,list))return notify('Не удалось сохранить актёров');
                    refreshSections(['actors']);notify(found?'Актёр удалён':'Актёр добавлен');return;
                }
                actorWorks(a,function(cards){
                    if(!inPage())return;
                    if(!cards.length)return notify('Нет подходящих российских работ в TMDB');
                    menu(a.name,cards.map(function(c){return {title:escapeText(titleOf(c)),subtitle:cardMeta(c).year,item:c};}),function(v){openCard(v.item);});
                });
            });
        }
        function castMenu(c){
            request(kind(c)+'/'+c.id+'/credits?language=ru-RU',function(d){
                if(!inPage())return;
                var cast=(d&&Array.isArray(d.cast)?d.cast:[]).filter(function(a){return a&&a.id&&a.name;}).slice(0,25);
                if(!cast.length)return notify('Нет информации об актёрах');
                menu('Актёры · '+titleOf(c),cast.map(function(a){return {title:escapeText(a.name),subtitle:escapeText(a.character),actor:a};}),function(x){actorMenu(x.actor);});
            },function(){if(inPage())notify('Не удалось получить актёрский состав');},true);
        }
        function watchMenu(){
            var watches=watchList(),rows=Object.keys(watches).map(function(k){var w=watches[k];return {title:escapeText(titleOf(w.card)),subtitle:(w.season?'Сезон '+w.season+' · ':'')+(w.date?humanDate(w.date):'Дата уточняется'),card:w.card};});
            rows.push({title:'Проверить даты',refresh:true},{title:'Как добавить',help:true});
            menu('Жду премьеру',rows,function(x){
                if(x.refresh){reloadPremium(false);return notify('Проверяем даты по TMDB');}
                if(x.help)return notify('Удерживайте ОК на фильме или сериале → Отслеживать премьеру');
                trackMenu(x.card);
            });
        }
        function trackMenu(c){
            var key=cardKey(c),watches=watchList(),old=watches[key];
            if(old)return menu('Жду премьеру · '+titleOf(c),[{title:'Открыть карточку',open:true},{title:'Удалить из отслеживания',remove:true}],function(x){
                if(x.open)return openCard(c);
                var current=watchList();delete current[key];if(save(WATCH_KEY,current)){refreshSections(['tracking']);notify('Отслеживание отключено');}
            });
            if(Object.keys(watches).length>=12)return notify('Можно отслеживать до 12 премьер');
            function add(n,date){
                if(!inPage())return;
                var list=watchList();
                if(Object.keys(list).length>=12&&!list[key])return notify('Можно отслеживать до 12 премьер');
                list[key]={card:compactCard(c),season:n,added:Date.now(),date:date||'',status:'waiting',notified:false};
                if(!save(WATCH_KEY,list))return notify('Не удалось сохранить премьеру');
                refreshSections(['tracking']);reloadPremium(false);notify('Добавлено в «Жду премьеру»');
            }
            if(!isTvCard(c))return menu('Отслеживать фильм', [{title:'Будущая премьера в России',subtitle:'Кино или цифровой релиз по данным TMDB',add:true}],function(){add(0,'');});
            request('tv/'+c.id+'?language=ru-RU',function(d){
                if(!inPage())return;
                var today=fmt(new Date()),rows=[];
                if(!d||!d.id)return notify('Не удалось получить сезоны');
                if(!d.first_air_date||d.first_air_date>=today)rows.push({title:'Первая премьера',n:0,date:d.first_air_date});
                (d.seasons||[]).filter(function(s){return s.season_number>0&&(!s.air_date||s.air_date>=today);}).forEach(function(s){
                    rows.push({title:'Сезон '+s.season_number,subtitle:s.air_date?humanDate(s.air_date):'Дата уточняется',n:s.season_number,date:s.air_date});
                });
                if(!rows.length)return notify('TMDB пока не содержит будущих сезонов');
                menu('Какую премьеру отслеживать?',rows,function(x){add(x.n,x.date);});
            },function(){if(inPage())notify('Не удалось получить сезоны');},true);
        }
        function statsMenu(){
            var s=localStats();
            menu('Моя статистика · '+profileName(),[
                {title:'Фильмы отмечены просмотренными: '+s.films},{title:'Сериалы отмечены просмотренными: '+s.series},
                {title:'В избранном: '+s.books},{title:'Незавершённые: '+s.resume},
                {title:'Сумма сохранённых позиций: '+s.minutes+' мин',subtitle:'Не полное время просмотра'},
                {title:'Частые жанры',subtitle:s.genres.join(', ')||'Пока нет данных'}],function(){});
        }
        function backupMenu(){
            var key='rus21_backup_'+profile,old=readObject(key,{});
            var fields=[[FLAGS_KEY,{}],['rus19_books',{}],['rus20_episodes',[]],[MARK_KEY,{}],[WATCH_KEY,{}],[ACTOR_KEY,[]],[ORDER_KEY,[]],[GENRE_KEY,[]]];
            menu('Локальная резервная копия',[
                {title:'Сохранить копию',subtitle:'Избранное, личные отметки, жанры, порядок, актёры и премьеры',a:'save'},
                {title:'Восстановить копию',subtitle:old.time?new Date(old.time).toLocaleString():'Копии нет',a:'restore'}],function(x){
                if(x.a==='save'){
                    var values={};fields.forEach(function(f){values[f[0]]=readObject(f[0],f[1]);});
                    return notify(save(key,{time:Date.now(),version:21,values:values})?'Локальная копия сохранена':'Не удалось сохранить копию');
                }
                if(!old.time||!old.values)return notify('Нет резервной копии');
                menu('Заменить личные данные копией?', [{title:'Отмена',cancel:true},{title:'Восстановить'}],function(v){
                    if(v.cancel)return;
                    var ok=true;fields.forEach(function(f){if(old.values[f[0]]!==undefined&&!save(f[0],old.values[f[0]]))ok=false;});
                    refreshProfileData();notify(ok?'Копия восстановлена':'Часть данных не удалось восстановить');replaceMain();
                });
            });
        }
        function diagnostic(){
            var start=Date.now();
            function report(ok){
                if(!inPage())return;
                menu('Диагностика 21.0 Premium',[
                    {title:ok?'TMDB отвечает':'TMDB недоступен или вернул ошибку',subtitle:'Время проверки (с очередью): '+(Date.now()-start)+' мс'},
                    {title:'Профиль: '+profileName()},{title:'Режим: '+(lightMode()?'Облегчённый':'Обычный')},
                    {title:'Личных премьер: '+Object.keys(watchList()).length},{title:'Любимых актёров: '+actorList().length},
                    {title:'Проверить повторно',repeat:true}],function(x){if(x.repeat)diagnostic();});
            }
            request('genre/movie/list?language=ru-RU',function(d){report(!!(d&&Array.isArray(d.genres)));},function(){report(false);},true);
        }
        function premiumMenu(){
            menu('21.0 Premium · '+profileName(),[
                {title:'Профиль',a:profileMenu},{title:'Моя статистика',a:statsMenu},{title:'Жду премьеру',a:watchMenu},
                {title:'Резервная копия',a:backupMenu},{title:'Диагностика',a:diagnostic}
            ],function(x){if(typeof x.a==='function')x.a();});
        }
        function buildPremiumBar(){
            var row=$('<div class="rus-menu__grid rus-premium-nav"></div>');
            [['list','Разделы',jumpMenu],['star','Выбрать фильм',function(){openChoice(1);}],['clock','План на вечер',function(){openChoice(3);}],
                ['check','Статистика',statsMenu],['series',profileName(),profileMenu],['calendar','Premium',premiumMenu]].forEach(function(p){
                var el=$('<div class="selector rus-premium-button"><i></i><span></span></div>');
                el.find('i').html(ICONS[p[0]]||'');el.find('span').text(p[1]);el.attr('role','button').attr('aria-label',p[1]);
                el.on('hover:focus',function(){focusTile(el);});el.on('hover:enter',p[2]);row.append(el);
            });
            body.append(row);
        }
        function cardMenu(c,episode){
            clearQuick();
            var items=[
                {title:'Подробнее',a:'open'},{title:'Трейлер',a:'trailer'},
                {title:isBook(c)?'Убрать из избранного':'В избранное',a:'book'},
                {title:isSeen(c)?'Снять отметку о просмотре':'Уже смотрел',a:'seen'},
                {title:'Не интересно',a:'skip'},{title:'Актёры',a:'cast'},{title:'Отслеживать премьеру',a:'track'},{title:'Мой экран',a:'custom'}];
            if(episode&&dayDiff(episode.air_date)<=0)items.splice(1,0,{
                title:'Серия '+episode.episode_number+' просмотрена',subtitle:'Сезон '+episode.season_number+' · скрыть в «Русском»',a:'episode'
            });
            menu(titleOf(c),items,function(x){
                if(x.a==='cast')return castMenu(c);
                if(x.a==='track')return trackMenu(c);
                if(x.a==='open')return openCard(c);
                if(x.a==='trailer')return openTrailer(c,inPage);
                if(x.a==='custom')return customize();
                if(x.a==='book')return changeBook(c);
                if(x.a==='episode'){
                    var id=episodeId(c,episode);
                    if(episodeMarks.indexOf(id)<0)episodeMarks=episodeMarks.concat(id).slice(-600);
                    if(!save('rus20_episodes',episodeMarks))notify('Отметка действует до перезапуска');
                    refreshSections(['resume','fresh','episodes','continue','next']);reloadPremium(false);
                    return;
                }
                setFlag(c,x.a==='skip'?'skip':isSeen(c)?'again':'seen');
                refreshPersonal();
                notify(x.a==='skip'?'Скрыто. Вернуть можно в «Мой экран»':'Отметка обновлена');
            });
        }
        function showLibrary(){
            var list=cleanCards(favoriteCards(['book']).concat(Object.keys(localBooks).map(function(k){return localBooks[k];})));
            if(!list.length)return notify('В избранном пока пусто');
            menu('Избранное',list.map(function(c){return {title:escapeText(titleOf(c)),subtitle:cardMeta(c).year,item:c};}),function(x){cardMenu(x.item);});
        }
        function arrange(){
            var keys=order();
            menu('Переместить раздел',keys.map(function(k){return {title:caption(k),k:k};}),function(src){
                menu('Новое место для «'+caption(src.k)+'»',keys.map(function(k,i){return {title:(i+1)+' · '+caption(k),i:i};}),function(to){
                    keys.splice(keys.indexOf(src.k),1);keys.splice(to.i,0,src.k);
                    if(!save(ORDER_KEY,keys))return notify('Не удалось сохранить порядок');
                    var node=body[0];
                    keys.forEach(function(k){var g=body.find('[data-rus-section="'+k+'"]');if(g.length)node.appendChild(g[0]);});
                    Lampa.Controller.collectionSet(scroll.render());
                    if(last&&body[0].contains(last))focusElement(last);
                    notify('Порядок разделов сохранён');
                },arrange);
            });
        }
        function customize(){
            var main=!object.rus_kids&&!object.rus_service;
            var options=[{title:'Избранное',a:'books'},{title:'21.0 Premium',a:'premium'}];
            if(main){
                var labels=favoritesGenres().map(function(g){return g[1];});
                options.push({title:'Любимые жанры',subtitle:labels.length?labels.join(', '):'Автоматически по избранному и истории',a:'genres'},
                    {title:'Порядок разделов',a:'order'},
                    {title:'Предпросмотр на постерах',subtitle:lightMode()?'Отключён в облегчённом режиме':opt('rus_menu_quick',true)?'Включён':'Отключён',a:'quick'});
                if(episodeMarks.length)options.push({title:'Вернуть просмотренные серии',subtitle:'Только отметки в разделе «Русское»',a:'resetEpisodes'});
            }
            if(main&&hero)options.push({title:'Рейтинг для баннера',subtitle:heroLevelText(heroMinimum()),a:'threshold'});
            options.push({title:opt('rus_menu_hide_seen',true)?'Показывать просмотренное':'Скрывать просмотренное',a:'hide'},
                {title:'Вернуть скрытые по «Не интересно»',a:'restore'},
                {title:'Очистить мои отметки о просмотре',a:'clear'},
                {title:pinRecord().digest?'Изменить или отключить PIN':'Задать родительский PIN',a:'pin'},
                {title:'Управление с пульта',a:'help'});
            menu('Мой экран',options,function(x){
                if(x.a==='premium')return premiumMenu();
                if(x.a==='books')return showLibrary();
                if(x.a==='order')return arrange();
                if(x.a==='genres')return genreMenu();
                if(x.a==='quick'){
                    if(lightMode())return notify('Сначала отключите облегчённый режим ТВ');
                    clearQuick();
                    if(!save('rus_menu_quick',!opt('rus_menu_quick',true)))return notify('Не удалось сохранить настройку');
                    notify(opt('rus_menu_quick',true)?'Предпросмотр включён':'Предпросмотр отключён');
                    return;
                }
                if(x.a==='threshold')return menu('Выбор на сегодня',HERO_LEVELS.map(function(level){
                    return {title:heroLevelText(level),subtitle:level?'Не менее 10 оценок TMDB':'Включая фильмы и сериалы без оценки',level:level};
                }),function(choice){
                    if(!save(HERO_RATING_KEY,String(choice.level)))return notify('Не удалось сохранить настройку');
                    if(destroyed)return;
                    previewCard=null;savedPreview='';clearTimeout(previewTimer);blendArtwork(bg,'','w780',alive);
                    updateHero();
                    if(slides.length)focusElement(hero.find('.rus-primary')[0]);
                    else notify('Пока нет подходящих рекомендаций. Порог можно изменить в «Мой экран»');
                },customize);
                if(x.a==='pin')return configurePin(function(){});
                if(x.a==='help')return menu('Управление',[{title:'ОК на постере',subtitle:'Открыть карточку'},{title:'Удерживать ОК',subtitle:'Избранное, трейлер и отметки'},{title:'Влево и вправо',subtitle:'Перемещение по ленте'},{title:'Источник данных',subtitle:'TMDB · сведения о сервисах от JustWatch'}],function(){});
                if(x.a==='hide'){save('rus_menu_hide_seen',!opt('rus_menu_hide_seen',true));return refreshPersonal();}
                menu(x.title+'?',[{title:'Отмена'},{title:'Подтвердить',yes:true}],function(y){
                    if(!y.yes)return;
                    if(x.a==='resetEpisodes'){
                        episodeMarks=[];save('rus20_episodes',[]);refreshSections(['resume','fresh','episodes','continue','next']);reloadPremium(false);return;
                    }
                    Object.keys(flags).forEach(function(k){if((flags[k]==='skip')===(x.a==='restore'))delete flags[k];});
                    Object.keys(markedCards).forEach(function(k){if(flags[k]!=='seen')delete markedCards[k];});save(MARK_KEY,markedCards);
                    save(FLAGS_KEY,flags);refreshPersonal();
                    if(main&&episodeEnabled())reloadCalendar();
                });
            });
        }
        function changeCalendar(){
            var modes=[['all','Все даты'],['today','Сегодня'],['tomorrow','Завтра'],['week','Ближайшие 7 дней'],['season','Премьеры сезонов'],['past','Недавно вышли']];
            var current=personal.episodes.filter(episodeVisible);
            menu('Мои сериалы',modes.map(function(m){
                var count=program(current,m[0]).length;
                return {title:m[1],subtitle:count?count+' '+plural(count,['серия','серии','серий']):'Нет серий',mode:m[0]};
            }),function(x){
                personal.calendarMode=x.mode;personal.calendarLabel=x.title;refreshSections(['episodes']);
            });
        }
        var shopModel=[], shopKey='', shopStarted=false;
        function refreshShop(changedKey){
            if(destroyed)return;
            var seen={};
            var list=shopModel.map(function(s){
                var cards=cleanCards(s.cards).filter(function(c){return allowed(c,false)&&!isAnimatedCard(c);}).slice(0,12);
                var tiles=cards.map(function(c){return cardTile(c);});
                tiles.push({title:'Весь каталог',sub:s.label,icon:'list',noSort:true,noCover:true,more:!!cards.length,url:s.url,c1:s.c1,c2:s.c2});
                seen[s.key]=true;
                return {key:s.key,title:s.title,tiles:tiles};
            });
            patchRows(list,changedKey?[changedKey]:Object.keys(seen));
        }
        function initShop(c){
            if(shopStarted||destroyed)return;
            shopStarted=true;
            var holder=$('<div class="rus-shop"><div class="rus-shop-name"></div></div>');
            holder.css('background','linear-gradient(115deg,'+c.c1+','+c.c2+')');
            holder.find('.rus-shop-name').text(c.name);if(c.light)holder.addClass('rus-tile--light');
            body.append(holder);if(opt('rus_menu_posters',true))brandLogo(c,holder,alive);
            var model=cinemaSections(c)[0].tiles;
            if(!model.length){body.append($('<div class="rus-menu__title"></div>').text('Данные сервиса временно недоступны'));showTrouble();return;}
            shopModel=model.map(function(tile,i){return {key:'shop'+i,title:tile.title+' · '+tile.sub,label:tile.title,url:tile.url,c1:c.c1,c2:c.c2,cards:[]};});
            build(shopModel.map(function(row){return {key:row.key,title:row.title,tiles:[{title:'Весь каталог',sub:row.label,icon:'list',url:row.url,noCover:true,c1:c.c1,c2:c.c2}]};}));
            shopModel.forEach(function(row){
                listOf(row,function(json){
                    if(destroyed)return;
                    row.cards=(json&&json.results)||[];
                    refreshShop(row.key);
                },function(){});
            });
        }


        function reloadWeek(offset){
            if(!sectionOn('premieres'))return;
            var revision=++weekSerial;
            personal.offset=offset;personal.day='';personal.week=[];personal.weekLoading=true;
            personal.weekErrors=0;personal.weekLimited=false;
            refreshSections(['premieres']);
            loadWeek(offset,function(cards,errors,limited){
                if(destroyed||revision!==weekSerial)return;
                personal.week=cards;personal.weekLoading=false;personal.weekErrors=errors;personal.weekLimited=limited;
                refreshSections(['premieres']);
            });
        }
        function buildWeek(group,week){
            var grid=$('<div class="rus-menu__grid rus-days"></div>');
            function dayButton(key,title,sub,active,mark,action){
                var b=$('<div class="selector rus-day" role="button"><strong></strong><span></span></div>');
                b.find('strong').text(title);b.find('span').text(sub||'');
                b.attr('data-rus-key','day:'+key).attr('aria-label',title+(sub?' '+sub:'')+(mark?' · премьер '+mark:''));
                b.attr('aria-pressed',active?'true':'false');
                if(mark)b.append($('<i></i>'));
                if(active)b.addClass('is-selected');
                if(key==='shift')b.addClass('rus-week-shift');
                b.on('hover:focus',function(){focusTile(b);});
                b.on('hover:enter',function(){
                    if(action)return action();
                    if(personal.day===key){
                        var next=b[0].parentNode.nextElementSibling;
                        if(next&&next.classList.contains('rus-menu__grid'))focusElement(next.firstElementChild);
                        return;
                    }
                    personal.day=key;refreshSections(['premieres']);
                });
                grid.append(b);
                if(active)grid[0].rusLast=b[0];
            }
            dayButton('','Все дни','',!week.selected,0);
            week.dates.forEach(function(d){
                var label=humanDate(d);
                dayButton(d,dayDiff(d)===0?'Сегодня':dayName(d),label.slice(0,label.indexOf(' ')+4),week.selected===d,week.counts[d]);
            });
            dayButton('shift',week.offset?'‹ Эта неделя':'Ещё 7 дней ›','',false,0,function(){reloadWeek(week.offset?0:7);});
            if(week.errors)dayButton('retry','Обновить','',false,0,function(){reloadWeek(week.offset);});
            group.append(grid);
        }
        function build(list, target) {
            target = target || body;
            var withPosters = opt('rus_menu_posters', true);

            list.forEach(function (section) {
                var group = $('<div class="rus-menu__section"></div>');
                if (section.key) group.attr('data-rus-section', section.key);
                if (['episodes','fresh','resume','soon','soontv','next'].indexOf(section.key)>=0) group.addClass('rus-menu__calendar');
                target.append(group);
                if(!section.tiles.length&&!section.week)return;
                var heading=$('<div class="rus-menu__title"></div>').text(section.title);
                var note=section.note;
                if(section.tiles[0]&&section.tiles[0].rank)note='С учётом числа оценок TMDB';
                if(section.week)note=humanDate(section.week.dates[0])+' — '+humanDate(section.week.dates[6]);
                if(note){
                    heading.addClass('rus-top-heading');
                    heading.append($('<span class="rus-top-info"></span>').text(note));
                }
                group.append(heading);
                if(section.week){
                    var week=section.week;
                    buildWeek(group,week);
                    var msg=week.loading?'Загружаем премьеры…':week.errors===2?'Не удалось загрузить календарь. Выберите «Обновить».':
                        week.errors?'Часть дат недоступна':week.limited?'Показана часть премьер TMDB':
                        !section.tiles.length?'На эти даты нет подходящих премьер':'';
                    if(!section.tiles.length){
                        group.append($('<div class="rus-week-note"></div>').text(msg));
                        return;
                    }
                    if(msg)heading.append($('<span class="rus-top-info"></span>').text(msg));
                }
                var grid = $('<div class="rus-menu__grid"></div>');

                section.tiles.forEach(function (tile) {
                    var el = $('<div class="rus-tile selector">' +
                        '<div class="rus-tile__art"><div class="rus-tile__rating"></div></div>' +
                        '<div class="rus-tile__icon"></div>' +
                        '<div class="rus-tile__info"><div class="rus-tile__name"></div>' +
                        '<div class="rus-tile__sub"></div><div class="rus-tile__year"></div></div>' +
                        '<div class="rus-tile__bar"></div></div>');

                    var gradient = 'linear-gradient(135deg,' + tile.c1 + ',' + tile.c2 + ')';
                    el[0].rusTile=tile;
                    el.attr('data-rus-key', tile.card ? cardKey(tile.card)+'|'+(tile.sub || '') : (tile.service ? 'service:'+tile.service : tile.url || tile.title));
                    el.attr('title', tile.title + (tile.sub ? ' — '+tile.sub : ''));

                    if (tile.light) el.addClass('rus-tile--light');
                    if (tile.more) el.addClass('rus-tile--more');

                    el.find('.rus-tile__icon').html(ICONS[tile.icon] || '');
                    el.find('.rus-tile__name').text(tile.title);
                    el.find('.rus-tile__sub').text(tileSub(tile));
                    el.find('.rus-tile__bar').css('background', gradient);
                    el.css('background', gradient);
                    if(tile.locked)el.addClass('rus-locked');
                    if(tile.mood)el.addClass('rus-mood');
                    if(tile.calendarAction)el.addClass('rus-schedule').attr('data-rus-key','calendar');
                    if(tile.service){
                        el.addClass('rus-brand');
                        if(withPosters)whenVisible(el,function(){
                            CINEMAS.forEach(function(c){if(c.id===tile.service)brandLogo(c,el,alive);});
                        });
                    }
                    if(tile.rank){
                        el.addClass('rus-ranked');if(tile.rank===10)el.addClass('rus-double');
                        var rank=$('<div class="rus-rank"><span></span></div>');
                        rank.find('span').text(String(tile.rank));
                        el[0].rusRank=rank[0];
                        el.prepend(rank);
                    }

                    if (tile.card) {
                        var meta = cardMeta(tile.card);
                        var calendar=['episodes','fresh','resume','soon','soontv','next'].indexOf(section.key)>=0;
                        el.addClass('rus-tile--content').css('background','#171e28');
                        el.find('.rus-tile__rating').attr('data-tone',scoreClass(meta.rating)).text(meta.rating);
                        if(!calendar)el.find('.rus-tile__sub').text([meta.year,tile.tag?tile.sub:meta.type].filter(function(x){return x;}).join(' · '));
                        attachCardImage(el,tile.card,calendar,withPosters);
                        if(tile.match!==null&&tile.match!==undefined)el.find('.rus-tile__art').append($('<div class="rus-match"></div>').text(tile.match+'% жанров'));
                        if(tile.resume)el.addClass('rus-resume');
                        if(tile.resume||tile.tag){
                            var tag=tile.resume?tile.resume.pct+'%':tile.tag;
                            el.find('.rus-tile__art').append($('<div class="rus-tag"></div>').text(tag));
                            el.attr('title',tile.title+' — '+tile.sub+' · '+tag);
                        }
                        if(tile.countdown){
                            el.addClass('rus-premiere');
                            var badge=$('<div class="rus-countdown"></div>').text(tile.countdown);
                            el.find('.rus-tile__art').append(badge);
                            el.find('.rus-tile__sub').prepend($('<i></i>').html(ICONS.calendar));
                            el.attr('title',tile.title+' — '+tile.sub+' · '+tile.countdown);
                        }
                        var pct=tile.ep?tile.ep.progress:progress[cardKey(tile.card)]||0;
                        if(pct>0){
                            var bar=$('<div class="rus-tile__progress"><i></i></div>');
                            bar.find('i').css('width',pct+'%');
                            el.find('.rus-tile__art').append(bar);
                        }
                        if(!tile.ep&&isSeen(tile.card))el.find('.rus-tile__art').append($('<div class="rus-seen">✓</div>'));
                        var ep=tile.ep?tile.ep.episode:tile.resume&&tile.resume.ep;
                        el.on('hover:long',function(){cardMenu(tile.card,ep);});
                        el.on('contextmenu',function(e){e.preventDefault();cardMenu(tile.card,ep);});
                    }

                    if(tile.actor&&withPosters&&/^\/[a-zA-Z0-9_.-]+\.jpg$/i.test(tile.actor.profile_path||'')){
                        whenVisible(el,function(){
                            var img=$('<img class="rus-actor-art" alt="">');
                            img.on('load',function(){if(alive()&&el[0].parentNode){el.prepend(img);el.addClass('rus-actor-photo');}});
                            img.attr('src',imageUrl(tile.actor.profile_path,'w185'));
                        });
                    }
                    // Запрос обложки только в зоне видимости; при отключении обложек запросов нет.
                    if (tile.url && withPosters && !tile.adult && !tile.noCover && !lightMode()) {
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
                        if(tile.actor)return actorMenu(tile.actor);
                        if(tile.actorHelp)return featured?castMenu(featured):notify('Откройте меню фильма или сериала долгим ОК');
                        if(tile.watchHelp)return watchMenu();
                        if(tile.calendarAction)return changeCalendar();
                        if(tile.genreAction)return genreMenu();
                        if(tile.moreShows)return reloadCalendar(true);
                        if(tile.customizeAction)return customize();
                        if(tile.adult)return challenge(function(){
                            if(!inPage())return;
                            Lampa.Activity.push({url:tile.url,title:tileTitle(tile),component:'category_full',source:'tmdb',card_type:true,rus_origin:true,page:1});
                        },true);
                        if (tile.action) return tile.action();
                        if (tile.random) return openRandom();

                        if (tile.card) {
                            return openCard(tile.card);
                        }

                        if (tile.service) {
                            grantedShop={id:tile.service,until:Date.now()+5000};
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

        var changed=[], redrawTimer=0;
        function deferSections(keys){
            keys.forEach(function(k){if(changed.indexOf(k)<0)changed.push(k);});
            if(!redrawTimer)redrawTimer=setTimeout(function(){
                redrawTimer=0;var keys=changed;changed=[];refreshSections(keys);
            },lightMode()?100:48);
        }
        function refreshSections(keys) {
            if(keys.some(function(k){return ['recommend','because','trend','gems'].indexOf(k)>=0;}))keys=keys.concat(['recommend','because','trend','gems']);
            if(!destroyed)patchRows(sections(personal),keys);
        }
        function patchRows(list,keys){
            if (destroyed) return;
            var restore=null, lostFocus=null;
            list.forEach(function (section) {
                if (keys.indexOf(section.key) < 0) return;
                var old = body.find('[data-rus-section="' + section.key + '"]');
                if (!old.length) return;
                var wasFocused = last && old[0].contains(last);
                var oldKey = wasFocused ? last.getAttribute('data-rus-key') : '';
                var oldIndex=wasFocused?Array.prototype.indexOf.call(last.parentNode.children,last):0;
                var oldGrids=old.find('.rus-menu__grid'), rowPos=0;
                if(wasFocused&&section.week&&last.parentNode===oldGrids[1])rowPos=1;
                var oldRow=oldGrids[rowPos], rowScroll=oldRow?oldRow.scrollLeft:0;
                var oldRowKey=oldRow&&oldRow.rusLast&&oldRow.contains(oldRow.rusLast)?oldRow.rusLast.getAttribute('data-rus-key'):'';
                if(wasFocused)clearQuick();
                old.find('.rus-tile').each(function(){
                    if(observer)observer.unobserve(this);
                    this.rusShow=null;
                });
                var temp=$('<div></div>');
                build([section],temp);
                var replacement=temp.children(), grids=replacement.find('.rus-menu__grid');
                var newRow=grids[rowPos]||grids[0];
                var elements=newRow?newRow.children:[];
                if(oldRow&&oldRow.children.length===1&&oldRowKey&&oldRow.firstElementChild.rusTile&&oldRow.firstElementChild.rusTile.url&&elements.length>1){
                    oldRowKey='';oldKey='';
                }
                if (newRow && oldRowKey) {
                    for (var j = 0; j < elements.length; j++) {
                        if (elements[j].getAttribute('data-rus-key') === oldRowKey) { newRow.rusLast = elements[j]; break; }
                    }
                }
                if (wasFocused) {
                    restore = elements[Math.min(oldIndex,elements.length-1)] || elements[0] || null;
                    for (var i = 0; i < elements.length; i++) {
                        if (elements[i].getAttribute('data-rus-key') === oldKey) { restore = elements[i]; break; }
                    }
                    last=restore;
                    if(!last)lostFocus=replacement[0];
                }
                old.replaceWith(replacement);
                if(newRow){
                    newRow.scrollLeft=rowScroll;
                    if(newRow.rusLast)ensureTileVisible(newRow.rusLast);
                }
                if(section.week&&rowPos===1&&grids[0]&&grids[0].rusLast)ensureTileVisible(grids[0].rusLast);
            });
            if(lostFocus&&!restore){
                var sibling=lostFocus.nextElementSibling;
                while(sibling&&!restore){restore=sibling.querySelector('.selector');sibling=sibling.nextElementSibling;}
                sibling=lostFocus.previousElementSibling;
                while(sibling&&!restore){restore=sibling.querySelector('.selector');sibling=sibling.previousElementSibling;}
                last=restore||null;
            }
            try {
                if (inPage() && Lampa.Controller.enabled().name === 'content') {
                    Lampa.Controller.collectionSet(scroll.render());
                    if (restore) focusElement(restore);
                    else if (!last && runningPage) Lampa.Controller.collectionFocus(false,scroll.render());
                }
            } catch (e) {}
        }

        this.create = function () {
            addStyle();
            var trusted=grantedShop&&object.rus_service===grantedShop.id&&Date.now()<grantedShop.until;
            grantedShop=null;
            locked=!!(pinRecord().digest&&!object.rus_kids&&!trusted);
            if(!locked)return mountContent();
            build([{title:'Русское',tiles:[{title:'Открыть по PIN',sub:'Нажмите ОК',icon:'lock',locked:true,c1:'#243345',c2:'#355871',action:function(){
                challenge(function(){
                    if(destroyed||!locked||!inPage())return;
                    locked=false;body.empty();last=null;mountContent();
                });
            }}]}]);
            finishCreate();
        };
        function mountContent(){
            indexLibrary();

            var service = object && object.rus_service;
            var cinema = null;
            CINEMAS.forEach(function (c) { if (c.id === service) cinema = c; });
            self.activity.loader(true);

            if (object && object.rus_kids) {
                build(kidsSections());
                return finishCreate();
            }
            if (cinema) {
                var createShop=function(){if(!destroyed){initShop(cinema);finishCreate();}};
                if(providers)createShop();else loadProviders(createShop);
                return;
            }

            personal.history=sectionOn('continue')?knownHistory.slice(0,20):[];
            personal.calendarLoading=episodeEnabled();
            personal.weekLoading=sectionOn('premieres');
            personal.day='';personal.offset=0;personal.today=fmt(new Date());
            FEED_KEYS.forEach(function (key) {
                if (sectionOn(key)) personal[key] = cachedFeed(key);
            });
            buildHero();
            buildPremiumBar();
            build(sections(personal));
            finishCreate();

            // Кадры и сеть не блокируют открытие. Каждый блок приходит независимо.
            FEED_KEYS.forEach(function (key) {
                if (sectionOn(key) || (key === 'popularmovies' && opt('rus_menu_hero',true))) loadFeed(key,function (cards) {
                    if(destroyed)return;
                    if(cards.length)feedSuccess++;else feedFailures++;
                    if(!feedSuccess&&feedFailures>=4&&tmdbErrors>=2)showTrouble();
                    if(personal[key]===cards)return;
                    personal[key] = cards;
                    updateHero();
                    deferSections([key]);
                });
            });
            ['topfilm','toptv','topmonth','soviet'].forEach(function(k){
                if(sectionOn(k))loadRank(k,function(rows){
                    if(destroyed)return;personal[k]=rows;deferSections([k]);
                    if(k!=='soviet'&&slides.length<5)updateHero();
                });
            });
            if(!providers)loadProviders(function(){if(!destroyed)deferSections(['now','mycinemas','cinemas']);});
            if(!trueStory)loadTrueStory(function(){if(!destroyed)deferSections(['genres']);});
            if(sectionOn('soon'))loadSoon(function(list){
                if(destroyed)return;
                personal.soon=list;deferSections(['soon']);
            });
            reloadRecommendations();
            reloadPremium(true);
            if(sectionOn('premieres'))reloadWeek(0);
            if(episodeEnabled())reloadCalendar();
        }
        var calendarSerial=0;
        function reloadCalendar(more){
            if(more&&personal.calendarLoading)return;
            var revision=++calendarSerial;
            var offset=more?personal.calendarCount:0;
            personal.calendarLoading=true;
            loadEpisodes(function(list,errors,count,total){
                if(destroyed||revision!==calendarSerial)return;
                personal.calendarErrors=(more?personal.calendarErrors:0)+errors;
                personal.calendarLoading=false;personal.calendarCount=count+offset;personal.calendarTotal=total;
                personal.episodes=more?personal.episodes.concat(list):list;
                refreshSections(['episodes','fresh']);
            },more?episodePage:Math.max(episodePage,personal.calendarCount||0),offset);
        }

        function finishCreate() {
            if(runningPage){self.activity.loader(false);self.activity.toggle();return;}
            runningPage=true;
            // minus() ограничивает высоту области под шапкой — без этого Lampa не прокручивает страницу.
            if (scroll.minus) scroll.minus();

            scroll.append(body);
            html.append(scroll.render());

            if (Lampa.Layer && Lampa.Layer.update) Lampa.Layer.update(html);

            self.activity.loader(false);
            self.activity.toggle();

            posters.start();

            // если TMDB не ответил ни на один служебный запрос и кэша нет — сразу говорим об этом
            if (!locked && tmdbErrors >= 2 && !providers) showTrouble();
        }

        this.start = function () {
            var resumed=paused;paused=false;
            checkScreen();
            fitHero();setTimeout(fitHero,100);
            if(resumed&&!locked&&!object.rus_kids){
                refreshPersonal();
                if(!object.rus_service&&episodeEnabled())reloadCalendar();
                if(!object.rus_service&&personal.today!==fmt(new Date())){
                    personal.today=fmt(new Date());reloadWeek(0);
                }
            }
            armSlides();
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

        this.pause=this.stop=function(){paused=true;stopSlides();clearQuick();clearFocusTimers();};

        this.render = function () {
            return html;
        };

        this.destroy = function () {
            destroyed = true;
            if(window.removeEventListener)window.removeEventListener('resize',fitHero);
            clearTimeout(lazyTimer);
            if(lazyBound){
                html[0].removeEventListener('scroll',checkScreen,true);
                if(window.removeEventListener)window.removeEventListener('resize',checkScreen);
            }
            stopSlides();clearQuick();clearTimeout(fadeTimer);clearTimeout(redrawTimer);changed=[];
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
        keys=keys.concat([ORDER_KEY,LOGO_KEY,ALERT_KEY,'rus_menu_alerts','rus_menu_lite','rus_menu_preview','rus_menu_quick','rus_menu_rotate','rus_menu_hide_seen',HERO_RATING_KEY,GENRE_KEY,'rus21_logos','rus21_palette','rus21_dedup','rus21_notify']);
        SECTIONS.forEach(function (s) { keys.push('rus_menu_sec_' + s[0]); });
        CINEMAS.forEach(function (c) { keys.push('rus_menu_cin_' + c.id); });
        return keys;
    }

    function resetAll() {
        try {
            settingKeys().forEach(function (k) {
                try { window.localStorage.removeItem(scoped(k)); } catch (e) {}
            });

            providers = null;
            providersFallback = {};
            trueStory = null;
            posterCache = {};
            episodeCache = {};
            feedCache = {};
            logos={};rankCache={};detailsCache={};recCache={};premiereCache={};premiumCache={};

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
            trigger('rus21_logos','Логотипы на баннере','Русский логотип при наличии в TMDB');
            trigger('rus21_palette','Цвет по жанру','Мягкий оттенок баннера');
            trigger('rus21_dedup','Без повторов в рекомендациях','Между рекомендациями, трендами и находками');
            trigger('rus21_notify','Напоминания о премьерах','При открытии раздела, по данным TMDB');
            trigger('rus_menu_hero', 'Главная рекомендация', 'Фильмы и сериалы на главном баннере');
            trigger('rus_menu_rotate','Смена баннера','До пяти рекомендаций, смена каждые 12 секунд');
            trigger('rus_menu_preview','Фон по выбранному постеру','Плавно менять фон при остановке на карточке');
            trigger('rus_menu_quick','Предпросмотр на постерах','Описание после короткой паузы. Не работает в облегчённом режиме');
            trigger('rus_menu_lite','Облегчённый режим ТВ','Без автосмены и фоновых эффектов, меньше запросов',false);
            trigger('rus_menu_hide_seen','Скрывать просмотренное','В лентах раздела. История остаётся доступной');
            trigger('rus_menu_alerts','Уведомления о сериях','При запуске Lampa, если у раздела нет PIN',false);
            trigger('rus_menu_kids', 'Пункт «Детское» в меню', 'Каталог мультфильмов и семейного кино. Не заменяет родительский контроль. Нужен перезапуск');
            trigger('rus_menu_adult', 'Показывать 18+', 'Плитки «Эротика» и «18+» в жанрах. Требуется PIN в «Мой экран»', false);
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
        if(opt('rus_menu_alerts',false)&&!pinRecord().digest&&episodeEnabled())setTimeout(function(){
            if(!pinRecord().digest&&profile==='main'&&opt('rus_menu_alerts',false))loadEpisodes(alertEpisodes);
        },7000);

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
