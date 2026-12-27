/* The answers to "What do you like?" and the channels whose newest videos show for each. YouTube has no list of new
 * songs for a kind of music, so these are chosen by hand: change them here when the music changes. A record label's
 * channel counts as one "artist" and brings several.
 *
 * To add one, open the channel on YouTube, press "Share channel" and "Copy channel ID". Channels that end in "- Topic"
 * have no list of videos. Keep at most 8 for each: together they cost about 540 YouTube units a day. */

export type Kind = { id: string; name: string; artists: readonly (readonly [name: string, channel: string])[] };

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
];
