import { RegionKey } from '../core/types';

export type ModularRoleKey = 'emperor' | 'general' | 'scholar' | 'merchant' | 'artisan' | 'oracle' | 'warden' | 'pioneer';

export interface ModularFaceMeta {
  readonly index: number; readonly id: string; readonly col: number; readonly row: number;
  readonly sx: number; readonly sy: number; readonly centerX: number; readonly chinY: number;
  readonly bottomY: number; readonly topY: number; readonly headW: number; readonly eyeY: number;
  readonly gender: 'm' | 'f'; readonly region: RegionKey; readonly roles: readonly ModularRoleKey[];
  readonly hasBeard: boolean; readonly hasHairOrnaments: boolean;
}

export interface ModularBodyMeta {
  readonly index: number; readonly id: string; readonly col: number; readonly row: number;
  readonly sx: number; readonly sy: number; readonly collarX: number; readonly collarY: number;
  readonly gender: 'm' | 'f' | 'any'; readonly region: RegionKey; readonly roles: readonly ModularRoleKey[];
}

export const FACES_ATLAS_CELL = 64 as const;
export const BODIES_ATLAS_CELL = 112 as const;

type FaceRow = readonly [string, number, number, number, number, number, number, number, number, 'm' | 'f', RegionKey, readonly ModularRoleKey[], 0 | 1, 0 | 1];
type BodyRow = readonly [string, number, number, number, number, 'm' | 'f' | 'any', RegionKey, readonly ModularRoleKey[]];

const FACE_ROWS: readonly FaceRow[] = [
  ["ea_emperor",0,0,32,55,55,14,27,35,"m","east_asia",["emperor","general","scholar"],0,0],
  ["med_sage",1,0,32,53,59,14,33,34,"m","mediterranean",["scholar","emperor","oracle"],1,0],
  ["med_scholar_f",2,0,33,55,56,15,37,36,"f","mediterranean",["scholar","oracle","emperor","merchant"],0,0],
  ["med_warrior",3,0,33,54,59,15,30,35,"m","mediterranean",["general","warden","emperor"],1,0],
  ["ea_empress",0,1,36,55,56,11,39,34,"f","east_asia",["emperor","oracle","scholar"],0,1],
  ["ne_vizier",1,1,32,54,57,16,32,36,"m","near_east",["emperor","merchant","scholar","general"],1,0],
  ["nordic_chief",2,1,33,54,56,14,36,35,"m","mediterranean",["general","warden","pioneer"],1,0],
  ["africa_queen",3,1,33,55,56,15,35,36,"f","sub_saharan",["emperor","warden","oracle","merchant"],0,1],
  ["italian_inventor",0,2,32,54,56,12,37,34,"m","mediterranean",["artisan","scholar","merchant"],1,0],
  ["indus_healer_f",1,2,32,50,53,13,36,32,"f","indus",["oracle","scholar","emperor","pioneer"],0,0],
  ["elder_sage",2,2,32,52,60,14,30,34,"m","east_asia",["scholar","oracle","artisan"],1,0],
  ["scout_boy",3,2,32,55,55,14,37,35,"m","mediterranean",["warden","pioneer","merchant"],0,0],
  ["inca_ruler",0,3,32,52,54,14,35,34,"m","mesoamerica",["emperor","general","warden","pioneer"],0,1],
  ["renaissance_lady",1,3,32,52,54,12,40,33,"f","mediterranean",["emperor","scholar","oracle","merchant"],0,1],
  ["grizzled_captain",2,3,32,54,59,15,30,35,"m","mediterranean",["general","merchant","warden","emperor"],1,0],
  ["silver_oracle_f",3,3,32,54,58,13,34,34,"f","mediterranean",["oracle","scholar","emperor"],0,0],
  ["victorian_scientist",0,4,32,55,56,14,34,35,"m","mediterranean",["scholar","artisan","emperor","general"],0,0],
  ["desert_warrior_f",1,4,32,54,56,11,39,33,"f","near_east",["general","warden","emperor"],0,0],
  ["master_craftsman",2,4,32,55,56,15,33,36,"m","mediterranean",["artisan","merchant","pioneer"],1,0],
  ["ea_poet_f",3,4,32,53,55,13,38,34,"f","east_asia",["oracle","scholar","pioneer","merchant"],0,1],
  ["wise_monk",0,5,32,55,56,17,30,37,"m","indus",["oracle","scholar","emperor","warden"],0,0],
  ["silver_diplomat",1,5,32,53,58,15,31,35,"m","mediterranean",["emperor","scholar","general","merchant"],1,0],
  ["bob_explorer_f",2,5,32,55,56,14,38,35,"f","mediterranean",["warden","scholar","oracle","pioneer"],0,0],
  ["egypt_pharaoh_f",3,5,31,53,55,13,38,34,"f","near_east",["emperor","oracle","merchant"],0,0],
  ["steppe_khan",0,6,32,52,53,11,33,32,"m","east_asia",["general","emperor","warden"],1,0],
  ["roman_empress",1,6,31,52,53,12,37,33,"f","mediterranean",["emperor","oracle","scholar"],0,1],
  ["samurai_strategist",2,6,31,55,55,13,31,35,"m","east_asia",["general","emperor","warden"],0,0],
  ["elizabethan_noble_f",3,6,32,55,55,11,39,34,"f","mediterranean",["emperor","merchant","scholar"],0,0],
  ["mayan_astronomer",0,7,31,55,55,14,36,35,"m","mesoamerica",["scholar","oracle","emperor"],0,1],
  ["norse_shieldmaiden",1,7,32,50,50,10,33,31,"f","mediterranean",["general","warden","pioneer"],0,1],
  ["ottoman_sultan",2,7,32,54,58,14,32,35,"m","near_east",["emperor","general","merchant"],1,0],
  ["prodigy_inventor_f",3,7,31,55,55,13,38,35,"f","mediterranean",["artisan","scholar","pioneer"],0,0],
  ["african_griot",0,8,32,54,57,15,31,35,"m","sub_saharan",["oracle","scholar","emperor"],1,0],
  ["tang_poetess_f",1,8,32,55,55,10,34,33,"f","east_asia",["oracle","emperor","scholar"],0,1],
  ["renaissance_sculptor",2,8,32,54,59,14,34,35,"m","mediterranean",["artisan","scholar","oracle"],1,0],
  ["baroque_composer",3,8,33,55,56,12,37,34,"m","mediterranean",["oracle","scholar","emperor"],0,0],
];

const BODY_ROWS: readonly BodyRow[] = [
  ["ea_dragon_robe",0,0,56,26,"any","east_asia",["emperor","scholar"]],
  ["greek_hoplite",1,0,56,27,"m","mediterranean",["general","warden"]],
  ["renaissance_astronomer",2,0,56,26,"any","mediterranean",["scholar","artisan"]],
  ["paladin_knight",3,0,56,26,"any","mediterranean",["general","emperor"]],
  ["silk_vizier",0,1,56,26,"any","near_east",["merchant","scholar","emperor"]],
  ["egypt_pharaoh",1,1,56,26,"any","near_east",["emperor","oracle"]],
  ["forest_ranger",2,1,56,26,"any","mediterranean",["warden","pioneer"]],
  ["master_artisan",3,1,56,26,"any","mediterranean",["artisan","pioneer"]],
  ["persian_navigator",0,2,56,26,"any","near_east",["merchant","scholar","oracle"]],
  ["steppe_warlord",1,2,56,26,"any","east_asia",["general","warden"]],
  ["royal_empress_gown",2,2,56,26,"f","mediterranean",["emperor","oracle","scholar"]],
  ["imperial_admiral",3,2,56,26,"any","mediterranean",["emperor","general","merchant"]],
  ["roman_senator",0,3,56,26,"any","mediterranean",["emperor","scholar","oracle"]],
  ["inca_sun_priest",1,3,56,27,"any","mesoamerica",["emperor","oracle","warden"]],
  ["alchemist_scientist",2,3,56,26,"any","mediterranean",["scholar","artisan","oracle"]],
  ["agrarian_pioneer",3,3,56,26,"any","mediterranean",["pioneer","merchant"]],
  ["imperial_sovereign",0,4,56,26,"any","mediterranean",["emperor","general"]],
  ["grand_archivist",1,4,56,26,"any","mediterranean",["scholar","oracle"]],
  ["ea_voyager",2,4,56,26,"any","east_asia",["merchant","warden","pioneer"]],
  ["siege_forgemaster",3,4,56,26,"m","mediterranean",["artisan","general"]],
  ["emerald_muse_gown",0,5,56,26,"f","mediterranean",["oracle","emperor","scholar"]],
  ["herbalist_healer",1,5,56,26,"any","east_asia",["oracle","pioneer","scholar"]],
  ["crimson_halberdier",2,5,56,27,"any","mediterranean",["general","warden"]],
  ["master_architect",3,5,56,26,"any","mediterranean",["artisan","scholar"]],
  ["samurai_armor",0,6,56,26,"any","east_asia",["general","warden","emperor"]],
  ["ottoman_caftan",1,6,56,26,"any","near_east",["emperor","general","merchant"]],
  ["elizabethan_ruff_gown",2,6,56,29,"f","mediterranean",["emperor","scholar","oracle"]],
  ["mayan_feathered_mantle",3,6,56,26,"m","mesoamerica",["oracle","emperor","scholar","general"]],
  ["norse_chainmail",0,7,56,26,"any","mediterranean",["general","warden","pioneer"]],
  ["baroque_composer_coat",1,7,56,26,"any","mediterranean",["oracle","scholar","artisan"]],
  ["ming_crane_robe",2,7,56,26,"any","east_asia",["emperor","scholar","merchant"]],
  ["sculptor_apron",3,7,56,26,"any","mediterranean",["artisan","pioneer","scholar"]],
  ["viking_navigator_cloak",0,8,56,26,"any","mediterranean",["pioneer","merchant","warden"]],
  ["tang_pipa_dress",1,8,56,27,"f","east_asia",["oracle","emperor","scholar"]],
  ["victorian_engineer_coat",2,8,56,26,"any","mediterranean",["artisan","scholar","merchant"]],
  ["greek_oracle_chiton",3,8,56,27,"m","mediterranean",["oracle","scholar","emperor"]],
];

export const MODULAR_FACES: readonly ModularFaceMeta[] = FACE_ROWS.map(([id, col, row, centerX, chinY, bottomY, topY, headW, eyeY, gender, region, roles, b, o], index) => ({
  index, id, col, row, sx: col * FACES_ATLAS_CELL, sy: row * FACES_ATLAS_CELL,
  centerX, chinY, bottomY, topY, headW, eyeY, gender, region, roles, hasBeard: b === 1, hasHairOrnaments: o === 1,
}));

export const MODULAR_BODIES: readonly ModularBodyMeta[] = BODY_ROWS.map(([id, col, row, collarX, collarY, gender, region, roles], index) => ({
  index, id, col, row, sx: col * BODIES_ATLAS_CELL, sy: row * BODIES_ATLAS_CELL,
  collarX, collarY, gender, region, roles,
}));
