import {
  expandHeroTuple,
  RawHeroTuple,
  ROSTER_PART_A,
  SKILL_RADIUM_WAVE,
  SKILL_RUBICON,
  SKILL_SOLAR_BEAM,
  SKILL_THERMOPYLAE,
} from './historicalRosterA';
import { ROSTER_PART_B } from './historicalRosterB';
import { ROSTER_PART_C } from './historicalRosterC';
import { unpackExtraHistoricalFigures } from './historicalDataExtra';
import { ActiveSkillDef, HeroicTemplate, TraitDef } from './types';

/**
 * 75 iconic legends from the original 226 roster elevated from S -> SS with signature active skills,
 * balancing the 500-hero codex to 220 SS Eternal Legends + 280 S Historical Masters (hannibal stays S starter).
 */
const PROMOTED_SS_SKILLS: Record<string, 'cav' | 'wall' | 'beam' | 'wave'> = {
  // Part A (27)
  pericles: 'wall',
  marcus_aurelius: 'wall',
  euclid: 'beam',
  pythagoras: 'wave',
  hippocrates: 'wave',
  homer: 'wave',
  scipio: 'cav',
  trajan: 'cav',
  constantine: 'wall',
  justinian: 'wall',
  hatshepsut: 'wall',
  imhotep: 'beam',
  darius1: 'cav',
  sargon: 'cav',
  nebuchadnezzar2: 'wall',
  hypatia: 'wave',
  ibnsina: 'wave',
  ibnbattuta: 'cav',
  ibnkhaldun: 'wave',
  mehmed2: 'beam',
  suleiman: 'cav',
  rumi: 'wave',
  chandragupta: 'cav',
  chanakya: 'wall',
  aryabhata: 'beam',
  akbar: 'cav',
  shaka: 'cav',
  // Part B (38)
  zhangheng: 'beam',
  zhenghe: 'cav',
  guanyu: 'cav',
  simaqian: 'wave',
  cailun: 'beam',
  huatuo: 'wave',
  dufu: 'wave',
  bisheng: 'beam',
  shenkuo: 'beam',
  yuefei: 'wall',
  liqingzhao: 'wave',
  kublai: 'cav',
  lishizhen: 'wave',
  wangyangming: 'wave',
  kangxi: 'wall',
  murasaki: 'wave',
  musashi: 'cav',
  nobunaga: 'cav',
  hideyoshi: 'wall',
  ieyasu: 'wall',
  joan: 'cav',
  gutenberg: 'beam',
  marcopolo: 'cav',
  elizabeth1: 'wall',
  catherine2: 'wall',
  dante: 'wave',
  copernicus: 'beam',
  kepler: 'beam',
  descartes: 'wave',
  leibniz: 'beam',
  bach: 'wave',
  franklin: 'beam',
  adamsmith: 'wave',
  gauss: 'wave',
  faraday: 'beam',
  adalovelace: 'beam',
  nightingale: 'wave',
  pasteur: 'wave',
  // Part B Modern & Part C (10)
  edison: 'beam',
  hawking: 'wave',
  mendeleev: 'wave',
  mendel: 'wave',
  vangogh: 'wave',
  armstrong: 'beam',
  magellan: 'cav',
  vascodagama: 'cav',
  raphael: 'beam',
  picasso: 'wave',
};

function applySsPromotion(r: RawHeroTuple): RawHeroTuple {
  const skill = PROMOTED_SS_SKILLS[r[0]];
  if (!skill || r[8] === 'SS') return r;
  const copy = [...r] as RawHeroTuple;
  copy[8] = 'SS';
  if (!copy[22]) copy[22] = skill;
  return copy;
}

const EFFECT_LABEL_ES: Record<TraitDef['effectType'], string> = {
  army_bonus: 'Poder Militar',
  sci_bonus: 'Ciencia',
  gold_bonus: 'Oro Comercial',
  pop_bonus: 'Límite de Población',
  crisis_shield: 'Escudo ante Crisis',
  build_speed: 'Crecimiento del Reino',
};

const SKILL_ES: Record<string, { name: string; desc: string }> = {
  rubicon_charge: {
    name: 'Carga del Rubicón',
    desc: 'Inflige 28% de daño de choque según la vida máxima enemiga',
  },
  thermopylae_wall: {
    name: 'Muro de la Égida',
    desc: 'Restaura 22% de moral y contraataca por 16% de daño',
  },
  solar_mirror: {
    name: 'Rayo Solar Celeste',
    desc: 'Concentra un haz dorado que inflige 26% de daño enemigo',
  },
  radium_wave: {
    name: 'Onda Radiante',
    desc: 'Inflige 22% de daño enemigo e impulsa aliados +12%',
  },
};

/**
 * Spanish metadata for the original 226 real historical figures:
 * [esTitle, esTrait, optionalEsName]
 * (The 274 figures in historicalDataExtra.ts carry native en/zh/es metadata directly.)
 */
const HERO_ES_META: Record<string, [string, string, string?]> = {
  // === PART A: Greece & Rome (35) ===
  caesar: ['Dictador de Roma', 'Doctrina Legionaria', 'Julio César'],
  leonidas: ['Rey de Esparta', 'Disciplina Espartana', 'Leónidas I'],
  archimedes: ['Sabio de Siracusa', 'Geometría de Asedio', 'Arquímedes'],
  aristotle: ['Maestro del Liceo', 'Sabiduría del Liceo', 'Aristóteles'],
  alexander: ['Conquistador de Persia', 'Cuña de Compañeros', 'Alejandro Magno'],
  socrates: ['Tábano de Atenas', 'Método Dialéctico', 'Sócrates'],
  plato: ['Fundador de la Academia', 'La República', 'Platón'],
  augustus: ['Primer Emperador Romano', 'Pax Romana', 'César Augusto'],
  pericles: ['Estadista de Atenas', 'Mecenas del Partenón'],
  marcus_aurelius: ['Emperador Filósofo', 'Meditaciones Estoicas', 'Marco Aurelio'],
  cicero: ['Orador de la República', 'Retórica de Plata', 'Marco Tulio Cicerón'],
  herodotus: ['Padre de la Historia', 'Las Historias', 'Heródoto'],
  thucydides: ['Historiador Político', 'Crónica Realista', 'Tucídides'],
  euclid: ['Padre de la Geometría', 'Axiomas de los Elementos', 'Euclides'],
  pythagoras: ['Sabio Armónico', 'Proporciones Áureas', 'Pitágoras'],
  hippocrates: ['Padre de la Medicina', 'Juramento Clínico', 'Hipócrates'],
  homer: ['Bardo Épico', 'Ilíada y Odisea', 'Homero'],
  sappho: ['Décima Musa', 'Lírica de Lesbos', 'Safo'],
  spartacus: ['Gladiador Rebelde', 'Cadenas Rotas', 'Espartaco'],
  scipio: ['Vencedor de Zama', 'Maestría de Zama', 'Escipión el Africano'],
  hannibal: ['Azote de los Alpes', 'Flanqueo de Cannas', 'Aníbal Barca'],
  trajan: ['Optimus Princeps', 'Foro Imperial', 'Trajano'],
  hadrian: ['Emperador Constructor', 'Muro de Adriano', 'Adriano'],
  virgil: ['Poeta de Roma', 'Verso de la Eneida', 'Virgilio'],
  ovid: ['Maestro del Mito', 'Metamorfosis', 'Ovidio'],
  galen: ['Médico Imperial', 'Anatomía Arterial', 'Galeno de Pérgamo'],
  plutarch: ['Maestro Biógrafo', 'Vidas Paralelas', 'Plutarco'],
  ptolemy: ['Cartógrafo Estelar', 'Atlas Almagesto', 'Claudio Ptolomeo'],
  eratosthenes: ['Medidor de la Tierra', 'Sombra de Siena', 'Eratóstenes'],
  epictetus: ['Estoico Liberto', 'Ciudadela Interior', 'Epicteto'],
  seneca: ['Estadista Estoico', 'Cartas a Lucilio', 'Séneca el Joven'],
  boudica: ['Reina Guerrera Icena', 'Furia de Carros'],
  constantine: ['Fundador de Constantinopla', 'Nueva Roma', 'Constantino el Grande'],
  justinian: ['Emperador Legislador', 'Corpus Juris', 'Justiniano I'],
  theodora: ['Corregente de Bizancio', 'Púrpura Imperial', 'Emperatriz Teodora'],

  // === PART A: Near East, Egypt & Islamic Golden Age (30) ===
  cleopatra: ['Reina de Alejandría', 'Comercio de Alejandría', 'Cleopatra VII'],
  cyrus: ['Rey de los Cuatro Confines', 'Cilindro de Ciro', 'Ciro el Grande'],
  saladin: ['Sultán de Egipto y Siria', 'Caballerosidad de Hattin', 'Saladino'],
  ramesses2: ['Faraón Constructor', 'Abu Simbel', 'Ramsés II'],
  hammurabi: ['Rey de Babilonia', 'Estela de la Ley'],
  hatshepsut: ['Reina Faraón', 'Expedición a Punt'],
  imhotep: ['Primer Arquitecto', 'Pirámide Escalonada'],
  darius1: ['Rey de los Caminos', 'Camino Real', 'Darío el Grande'],
  sargon: ['Primer Emperador', 'Estandarte Acadio', 'Sargón de Acad'],
  nebuchadnezzar2: ['Rey de las Puertas', 'Puerta de Ishtar', 'Nabucodonosor II'],
  zenobia: ['Reina de Palmira', 'Reina de las Caravanas', 'Reina Zenobia'],
  hypatia: ['Estrella de Alejandría', 'Astrolabio de Bronce', 'Hipatia'],
  ibnsina: ['Príncipe de los Médicos', 'Canon de Medicina', 'Avicena (Ibn Sina)'],
  alkhwarizmi: ['Padre del Álgebra', 'Lógica Algorítmica', 'Al-Juarismi'],
  ibnbattuta: ['Gran Viajero', 'Rutas de la Rihla'],
  ibnkhaldun: ['Padre de la Sociología', 'Ciclos de la Muqaddimah', 'Ibn Jaldún'],
  omarkhayyam: ['Poeta Astrónomo', 'Calendario Yalalí', 'Omar Jayam'],
  alrazi: ['Maestro Clínico', 'Tratado de la Viruela'],
  alidrisi: ['Cartógrafo de Plata', 'Tabula Rogeriana'],
  harun: ['Califa de la Edad de Oro', 'Esplendor de Bagdad', 'Harún al-Rashid'],
  mehmed2: ['El Conquistador', 'Cañón Basílica', 'Mehmed II'],
  suleiman: ['El Legislador', 'Código Kanuni', 'Solimán el Magnífico'],
  sinan: ['Arquitecto Jefe Otomano', 'Cúpula Selimiye'],
  rumi: ['Poeta de la Unidad', 'Armonía Masnavi'],
  averroes: ['El Comentador', 'Razón y Fe', 'Averroes (Ibn Rushd)'],
  maimonides: ['Polímata Cordobés', 'Guía de Perplejos', 'Maimónides'],
  aljazari: ['Maestro de Autómatas', 'Engranajes de Cigüeñal'],
  xerxes: ['Rey de Naciones', 'Puente del Helesponto', 'Jerjes I'],
  khadija: ['Gran Mercader de Caravanas', 'Gremio de La Meca', 'Jadiya'],
  hafez: ['Ruiseñor de Shiraz', 'Lírica del Diván'],

  // === PART A: South Asia, Americas & Africa (20) ===
  ashoka: ['Emperador del Dharma', 'Edictos en Roca', 'Aśoka el Grande'],
  ramanujan: ['Prodigio Matemático', 'Series Infinitas'],
  mansamusa: ['Soberano Dorado', 'Oro de Tombuctú'],
  pachacuti: ['Transformador de la Tierra', 'Piedra de Machu Picchu', 'Pachacútec'],
  chandragupta: ['Fundador de Maurya', 'Cuerpo de Elefantes'],
  chanakya: ['Maestro Estratega', 'Arthashastra'],
  aryabhata: ['Sabio del Cero y Órbitas', 'Cero Posicional'],
  brahmagupta: ['Reglas del Cero', 'Aritmética del Cero'],
  sushruta: ['Cirujano Antiguo', 'Compendio Quirúrgico'],
  kalidasa: ['Poeta Clásico', 'Drama Shakuntala'],
  akbar: ['Unificador Mogol', 'Salón del Diálogo', 'Akbar el Grande'],
  shahjahan: ['Mecenas del Mármol', 'Mármol del Taj Mahal'],
  cvraman: ['Físico de la Luz', 'Efecto Raman'],
  tagore: ['Bardo de Bengala', 'Canto Gitanjali'],
  sundiata: ['Rey León de Malí', 'Carta de Kouroukan'],
  amina: ['Reina Guerrera de Zazzau', 'Murallas de Tierra', 'Reina Amina'],
  shaka: ['Táctico Zulú', 'Cerco Cuernos de Toro', 'Shaka Zulú'],
  menelik2: ['Defensor de Adua', 'Victoria de Adua', 'Menelik II'],
  nezahualcoyotl: ['Rey Poeta de Texcoco', 'Dique de Texcoco', 'Nezahualcóyotl'],
  frida: ['Pintora de Coyoacán', 'Paleta de la Casa Azul'],

  // === PART B: East Asia (60) ===
  qinshihuang: ['Primer Emperador', 'Decreto Imperial'],
  confucius: ['Gran Maestro', 'Tres Mil Discípulos', 'Confucio'],
  laozi: ['Guardián de Archivos', 'Dao De Jing'],
  suntzu: ['Maestro de la Estrategia', 'El Arte de la Guerra'],
  zhugeliang: ['Dragón Durmiente', 'Formación Óctuple'],
  caocao: ['Caudillo Poeta', 'Granjas Militares'],
  hanwudi: ['Emperador Marcial', 'Apertura de la Ruta de la Seda', 'Emperador Wu de Han'],
  wuzetian: ['Única Emperatriz Regente', 'Exámenes Imperiales'],
  taizong: ['Kan Celestial', 'Era Zhenguan', 'Emperador Taizong'],
  genghis: ['Soberano Universal', 'Posta Esteparia Yam', 'Gengis Kan'],
  libai: ['Poeta Inmortal', 'Verso Celestial'],
  sushi: ['Erudito Renacentista', 'Calzada Su'],
  yisunsin: ['Almirante Invicto', 'Flota de Barcos Tortuga'],
  sejong: ['Creador del Hangul', 'Escritura Hangul', 'Sejong el Grande'],
  zhangheng: ['Artesano Celeste', 'Sismoscopio de Bronce'],
  zhenghe: ['Almirante del Tesoro', 'Viajes del Tesoro'],
  guanyu: ['Santo Marcial', 'Hoja del Dragón Verde'],
  simaqian: ['Gran Historiador', 'Registros Históricos'],
  cailun: ['Maestro del Papel', 'Papel de Corteza y Cáñamo'],
  huatuo: ['Cirujano Divino', 'Anestesia Mafeisan'],
  zhangzhongjing: ['Sabio Médico', 'Tratado de Fiebres'],
  zuchongzhi: ['Calculador de Pi', 'Pi de Siete Dígitos'],
  dufu: ['Poeta Historiador', 'Verso de la Cabaña'],
  xuanzang: ['Peregrino de la Seda', 'Crónicas del Gran Tang'],
  bisheng: ['Inventor de Tipos Móviles', 'Tipos Móviles de Arcilla'],
  shenkuo: ['Polímata de Mengxi', 'Ensayos del Estanque de Sueños'],
  yuefei: ['General Leal', 'Ejército de la Familia Yue'],
  songci: ['Padre de la Medicina Forense', 'Lavado de Agravios'],
  liqingzhao: ['Maestra del Verso Ci', 'Verso de Jade'],
  kublai: ['Kan de Janbalic', 'Papel Moneda', 'Kublai Kan'],
  lishizhen: ['Maestro Herbolario', 'Compendio de Materia Médica'],
  wangyangming: ['Sabio de la Acción', 'Unidad de Saber y Obra'],
  xuguangqi: ['Puente de Ciencias', 'Enciclopedia Agrícola'],
  songyingxing: ['Enciclopedista Artesanal', 'Obras del Cielo'],
  qijiguang: ['Defensor Costero', 'Formación Pato Mandarín'],
  kangxi: ['Reinado Más Largo', 'Atlas Imperial', 'Emperador Kangxi'],
  caoxueqin: ['Novelista de Sueños', 'Espejo del Pabellón Rojo'],
  banzhao: ['Primera Historiadora', 'Libro de Han'],
  liuhui: ['Cortador de Círculos', 'Límite Poligonal'],
  guoshoujing: ['Gran Astrónomo', 'Calendario Shoushi'],
  murasaki: ['Primera Novelista', 'Historia de Genji'],
  musashi: ['Santo de la Espada', 'Libro de los Cinco Anillos'],
  nobunaga: ['Daimio Revolucionario', 'Descargas de Arcabuz'],
  hideyoshi: ['Unificador Campesino', 'Castillo de Osaka'],
  ieyasu: ['Shogun Paciente', 'Paz de Edo'],
  basho: ['Maestro del Haiku', 'Sendas de Oku'],
  hokusai: ['Pintor de la Ola', 'La Gran Ola'],
  jangyeongsil: ['Inventor Real', 'Reloj de Agua Automático'],
  tranhungdao: ['Estratega Fluvial', 'Estacas de Bach Dang'],
  qianlong: ['Emperador Coleccionista', 'Cuatro Tesoros', 'Emperador Qianlong'],
  huamulan: ['Reina Guerrera Shang', 'Hacha de Bronce'],
  weiqing: ['Gran Mariscal', 'Fortaleza de Carros'],
  huoqubing: ['General Meteoro', 'Incursión Relámpago'],
  zhangqian: ['Enviado de la Seda', 'Embajada Occidental'],
  fanli: ['Estratega Mercantil', 'Regla de Tao Zhugong'],
  luban: ['Patrón de Constructores', 'Sierra y Escala de Nubes'],
  libing: ['Domador de Ríos', 'Presa de Dujiangyan'],
  yuchang: ['Sabio de Óptica y Paz', 'Óptica Estenopeica'],
  huangdaopo: ['Pionera Textil', 'Rueca de Tres Husos'],
  wudaozi: ['Sabio de la Pintura', 'Túnicas al Viento'],
  wangxizhi: ['Sabio de la Caligrafía', 'Pabellón de las Orquídeas'],

  // === PART B: Europe & Global Modernity (56) ===
  davinci: ['Polímata Renacentista', 'Maestría del Códice'],
  newton: ['Padre de la Física', 'Año Milagroso'],
  galileo: ['Mensajero Sideral', 'Lunas de Júpiter'],
  shakespeare: ['Bardo de Avon', 'Teatro del Globo'],
  napoleon: ['Emperador de la Táctica', 'Código Napoleónico', 'Napoleón Bonaparte'],
  mozart: ['Prodigio Musical', 'Sinfonía Divina'],
  beethoven: ['Titán de la Sinfonía', 'Oda a la Alegría'],
  darwin: ['Naturalista del Beagle', 'Selección Natural'],
  michelangelo: ['Escultor Divino', 'Bóveda Sixtina', 'Miguel Ángel'],
  charlemagne: ['Padre de Europa', 'Renacimiento Carolingio', 'Carlomagno'],
  joan: ['Doncella de Orleans', 'Estandarte de Orleans', 'Juana de Arco'],
  gutenberg: ['Maestro de la Imprenta', 'Tipos Móviles de Metal'],
  marcopolo: ['Enviado de la Ruta de la Seda', 'Crónica de la Seda'],
  elizabeth1: ['Reina Virgen', 'Desafío a la Armada', 'Isabel I'],
  catherine2: ['Emperatriz Ilustrada', 'Mecenas del Hermitage', 'Catalina la Grande'],
  dante: ['Poeta Supremo', 'Divina Comedia'],
  brunelleschi: ['Ingeniero de la Cúpula', 'Cúpula de Florencia'],
  machiavelli: ['Realista Político', 'El Príncipe', 'Nicolás Maquiavelo'],
  copernicus: ['Sabio Heliocéntrico', 'Modelo Heliocéntrico', 'Nicolás Copérnico'],
  kepler: ['Legislador del Cielo', 'Órbitas Elípticas'],
  descartes: ['Pensador de Coordenadas', 'Plano Cartesiano'],
  pascal: ['Prodigio del Cálculo', 'Engranajes Pascalina'],
  leibniz: ['Polímata Binario', 'Binario y Cálculo'],
  bach: ['Maestro de la Fuga', 'Clave Bien Temperado'],
  voltaire: ['Ingenio Ilustrado', 'Sátira de Cándido'],
  franklin: ['Diplomático del Rayo', 'Pararrayos'],
  adamsmith: ['Padre de la Economía', 'Riqueza de las Naciones'],
  jameswatt: ['Pionero del Vapor', 'Condensador Separado'],
  lavoisier: ['Padre de la Química', 'Conservación de la Masa'],
  gauss: ['Príncipe de las Matemáticas', 'Distribución Normal'],
  faraday: ['Señor de la Electricidad', 'Inducción de Dínamo'],
  adalovelace: ['Primera Programadora', 'Algoritmo Analítico'],
  nightingale: ['Dama de la Lámpara', 'Diagrama de la Rosa'],
  pasteur: ['Maestro de la Microbiología', 'Pasteurización y Vacunas'],
  janeausten: ['Novelista del Ingenio', 'Orgullo y Prejuicio'],
  curie: ['Pionera de la Radiación', 'Indagación Luminosa'],
  einstein: ['Maestro de la Relatividad', 'Curvatura del Espacio-Tiempo'],
  tesla: ['Mago de la Corriente Alterna', 'Corriente Alterna'],
  turing: ['Padre de la Computación', 'Máquina Universal'],
  lincoln: ['Gran Emancipador', 'Resolución de Gettysburg'],
  edison: ['Inventor de Menlo Park', '1093 Patentes'],
  bell: ['Pionero de la Voz', 'Primer Teléfono'],
  orville: ['Primer Aviador', 'Alas de Kitty Hawk'],
  rosalind: ['Cristalógrafa del ADN', 'Foto 51 Rayos X'],
  gracehopper: ['Almirante de Compiladores', 'Compilador COBOL'],
  kjohnson: ['Matemática Orbital', 'Trayectoria Apolo'],
  feynman: ['Intérprete Cuántico', 'Diagramas de Feynman'],
  hawking: ['Teórico de Agujeros Negros', 'Radiación de Hawking'],
  mendeleev: ['Arquitecto Periódico', 'Tabla Periódica', 'Dmitri Mendeléyev'],
  fleming: ['Descubridor de la Penicilina', 'Moho Penicilina'],
  mendel: ['Padre de la Genética', 'Herencia de Guisantes'],
  nobel: ['Fundador de los Premios', 'Legado Nobel'],
  vangogh: ['Pintor Estrellado', 'La Noche Estrellada'],
  amundsen: ['Pionero del Polo Sur', 'Maestría Polar'],
  armstrong: ['Primer Hombre en la Luna', 'Un Gran Salto'],
  washington: ['Cincinato de la República', 'Precedente de Dos Mandatos'],

  // === PART C: Explorers, Renaissance & Global Legends (25) ===
  bolivar: ['El Libertador', 'Cruce de los Andes'],
  yuanlongping: ['Padre del Arroz Híbrido', 'Súper Arroz Híbrido'],
  qianxuesen: ['Padre Aeroespacial', 'Cibernética de Ingeniería'],
  magellan: ['Circunnavegante', 'Estrecho de Magallanes', 'Fernando de Magallanes'],
  vascodagama: ['Pionero de las Especias', 'Ruta del Cabo'],
  columbus: ['Navegante del Atlántico', 'Vientos Alisios', 'Cristóbal Colón'],
  william_conq: ['Duque de Normandía', 'Libro Domesday', 'Guillermo el Conquistador'],
  richard1: ['Rey Cruzado', 'Vanguardia de Arsuf', 'Ricardo Corazón de León'],
  eleanor: ['Reina de Dos Coronas', 'Corte Trovadoresca', 'Leonor de Aquitania'],
  chaucer: ['Padre del Verso Inglés', 'Cuentos de Canterbury'],
  lorenzo_medici: ['El Magnífico', 'Mecenazgo Médici', 'Lorenzo de Médici'],
  raphael: ['Maestro de la Armonía', 'Escuela de Atenas', 'Rafael Sanzio'],
  vesalius: ['Padre de la Anatomía', 'Atlas Fabrica', 'Andrés Vesalio'],
  tycho: ['Señor de Uraniborg', 'Observatorio Isleño'],
  cervantes: ['Caballero de las Letras', 'Don Quijote'],
  rembrandt: ['Maestro de la Luz', 'Claroscuro Vivo'],
  hooke: ['Polímata de Micrographia', 'Célula al Microscopio'],
  humboldt: ['Red de la Naturaleza', 'Ecología del Cosmos', 'Alejandro de Humboldt'],
  nelson: ['Almirante de Trafalgar', 'Ruptura de Trafalgar'],
  hugo: ['Voz de París', 'Los Miserables', 'Víctor Hugo'],
  picasso: ['Titán Cubista', 'Prisma Cubista'],
  shackleton: ['Capitán del Endurance', 'Toda la Tripulación a Salvo'],
  earhart: ['Pionera del Cielo', 'Atlántico en Solitario'],
  gagarin: ['Primer Cosmonauta', 'Órbita Vostok'],
};

function formatEraEs(enEra: string): string {
  return enEra.replace(/\bBC\b/g, 'a. C.').replace(/\bAD\b/g, 'd. C.');
}

function formatMilestoneEs(enMilestone: string): string {
  return enMilestone.replace(/^Age\s+(\d+):/i, 'Edad $1:');
}

function resolveDefaultSsSkill(hero: HeroicTemplate): ActiveSkillDef {
  if (hero.occupation === 'hoplite') return SKILL_THERMOPYLAE;
  if (hero.occupation === 'monarch' || hero.stats.might >= 82) return SKILL_RUBICON;
  if (hero.occupation === 'architect' || hero.occupation === 'smith' || hero.stats.craft >= 88) {
    return SKILL_SOLAR_BEAM;
  }
  return SKILL_RADIUM_WAVE;
}

function localizeHeroEs(hero: HeroicTemplate): HeroicTemplate {
  const meta = HERO_ES_META[hero.id];
  const esTitle = hero.title.es ?? (meta ? meta[0] : hero.title.en);
  const esTrait = hero.trait.name.es ?? (meta ? meta[1] : hero.trait.name.en);
  const esName = hero.name.es ?? (meta && meta[2] ? meta[2] : hero.name.en);
  const effEs = EFFECT_LABEL_ES[hero.trait.effectType];
  const pct = Math.round(hero.trait.value * 100);
  // UNIFIED RULE: ONLY SS Eternal Legends possess an active battle skill (unlocked upon Ascension);
  // S / A / B / C mortal figures strictly have NO combat skill.
  const resolvedBaseSkill =
    hero.rarity === 'SS' ? hero.activeSkill ?? resolveDefaultSsSkill(hero) : undefined;
  const skillEs = resolvedBaseSkill ? SKILL_ES[resolvedBaseSkill.id] : undefined;

  const localizedSkill: ActiveSkillDef | undefined = resolvedBaseSkill
    ? {
        ...resolvedBaseSkill,
        name: {
          ...resolvedBaseSkill.name,
          es: skillEs ? skillEs.name : resolvedBaseSkill.name.en,
        },
        desc: {
          ...resolvedBaseSkill.desc,
          es: skillEs ? skillEs.desc : resolvedBaseSkill.desc.en,
        },
      }
    : undefined;

  return {
    ...hero,
    name: { ...hero.name, es: esName },
    title: { ...hero.title, es: esTitle },
    eraLabel: { ...hero.eraLabel, es: hero.eraLabel.es ?? formatEraEs(hero.eraLabel.en) },
    peakNote: {
      ...hero.peakNote,
      es:
        hero.peakNote.es ??
        `Apogeo histórico: ${hero.peakStart}–${hero.peakEnd} años (Vivió ${hero.lifespan} años)`,
    },
    trait: {
      ...hero.trait,
      name: { ...hero.trait.name, es: esTrait },
      desc: {
        ...hero.trait.desc,
        es:
          hero.trait.desc.es ??
          (hero.rarity === 'SS'
            ? `${effEs} +${pct}% por estrella tras ascender`
            : `${effEs} +${pct}% en el cargo`),
      },
    },
    activeSkill: localizedSkill,
    bio: { ...hero.bio, es: hero.bio.es ?? hero.bio.en },
    milestone: hero.milestone
      ? { ...hero.milestone, es: hero.milestone.es ?? formatMilestoneEs(hero.milestone.en) }
      : undefined,
  };
}

/**
 * Unified 500-Figure Global Real Historical Roster (220 SS Eternal Legends + 280 S Historical Masters).
 * Every single figure has verified real birth-death years, accurate real lifespan, historical peak age window,
 * unique 6-stat profile, named characteristic trait, real-life biography, iconic milestone,
 * and complete 3-language (en / zh / es) localization without Chinese fallback.
 */
export const HISTORICAL_FIGURES: HeroicTemplate[] = [
  ...[...ROSTER_PART_A, ...ROSTER_PART_B, ...ROSTER_PART_C]
    .map(applySsPromotion)
    .map(expandHeroTuple),
  ...unpackExtraHistoricalFigures(),
].map(localizeHeroEs);
