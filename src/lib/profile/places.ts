/** Countries and languages: codes in the database, French names on screen. */

export const COUNTRY_CODES =
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(
    " ",
  );

/** Offered first, under the name their speakers use. */
export const MAIN_LANGUAGES: Record<string, string> = {
  fr: "Français",
  rn: "Kirundi",
  sw: "Kiswahili",
  en: "English",
};

export const OTHER_LANGUAGE_CODES =
  "af ak am ar az be bg bm bn bs ca cs cy da de ee el eo es et eu fa ff fi ga gl gu ha he hi hr ht hu hy id ig is it ja ka kk kg ki km ko ku ky lb lg ln lo lt lu lv mg mk ml mn mr ms mt my nb nd ne nl nn ny om or pa pl ps pt ro ru rw sg si sk sl sn so sq sr ss st su sv ta te tg th ti tk tn tr ts uk ur uz ve vi wo xh yo zh zu".split(
    " ",
  );

const countries = new Intl.DisplayNames("fr", { type: "region" });
const languages = new Intl.DisplayNames("fr", { type: "language" });

function name(names: Intl.DisplayNames, code: string): string {
  try {
    return names.of(code) ?? code;
  } catch {
    return code;
  }
}

export const countryName = (code: string) => name(countries, code.toUpperCase());

/** « kirundi » is what people say here, not « roundi ». */
export const languageName = (code: string) =>
  ({ rn: "kirundi", sw: "kiswahili" })[code] ?? name(languages, code);

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
