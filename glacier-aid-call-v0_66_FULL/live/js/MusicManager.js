/* MusicManager.js - the Stoothoff streaming catalogue, Glacier Aid Call.
 *
 * (c) 2026 Douglas P. Stoothoff. All music is Douglas's own instrumental
 * catalogue; nothing here is another artist's work.
 *
 * Title cut: "Sempiternal Skid Canticle" (Weekly Note Composing Jam 16,
 * Grand Prix). Adapted from the Psionic Xybots conversion so the
 * per-service URLs stay the verified ones -- see MUSIC_CONVERSION_PLAYBOOK.
 *
 * Phase bridge: window.GLACIER_AID_CALL.getState() ->
 * SPLASH | PLAYING | GAMEOVER | PAUSED
 */
(function () {
  'use strict';
  const A_AMAZON = 'https://music.amazon.com/artists/B0C4YK678Y/douglas-p-stoothoff';
  const HT_PROFILE = 'https://hearthis.at/doug-stoothoff/';
  const sp = id => 'https://open.spotify.com/track/' + id;
  const sc = s => 'https://soundcloud.com/doug-stoothoff/' + s;
  const ht = s => (s && s.indexOf('http') === 0) ? s : ('https://hearthis.at/doug-stoothoff/' + (s || ''));
  const td = id => 'http://www.tidal.com/track/' + id;
  const az = id => 'https://www.amazon.com/dp/' + id + '?linkCode=osi&th=1&psc=1';
  const ap = s => 'https://geo.music.apple.com/us/album/' + s + '&app=music&ls=1';

  // Curated for psionic maze / arcade tension / mind-control energy
  const DB = {
    'title':  { title: 'Where Has The Rhumb Gone?', release: 399, album: 'SamāššEšrā', file: 'assets/music/titlebgm.mp3',
      urls: { spotify: sp('17MKNqGjUTncJCqjNQ8jNj'), soundcloud: sc('where-has-the-rhumb-gone-submission-for-wncj-11-hosted-by-emscottish-for-itchio'), tidal: td('426987374'), amazon: az('B0F2XXQLP4'), apple: ap('where-has-the-rhumb-gone-submission-for-wncj-11/1805368293?i=1805368304') } },
    'hiscore':{ title: 'A Little Bit Less Lost This Time', release: 250, album: 'QuinDeka', file: 'assets/music/hiscore.mp3',
      urls: { spotify: sp('78KJUyFpfuJL78dVNCFHhw'), soundcloud: sc('a-little-less-lost-this-time'), tidal: td('347922500'), amazon: 'https://music.amazon.com/albums/B0CWVWT64L/?trackAsin=B0CWVXB1VT&do=play&ref=dm_ff_featurefm', apple: ap('a-little-less-lost-this-time/1732874921?i=1732874922') } },
    'bgm01': { title: 'Zephyr Dawn', release: 390, album: 'SamāššEšrā', file: 'assets/music/bgm01.mp3',
      urls: { spotify: sp('7ow4V3QfKM1tFDcTtbRDEw'), soundcloud: sc('palimpsest-of-fallen-hegemony-01-zephyr-dawn'), tidal: td('422820494'), amazon: az('B0DZVYC9VS'), apple: ap('palimpsest-of-fallen-hegemony-zephyr-dawn-submission/1805368293?i=1805368295') } },
    'bgm02': { title: 'Gloomtide Abyssal', release: 413, album: 'Ⱅⰲⱃⱐⰴⱁ · Тврьдо / Tvrĭdo', file: 'assets/music/bgm02.mp3',
      urls: { spotify: sp('0S9VWRdzGPyZxlWq2mmFzK'), soundcloud: sc('gloomtide-abyssal'), tidal: td('435167261'), amazon: az('B0F88J1TQ3'), apple: ap('gloomtide-abyssal-submission-for-weekly-note-composing/1813691819?i=1813691820') } },
    'bgm04': { title: 'Liquid Metallic Hydrogen', release: 224, album: 'QuattuorDeka', file: 'assets/music/bgm04.mp3',
      urls: { spotify: sp('1JDgDvRtUO4yVBv8rILm7h'), soundcloud: sc('liquid-metallic-hydrogen'), tidal: td('339993018'), amazon: 'https://music.amazon.com/albums/B0CSBHJC5H/?trackAsin=B0CSBG6T2Y&do=play&ref=dm_ff_featurefm', apple: ap('liquid-metallic-hydrogen/1725927785?i=1725927786') } },
    'bgm05': { title: 'Rumbling Cave', release: 376, album: 'ŠeššEšrā', file: 'assets/music/bgm05.mp3',
      urls: { spotify: sp('4P6WXyeujwGarUw250Fx20'), soundcloud: sc('rumbling-cave-submission-for-weekly-note-composing-jam-2-for-itchio-hosted-by-emscottish-electro-final'), tidal: td('414224718'), amazon: az('B0DV91G6ZB'), apple: ap('rumbling-cave-submission-for-weekly-note-composing/1793386534?i=1793386535') } },
    'bgm08': { title: 'Stratospheric Starkness', release: 522, album: 'Ⰿⰹⰾⱁⱄⱅⰹⰲⱏ · Милостивъ / Milostivŭ', file: 'assets/music/bgm08.mp3',
      urls: { spotify: sp('1JQdKr52lmtlDBDWjwnMPt'), soundcloud: sc('mirror-fall-ost-06-stratospheric-starkness'), tidal: td('492594992'), amazon: 'https://music.amazon.com/tracks/B0GK17XN51', apple: ap('mirror-fall-official-original-soundtrack-06-stratospheric/1871886173?i=1871886174') } },
    'bgm09': { title: 'A Shiny Non-Euclidean Sarabande', release: 439, album: 'Ⰱⰾⰰⰳⱏ · Благъ / Blagu', file: 'assets/music/bgm09.mp3',
      urls: { spotify: sp('5WbKFK1rO5wlJ6mMi1mvhY'), soundcloud: sc('a-shiny-non-euclidean-sarabande'), tidal: td('450622155'), amazon: az('B0FK4PZHJH'), apple: ap('a-shiny-non-euclidean-sarabande-submission-for/1829552156?i=1829552158') } },
    'bgm10': { title: 'Jaguar Fang Overdrive', release: 420, album: 'Ⱅⰲⱃⱐⰴⱁ · Тврьдо / Tvrĭdo', file: 'assets/music/bgm10.mp3',
      urls: { spotify: sp('0zXLY1TUhEPABJjrZHutXX'), soundcloud: sc('jaguar-fang-overdrive-submission-for-weekly-note-composing-jam-20-hosted-by-emscottish-for-itchio-may-2025'), tidal: td('439273069'), amazon: az('B0FBJRGQ7S'), apple: ap('jaguar-fang-overdrive-submission-for-weekly-note-composing/1818264785?i=1818265067') } },
    'bgm11': { title: 'Elysian Armament Bazaar', release: 405, album: 'Tišēešrā', file: 'assets/music/bgm11.mp3',
      urls: { spotify: sp('3W5z5uHJflqDdZncd2dqe4'), soundcloud: sc('elysian-armament-bazaar'), tidal: td('430970980'), amazon: az('B0F5M637ST'), apple: ap('elysian-armament-bazaar-submission-for-wncj14-hosted/1809489628?i=1809489629') } },
    'bgm12': { title: 'Neon Brick Scream', release: 402, album: 'Tišēešrā', file: 'assets/music/bgm12.mp3',
      urls: { spotify: sp('0GZ8gmL9DK6n4CtkfWCiic'), soundcloud: sc('neon-brick-scream-submission-for-wncj-13-hosted-by-emscottish-for-itchio-april-2025'), tidal: td('429670749'), amazon: az('B0F4MGVH88'), apple: ap('neon-brick-scream-submission-for-wncj-13-hosted-by/1808137269?i=1808137270') } },
    'bgm13': { title: 'Sempiternal Skid Canticle', release: 410, album: 'Tišēešrā', file: 'assets/music/bgm13.mp3',
      urls: { spotify: sp('6nrJ2UTbaWeLykbzl2dXFu'), soundcloud: sc('sempiternal-skid-canticle'), tidal: td('433719087'), amazon: az('B0F7FDGBRB'), apple: ap('sempiternal-skid-canticle-submission-for-weekly-note/1812628122?i=1812628286') } },
    'bgm14': { title: 'Kaleidoscopic Revelry Riff', release: 400, album: 'Tišēešrā', file: 'assets/music/bgm14.mp3',
      urls: { spotify: sp('4cEOk3hCgMe5Ak4qaF5pjT'), soundcloud: sc('kaleidoscopic-revelry-riff'), tidal: td('427652687'), amazon: 'https://music.amazon.com/albums/B0F3CD1FSC/?trackAsin=B0F3C2LDKD&do=play&ref=dm_ff_amazonmusic.3p', apple: ap('kaleidoscopic-revelry-riff-submission-for-broken-telephone/1806023425?i=1806023426') } },
    'bgm15': { title: 'Prismatic Ruse Vibe', release: 407, album: 'Tišēešrā', file: 'assets/music/bgm15.mp3',
      urls: { spotify: sp('5TkixjDdU6Ci26dQQs39Ip'), soundcloud: sc('prismatic-ruse-vibe'), tidal: td('433955316'), amazon: az('B0F6JKG236'), apple: ap('prismatic-ruse-vibe/1810829706?i=1810829707') } },
    'bgm18': { title: 'Wombat Glitch', release: 408, album: 'Tišēešrā', file: 'assets/music/bgm18.mp3',
      urls: { spotify: sp('4K6oV6nVIqnHyqw4ZVahA9'), soundcloud: sc('0978_doug-stoothoff_wombat'), tidal: td('433955317'), amazon: az('B0F6LTDZC4'), apple: ap('wombat-glitch-submission-for-amen-breakcore-music-jam/1810975418?i=1810975419') } },
    'bgm22': { title: 'Aššur-Nāṣir-Apli, Cruelest Of The Cruel', release: 411, album: 'Tišēešrā', file: 'assets/music/bgm22.mp3',
      urls: { spotify: sp('5IOPOudEHmjvTEal5BTnOI'), soundcloud: sc('assur-nasir-apli-cruelest-of-the-cruel'), tidal: td('433955325'), amazon: az('B0F7H763M7'), apple: ap('a%C5%A1%C5%A1ur-n%C4%81%E1%B9%A3ir-apli-cruelest-of-the-cruel/1812616233?i=1812616234') } },
    'bgm23': { title: 'Radiant Reverie', release: 251, album: 'QuinDeka', file: 'assets/music/bgm23.mp3',
      urls: { spotify: sp('0sQWWAvPs89M6xjXXjOpLT'), soundcloud: sc('radiant-reverie'), tidal: td('349120398'), amazon: 'https://music.amazon.com/albums/B0CWJVP8D1', apple: ap('radiant-reverie/1733144894?i=1733144896') } },
    'bgm25': { title: 'Axis Of Prestige', release: 337, album: 'ŠinEšrā', file: 'assets/music/bgm25.mp3',
      urls: { spotify: sp('1m8W64gfIFG7t7CSrLnw1D'), soundcloud: sc('axis-of-prestige'), tidal: td('389421947'), amazon: az('B0DHX93FDW'), apple: ap('axis-of-prestige/1773898157?i=1773898401') } },
    'bgm26': { title: 'Given The Stigma Of Sociopathy', release: 265, album: 'SexDeka', file: 'assets/music/bgm26.mp3',
      urls: { spotify: sp('4DAqeNmYeorPqNWRNG4Jv5'), soundcloud: sc('given-the-stigma-of-sociopathy'), tidal: td('352464976'), amazon: az('B0CYP4YQBS'), apple: ap('given-the-stigma-of-sociopathy/1737146940?i=1737146950') } },
    'bgm27': { title: 'Angst Nearing The Ides', release: 263, album: 'SexDeka', file: 'assets/music/bgm27.mp3',
      urls: { spotify: sp('11HRYfQ6pD6S1EBQrFBeMJ'), soundcloud: sc('angst-nearing-the-ides'), tidal: td('351612381'), amazon: az('B0CYP68VXK'), apple: ap('angst-nearing-the-ides/1735664149?i=1735664150') } },
    'bgm28': { title: 'Spiritual Candy Bar', release: 222, album: 'QuattuorDeka', file: 'assets/music/bgm28.mp3',
      urls: { spotify: sp('0ZLT8OLIfUifxkwE2uHmVX'), soundcloud: sc('spiritual-candy-bar'), tidal: td('339749860'), amazon: 'https://music.amazon.com/albums/B0CS666L35/?trackAsin=B0CS623TCM&do=play&ref=dm_ff_featurefm', apple: ap('spiritual-candy-bar/1725687357?i=1725687358') } },
    'bgm29': { title: 'Xuberance 5', release: 229, album: 'QuattuorDeka', file: 'assets/music/bgm29.mp3',
      urls: { spotify: sp('0VRawFd7Dfk50btwGnT2my'), soundcloud: sc('xuberance-5'), tidal: td('341328984'), amazon: 'https://music.amazon.com/albums/B0CT8VF57G/?trackAsin=B0CT8Y8MH7&do=play&ref=dm_ff_featurefm', apple: ap('xuberance-5/1727471518?i=1727471519') } },
    'old01': { title: 'Just Warmin\' Up (Short)', release: 9, album: 'OctoDeka & Earlier', file: 'assets/music/old01.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0582adoug-stoothoffjust-warmin-up-short-alpha/'} },
    'old02': { title: 'Kinship Widdat — Whimsy Number 3 (Trim)', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old02.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0607adoug-stoothoffkinship-widdat-whimsy-number-3-alpha-remaster/'} },
    'old03': { title: 'Marvelous Drug, Testosterone (Trim)', release: 45, album: 'OctoDeka & Earlier', file: 'assets/music/old03.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0618adoug-stoothoffmarvelous-drug-testosterone-alpha-remaster/'} },
    'old04': { title: 'Excuse Me, Do You Know The Lay Of The Land (Trim)', release: 31, album: 'OctoDeka & Earlier', file: 'assets/music/old04.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0604adoug-stoothoffexcuse-me-do-you-know-the-lay-of-the-land-alpha-remaster/'} },
    'old05': { title: 'Reflections (Trim)', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old05.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0673adoug-stoothoffreflections-alpha-remaster/'} },
    'old06': { title: 'Readmittance To Polite Society (Trim)', release: 43, album: 'OctoDeka & Earlier', file: 'assets/music/old06.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0617adoug-stoothoffreadmittance-to-polite-society-alpha-remaster/'} },
    'old07': { title: 'Eleventy-One Years Young (Trim)', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old07.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0682adoug-stoothoffeleventy-one-years-young-alpha-remaster/'} },
    'old08': { title: 'Great Face For Philosophy (Trim)', release: 305, album: 'OctoDeka & Earlier', file: 'assets/music/old08.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0875adoug-stoothoffshes-got-a-great-face-for-philosophy-gap-removal-fix-alpha/'} },
    'old09': { title: 'I Had The Thought, But You Were Not There (Trim)', release: 191, album: 'OctoDeka & Earlier', file: 'assets/music/old09.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0762adoug-stoothoffi-had-the-thought-but-you-were-not-there-alpha-remaster/'} },
    'old10': { title: 'SHOGUN Fave Horn', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old10.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/'} },
    'old11': { title: 'Maybe I\'ll Bribe Her With Some Fruit', release: 27, album: 'OctoDeka & Earlier', file: 'assets/music/old11.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0600doug-stoothoffwell-i-guess-maybe-ill-bribe-her-with-some-fruit-extended/'} },
    'old12': { title: 'Just Warmin\' Up', release: 9, album: 'OctoDeka & Earlier', file: 'assets/music/old12.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0582adoug-stoothoffjust-warmin-up-short-alpha/'} },
    'old13': { title: 'Pali Sandbox 2', release: 345, album: 'OctoDeka & Earlier', file: 'assets/music/old13.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0914doug-stoothoffpalisandbox-submission-for-sandbox-ost-jam-hosted-by-lonerabbit-itchio/'} },
    'old14': { title: 'Odd Little Ways, Parte The Second', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old14.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0598doug-stoothoffodd-little-ways-parte-the-second-extended/'} },
    'old15': { title: 'Dissatisfaction Expands To The Available Space', release: 6, album: 'OctoDeka & Earlier', file: 'assets/music/old15.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0579doug-stoothoffdissatisfaction-expands-to-the-available-space/'} },
    'old16': { title: 'Riding The Sandworm (Instrumental Cover)', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old16.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/'} },
    'old17': { title: 'Odd Little Ways, Parte The First', release: 5, album: 'OctoDeka & Earlier', file: 'assets/music/old17.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0578adoug-stoothoffodd-little-ways-parte-the-first-alpha-remaster/'} },
    'old18': { title: 'Ancalagon', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old18.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/'} },
    'old19': { title: 'Whimsy Number 1', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old19.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0577doug-stoothoffwhimsy-1/'} },
    'old20': { title: 'You\'re A Real Piece O\'Luck', release: 20, album: 'OctoDeka & Earlier', file: 'assets/music/old20.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0593adoug-stoothoffyoure-a-real-piece-oluck-alpha-remaster/'} },
    'old21': { title: 'I, The Critiquing Hero (Instrumental Bed)', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old21.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0945doug-stoothoffi-the-critiquing-hero-have-read-a-paper-mastered-with-aurora-at-100pct/'} },
    'old22': { title: 'Nite Prowl', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old22.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0590doug-stoothoffnite-prowl/'} },
    'old23': { title: 'Extinct', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old23.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0719doug-stoothoffcongratulations-my-kind-is-extinct/'} },
    'old24': { title: 'Umbral', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old24.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0937doug-stoothoffumbral-solstice/'} },
    'old25': { title: 'The Mid-Levelers\' Anthem', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old25.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/'} },
    'old26': { title: 'Theory Versus Application III', release: 144, album: 'OctoDeka & Earlier', file: 'assets/music/old26.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0715adoug-stoothofftheory-versus-application-iii-alpha-remaster/'} },
    'old27': { title: 'Luck Turn', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old27.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0659doug-stoothoffluck-will-turn/'} },
    'old28': { title: 'Fat Bard C', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old28.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0674adoug-stoothofffat-bard-contortions-alpha-remaster/'} },
    'old29': { title: 'I Weird You Out For Your Own Good', release: 145, album: 'OctoDeka & Earlier', file: 'assets/music/old29.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0716adoug-stoothoffi-weird-you-out-for-your-own-good-you-know-alpha-remaster/'} },
    'old30': { title: 'Haze Sheathes The Yellow Face', release: 107, album: 'OctoDeka & Earlier', file: 'assets/music/old30.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0678adoug-stoothoffhaze-sheathes-the-yellow-face-alpha-remaster/'} },
    'old31': { title: 'Licence To Crenellate', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old31.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0606doug-stoothofflicence-to-crenellate/'} },
    'old32': { title: 'Bemused', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old32.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0691doug-stoothoffbemused-repose/'} },
    'old33': { title: 'Whimsy Number 5', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old33.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0687doug-stoothoffwhimsy-number-5/'} },
    'old34': { title: 'Gallop 1', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old34.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0689doug-stoothoffgalloping-scourges/'} },
    'old35': { title: 'Nite Prowl 3', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old35.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0669doug-stoothoffnite-prowl-3/'} },
    'old36': { title: 'T-Knife', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old36.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0720doug-stoothofftwist-the-knife-in-me-because-its-your-turn/'} },
    'old37': { title: 'Cool Boss 1', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old37.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0681doug-stoothoffcool-boss-room-story-bro-1/'} },
    'old38': { title: 'G-Beli', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old38.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/'} },
    'old39': { title: 'J-Bang', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old39.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/'} },
    'old40': { title: 'Ephemeral', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old40.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0660doug-stoothoffephemerality/'} },
    'old41': { title: 'Shred-E', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old41.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0710adoug-stoothoff-love-you-dearly-but-wed-shred-each-other-alpha-remaster/'} },
    'old42': { title: 'Incomp', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old42.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0721doug-stoothoffincompetence-epidemic-or-just-their-safety-net/'} },
    'old43': { title: 'OctoDream', release: 277, album: 'OctoDeka & Earlier', file: 'assets/music/old43.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0847doug-stoothoffdream-of-the-octopi/'} },

  };

  class MusicManager {
    constructor() {
      this.db = DB; this.currentAudio = null; this.currentTrackId = null;
      this.isMuted = false; this.volume = 0.5;
      this.nowPlayingEl = document.getElementById('track-title');
      this.buttons = {
        spotify: document.getElementById('music-spotify'),
        soundcloud: document.getElementById('music-soundcloud'),
        hearthis: document.getElementById('music-hearthis'),
        tidal: document.getElementById('music-tidal'),
        amazon: document.getElementById('music-amazon'),
        apple: document.getElementById('music-apple')
      };
      this.bgmKeys = Object.keys(this.db).filter(k => /^(bgm\d+|old\d+)$/.test(k));
      this.setupButtons();
    }
    setupButtons() {
      Object.entries(this.buttons).forEach(([k, b]) => {
        if (b) b.onclick = () => {
          const t = this.db[this.currentTrackId];
          if (!t || !t.urls) return;
          let url = t.urls[k];
          // Older OctoDeka pool: prefer scraped hearthis.at permalinks
          if (k === 'hearthis' && !url) url = HT_PROFILE;
          if (url) window.open(url, '_blank');
        };
      });
    }
    toRoman(input) {
      if (input === null || input === undefined || input === '' || input === '?' || input === 0) return '—';
      const s = String(input), num = parseInt(s, 10); if (isNaN(num)) return s;
      let suf = s.replace(String(num), '');
      const gk = { A: 'α', B: 'β', C: 'γ' };
      if (suf.length === 1 && gk[suf.toUpperCase()]) suf = gk[suf.toUpperCase()];
      const L = { M: 1000, CM: 900, D: 500, CD: 400, C: 100, XC: 90, L: 50, XL: 40, X: 10, IX: 9, V: 5, IV: 4, I: 1 };
      let r = '', n = num; for (const k in L) { while (n >= L[k]) { r += k; n -= L[k]; } }
      return r + suf;
    }
    play(id) {
      if (this.currentTrackId === id && this.currentAudio) return;
      if (this.currentAudio) { this.currentAudio.pause(); this.currentAudio = null; }
      const t = this.db[id]; if (!t) return;
      this.currentTrackId = id; this.updateUI(t);
      this.currentAudio = new Audio(t.file);
      this.currentAudio.loop = true;
      this.currentAudio.volume = this.isMuted ? 0 : this.volume;
      this.currentAudio.play().catch(() => {});
    }
    /** NFC normalize so combining macrons / diacritics render as single glyphs when possible. */
    u(s) {
      if (s == null) return '';
      try { return String(s).normalize('NFC'); } catch (_) { return String(s); }
    }
    updateUI(t) {
      if (!this.nowPlayingEl) this.nowPlayingEl = document.getElementById('track-title');
      const title = this.u(t.title);
      const album = this.u(t.album);
      if (this.nowPlayingEl) {
        this.nowPlayingEl.textContent = `${title} [${this.toRoman(t.release)}]`;
        this.nowPlayingEl.setAttribute('lang', 'mul');
        this.nowPlayingEl.setAttribute('title', title);
      }
      const a = document.getElementById('music-album');
      if (a) {
        a.textContent = album ? `· ${album}` : '';
        a.setAttribute('lang', 'mul');
        a.setAttribute('title', album);
      }
    }
    setVolume(v) { this.volume = v; if (this.currentAudio && !this.isMuted) this.currentAudio.volume = v; }
    toggleMute() {
      this.isMuted = !this.isMuted;
      if (this.currentAudio) this.currentAudio.volume = this.isMuted ? 0 : this.volume;
      return this.isMuted;
    }
    setMuted(m) {
      this.isMuted = !!m;
      if (this.currentAudio) this.currentAudio.volume = this.isMuted ? 0 : this.volume;
    }
    resumeCurrent() {
      const id = this.currentTrackId || 'title';
      this.currentTrackId = null; this.play(id);
    }
    shuffleGameplay() {
      if (this.bgmKeys.length < 1) return;
      // Prefer older shorts ~55% of the time for variety (OctoDeka & earlier pool)
      const olds = this.bgmKeys.filter(k => /^old\d+$/.test(k));
      const news = this.bgmKeys.filter(k => /^bgm\d+$/.test(k));
      let pool = this.bgmKeys;
      if (olds.length && news.length) pool = Math.random() < 0.55 ? olds : news;
      const id = pool[Math.floor(Math.random() * pool.length)];
      this.play(id);
    }
  }

  window.MusicManager = MusicManager;
  window.MUSIC_DATABASE = DB;

  function boot() {
    const M = window.PXMusic = new MusicManager();
    M.play('title');
    const $ = id => document.getElementById(id);
    const sh = $('music-shuffle'); if (sh) sh.onclick = () => M.shuffleGameplay();
    const mu = $('music-mute'); if (mu) mu.onclick = () => { mu.textContent = M.toggleMute() ? '🔇' : '🔊'; };
    const mv = $('music-vol'); if (mv) mv.oninput = () => M.setVolume(mv.value / 100);
    const sv = $('sfx-vol'); if (sv) sv.oninput = () => {
      try { if (window.SFX && SFX.setVolume) SFX.setVolume(sv.value / 100); } catch (_) {}
    };
    const unlock = () => {
      try { M.resumeCurrent(); if (window.SFX && SFX.unlock) SFX.unlock(); } catch (_) {}
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    window.addEventListener('keydown', (e) => {
      if (e.shiftKey && (e.code === 'KeyM' || e.key === 'M')) M.shuffleGameplay();
    });
    const HISCORE = new Set(['hiscore', 'name', 'win', 'dead', 'gameover', 'rankings']);
    const TITLE = new Set(['splash', 'title', 'intro', 'library', 'ads']);
    let ctx = '';
    (function drive() {
      let ph = '';
      try { ph = (window.Game && Game.getPhase) ? Game.getPhase() : ''; } catch (_) {}
      const want = HISCORE.has(ph) ? 'hiscore' : (TITLE.has(ph) || ph === '' ? 'title' : 'play');
      if (want === 'play') { if (ctx !== 'play') { M.shuffleGameplay(); ctx = 'play'; } }
      else if (ctx !== want) { M.play(want); ctx = want; }
      requestAnimationFrame(drive);
    })();
  }
  if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', boot);
  else setTimeout(boot, 0);
})();