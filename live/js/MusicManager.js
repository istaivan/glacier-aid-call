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
    'title':  { title: 'Sempiternal Skid Canticle', release: 410, album: 'Tišēešrā', file: 'assets/music/titlebgm.mp3',
      urls: { spotify: sp('6nrJ2UTbaWeLykbzl2dXFu'), soundcloud: sc('sempiternal-skid-canticle'), tidal: td('433719087'), amazon: az('B0F7FDGBRB'), apple: ap('sempiternal-skid-canticle-submission-for-weekly-note/1812628122?i=1812628286') } },
    'hiscore':{ title: 'A Little Bit Less Lost This Time', release: 250, album: 'QuinDeka', file: 'assets/music/hiscore.mp3',
      urls: { spotify: sp('78KJUyFpfuJL78dVNCFHhw'), soundcloud: sc('a-little-less-lost-this-time'), tidal: td('347922500'), amazon: 'https://music.amazon.com/albums/B0CWVWT64L/?trackAsin=B0CWVXB1VT&do=play&ref=dm_ff_featurefm', apple: ap('a-little-less-lost-this-time/1732874921?i=1732874922') } },
    'bgm01': { title: 'Zephyr Dawn', release: 390, album: 'Samā-Ešrā', file: 'assets/music/bgm01.mp3',
      urls: { spotify: sp('7ow4V3QfKM1tFDcTtbRDEw'), soundcloud: sc('palimpsest-of-fallen-hegemony-01-zephyr-dawn'), tidal: td('422820494'), amazon: az('B0DZVYC9VS'), apple: ap('palimpsest-of-fallen-hegemony-zephyr-dawn-submission/1805368293?i=1805368295') } },
    'bgm02': { title: 'Gloomtide Abyssal', release: 413, album: 'Ⱅⰲⱃⱐⰴⱁ · Тврьдо / Tvrĭdo', file: 'assets/music/bgm02.mp3',
      urls: { spotify: sp('0S9VWRdzGPyZxlWq2mmFzK'), soundcloud: sc('gloomtide-abyssal'), tidal: td('435167261'), amazon: az('B0F88J1TQ3'), apple: ap('gloomtide-abyssal-submission-for-weekly-note-composing/1813691819?i=1813691820') } },
    'bgm04': { title: 'Liquid Metallic Hydrogen', release: 224, album: 'QuattuorDeka', file: 'assets/music/bgm04.mp3',
      urls: { spotify: sp('1JDgDvRtUO4yVBv8rILm7h'), soundcloud: sc('liquid-metallic-hydrogen'), tidal: td('339993018'), amazon: 'https://music.amazon.com/albums/B0CSBHJC5H/?trackAsin=B0CSBG6T2Y&do=play&ref=dm_ff_featurefm', apple: ap('liquid-metallic-hydrogen/1725927785?i=1725927786') } },
    'bgm05': { title: 'Rumbling Cave', release: 376, album: 'Še-Ešrā', file: 'assets/music/bgm05.mp3',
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
    'bgm13':  { title: 'Where Has The Rhumb Gone?', release: 399, album: 'Samā-Ešrā', file: 'assets/music/bgm13.mp3',
      urls: { spotify: sp('17MKNqGjUTncJCqjNQ8jNj'), soundcloud: sc('where-has-the-rhumb-gone-submission-for-wncj-11-hosted-by-emscottish-for-itchio'), tidal: td('426987374'), amazon: az('B0F2XXQLP4'), apple: ap('where-has-the-rhumb-gone-submission-for-wncj-11/1805368293?i=1805368304') } },
    'bgm14': { title: 'Kaleidoscopic Revelry Riff', release: 400, album: 'Tišēešrā', file: 'assets/music/bgm14.mp3',
      urls: { spotify: sp('4cEOk3hCgMe5Ak4qaF5pjT'), soundcloud: sc('kaleidoscopic-revelry-riff'), tidal: td('427652687'), amazon: 'https://music.amazon.com/albums/B0F3CD1FSC/?trackAsin=B0F3C2LDKD&do=play&ref=dm_ff_amazonmusic.3p', apple: ap('kaleidoscopic-revelry-riff-submission-for-broken-telephone/1806023425?i=1806023426') } },
    'bgm15': { title: 'Prismatic Ruse Vibe', release: 407, album: 'Tišēešrā', file: 'assets/music/bgm15.mp3',
      urls: { spotify: sp('5TkixjDdU6Ci26dQQs39Ip'), soundcloud: sc('prismatic-ruse-vibe'), tidal: td('433955316'), amazon: az('B0F6JKG236'), apple: ap('prismatic-ruse-vibe/1810829706?i=1810829707') } },
    'bgm18': { title: 'Wombat Glitch', release: 408, album: 'Tišēešrā', file: 'assets/music/bgm18.mp3',
      urls: { spotify: sp('4K6oV6nVIqnHyqw4ZVahA9'), soundcloud: sc('0978_doug-stoothoff_wombat'), tidal: td('433955317'), amazon: az('B0F6LTDZC4'), apple: ap('wombat-glitch-submission-for-amen-breakcore-music-jam/1810975418?i=1810975419') } },
    'bgm22': { title: 'A-ur-Nāṣir-Apli, Cruelest Of The Cruel', release: 411, album: 'Tišēešrā', file: 'assets/music/bgm22.mp3',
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
    /* ---- ADDED v6.71, Douglas's pick, straight from the masters ----------
     *
     * Two tracks brought in on request rather than curated out of the donor
     * DB, so they are the first entries here that did NOT arrive with the
     * Psionic Xybots adaptation.
     *
     * NO `urls` AND NO `release` ON PURPOSE. MUSIC_CONVERSION_PLAYBOOK is
     * explicit that the whole reason the donor's DB was adapted wholesale is
     * that its per-service links are VERIFIED, and that "swapping URLs blind
     * would be exactly the fabrication the playbook warns about". Neither of
     * these two appears in old_catalogue / old_release_map / old_hearthis_map,
     * so there is nothing here to verify against and nothing is invented:
     * `updateUI` already reads `t.urls || {}` and `toRoman(undefined)`
     * returns an em dash, so both degrade to "no links, release unknown"
     * rather than to a wrong link or a wrong numeral. Fill them in when the
     * releases land and the numbers are known.
     *
     * Sources (masters, copied byte-for-byte, not re-encoded):
     *   bgm30  OST-JAM\Mermaid With Elk\1103_..._Mermaid With Elk
     *          v2 (Mastered with Thunder at 100pct).mp3   -- v2, the master
     *   bgm31  SoundCloud tracks\320 for COBY\0616_..._Mach Rider
     *          Middle Eight.mp3
     *
     * `Penta` for Mach Rider is Douglas's own attribution and the catalogue
     * agrees with it from the side: old06 "Readmittance To Polite Society" is
     * release XLIII, `release_source` "user+hearthis: release XLIII on Penta",
     * and its master is 0617 -- adjacent to this track's 0616, same series. */
    'bgm30': { title: 'Mermaid With Elk', file: 'assets/music/bgm30.mp3' },
    'bgm31': { title: 'Mach Rider Middle Eight', release: 44, album: 'Penta', file: 'assets/music/bgm31.mp3' },
    'bgm32': { title: 'Oyayubi Shifuto (親指シフト)', file: 'assets/music/bgm32.mp3' },
    'bgm33': { title: 'Waiting For The Righting Of The Gömböc', file: 'assets/music/bgm33.mp3' },
    'bgm34': { title: 'Embers Of A Broken Dawn', file: 'assets/music/bgm34.mp3' },
    /* VOCAL. Every other entry in this DB is instrumental -- the file header
     * has said so since v0.5x -- so this one is flagged rather than folded in
     * silently. `vocal` is the same key old_catalogue.json carries; nothing
     * reads it yet, so today it is documentation, and it is the hook if the
     * gameplay pool should ever exclude sung tracks. Source is v4, the
     * highest version in the folder. */
    'bgm35': { title: 'The Legend Of Jonathan Evercookie', vocal: true, file: 'assets/music/bgm35.mp3' },
    'bgm36': { title: 'Macro Fintech DevOps At The IHOP', vocal: true, file: 'assets/music/bgm36.mp3' },
    'bgm37': { title: 'A Better Thing To RAM Her With', file: 'assets/music/bgm37.mp3' },
    'bgm38': { title: 'That\'s You Only Because', vocal: true, file: 'assets/music/bgm38.mp3' },
    /* Album per Douglas. Noted rather than silently overridden: the master
     * sits in a `Směrěnъ Holding` folder, which is a different Slavonic
     * album name from the one he gave. GEODATA_PROVENANCE's ranking applies
     * to music too -- his attribution outranks a staging folder's name --
     * but the disagreement is on the record so it can be settled later. */
    'bgm39': { title: 'Not My Monkeys Not My Circus', album: 'Strastinŭ', vocal: true, file: 'assets/music/bgm39.mp3' },
    'bgm40': { title: 'Felony Stigma Gives Me The Ick', file: 'assets/music/bgm40.mp3' },
    'bgm41': { title: 'The Fool\'s Jest', file: 'assets/music/bgm41.mp3' },
    'bgm42': { title: 'What About Second-Breakfast Test', vocal: true, file: 'assets/music/bgm42.mp3' },
    /* THE LOW-DOWN. Douglas's own precedent for this track in an earlier
     * game, and the accurate name for it: an ORIGINAL composition that was
     * cast as a character theme to suit Alternative Soundtrack Jam #6. It is
     * not an arrangement of anyone else's music, so the file header's claim
     * -- that nothing here is another artist's work -- still holds exactly.
     * The display title drops the tie-in framing; the links go to the real
     * release pages, which carry the jam's own long title.
     *
     * Both URLs are VERIFIED pages, not constructed: the Apple album id and
     * the SoundCloud permalink were each read off a live listing. Spotify,
     * Tidal, Amazon and Bandcamp are omitted because no page for this track
     * was found -- absent beats invented, per MUSIC_CONVERSION_PLAYBOOK. The
     * SoundCloud permalink is the pre-mix draft; it is the real page that
     * exists for it there. */
    /* Douglas asked for this as "chocolate-dipped chocolate"; the master and
     * the jam submission both read CHOCOLATE-COVERED, so the release wording
     * is kept. One track with a two-part title, not two tracks. Source is the
     * Aurora-mastered 320 take (20.6 MB, the largest in the pool). */
    'bgm44': { title: 'William Tell Should\'ve Known Better / Chocolate-Covered Chocolate',
      file: 'assets/music/bgm44.mp3' },
    'bgm43': { title: 'The Low-Down', file: 'assets/music/bgm43.mp3',
      urls: { soundcloud: sc('guilty-gear-axl-low-theme-v1-pre-mix-draft-alternative-soundtrack-jam-6-aurelien-castel-itchio'),
              apple: ap('guilty-gear-axl-low-theme-submission-for-alternative/1775574950') } },
    'old01': { title: 'Just Warmin\' Up (Short)', release: 9, album: 'OctoDeka & Earlier', file: 'assets/music/old01.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0582adoug-stoothoffjust-warmin-up-short-alpha/'} },
    'old02': { title: 'Kinship Widdat — Whimsy Number 3 (Trim)', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old02.mp3', urls: { soundcloud: sc('kinship-widdat-whimsy-number-3'), amazon: az('B0C6PX8MGH'), hearthis: 'https://hearthis.at/doug-stoothoff/0607adoug-stoothoffkinship-widdat-whimsy-number-3-alpha-remaster/', spotify: sp('6bw0f2i1CHutyLMQzIho9j'), tidal: td('297534778'), apple: ap('kinship-widdat-whimsy-number-3/1690322294?i=1690322295') } },
    'old03': { title: 'Marvelous Drug, Testosterone (Trim)', release: 45, album: 'Penta', file: 'assets/music/old03.mp3', urls: { soundcloud: sc('marvelous-drug-testosterone'), amazon: az('B0C8ND7BCR'), hearthis: 'https://hearthis.at/doug-stoothoff/0618adoug-stoothoffmarvelous-drug-testosterone-alpha-remaster/', spotify: sp('5kVX3bSmbbQqrPRrta8xtv'), tidal: td('300678695'), apple: ap('marvelous-drug-testosterone/1711100408?i=1711100412') } },
    'old04': { title: 'Excuse Me, Do You Know The Lay Of The Land (Trim)', release: 31, album: 'OctoDeka & Earlier', file: 'assets/music/old04.mp3', urls: { soundcloud: sc('excuse-me-do-you-know-the-lay-of-the-land'), amazon: az('B0C6921PBZ'), hearthis: 'https://hearthis.at/doug-stoothoff/0604adoug-stoothoffexcuse-me-do-you-know-the-lay-of-the-land-alpha-remaster/', spotify: sp('6PmDgdBAd8UxlellRnYgrt'), tidal: td('296730628'), apple: ap('excuse-me-do-you-know-the-lay-of-the-land/1689522948?i=1689522949') } },
    'old05': { title: 'Reflections (Trim)', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old05.mp3', urls: { soundcloud: sc('reflections'), amazon: az('B0CG3KZ386'), hearthis: 'https://hearthis.at/doug-stoothoff/0673adoug-stoothoffreflections-alpha-remaster/', spotify: sp('0NXkBeTtwaP9yQJ0ToL1dE'), tidal: td('311805652'), apple: ap('reflections/1703431746?i=1703431747') } },
    'old06': { title: 'Readmittance To Polite Society (Trim)', release: 43, album: 'Penta', file: 'assets/music/old06.mp3', urls: { soundcloud: sc('readmittance-to-polite-society'), amazon: az('B0C8JWH9L2'), hearthis: 'https://hearthis.at/doug-stoothoff/0617adoug-stoothoffreadmittance-to-polite-society-alpha-remaster/', spotify: sp('1MwXz39EXrtO1FAYXcnSTy'), tidal: td('300517895'), apple: ap('readmittance-to-polite-society/1711100408?i=1711100411') } },
    'old07': { title: 'Eleventy-One Years Young (Trim)', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old07.mp3', urls: { soundcloud: sc('eleventy-one-years-young'), amazon: az('B0CGTQVSR6'), hearthis: 'https://hearthis.at/doug-stoothoff/0682adoug-stoothoffeleventy-one-years-young-alpha-remaster/', spotify: sp('0rk1wnmuyJ24fjGKrwVos8'), tidal: td('313382046'), apple: ap('eleventy-one-years-young/1799930443?i=1799930786') } },
    'old08': { title: 'Great Face For Philosophy (Trim)', release: 305, album: 'OctoDeka & Earlier', file: 'assets/music/old08.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0875adoug-stoothoffshes-got-a-great-face-for-philosophy-gap-removal-fix-alpha/'} },
    'old09': { title: 'I Had The Thought, But You Were Not There (Trim)', release: 191, album: 'OctoDeka & Earlier', file: 'assets/music/old09.mp3', urls: { soundcloud: sc('i-had-the-thought-but-you-were-not-there'), amazon: az('B0CPB38292'), hearthis: 'https://hearthis.at/doug-stoothoff/0762adoug-stoothoffi-had-the-thought-but-you-were-not-there-alpha-remaster/', spotify: sp('4GinGUto87tH2t1ILsiMP8'), tidal: td('332147494'), apple: ap('i-had-the-thought-but-you-were-not-there/1719209919?i=1719209920') } },
    'old10': { title: 'SHOGUN Fave Horn', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old10.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/'} },
    'old11': { title: 'Maybe I\'ll Bribe Her With Some Fruit', release: 27, album: 'OctoDeka & Earlier', file: 'assets/music/old11.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0600doug-stoothoffwell-i-guess-maybe-ill-bribe-her-with-some-fruit-extended/'} },
    'old12': { title: 'Just Warmin\' Up', release: 9, album: 'OctoDeka & Earlier', file: 'assets/music/old12.mp3', urls: { soundcloud: sc('just-warmin-up'), amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0582adoug-stoothoffjust-warmin-up-short-alpha/'} },
    'old13': { title: 'Pali Sandbox 2', release: 345, album: 'OctoDeka & Earlier', file: 'assets/music/old13.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0914doug-stoothoffpalisandbox-submission-for-sandbox-ost-jam-hosted-by-lonerabbit-itchio/'} },
    'old14': { title: 'Odd Little Ways, Parte The Second', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old14.mp3', urls: { soundcloud: sc('odd-little-ways-parte-the-second'), amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0598doug-stoothoffodd-little-ways-parte-the-second-extended/'} },
    'old15': { title: 'Dissatisfaction Expands To The Available Space', release: 6, album: 'OctoDeka & Earlier', file: 'assets/music/old15.mp3', urls: { soundcloud: sc('dissatisfaction-expands-to-the-available-space'), amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0579doug-stoothoffdissatisfaction-expands-to-the-available-space/'} },
    'old16': { title: 'Riding The Sandworm (Instrumental Cover)', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old16.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/'} },
    'old17': { title: 'Odd Little Ways, Parte The First', release: 5, album: 'OctoDeka & Earlier', file: 'assets/music/old17.mp3', urls: { soundcloud: sc('odd-little-ways-parte-the-first'), amazon: az('B0C53D2GBW'), hearthis: 'https://hearthis.at/doug-stoothoff/0578adoug-stoothoffodd-little-ways-parte-the-first-alpha-remaster/', spotify: sp('0VOSRRLmahZMImyaZjgPQk'), tidal: td('294365649'), apple: ap('odd-little-ways-parte-the-first/1687453402?i=1687453406') } },
    'old18': { title: 'Ancalagon', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old18.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/'} },
    'old19': { title: 'Whimsy Number 1', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old19.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0577doug-stoothoffwhimsy-1/'} },
    'old20': { title: 'You\'re A Real Piece O\'Luck', release: 20, album: 'OctoDeka & Earlier', file: 'assets/music/old20.mp3', urls: { soundcloud: sc('youre-a-real-piece-oluck'), amazon: az('B0C5GP46KV'), hearthis: 'https://hearthis.at/doug-stoothoff/0593adoug-stoothoffyoure-a-real-piece-oluck-alpha-remaster/', spotify: sp('7ztDDq0xmPxls5kqfR04Wp'), tidal: td('294365750'), apple: ap('youre-a-real-piece-oluck/1687453459?i=1687453460') } },
    'old21': { title: 'I, The Critiquing Hero (Instrumental Bed)', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old21.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0945doug-stoothoffi-the-critiquing-hero-have-read-a-paper-mastered-with-aurora-at-100pct/'} },
    'old22': { title: 'Nite Prowl', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old22.mp3', urls: { soundcloud: sc('nite-prowl'), amazon: az('B0CFJ1HDC3'), hearthis: 'https://hearthis.at/doug-stoothoff/0590doug-stoothoffnite-prowl/', spotify: sp('5gS6pU8hlueF3XNJyZXQEZ'), tidal: td('294365740'), apple: ap('nite-prowl/1687453181?i=1687453182') } },
    'old23': { title: 'Extinct', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old23.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0719doug-stoothoffcongratulations-my-kind-is-extinct/'} },
    'old24': { title: 'Umbral', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old24.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0937doug-stoothoffumbral-solstice/'} },
    'old25': { title: 'The Mid-Levelers\' Anthem', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old25.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/'} },
    'old26': { title: 'Theory Versus Application III', release: 144, album: 'OctoDeka & Earlier', file: 'assets/music/old26.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0715adoug-stoothofftheory-versus-application-iii-alpha-remaster/'} },
    'old27': { title: 'Luck Turn', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old27.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0659doug-stoothoffluck-will-turn/'} },
    'old28': { title: 'Fat Bard C', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old28.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0674adoug-stoothofffat-bard-contortions-alpha-remaster/'} },
    'old29': { title: 'I Weird You Out For Your Own Good', release: 145, album: 'OctoDeka & Earlier', file: 'assets/music/old29.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0716adoug-stoothoffi-weird-you-out-for-your-own-good-you-know-alpha-remaster/'} },
    'old30': { title: 'Haze Sheathes The Yellow Face', release: 107, album: 'OctoDeka & Earlier', file: 'assets/music/old30.mp3', urls: { soundcloud: sc('haze-sheathes-the-yellow-face'), amazon: az('B0CGCRMTBB'), hearthis: 'https://hearthis.at/doug-stoothoff/0678adoug-stoothoffhaze-sheathes-the-yellow-face-alpha-remaster/', spotify: sp('3Bt4TfDM0Ve1fewSbLi6Nw'), tidal: td('312332755'), apple: ap('haze-sheathes-the-yellow-face/1703941152?i=1703941153') } },
    'old31': { title: 'Licence To Crenellate', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old31.mp3', urls: { soundcloud: sc('crenelwav'), amazon: az('B0C6JZ6V7G'), hearthis: 'https://hearthis.at/doug-stoothoff/0606doug-stoothofflicence-to-crenellate/', spotify: sp('1wTH95nDwgwQLBAeArVb3J'), tidal: td('297191792'), apple: ap('licence-to-crenellate/1689979019?i=1689979020') } },
    'old32': { title: 'Bemused', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old32.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0691doug-stoothoffbemused-repose/'} },
    'old33': { title: 'Whimsy Number 5', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old33.mp3', urls: { soundcloud: sc('whimsy-number-5'), amazon: az('B0CH68RG7B'), hearthis: 'https://hearthis.at/doug-stoothoff/0687doug-stoothoffwhimsy-number-5/', spotify: sp('2KLJ2pDtem8CrPFSw0JbZF'), tidal: td('314313051') } },
    'old34': { title: 'Gallop 1', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old34.mp3', urls: { soundcloud: 'https://soundcloud.com/doug-stoothoff', amazon: A_AMAZON, hearthis: 'https://hearthis.at/doug-stoothoff/0689doug-stoothoffgalloping-scourges/'} },
    'old35': { title: 'Nite Prowl 3', release: 0, album: 'OctoDeka & Earlier', file: 'assets/music/old35.mp3', urls: { soundcloud: sc('nite-prowl-3'), amazon: az('B0CFJ1HDC3'), hearthis: 'https://hearthis.at/doug-stoothoff/0669doug-stoothoffnite-prowl-3/', spotify: sp('2OJPUP2pA4mjNx6o0BuPsI'), tidal: td('310577724'), apple: ap('nite-prowl-3/1702381689?i=1702381690') } },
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
      this.updateLyricsUI();
      this.updateMiniNowPlaying(t);
    }

    /* THE HOVER READOUT (v6.75).
     *
     * Same three facts the full jukebox shows -- title with its release
     * numeral, album, and the per-service links -- so hovering the shuffle
     * answers "what am I already listening to" without clicking and losing
     * the track. Populated on every track change rather than on hover, so
     * the panel is correct the instant it is revealed and the reveal itself
     * stays pure CSS.
     *
     * A link with no verified URL is HIDDEN, not left dead: the newest
     * additions carry no `urls` at all, and five dud buttons would say the
     * catalogue is broken when it is merely unreleased. */
    updateMiniNowPlaying(t) {
      const el = document.getElementById('mini-nowplaying');
      if (!el || !t) return;
      const set = (id, v) => {
        const n = document.getElementById(id);
        if (n) { n.textContent = v; n.setAttribute('lang', 'mul'); }
      };
      set('mnp-title', `${this.u(t.title)} [${this.toRoman(t.release)}]`);
      const album = this.u(t.album);
      set('mnp-album', album ? `· ${album}` : '');
      const u = t.urls || {};
      const pair = { 'mnp-sc': 'soundcloud', 'mnp-sp': 'spotify',
                     'mnp-td': 'tidal', 'mnp-az': 'amazon', 'mnp-ap': 'apple' };
      let any = 0;
      Object.keys(pair).forEach((id) => {
        const a = document.getElementById(id);
        if (!a) return;
        const href = u[pair[id]];
        if (href) { a.href = href; a.hidden = false; any++; }
        else { a.removeAttribute('href'); a.hidden = true; }
      });
      const links = el.querySelector('.mnp-links');
      if (links) links.hidden = !any;
    }

    /* ---- THE LYRICS LIBRARY --------------------------------------------
     * Douglas: "a lyrics tooltip they can go to."
     *
     * The library is a DATA FILE, not code: live/assets/music/lyrics.json,
     * keyed by DB id, produced by tools/build_lyrics.py from Douglas's own
     * MysticAdventure Texts. This class only renders whatever it finds.
     *
     * FAILS OPEN, DELIBERATELY. The fetch is optional and a miss is normal:
     * if the file is absent, empty, or has no sheet for the playing track,
     * the LYRICS button stays hidden and every other control behaves exactly
     * as it did before the library existed. That is what lets the engine ship
     * ahead of the text. */
    loadLyrics() {
      if (this._lyricsReq) return this._lyricsReq;
      this._lyrics = {};
      this._lyricsReq = fetch('assets/music/lyrics.json')
        .then(r => (r.ok ? r.json() : {}))
        .then(j => { this._lyrics = (j && typeof j === 'object') ? j : {}; })
        .catch(() => { this._lyrics = {}; })
        .then(() => { this.updateLyricsUI(); });
      return this._lyricsReq;
    }
    lyricsFor(id) {
      const e = this._lyrics && this._lyrics[id || this.currentTrackId];
      if (!e) return null;
      const lines = Array.isArray(e.lines) ? e.lines
                  : (typeof e.lyrics === 'string' ? e.lyrics.split('\n') : null);
      if (!lines || !lines.length) return null;
      return { title: e.title || '', worked: e.worked || '',
               source: e.source || '', lines: lines };
    }
    /* Button visible only when THIS track has a sheet; an open pane follows
     * the track change rather than showing the previous song's words. */
    updateLyricsUI() {
      const btn = document.getElementById('music-lyrics');
      const got = this.lyricsFor(this.currentTrackId);
      if (btn) btn.hidden = !got;
      const pane = document.getElementById('lyrics-pane');
      if (pane && !pane.hidden) {
        if (got) this.showLyrics(); else pane.hidden = true;
      }
    }
    showLyrics() {
      const got = this.lyricsFor(this.currentTrackId);
      const pane = document.getElementById('lyrics-pane');
      if (!pane || !got) return;
      const set = (id, v) => {
        const el = document.getElementById(id);
        if (el) { el.textContent = v; el.setAttribute('lang', 'mul'); }
      };
      set('lyrics-title', got.title);
      set('lyrics-worked', got.worked ? '· worked ' + got.worked : '');
      /* textContent, never innerHTML: the sheet is authored text and must not
       * be able to inject markup into the page. */
      set('lyrics-body', got.lines.join('\n'));
      set('lyrics-source', got.source ? 'from ' + got.source : '');
      pane.hidden = false;
      const b = document.getElementById('lyrics-body');
      if (b) b.scrollTop = 0;
    }
    toggleLyrics() {
      const pane = document.getElementById('lyrics-pane');
      if (!pane) return;
      if (pane.hidden) this.showLyrics(); else pane.hidden = true;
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
      /* Douglas wants the title cut to remain the signature of the game, so it
       * keeps a raised chance of coming round again -- about one shuffle in
       * seven, against roughly one in sixty-five if it were drawn flat. High
       * enough to feel like the game's own tune; low enough that the other
       * sixty-four still get heard. */
      if (this.db['title'] && Math.random() < 0.15) { this.play('title'); return; }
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

  /* THE TITLE CUT IS SEMPITERNAL SKID CANTICLE, EXPLICITLY.
   *
   * Douglas: "Sempiternal Skid Canticle should BE the primary music of the
   * game, so it should be the selection on application load always, and maybe
   * its probability in shuffle should be higher than the other selections."
   *
   * The file header has named it the title cut since v0.5x, but the database's
   * 'title' key points at titlebgm.mp3 -- "Where Has The Rhumb Gone?" -- so the
   * stated intent and the data disagreed. Named here as a constant so there is
   * exactly one place that decides, and both the loader and the phase driver
   * read it. */
  const TITLE_TRACK = 'title';        // Sempiternal Skid Canticle

  function boot() {
    const M = window.PXMusic = new MusicManager();
    M.play(TITLE_TRACK);
    const $ = id => document.getElementById(id);
    const sh = $('music-shuffle'); if (sh) sh.onclick = () => M.shuffleGameplay();
    const mu = $('music-mute'); if (mu) mu.onclick = () => { mu.textContent = M.toggleMute() ? '🔇' : '🔊'; };
    /* the lyrics library is optional and loads in the background; the button
     * reveals itself only once a sheet for the playing track is in hand */
    M.loadLyrics();
    const ly = $('music-lyrics'); if (ly) ly.onclick = () => M.toggleLyrics();
    const lyx = $('lyrics-close'); if (lyx) lyx.onclick = () => {
      const p = $('lyrics-pane'); if (p) p.hidden = true;
    };
    /* THE VOLUME BUG. The sliders in index.html are min=0 max=1 step=0.01, so
     * value is ALREADY 0..1 -- dividing by 100 set the music to half a
     * percent. Between that and the panel being permanently `hidden`, the
     * whole music system has been unreachable and inaudible since it landed.
     * Read the slider's own range rather than assuming one. */
    const norm = (el) => {
      const max = parseFloat(el.max) || 1;
      return Math.max(0, Math.min(1, parseFloat(el.value) / max));
    };
    const mv = $('music-vol'); if (mv) {
      M.setVolume(norm(mv));
      mv.oninput = () => M.setVolume(norm(mv));
    }
    const sv = $('sfx-vol'); if (sv) sv.oninput = () => {
      try { if (window.SFX && SFX.setVolume) SFX.setVolume(norm(sv)); } catch (_) {}
    };

    /* --- the panel, and the way in ---------------------------------------
     * Douglas: 69 tracks ship and exactly one was reachable. The markup for
     * this panel existed the whole time with `hidden` on it and nothing to
     * take it off. J opens it -- listed in the COMMAND REFERENCE. */
    const panel = $('music-hud');
    const pick = $('music-pick');
    const pos = $('music-pos');

    const keys = M.bgmKeys.slice();
    if (pick) {
      keys.forEach((k, i) => {
        const t = M.db[k];
        const o = document.createElement('option');
        o.value = k;
        /* THE VOCAL COLUMN (v6.77). Douglas: "add the vocal yes-no column,
         * come to life!" Fixed-width so it reads as a COLUMN down the list
         * rather than a suffix that wanders with the title length. The flag
         * is the DB's own `vocal`, which the lyric accession corrected --
         * absent means instrumental, which is the catalogue's default and
         * the honest reading of "not marked". */
        o.textContent = String(i + 1).padStart(2, '0') + '  ' +
                        (t.vocal ? 'VOC ' : ' -  ') + ' ' + t.title +
                        (t.album ? '  ·  ' + t.album : '');
        pick.appendChild(o);
      });
      pick.onchange = () => { M.play(pick.value); syncPanel(); };
    }

    function syncPanel() {
      const id = M.currentTrackId;
      const i = keys.indexOf(id);
      if (pos) {
        pos.textContent = i >= 0
          ? (i + 1) + ' / ' + keys.length
          : 'TITLE THEME';
      }
      if (pick && i >= 0 && pick.value !== id) pick.value = id;
    }

    function step(d) {
      const i = keys.indexOf(M.currentTrackId);
      const n = i < 0 ? 0 : (i + d + keys.length) % keys.length;
      M.play(keys[n]);
      syncPanel();
    }
    const pv = $('music-prev'); if (pv) pv.onclick = () => step(-1);
    const nx = $('music-next'); if (nx) nx.onclick = () => step(1);

    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyJ' && panel) {
        panel.hidden = !panel.hidden;
        if (!panel.hidden) syncPanel();
      }
      if (!panel || panel.hidden) return;
      if (e.code === 'BracketLeft') step(-1);
      if (e.code === 'BracketRight') step(1);
    });

    /* --- the understated in-gameplay control ---------------------------
     * Douglas: shuffle button plus the two sliders, nothing else, and the
     * display should surface BRIEFLY after a shuffle rather than sitting on
     * the HUD -- the behaviour he liked from another DPS title. */
    const mini = $('music-mini');
    const toast = $('music-toast');
    const tTitle = $('toast-title'), tAlbum = $('toast-album');
    const tLinks = { sc: $('toast-sc'), sp: $('toast-sp'),
                     az: $('toast-az'), ap: $('toast-ap') };
    let toastT = 0;

    function showToast() {
      if (!toast) return;
      const t = M.db[M.currentTrackId];
      if (!t) return;
      if (tTitle) tTitle.textContent = t.title || '';
      if (tAlbum) tAlbum.textContent = t.album || '';
      const u = t.urls || {};
      const map = { sc: u.soundcloud || u.hearthis, sp: u.spotify,
                    az: u.amazon, ap: u.apple };
      for (const k of Object.keys(tLinks)) {
        const el = tLinks[k];
        if (!el) continue;
        if (map[k]) { el.href = map[k]; el.style.display = ''; }
        else el.style.display = 'none';
      }
      toast.hidden = false;
      requestAnimationFrame(() => toast.classList.add('show'));
      toastT = Date.now() + 5200;
    }
    setInterval(() => {
      if (toast && toastT && Date.now() > toastT) {
        toast.classList.remove('show');
        toastT = 0;
        setTimeout(() => { if (!toastT) toast.hidden = true; }, 450);
      }
    }, 400);

    const msh = $('mini-shuffle');
    if (msh) msh.onclick = () => { M.shuffleGameplay(); showToast(); };
    /* the word SHUFFLE is part of the button as far as the player is
     * concerned, so it takes the click too */
    const mshl = $('mini-shuffle-lab');
    if (mshl) mshl.onclick = () => { M.shuffleGameplay(); showToast(); };
    const mmus = $('mini-mus');
    if (mmus) { mmus.value = M.volume; mmus.oninput = () => M.setVolume(norm(mmus)); }
    const msfx = $('mini-sfx');
    if (msfx) msfx.oninput = () => {
      try { if (window.AidSfx && AidSfx.setVolume) AidSfx.setVolume(norm(msfx)); } catch (_) {}
    };

    /* the mini control only exists while you are actually driving;
     * y is owned by AidUI.positionMusicMini() from the route-map box */
    setInterval(() => {
      let ph = '';
      try { ph = (window.AidGame && window.AidGame.state)
                 ? (window.AidGame.state.phase || '') : ''; } catch (_) {}
      const driving = ph === 'PLAYING' || ph === 'JUNCTION';
      if (mini) {
        mini.hidden = !driving;
        if (driving && window.AidUI && window.AidUI.positionMusicMini) {
          try { window.AidUI.positionMusicMini(); } catch (_) {}
        }
      }
    }, 350);

    /* surface it whenever the track changes for any reason, not only on a
     * click -- the phase driver shuffles on entering gameplay too */
    let lastId = M.currentTrackId;
    setInterval(() => {
      if (M.currentTrackId !== lastId) { lastId = M.currentTrackId; showToast(); }
    }, 300);

    /* keep the readout honest even when the phase driver changes the track */
    setInterval(syncPanel, 500);
    syncPanel();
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
    /* THE REASON ONLY ONE TRACK EVER PLAYED.
     *
     * Douglas: "I still to this point have only Sempiternal Skid Canticle
     * playing in the music."
     *
     * This loop asked `window.Game.getPhase()`. That object does not exist in
     * this game -- ours is `window.AidGame` and the phase lives at
     * `AidGame.state.phase`. The lookup threw into the catch, `ph` stayed '',
     * '' maps to "title", and so the driver played the title cut forever and
     * NEVER ONCE called shuffleGameplay(). Sixty-eight tracks shipped in the
     * zip with no code path that could reach them.
     *
     * This file was carried over from another DPS title and its phase API came
     * with it. The phase NAMES here are the PHASE constants in game.js, upper
     * case, so the sets below are rewritten to match. */
    const HISCORE = new Set(['HISCORE', 'ENTRY', 'ARRIVED', 'GAMEOVER']);
    const TITLE = new Set(['SPLASH', 'ATTRACT', 'HOWTO', 'CREDITS', 'TALLY', 'SELECT', 'BOOT']);
    let ctx = '';
    (function drive() {
      let ph = '';
      try {
        ph = (window.AidGame && window.AidGame.state)
           ? (window.AidGame.state.phase || '') : '';
      } catch (_) { ph = ''; }
      const want = HISCORE.has(ph) ? 'hiscore' : (TITLE.has(ph) || ph === '' ? 'title' : 'play');
      if (want === 'play') { if (ctx !== 'play') { M.shuffleGameplay(); ctx = 'play'; } }
      else if (ctx !== want) { M.play(want === 'title' ? TITLE_TRACK : want); ctx = want; }
      requestAnimationFrame(drive);
    })();
  }
  if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', boot);
  else setTimeout(boot, 0);
})();
