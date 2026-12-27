// 2026-27 flagship directory; team websites are information links, not guaranteed live streams.
// Sources: https://teamradiostations.com/league/nba and https://www.channeltonight.com/guides/team-radio-stations
const ggNbaRadioRegistry={
  "ATL": [
    "WZGC",
    "92.9 FM",
    "hawks"
  ],
  "BOS": [
    "WBZ-FM",
    "98.5 FM",
    "celtics"
  ],
  "BKN": [
    "WFAN",
    "101.9 FM / 660 AM",
    "nets"
  ],
  "CHA": [
    "WFNZ",
    "92.7 FM",
    "hornets"
  ],
  "CHI": [
    "WSCR",
    "104.3 FM",
    "bulls"
  ],
  "CLE": [
    "WTAM / WMMS",
    "1100 AM / 100.7 FM",
    "cavaliers"
  ],
  "DAL": [
    "KRLD-FM",
    "105.3 FM",
    "mavericks"
  ],
  "DEN": [
    "KKSE-FM",
    "92.5 FM",
    "nuggets"
  ],
  "DET": [
    "WXYT-FM",
    "97.1 FM",
    "pistons"
  ],
  "GSW": [
    "KGMZ-FM",
    "95.7 FM",
    "warriors"
  ],
  "HOU": [
    "KBME",
    "790 AM",
    "rockets"
  ],
  "IND": [
    "Pacers Radio",
    "93.5 / 107.5 FM",
    "pacers"
  ],
  "LAC": [
    "KLAC",
    "570 AM",
    "clippers"
  ],
  "LAL": [
    "KSPN",
    "710 AM",
    "lakers"
  ],
  "MEM": [
    "WMFS",
    "92.9 FM / 680 AM",
    "grizzlies"
  ],
  "MIA": [
    "WQAM",
    "104.3 FM / 560 AM",
    "heat"
  ],
  "MIL": [
    "WTMJ",
    "620 AM",
    "bucks"
  ],
  "MIN": [
    "WCCO",
    "830 AM",
    "timberwolves"
  ],
  "NOP": [
    "WWL",
    "870 AM / 105.3 FM",
    "pelicans"
  ],
  "NYK": [
    "WHSQ",
    "880 AM",
    "knicks"
  ],
  "OKC": [
    "WWLS",
    "98.1 FM",
    "thunder"
  ],
  "ORL": [
    "WYGM",
    "96.9 FM / 740 AM",
    "magic"
  ],
  "PHI": [
    "WPEN",
    "97.5 FM",
    "sixers"
  ],
  "PHX": [
    "KMVP-FM",
    "98.7 FM",
    "suns"
  ],
  "POR": [
    "KPOJ",
    "620 AM",
    "blazers"
  ],
  "SAC": [
    "Kings Radio",
    "",
    "kings"
  ],
  "SAS": [
    "WOAI",
    "1200 AM",
    "spurs"
  ],
  "TOR": [
    "CJCL / CHUM",
    "590 / 1050 AM",
    "raptors"
  ],
  "UTA": [
    "Jazz Radio",
    "97.5 FM",
    "jazz"
  ],
  "WAS": [
    "WJFK-FM",
    "106.7 FM",
    "wizards"
  ]
};
// Station guides and players may be subject to local streaming restrictions.
const ggNbaStationLinks={
  ATL:["Hawks 92.9 The Fan", "https://www.iheart.com/live/92-9-the-game-10795/"],
  BOS:["CELTICS WBZ-FM", "https://www.iheart.com/live/985-the-sports-hub-8808/"],
  BKN:["Nets WFAN", "https://www.iheart.com/live/sportsradio-1019-66-wfan-10930/"],
  CHA:["HORNETS WFNZ", "https://www.iheart.com/live/927-wfnz-6742/"],
  CHI:["BULLS WSCR", "https://www.iheart.com/live/1043-the-score-10835/"],
  CLE:["CAVALIERS WTAM", "https://www.iheart.com/live/newsradio-wtam-1100-1749/"],
  DAL:["MAVERICKS KRLD-FM", "https://www.iheart.com/live/1053-the-fan-10840/"],
  DET:["Pistons 97.1 The Ticket", "https://www.iheart.com/live/971-the-ticket-10827/"],
  GSW:["WARRIORS KGMZ-FM", "https://www.iheart.com/live/957-the-game-11116/"],
  HOU:["ROCKETS KBME", "https://www.iheart.com/live/sportstalk-790-2257/"],
  LAC:["CLIPPERS KLAC", "https://www.iheart.com/live/570-klac-189/"],
  LAL:["LAKERS KSPN", "https://www.iheart.com/live/710-espn-la-7906/"],
  MEM:["GRIZZLIES WMFS", "https://www.iheart.com/live/espn-929-10914/"],
  MIA:["HEAT WQAM", "https://www.iheart.com/live/1043-560-wqam-10922/"],
  MIL:["BUCKS WTMJ", "https://wtmj.com/listen-live/"],
  NOP:["PELICANS WWL", "https://www.iheart.com/live/870-1053-wwl-10981/"],
  NYK:["KNICKS WHSQ", "https://www.iheart.com/live/espn-880-7905/"],
  OKC:["THUNDER WWLS", "https://www.iheart.com/live/981-the-sports-animal-5511/"],
  ORL:["MAGIC WYGM", "https://www.iheart.com/live/969-the-game-601/"],
  PHI:["SIXERS WPEN", "https://www.iheart.com/live/975-the-fanatic-5295/"],
  SAS:["SPURS WOAI", "https://www.iheart.com/live/newsradio-1200-woai-2361/"],
  TOR:["RAPTORS CJCL", "https://www.sportsnet.ca/590/"],
  IND:["Pacers 107.5 The Fan", "https://www.iheart.com/live/1075-the-fan-6056/"],
  WAS:["Wizards 106.7 The Fan", "https://www.iheart.com/live/1067-the-fan-11153/"]
};
function ggNbaRadioOptions(g){
 const aliases={GS:"GSW",NY:"NYK",NO:"NOP",SA:"SAS",UTAH:"UTA",WSH:"WAS",BKN:"BKN",BRK:"BKN",PHO:"PHX"};
 const out=[{label:"SiriusXM",detail:"NBA schedule / subscription",url:"https://www.siriusxm.com/sports/nba"},{label:"League Pass Audio",detail:"Subscription",url:"https://www.nba.com/league-pass-purchase"}];
 for(const side of ["away","home"]){const key=String(g[side+"Abbr"]||"").toUpperCase();
  const id=aliases[key]||key;
  const station=ggNbaStationLinks[id];
  if(station){
   out.push({league:"nba",abbr:key,label:station[0],url:station[1],detail:"Station player · game availability varies"});
   continue;
  }
  const r=ggNbaRadioRegistry[id];if(r)out.push({league:"nba",abbr:({GSW:"GS",SAS:"SA",NYK:"NY",NOP:"NO",BRK:"BKN",PHO:"PHX"})[key]||key,colors:[g[side+"Color"],g[side+"AltColor"]],label:(r[0].toLowerCase().startsWith(r[2])?"":r[2].toUpperCase()+" ")+r[0]+(r[1]?" · "+r[1]:""),detail:(side==="home"?"Home":"Away")+" radio · team site",url:"https://www.nba.com/"+r[2]})}
 return out;
}
