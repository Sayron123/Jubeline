/* The answers to "What do you like?" and the channels whose newest videos show for each. YouTube has no list of new
 * songs for a kind of music, so these are chosen by hand: change them here when the music changes. A record label's
 * channel counts as one "artist" and brings several. The news has only news organizations, and no parties or people who
 * speak for one side.
 *
 * To add one, open the channel on YouTube, press "Share channel" and "Copy channel ID". Channels that end in "- Topic"
 * have no list of videos. Keep at most 8 for each: together they cost about 1,050 YouTube
 * units a day. */

export type Kind = {
  id: string;
  name: string;
  /** Not music, so all its videos count, also trailers and long talks. */
  other?: true;
  artists: readonly (readonly [name: string, channel: string])[];
};

export const KINDS: readonly Kind[] = [
  {
    id: "opm",
    name: "OPM",
    artists: [
      ["SB19", "UCm4v7afBTnJKRm4SlfHJzyg"],
      ["Star Music", "UCIWZ1_W5BqsvW9fm1cYFPpQ"],
      ["Viva Records", "UCS09CkK8fjPJ_nHD6fcGMSw"],
      ["Ben&Ben", "UCD2HT__OY6xzj-YbnAXJhfA"],
      ["Zack Tabudlo", "UCkOcpvTzdGIygSbNGdaNdSg"],
      ["Dionela", "UCyQHl3yduRCz_dg9JU0sjMA"],
      ["IV of Spades", "UCKwevOL1tzOUyER9WgVFHSw"],
      ["Flow G", "UCB4_jJ-MAwBHBGfc-pLJbow"],
    ],
  },
  {
    id: "pop",
    name: "Pop",
    artists: [
      ["Taylor Swift", "UCqECaJ8Gagnn7YCbPEzWH6g"],
      ["Sabrina Carpenter", "UCPKWE1H6xhxwPlqUlKgHb_w"],
      ["Olivia Rodrigo", "UCy3zgWom-5AGypGX_FVTKpg"],
      ["Bruno Mars", "UCoUM-UJ7rirJYP8CQ0EIaHA"],
      ["Ariana Grande", "UC9CoOnJkIBMdeijd9qYoT_g"],
      ["Justin Bieber", "UCIwFjwMjI0y7PDBVEO9-bkQ"],
      ["Tate McRae", "UCQh6LB206jF3JxpCDD-fp5Q"],
      ["Gracie Abrams", "UCwXDwwxNVRXPcPk7ABkakdA"],
    ],
  },
  {
    id: "kpop",
    name: "K-pop",
    artists: [
      ["HYBE Labels", "UC3IZKseVpdzPSBaWxBxundA"],
      ["SMTOWN", "UCEf_Bc-KVd7onSeifS3py9g"],
      ["JYP Entertainment", "UCaO6TYtlC8U5ttz62hTrZgg"],
      ["BLACKPINK", "UCOmHUn--16B90oW2L6FRR3A"],
      ["BABYMONSTER", "UCqwUnggBBct-AY2lAdI88jQ"],
      ["IVE", "UC-Fnix71vRP64WXeo0ikd0Q"],
      ["1theK", "UCweOkPb1wVVH0Q0Tlj4a5Pw"],
      ["THEBLACKLABEL", "UCg8ZzloDPTrOiGztK0C9txQ"],
    ],
  },
  {
    id: "hiphop",
    name: "Hip-hop",
    artists: [
      ["Drake", "UCByOQJjav0CUDwxCk-jVNRQ"],
      ["Travis Scott", "UCtxdfwb9wfkoGocVUAJ-Bmg"],
      ["Doja Cat", "UCzpl23pGTHVYqvKsgY0A-_w"],
      ["Central Cee", "UCV_CsAy5CNBX_uwDQ7RMe1Q"],
      ["Post Malone", "UCeLHszkByNZtPKcaVXOCOQQ"],
      ["Don Toliver", "UCgT01FILdWB9BsXBXKjpQ7A"],
      ["Gunna", "UCAkIMkEaa9sZmjcy7mfd5lQ"],
      ["Cardi B", "UCxMAbVFmxKUVGAll0WVGpFw"],
    ],
  },
  {
    id: "rnb",
    name: "R&B",
    artists: [
      ["The Weeknd", "UC0WP5P-ufpRfjbNrmOWwLBQ"],
      ["Daniel Caesar", "UCKJg5mkBn18dtRFWUy_v1mw"],
      ["Giveon", "UCkIgbcsXIHz0DW2lqRh4M0g"],
      ["Kehlani", "UCuE1A4MDBt8YkgUkRAKMtjw"],
      ["Leon Thomas", "UCOHM33mfIkFOy3bDfKhPyVQ"],
      ["Ravyn Lenae", "UCtgNg5yxCyfjEE7Q7KeSmBw"],
      ["Victoria Monét", "UCF-Gj_k3Uk4WnK2UhJcSzYg"],
      ["Summer Walker", "UCSpNS4dJ8wIScwMqatIdiQw"],
    ],
  },
  {
    id: "rock",
    name: "Rock",
    artists: [
      ["Twenty One Pilots", "UCBQZwaNPFfJ1gZ1fLZpAEGw"],
      ["Linkin Park", "UCZU9T1ceaOgwfLRq7OKFU4Q"],
      ["Green Day", "UCqC_GY2ZiENFz2pwL0cSfAw"],
      ["Bring Me the Horizon", "UCAayZDDj3uom0QpSJiwLoUw"],
      ["Metallica", "UCbulh9WdLtEXiooRcYK7SWw"],
      ["Tame Impala", "UCdI8MAC5HoPJSJ4zrgDDI-Q"],
      ["Fall Out Boy", "UC2qWxZHgnlwDvcmLqP23jrA"],
      ["Imagine Dragons", "UCT9zcQNlyht7fRlcjmflRSA"],
    ],
  },
  {
    id: "chill",
    name: "Chill",
    artists: [
      ["Lofi Girl", "UCSJ4gkVC6NrvII8umztf0Ow"],
      ["Chillhop Music", "UCOxqgCwgOqC2lMqC5PYz_Dg"],
      ["Laufey", "UChpKl3waLmccNeYH9LGYjUQ"],
      ["wave to earth", "UCBJNpcJaUcVyw4LlqGRMpcQ"],
      ["Joji", "UCFl7yKfcRcFmIUbKeCA-SJQ"],
      ["beabadoobee", "UCOf6pX571cKC0rhOZqv2y7Q"],
      ["LANY", "UCBoANX4oFfAyGPjMSUFYrfQ"],
      ["Novo Amor", "UCqSxNFz4qIZA0tEkupipvKQ"],
    ],
  },
  {
    id: "dance",
    name: "Dance",
    artists: [
      ["Calvin Harris", "UCIjYyZxkFucP_W-tmXg_9Ow"],
      ["David Guetta", "UC1l7wYrva1qCH-wgqcHaaRg"],
      ["Martin Garrix", "UC5H_KXkPbEsGs0tFt8R35mA"],
      ["Marshmello", "UCEdvpU2pFRCVqU6yIPyTpMQ"],
      ["Tiësto", "UCPk3RMMXAfLhMJPFpQhye9g"],
      ["Kygo", "UCCFJeI-2sT_cWgz-QJRgbCw"],
      ["Alan Walker", "UCJrOtniJ0-NWz37R30urifQ"],
      ["The Chainsmokers", "UCq3Ci-h945sbEYXpVlw7rJg"],
    ],
  },
  {
    id: "games",
    name: "Games",
    other: true,
    artists: [
      ["gameranx", "UCNvzD7Z-g64bPXxGzaQaa4g"],
      ["GameSpot", "UCbu2SsF-Or3Rsn3NxqODImw"],
      ["PlayStation", "UC-2Y8dQb0S6DtpxNgAKoJKA"],
      ["Mobile Legends", "UCqmld-BIYME2i_ooRTo1EOg"],
      ["VALORANT", "UC8CX0LD98EDXl4UYX1MDCXg"],
      ["Markiplier", "UC7_YxT-KID8kRbqZo7MyscQ"],
      ["jacksepticeye", "UCYzPXprvl5Y-Sf0g4vX-m6g"],
      ["Dream", "UCTkXRDQl0luXxVQrRQvWS6w"],
    ],
  },
  {
    id: "news",
    name: "News & politics",
    other: true,
    artists: [
      ["GMA News", "UCqYw-CTd1dU2yGI71sEyqNw"],
      ["ABS-CBN News", "UCE2606prvXQc_noEqKxVJXA"],
      ["INQUIRER.net", "UCvRAX-ujvZ0eTMLGG2vki9w"],
      ["BBC News", "UC16niRr50-MSBwiO3YDb3RA"],
      ["Reuters", "UChqUTb7kYRX8-EiaN3XFrSQ"],
      ["Associated Press", "UC52X5wxOL_s5yw0dQk7NtgA"],
      ["CNA", "UC83jt4dlz1Gjl58fzQrrKZg"],
      ["DW News", "UCknLrEdhRCp1aegoMqRaCZg"],
    ],
  },
  {
    id: "sports",
    name: "Sports",
    other: true,
    artists: [
      ["NBA", "UCWJ2lWNubArHWmf3FIHbfcQ"],
      ["One Sports", "UCXDG9ue-emCN8Ad3h7lERqQ"],
      ["FIFA", "UCpcTrCXblq78GZrTUTLWeBw"],
      ["Premier League", "UCG5qGWdu8nIRZqJ_GgDwQ-w"],
      ["Formula 1", "UCB_qr75-ydFVKSF9Dmo6izg"],
      ["UFC", "UCvgfXK4nTYKudb0rFR6noLA"],
      ["WWE", "UCJ5v_MCY6GNUBTO8-D3XoAg"],
      ["Volleyball World", "UCNMg6XDhRZI2QzL4pWOvP_w"],
    ],
  },
  {
    id: "comedy",
    name: "Comedy",
    other: true,
    artists: [
      ["Team Coco", "UCi7GJNg51C3jgmYTUwqoUXA"],
      ["The Tonight Show", "UC8-Th83bH_thdKZDJCrn88g"],
      ["Jimmy Kimmel Live", "UCa6vGFO9ty8v5KZJXQxdhaw"],
      ["Dropout", "UCPDXXXJj9nax0fr0Wfc048g"],
      ["Dry Bar Comedy", "UCvlVuntLjdURVD3b3Hx7kxw"],
    ],
  },
  {
    id: "tech",
    name: "Tech",
    other: true,
    artists: [
      ["Marques Brownlee", "UCBJycsmduvYEL83R_U4JriQ"],
      ["Linus Tech Tips", "UCXuqSBlHAE6Xw-yeJA0Tunw"],
      ["Mrwhosetheboss", "UCMiJRAwDNSNzuYeN2uWa0pA"],
      ["Unbox Diaries", "UC4hQDT1yzyH0KeSKAPJqeMg"],
      ["The Verge", "UCddiUEpeqJcYeBxX1IVBKvQ"],
      ["Unbox Therapy", "UCsTcErHg8oDvUnTzoqsYeNw"],
      ["Austin Evans", "UCXGgrKt94gR6lmN4aN3mYTg"],
      ["Fireship", "UCsBjURrPoezykLs9EqgamOA"],
    ],
  },
  {
    id: "learning",
    name: "Learning",
    other: true,
    artists: [
      ["Kurzgesagt", "UCsXVk37bltHxD1rDPwtNM8Q"],
      ["TED-Ed", "UCsooa4yRKGN_zEE8iknghZA"],
      ["TED", "UCAuUUnT6oDeKwE6v1NGQxug"],
      ["Veritasium", "UCHnyfMqiRRG1u-2MsSQLbXA"],
      ["National Geographic", "UCpVm7bg6pXKo1Pr6k5kxG9A"],
      ["CrashCourse", "UCX6b17PVsYBQ0ip5gyeme-Q"],
      ["SmarterEveryDay", "UC6107grRI4m0o2-emgoDnAA"],
      ["3Blue1Brown", "UCYO_jab_esuFRV4b17AJtAw"],
    ],
  },
  {
    id: "podcasts",
    name: "Podcasts",
    other: true,
    artists: [
      ["The Diary Of A CEO", "UCGq-a57w-aPwyi3pW7XLiHw"],
      ["Toni Gonzaga Studio", "UCgTar4TrvIBvrlMdPUgbFfg"],
      ["Lex Fridman", "UCSHZKyawb77ixDdsGog4iWA"],
      ["PowerfulJRE", "UCzQUP1qoWDoEbmsQxvdjxgQ"],
      ["Andrew Huberman", "UC2D2CMWXMOVWx7giW1n3LIg"],
      ["First We Feast", "UCPD_bxCRGpmmeQcbe2kpPaA"],
    ],
  },
  {
    id: "food",
    name: "Food",
    other: true,
    artists: [
      ["Ninong Ry", "UCvQrjgLj841wiQAKDgtKFOw"],
      ["FEATR", "UCoTrrnpqNOqR_yhrv6KIHiA"],
      ["Panlasang Pinoy", "UCIjw46txjW6oD4NU6FHaj_w"],
      ["Mark Wiens", "UCyEd6QBSgat5kkC6svyjudA"],
      ["Gordon Ramsay", "UCIEv3lZ_tNXHzL3ox-_uUGQ"],
      ["Binging with Babish", "UCJHA_jMfCvEnv-3kRjTCQXw"],
      ["Joshua Weissman", "UChBEbMKI1eCcejTtmI32UEw"],
      ["Eater", "UCRzPUBhXUZHclB7B5bURFXw"],
    ],
  },
];

/** Channels that are not about music. */
export const OTHER: ReadonlySet<string> = new Set(KINDS.flatMap((k) => (k.other ? k.artists.map(([, id]) => id) : [])));
