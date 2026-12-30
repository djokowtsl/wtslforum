import type { Te4CourtSurface } from './te4DmoTypes';

/**
 * Real tournament court colours (inside / outside the lines) per venue, for the 3D court.
 * Measured from the court textures of the XKT mod for Tennis Elbow 4 (colour values only, no
 * images are copied). Key: venue name in lower case without spaces or punctuation, as TE4 names
 * the court (e.g. "Brisbane ATP 250"). A colour is only used when the match is on that surface.
 */
const VENUE_COURT_COLORS: Record<string, readonly [Exclude<Te4CourtSurface, 'unknown'>, string, string]> = {
  "aorodlaverday": ['hard', '#1d486b', '#0d5182'], // AO Rod Laver Day
  "aorodlavernight": ['hard', '#1d486b', '#0d5182'], // AO Rod Laver Night
  "atpcup": ['hard', '#345b82', '#28649b'], // ATP Cup
  "atpfinals": ['hard', '#0f3a5a', '#2a719d'], // ATP Finals
  "atxwta250": ['hard', '#353e3d', '#38483d'], // ATX WTA 250
  "abudhabiwta500": ['hard', '#29477d', '#006389'], // Abu Dhabi WTA 500
  "acapulcoatp500": ['hard', '#11215a', '#00496d'], // Acapulco ATP 500
  "adelaide2atp250": ['hard', '#345b82', '#28649b'], // Adelaide 2 ATP 250
  "adelaideatp250": ['hard', '#345b82', '#28649b'], // Adelaide ATP 250
  "adelaidewta500": ['hard', '#345b82', '#28649b'], // Adelaide WTA 500
  "almatyatp250": ['hard', '#32558b', '#2d61a7'], // Almaty ATP 250
  "angerswta125": ['hard', '#622862', '#2b5f6b'], // Angers WTA 125
  "antwerpatp250": ['hard', '#005ba7', '#3d6088'], // Antwerp ATP 250
  "astanaatp500": ['hard', '#414354', '#2a688d'], // Astana ATP 500
  "atlantaatp250": ['hard', '#344e7a', '#556350'], // Atlanta ATP 250
  "aucklandatp250": ['hard', '#345b82', '#28649b'], // Auckland ATP 250
  "aucklandwta250": ['hard', '#345b82', '#28649b'], // Auckland WTA 250
  "baselatp500": ['hard', '#365798', '#315682'], // Basel ATP 500
  "beijingdiamondwta1000": ['hard', '#364a7d', '#456ca3'], // Beijing Diamond WTA 1000
  "beijinglotusatp500": ['hard', '#5f7990', '#82a6c4'], // Beijing Lotus ATP 500
  "belgradeatp250": ['hard', '#323558', '#444967'], // Belgrade ATP 250
  "billiejeankingcup": ['hard', '#1c3c63', '#366845'], // Billie Jean King Cup
  "brisbaneatp250": ['hard', '#20466d', '#0d5084'], // Brisbane ATP 250
  "brisbanewta500": ['hard', '#20466d', '#0d5084'], // Brisbane WTA 500
  "chengduatp250": ['hard', '#0c3662', '#3e5942'], // Chengdu ATP 250
  "chennaiwta250": ['hard', '#3c7dab', '#7d9a7b'], // Chennai WTA 250
  "cincinnatiatp1000": ['hard', '#2e425d', '#2a688d'], // Cincinnati ATP 1000
  "cincinnatiwta1000": ['hard', '#2e425d', '#2a688d'], // Cincinnati WTA 1000
  "clevelandwta250": ['hard', '#2e425d', '#2a688d'], // Cleveland WTA 250
  "clujwta250": ['hard', '#6b4f89', '#2e2b34'], // Cluj WTA 250
  "concordwta125": ['hard', '#2e425d', '#2a688d'], // Concord WTA 125
  "dallasatp250": ['hard', '#1c3b5e', '#5a5f65'], // Dallas ATP 250
  "daviscup": ['hard', '#094e82', '#529666'], // Davis Cup
  "daviscupgroupstage": ['hard', '#557752', '#575a62'], // Davis Cup Group Stage
  "delraybeachatp250": ['hard', '#253767', '#354f90'], // Delray Beach ATP 250
  "dubai": ['hard', '#334072', '#5a6a4d'], // Dubai
  "dubaiwta500": ['hard', '#334072', '#5a6a4d'], // Dubai WTA 500
  "granbywta250": ['hard', '#334072', '#5a6a4d'], // Granby WTA 250
  "guadalajarawta1000": ['hard', '#622862', '#3c4652'], // Guadalajara WTA 1000
  "guadalajarawta250": ['hard', '#622862', '#3c4652'], // Guadalajara WTA 250
  "hangzhouatp250": ['hard', '#315075', '#276ca9'], // Hangzhou ATP 250
  "hobartwta250": ['hard', '#345b82', '#28649b'], // Hobart WTA 250
  "hongkongatp250": ['hard', '#6382b3', '#4170c5'], // Hong Kong ATP 250
  "hongkongwta250": ['hard', '#6382b3', '#4170c5'], // Hong Kong WTA 250
  "lavercup": ['hard', '#1c202b', '#1e212d'], // Laver Cup
  "linzwta500": ['hard', '#493d7b', '#3c454e'], // Linz WTA 500
  "loscabosatp250": ['hard', '#233462', '#5c5251'], // Los Cabos ATP 250
  "lyonwta250": ['hard', '#4c4c4c', '#c0819b'], // Lyon WTA 250
  "marseilleatp250": ['hard', '#2d465e', '#344961'], // Marseille ATP 250
  "melbourneatp250": ['hard', '#1d486b', '#0d5182'], // Melbourne ATP 250
  "melbournewta250": ['hard', '#1d486b', '#0d5182'], // Melbourne WTA 250
  "meridawta250": ['hard', '#a86aad', '#3c454e'], // Merida WTA 250
  "metzatp250": ['hard', '#1d3358', '#566062'], // Metz ATP 250
  "miami": ['hard', '#244366', '#2b5f6b'], // Miami
  "miamiwta1000": ['hard', '#244366', '#2b5f6b'], // Miami WTA 1000
  "monastirwta250": ['hard', '#3a6180', '#557752'], // Monastir WTA 250
  "monterreywta250": ['hard', '#243757', '#455d3d'], // Monterrey WTA 250
  "montpellieratp250": ['hard', '#002a5a', '#b96f96'], // Montpellier ATP 250
  "montrealatp1000": ['hard', '#334575', '#55684c'], // Montreal ATP 1000
  "montrealwta1000": ['hard', '#334575', '#55684c'], // Montreal WTA 1000
  "nanchangwta250": ['hard', '#2e425d', '#2a688d'], // Nanchang WTA 250
  "napoliatp250": ['hard', '#557752', '#495d44'], // Napoli ATP 250
  "nextgenfinals": ['hard', '#233365', '#3f68b4'], // Next Gen Finals
  "ningbowta250": ['hard', '#5c94de', '#497551'], // Ningbo WTA 250
  "parisatp1000": ['hard', '#324a3c', '#2d272b'], // Paris ATP 1000
  "portorozwta250": ['hard', '#334575', '#55684c'], // Portoroz WTA 250
  "puneatp250": ['hard', '#185375', '#475f3b'], // Pune ATP 250
  "rotterdamatp500": ['hard', '#353e39', '#201e2d'], // Rotterdam ATP 500
  "saintpetersburgwta500": ['hard', '#345b82', '#28649b'], // Saint Petersburg WTA 500
  "sandiegoatp250": ['hard', '#334072', '#2a6041'], // San Diego ATP 250
  "sandiegowta500": ['hard', '#28649b', '#2a688d'], // San Diego WTA 500
  "sanjosewta500": ['hard', '#334072', '#2a6041'], // San Jose WTA 500
  "seoulatp250": ['hard', '#0f3f70', '#42564a'], // Seoul ATP 250
  "seoulwta250": ['hard', '#334072', '#5a6a4d'], // Seoul WTA 250
  "shanghaiatp1000": ['hard', '#2d3868', '#5f6f52'], // Shanghai ATP 1000
  "shenzhenwta250": ['hard', '#345b82', '#28649b'], // Shenzhen WTA 250
  "sixkingsslam": ['hard', '#2f1e60', '#0f4183'], // Six Kings Slam
  "sofiaatp250": ['hard', '#383552', '#535d82'], // Sofia ATP 250
  "stockholmatp250": ['hard', '#27446e', '#5a8a4f'], // Stockholm ATP 250
  "sydneyatp250": ['hard', '#1d486b', '#0d5182'], // Sydney ATP 250
  "sydneywta500": ['hard', '#1d486b', '#0d5182'], // Sydney WTA 500
  "tallinnwta250": ['hard', '#243757', '#455d3d'], // Tallinn WTA 250
  "telavivatp250": ['hard', '#365798', '#315682'], // Tel Aviv ATP 250
  "thailandwta250": ['hard', '#8b528a', '#006ba0'], // Thailand WTA 250
  "tokyoatp500": ['hard', '#0d294f', '#27597f'], // Tokyo ATP 500
  "torontoatp1000": ['hard', '#0f3f70', '#42564a'], // Toronto ATP 1000
  "torontowta1000": ['hard', '#0f3f70', '#42564a'], // Toronto WTA 1000
  "usopenarthurashe": ['hard', '#2b3966', '#495d44'], // US Open Arthur Ashe
  "usopenlouisarmstrong": ['hard', '#2b3966', '#495d44'], // US Open Louis Armstrong
  "unitedcup": ['hard', '#345b82', '#28649b'], // United Cup
  "viennaatp500": ['hard', '#0f4276', '#5c5f64'], // Vienna ATP 500
  "wtaelitetrophyzhuhai": ['hard', '#25405a', '#195180'], // WTA Elite Trophy Zhuhai
  "wtafinals": ['hard', '#56398b', '#2e2b34'], // WTA Finals
  "wtafinals2019": ['hard', '#693f79', '#3b333b'], // WTA Finals 2019
  "washingtonatp500": ['hard', '#3c7dab', '#7d9a7b'], // Washington ATP 500
  "washingtonwta250": ['hard', '#3c7dab', '#7d9a7b'], // Washington WTA 250
  "winstonsalematp250": ['hard', '#0d3768', '#46652a'], // Winston Salem ATP 250
  "wuhanwta1000": ['hard', '#5c94de', '#475b3f'], // Wuhan WTA 1000
  "zhengzhouwta500": ['hard', '#2d4979', '#2b58aa'], // Zhengzhou WTA 500
  "zhuhaiatp250": ['hard', '#25405a', '#195180'], // Zhuhai ATP 250
};

const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');

/** City only, e.g. "Brisbane ATP 250" -> "brisbane": used when the exact court isn't listed. */
const cityOf = (value: string) => normalize(value.replace(/\b(?:atp|wta|itf|challenger|masters|open|day|night|court|centre|center)\b.*$/i, ''));

const BY_CITY = new Map<string, readonly [Exclude<Te4CourtSurface, 'unknown'>, string, string]>();
for (const [key, entry] of Object.entries(VENUE_COURT_COLORS)) {
  const city = key.replace(/(?:atp|wta)\d*.*$/, '');
  if (city && !BY_CITY.has(`${city}:${entry[0]}`)) BY_CITY.set(`${city}:${entry[0]}`, entry);
}

export function venueCourtColors(venueName: string | null | undefined, surface: Te4CourtSurface) {
  if (!venueName || surface === 'unknown') return null;
  const exact = VENUE_COURT_COLORS[normalize(venueName)];
  const entry = exact && exact[0] === surface ? exact : BY_CITY.get(`${cityOf(venueName)}:${surface}`);
  return entry ? { playing: entry[1], runoff: entry[2] } : null;
}
