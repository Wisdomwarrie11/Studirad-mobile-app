import { WORD_SCRAMBLE_ITEMS, seededShuffle } from './radiographicGameData';

export const SCRABBLE_BOARD_SIZE = 11;

export type MultiplierType = 'NONE' | 'DL' | 'TL' | 'DW' | 'TW' | 'CENTER';

export interface ScrabbleTile {
  id: string;
  letter: string; // 'A'-'Z' or '?' for wildcard blank
  points: number;
  assignedLetter?: string; // Selected A-Z when blank '?' is placed on board
}

export interface BoardCellTile {
  id: string;
  letter: string; // Displayed uppercase A-Z
  points: number; // 0 if played from wildcard blank
  isBlank: boolean;
  placedByUserId?: string;
}

export type ScrabbleBoard = (BoardCellTile | null)[][];

export interface ScrabblePlacement {
  row: number;
  col: number;
  tile: ScrabbleTile;
  assignedLetter?: string;
}

export interface WordFormedScore {
  word: string;
  points: number;
  isRadiography: boolean;
  category: string;
  meaning: string;
}

export interface MoveValidationResult {
  valid: boolean;
  error?: string;
  totalPoints: number;
  bingoBonus: number;
  radBonusPoints: number;
  wordsFormed: WordFormedScore[];
  nextBoard?: ScrabbleBoard;
}

export interface DictionaryEntry {
  word: string;
  category: string;
  meaning: string;
  isRadiography: boolean;
}

export const SCRABBLE_LETTER_VALUES: Record<string, number> = {
  A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1,
  J: 8, K: 5, L: 1, M: 3, N: 1, O: 1, P: 3, Q: 10, R: 1,
  S: 1, T: 1, U: 1, V: 4, W: 4, X: 8, Y: 4, Z: 10, '?': 0,
};

// Balanced 100-tile bag tuned for radiographic terminology & smooth play
const BAG_LETTER_COUNTS: Record<string, number> = {
  A: 9, B: 2, C: 3, D: 4, E: 11, F: 2, G: 3, H: 3, I: 9,
  J: 1, K: 2, L: 5, M: 3, N: 6, O: 8, P: 3, Q: 1, R: 6,
  S: 5, T: 6, U: 4, V: 2, W: 2, X: 2, Y: 2, Z: 1, '?': 3,
};

// Symmetrical 11x11 multiplier matrix
const MULTIPLIER_COORDS: Record<string, MultiplierType> = (() => {
  const map: Record<string, MultiplierType> = {};
  const setSym = (r: number, c: number, type: MultiplierType) => {
    const coords = [
      [r, c],
      [r, SCRABBLE_BOARD_SIZE - 1 - c],
      [SCRABBLE_BOARD_SIZE - 1 - r, c],
      [SCRABBLE_BOARD_SIZE - 1 - r, SCRABBLE_BOARD_SIZE - 1 - c],
    ];
    coords.forEach(([rr, cc]) => {
      map[`${rr}_${cc}`] = type;
    });
  };

  setSym(0, 0, 'TW');
  setSym(0, 5, 'TW');
  setSym(5, 0, 'TW');

  setSym(1, 1, 'DW');
  setSym(2, 2, 'DW');
  setSym(3, 3, 'DW');

  setSym(1, 4, 'TL');
  setSym(4, 1, 'TL');
  setSym(4, 4, 'TL');

  setSym(0, 2, 'DL');
  setSym(2, 0, 'DL');
  setSym(2, 4, 'DL');
  setSym(4, 2, 'DL');
  setSym(3, 5, 'DL');
  setSym(5, 3, 'DL');

  map['5_5'] = 'CENTER';
  return map;
})();

export function getCellMultiplier(row: number, col: number): MultiplierType {
  return MULTIPLIER_COORDS[`${row}_${col}`] || 'NONE';
}

// Radiographic abbreviations, modalities, units, projections & clinical signs
const RADIOGRAPHY_ABBR_DEFINITIONS: Array<[string, string, string]> = [
  ['KVP', 'Exposure Physics', 'Kilovoltage peak controlling X-ray beam energy and contrast'],
  ['MAS', 'Exposure Physics', 'Milliampere-seconds controlling tube photon quantity and density'],
  ['SID', 'Geometry', 'Source-to-image-receptor distance affecting magnification'],
  ['OID', 'Geometry', 'Object-to-image-receptor distance affecting focal blur'],
  ['SOD', 'Geometry', 'Source-to-object distance from X-ray focal spot to patient'],
  ['FPD', 'Digital Imaging', 'Flat-panel digital radiography detector array'],
  ['AEC', 'Exposure Control', 'Automatic exposure control ionization chamber system'],
  ['CR', 'Digital Imaging', 'Computed radiography using photostimulable phosphor plates'],
  ['DR', 'Digital Imaging', 'Direct digital radiography capturing X-rays electronically'],
  ['CT', 'Modalities', 'Computed tomography cross-sectional X-ray imaging'],
  ['MRI', 'Modalities', 'Magnetic resonance imaging using proton spin relaxation'],
  ['MR', 'Modalities', 'Magnetic resonance medical imaging modality'],
  ['US', 'Modalities', 'Ultrasound diagnostic sonography'],
  ['PET', 'Nuclear Medicine', 'Positron emission tomography metabolic scan'],
  ['SPECT', 'Nuclear Medicine', 'Single-photon emission computed tomography'],
  ['NM', 'Nuclear Medicine', 'Nuclear medicine functional gamma imaging'],
  ['DEXA', 'Bone Densitometry', 'Dual-energy X-ray absorptiometry for osteoporosis'],
  ['DXA', 'Bone Densitometry', 'Dual-energy X-ray absorptiometry scan'],
  ['BMD', 'Bone Densitometry', 'Bone mineral density measurement'],
  ['ALARA', 'Radiation Safety', 'As Low As Reasonably Achievable dose optimization principle'],
  ['ALARP', 'Radiation Safety', 'As Low As Reasonably Practicable dose principle'],
  ['IRMER', 'Legislation', 'Ionising Radiation (Medical Exposure) Regulations'],
  ['ICRP', 'Radiation Safety', 'International Commission on Radiological Protection'],
  ['NNRA', 'Radiation Safety', 'Nigerian Nuclear Regulatory Authority oversight'],
  ['PACS', 'Informatics', 'Picture Archiving and Communication System'],
  ['RIS', 'Informatics', 'Radiology Information System workflow software'],
  ['HIS', 'Informatics', 'Hospital Information System patient record network'],
  ['DICOM', 'Informatics', 'Digital Imaging and Communications in Medicine standard'],
  ['ROI', 'Image Analysis', 'Region of interest drawn for Hounsfield or ADC measurement'],
  ['WW', 'CT Display', 'Window width controlling CT grayscale contrast span'],
  ['WL', 'CT Display', 'Window level setting midpoint attenuation brightness'],
  ['FOV', 'Image Geometry', 'Field of view dimensions of the reconstructed scan'],
  ['MPR', 'CT/MRI Post-Processing', 'Multiplanar reconstruction in axial, coronal, sagittal planes'],
  ['MIP', 'CT/MRI Post-Processing', 'Maximum intensity projection highlighting dense vessels'],
  ['HU', 'CT Physics', 'Hounsfield unit scale measuring linear attenuation relative to water'],
  ['GY', 'Dosimetry', 'Gray unit of absorbed ionizing radiation dose'],
  ['SV', 'Dosimetry', 'Sievert unit of equivalent and effective radiation dose'],
  ['BQ', 'Nuclear Medicine', 'Becquerel unit measuring radioactive decay per second'],
  ['DAP', 'Dosimetry', 'Dose-area product measuring total fluoroscopic radiation output'],
  ['CTDI', 'CT Dosimetry', 'Computed tomography dose index reference metric'],
  ['DLP', 'CT Dosimetry', 'Dose-length product reflecting full helical scan radiation burden'],
  ['DVT', 'Vascular Pathology', 'Deep vein thrombosis evaluated with compression Doppler US'],
  ['PE', 'Chest Pathology', 'Pulmonary embolism diagnosed on CT pulmonary angiography'],
  ['CTPA', 'CT Angiography', 'CT pulmonary angiogram for suspected pulmonary embolus'],
  ['CTA', 'CT Angiography', 'Computed tomography angiography of arterial vessels'],
  ['MRA', 'MR Angiography', 'Magnetic resonance angiography imaging vasculature'],
  ['CXR', 'Plain Film', 'Chest radiograph evaluating lungs, heart, and pleura'],
  ['AXR', 'Plain Film', 'Abdominal radiograph for bowel gas and calculi'],
  ['KUB', 'Plain Film', 'Kidneys, ureters, and bladder radiograph'],
  ['IVU', 'Contrast Study', 'Intravenous urogram outlining renal collecting tracts'],
  ['IVP', 'Contrast Study', 'Intravenous pyelogram using iodinated contrast'],
  ['HSG', 'Fluoroscopy', 'Hysterosalpingography assessing uterine cavity and tubal patency'],
  ['ERCP', 'Fluoroscopy', 'Endoscopic retrograde cholangiopancreatography'],
  ['MRCP', 'MRI Protocol', 'Magnetic resonance cholangiopancreatography of biliary ducts'],
  ['MCUG', 'Fluoroscopy', 'Micturating cystourethrogram for vesicoureteric reflux'],
  ['OPG', 'Dental Imaging', 'Orthopantomogram panoramic dental jaw radiograph'],
  ['CBCT', 'CT Modality', 'Cone-beam CT for high-resolution dental and ENT bone detail'],
  ['DSA', 'Interventional', 'Digital subtraction angiography isolating contrast vessels'],
  ['PTB', 'Chest Pathology', 'Pulmonary tuberculosis causing upper-lobe cavitation and infiltrates'],
  ['TB', 'Chest Pathology', 'Tuberculosis infectious disease checked on chest X-ray'],
  ['CHF', 'Chest Pathology', 'Congestive heart failure showing cardiomegaly and Kerley B lines'],
  ['COPD', 'Chest Pathology', 'Chronic obstructive pulmonary disease with hyperinflated lungs'],
  ['RDS', 'Paediatrics', 'Respiratory distress syndrome with neonatal ground-glass lungs'],
  ['CVA', 'Neurology', 'Cerebrovascular accident / acute stroke evaluated by non-contrast CT'],
  ['TIA', 'Neurology', 'Transient ischemic attack assessed with brain MRI DWI'],
  ['SAH', 'Neurotrauma', 'Subarachnoid hemorrhage showing hyperdense blood in basal cisterns'],
  ['SDH', 'Neurotrauma', 'Subdural hematoma forming crescentic extra-axial collection'],
  ['EDH', 'Neurotrauma', 'Epidural hematoma forming biconvex lentiform hematoma'],
  ['TBI', 'Trauma', 'Traumatic brain injury requiring urgent head CT'],
  ['ICP', 'Neurology', 'Intracranial pressure elevated in mass lesions or hydrocephalus'],
  ['CSF', 'Neuroanatomy', 'Cerebrospinal fluid appearing bright on T2-weighted MRI'],
  ['CNS', 'Anatomy', 'Central nervous system comprising brain and spinal cord'],
  ['FOOSH', 'Trauma Mechanism', 'Fall onto outstretched hand causing distal radius or scaphoid fracture'],
  ['ORIF', 'Orthopaedics', 'Open reduction internal fixation assessed on post-op films'],
  ['THR', 'Orthopaedics', 'Total hip replacement prosthesis evaluated radiographically'],
  ['TKR', 'Orthopaedics', 'Total knee replacement prosthesis alignment radiograph'],
  ['ACL', 'MSK MRI', 'Anterior cruciate ligament assessed on sagittal knee MRI'],
  ['PCL', 'MSK MRI', 'Posterior cruciate ligament inside the knee joint'],
  ['MCL', 'MSK MRI', 'Medial collateral ligament of the knee'],
  ['SIJ', 'Pelvic Anatomy', 'Sacroiliac joint checked for sacroiliitis'],
  ['ASIS', 'Surface Landmark', 'Anterior superior iliac spine positioning landmark'],
  ['PSIS', 'Surface Landmark', 'Posterior superior iliac spine anatomical landmark'],
  ['TMJ', 'Head & Neck', 'Temporomandibular joint imaged in open and closed mouth views'],
  ['AP', 'Positioning', 'Anteroposterior X-ray beam projection front-to-back'],
  ['PA', 'Positioning', 'Posteroanterior standard chest beam projection back-to-front'],
  ['LAT', 'Positioning', 'Lateral profile radiographic view'],
  ['OBL', 'Positioning', 'Oblique angled projection separating superimposed structures'],
  ['RLD', 'Positioning', 'Right lateral decubitus horizontal-beam position'],
  ['LLD', 'Positioning', 'Left lateral decubitus position for subdiaphragmatic air or effusion'],
  ['RPO', 'Positioning', 'Right posterior oblique radiographic position'],
  ['LPO', 'Positioning', 'Left posterior oblique radiographic position'],
  ['RAO', 'Positioning', 'Right anterior oblique radiographic position'],
  ['LAO', 'Positioning', 'Left anterior oblique radiographic position'],
  ['OML', 'Skull Positioning', 'Orbitomeatal line used as skull radiography baseline'],
  ['IOML', 'Skull Positioning', 'Infraorbitomeatal baseline for skull projections'],
  ['AML', 'Skull Positioning', 'Acanthiomeatal line positioning landmark for Waters sinus view'],
  ['SNR', 'Image Quality', 'Signal-to-noise ratio determining image clarity'],
  ['CNR', 'Image Quality', 'Contrast-to-noise ratio differentiating subtle lesions'],
  ['MTF', 'Image Quality', 'Modulation transfer function measuring spatial resolution'],
  ['DQE', 'Detector Physics', 'Detective quantum efficiency of X-ray detector conversion'],
  ['SAR', 'MRI Safety', 'Specific absorption rate of radiofrequency tissue heating'],
  ['TR', 'MRI Parameters', 'Repetition time between successive RF excitation pulses'],
  ['TE', 'MRI Parameters', 'Echo time between 90-degree pulse and MR signal readout'],
  ['TI', 'MRI Parameters', 'Inversion time used to null fat or CSF signal'],
  ['FLAIR', 'MRI Sequence', 'Fluid-attenuated inversion recovery nulling CSF brightness'],
  ['DWI', 'MRI Sequence', 'Diffusion-weighted imaging sensitive to hyperacute ischemia'],
  ['ADC', 'MRI Map', 'Apparent diffusion coefficient confirming restricted diffusion'],
  ['STIR', 'MRI Sequence', 'Short tau inversion recovery robust fat suppression'],
  ['GRE', 'MRI Sequence', 'Gradient recalled echo sensitive to hemorrhage susceptibility'],
  ['SE', 'MRI Sequence', 'Spin echo classic RF-refocused MRI sequence'],
  ['FSE', 'MRI Sequence', 'Fast spin echo multi-echo rapid MRI acquisition'],
  ['TOF', 'MRA Technique', 'Time-of-flight non-contrast MR angiography'],
  ['PSV', 'Doppler US', 'Peak systolic velocity spectral Doppler arterial measurement'],
  ['EDV', 'Doppler US', 'End-diastolic velocity spectral Doppler measurement'],
  ['RI', 'Doppler US', 'Resistive index evaluating arterial impedance on ultrasound'],
  ['FAST', 'Trauma Ultrasound', 'Focused Assessment with Sonography for Trauma'],
  ['RUL', 'Chest Anatomy', 'Right upper lobe of the lung'],
  ['RML', 'Chest Anatomy', 'Right middle lobe adjacent to right heart border'],
  ['RLL', 'Chest Anatomy', 'Right lower lobe posterior chest segment'],
  ['LUL', 'Chest Anatomy', 'Left upper lobe lung zone'],
  ['LLL', 'Chest Anatomy', 'Left lower lobe posterior lung zone'],
  ['GI', 'System', 'Gastrointestinal tract imaged with barium or CT'],
  ['GU', 'System', 'Genitourinary urinary tract system'],
  ['MSK', 'Subspecialty', 'Musculoskeletal bone, joint, and soft-tissue imaging'],
  ['ENT', 'Subspecialty', 'Ear, nose, and throat head-neck imaging'],
  ['IR', 'Subspecialty', 'Interventional radiology image-guided minimally invasive care'],
  ['QA', 'Governance', 'Quality assurance testing of imaging hardware'],
  ['QC', 'Governance', 'Quality control daily calibration and phantom checks'],
  ['PACS', 'Informatics', 'Picture Archiving and Communication System'],
  ['BMI', 'Patient Factor', 'Body mass index affecting mAs and beam attenuation'],
  ['ECG', 'Gating', 'Electrocardiogram cardiac gating in CT coronary angiography'],
  ['HRCT', 'CT Protocol', 'High-resolution CT evaluating interstitial lung disease'],
  ['FDG', 'Nuclear Medicine', 'Fluorodeoxyglucose PET radiotracer tracking glucose metabolism'],
  ['MTC', 'MRI Physics', 'Magnetization transfer contrast technique'],
  ['TGC', 'Ultrasound Knob', 'Time-gain compensation equalizing deep echo attenuation'],
  ['MI', 'Ultrasound Safety', 'Mechanical index indicating acoustic cavitation likelihood'],
  ['ALARA', 'Radiation Safety', 'Optimization principle keeping patient dose minimal'],
  // Key plain radiographic & anatomy words (including short high-value crossword plays)
  ['XRAY', 'Modalities', 'Diagnostic X-radiation projection imaging'],
  ['XRAYS', 'Modalities', 'Diagnostic ionizing electromagnetic photons'],
  ['SCAN', 'Clinical Action', 'Diagnostic cross-sectional or ultrasound acquisition'],
  ['SCANS', 'Clinical Action', 'Completed imaging acquisitions'],
  ['BEAM', 'Physics', 'Collimated primary stream of X-ray photons'],
  ['KV', 'Physics', 'Kilovolt potential difference across the X-ray tube'],
  ['MA', 'Physics', 'Milliampere cathode filament tube current'],
  ['TUBE', 'Hardware', 'Evacuated glass or metal housing generating X-rays'],
  ['GRID', 'Image Quality', 'Lead strips absorbing scattered radiation before detector'],
  ['LEAD', 'Safety', 'High-atomic-number shielding metal attenuating X-rays'],
  ['DOSE', 'Dosimetry', 'Quantity of ionizing radiation energy absorbed'],
  ['BONE', 'Anatomy', 'Dense calcified cortical skeletal structure bright on X-ray'],
  ['RIB', 'Anatomy', 'Curved thoracic cage bone enclosing the lungs'],
  ['RIBS', 'Anatomy', 'Twelve paired thoracic cage bones'],
  ['HIP', 'Anatomy', 'Ball-and-socket femoroacetabular joint'],
  ['KNEE', 'Anatomy', 'Weight-bearing tibiofemoral and patellofemoral joint'],
  ['FOOT', 'Anatomy', 'Distal pedal extremity comprising tarsals and metatarsals'],
  ['HAND', 'Anatomy', 'Carpals, metacarpals, and phalanges imaged PA/oblique'],
  ['NECK', 'Anatomy', 'Cervical spine and airway region'],
  ['LUNG', 'Anatomy', 'Radiolucent air-filled respiratory organ'],
  ['LUNGS', 'Anatomy', 'Paired thoracic organs assessed on PA CXR'],
  ['CYST', 'Pathology', 'Fluid-filled anechoic sac with posterior acoustic enhancement'],
  ['MASS', 'Pathology', 'Space-occupying soft tissue lesion'],
  ['EDEMA', 'Pathology', 'Excess fluid appearing hyperintense on T2 MRI or hazy on CXR'],
  ['AIR', 'Contrast Medium', 'Negative radiolucent contrast appearing black on X-ray'],
  ['GEL', 'Ultrasound', 'Aqueous coupling gel eliminating air gap beneath probe'],
  ['ECHO', 'Ultrasound', 'Reflected ultrasound wave returning from tissue interface'],
  ['NODE', 'Anatomy', 'Lymph node or anatomical junction assessed by ultrasound or CT'],
  ['VEIN', 'Anatomy', 'Low-pressure compressible venous blood vessel'],
  ['LOBE', 'Anatomy', 'Distinct anatomical division of lung, liver, or brain'],
  ['APEX', 'Anatomy', 'Pointed superior extremity of lung or heart'],
  ['AXIS', 'Spine', 'Second cervical vertebra (C2) bearing the odontoid dens'],
  ['DENS', 'Spine', 'Odontoid peg rising from C2 inside the C1 arch'],
  ['CINE', 'Dynamic Imaging', 'Real-time moving loop sequence used in cardiac MRI or fluoro'],
  ['SLICE', 'CT/MRI', 'Selected tomographic cross-section thickness'],
  ['VOXEL', 'CT/MRI', 'Three-dimensional volume pixel inside scan matrix'],
  ['PIXEL', 'Digital Imaging', 'Two-dimensional picture element inside matrix grid'],
  ['BRAIN', 'Anatomy', 'Intracranial parenchyma evaluated by head CT or MRI'],
  ['SKULL', 'Anatomy', 'Cranial vault and facial bones protecting the brain'],
  ['SPINE', 'Anatomy', 'Cervical, thoracic, lumbar, and sacral vertebral column'],
  ['CHEST', 'Anatomy', 'Thoracic cavity housing heart, lungs, and mediastinum'],
  ['AORTA', 'Anatomy', 'Largest systemic artery arising from the left ventricle'],
  ['LIVER', 'Anatomy', 'Right upper quadrant homogeneous echogenic organ'],
  ['SPLEEN', 'Anatomy', 'Left upper quadrant lymphoid organ vulnerable in trauma'],
  ['RENAL', 'Anatomy', 'Pertaining to the kidneys on KUB or ultrasound'],
  ['PELVIS', 'Anatomy', 'Bony pelvic ring formed by ilia, ischia, pubis, and sacrum'],
  ['FEMUR', 'Anatomy', 'Thigh long bone evaluated on hip and knee series'],
  ['TIBIA', 'Anatomy', 'Weight-bearing medial shin bone'],
  ['ULNA', 'Anatomy', 'Medial forearm bone forming the olecranon at the elbow'],
  ['WRIST', 'Anatomy', 'Carpal articulation positioned PA, lateral, and scaphoid views'],
  ['ANKLE', 'Anatomy', 'Mortise joint evaluated in AP, mortise, and lateral views'],
  ['ELBOW', 'Anatomy', 'Humeroulnar and radiocapitellar joint'],
  ['AORTIC', 'Anatomy', 'Pertaining to the thoracic or abdominal aorta'],
  ['AXIAL', 'Scan Plane', 'Transverse cross-sectional imaging slice'],
  ['CORONAL', 'Scan Plane', 'Frontal anatomical slice separating anterior and posterior'],
  ['PRONE', 'Positioning', 'Patient lying flat face downward'],
  ['ERECT', 'Positioning', 'Upright standing or seated posture showing air-fluid levels'],
  ['BOLUS', 'Contrast Delivery', 'Rapid concentrated IV contrast injection timed for arterial phase'],
  ['TESLA', 'MRI Physics', 'SI unit of main magnetic field strength (e.g., 1.5T, 3.0T)'],
  ['LARMOR', 'MRI Physics', 'Precessional frequency proportional to magnetic field strength'],
  ['GAUSS', 'MRI Physics', 'Unit of fringe magnetic field line strength (5G safety zone)'],
  ['CURIE', 'Nuclear Medicine', 'Traditional unit of radionuclide activity'],
  ['RADON', 'Radiation Safety', 'Naturally occurring radioactive noble gas contributing background dose'],
  ['QUENCH', 'MRI Safety', 'Emergency boil-off venting of liquid helium cryogen'],
  ['COLLIMATOR', 'Hardware', 'Adjustable lead shutter limiting X-ray field size'],
  ['ALUMINUM', 'Filtration', 'Added inherent metal filter removing soft low-energy photons'],
  ['TUNGSTEN', 'Tube Physics', 'High-melting-point Z=74 target material in X-ray anodes'],
  ['HEEL', 'Tube Physics', 'Anode heel effect making cathode side intensity stronger'],
  ['ROTATE', 'Hardware', 'Spinning anode motion distributing focal track heat'],
  ['COOL', 'Equipment Care', 'Anode thermal dissipation preventing target cracking'],
  ['LEADED', 'Safety', 'Glass or vinyl apron lined with protective lead'],
];

// Concise everyday 2–5 letter crossword glue words (cleanly allowing hooks on shared boards)
const CROSSWORD_CONNECTORS: string[] = (
  'AA AB AD AE AG AH AI AL AM AN AR AS AT AW AX AY BA BE BI BO BY DA DE DO ED EF EH EL EM EN ER ES ET EX FA FE GI GO HA HE HI HM HO ID IF IN IS IT JO KA KI LA LI LO MA ME MI MO MU MY NA NE NO NU OD OE OF OH OI OK OM ON OP OR OS OW OX OY PA PE PI PO QI RE SH SI SO TA TI TO UH UM UN UP US UT WE WO XI XU YA YE YO ZA ' +
  'ACE ACT ADD AGE AID AIM AIR ALE ALL AMP AND ANT ANY APE APT ARC ARE ARK ARM ART ASH ASK ATE AWE AWL AXE BAD BAG BAN BAR BAT BAY BED BEE BEG BET BIB BID BIG BIN BIT BOA BOB BOG BOO BOP BOW BOX BOY BRA BUD BUG BUM BUN BUS BUT BUY BYE CAB CAD CAM CAN CAP CAR CAT CAW COB COD COG CON COO COP COT COW COX COY CRY CUB CUD CUE CUP CUR CUT DAB DAD DAM DAN DAY DEN DEW DIB DID DIE DIG DIM DIN DIP DOC DOE DOG DON DOT DRY DUB DUD DUE DUG DUN DUO DYE EAR EAT EBB EEL EGG EGO ELK ELM END EON ERA ERR EVE EWE EYE FAB FAD FAN FAR FAT FAX FED FEE FEN FEW FIB FIG FIN FIR FIT FIX FLU FLY FOB FOE FOG FOP FOR FOX FRY FUN FUR GAB GAD GAG GAL GAM GAP GAS GAY GEL GEM GET GIG GIN GNU GOB GOD GOO GOT GUM GUN GUT GUY GYM HAD HAG HAM HAP HAS HAT HAY HEM HEN HER HEW HEX HEY HID HIE HIM HIP HIS HIT HOB HOD HOE HOG HOP HOT HOW HUB HUE HUG HUM HUN HUT ICE ICY ILL IMP INK INN ION IRE IRK ITS IVY JAB JAG JAM JAR JAW JAY JET JIG JOB JOE JOG JOT JOY JUG JUT KEG KEN KEY KID KIN KIT LAB LAC LAD LAG LAP LAW LAX LAY LEA LED LEE LEG LET LID LIE LIP LIT LOB LOG LOO LOP LOT LOW LUG LYE MAD MAG MAN MAP MAR MAT MAW MAX MAY MEN MET MEW MID MIX MOB MOD MOM MOP MOW MUD MUG MUM NAB NAG NAP NAY NET NEW NIB NIL NIP NIT NOD NOR NOT NOW NUB NUN NUT OAF OAK OAR OAT ODD ODE OFF OFT OHM OIL OLD OLE ONE OPT ORB ORE OUR OUT OVA OWE OWL OWN PAD PAL PAN PAP PAR PAT PAW PAY PEA PEG PEN PEP PER PET PEW PIE PIG PIN PIT PLY POD POI POL POP POT POW PRO PRY PUB PUG PUN PUP PUS PUT RAD RAG RAM RAN RAP RAT RAW RAY RED REP RIB RID RIG RIM RIP ROB ROD ROE ROT ROW RUB RUE RUG RUM RUN RUT RYE SAC SAD SAG SAP SAT SAW SAX SAY SEA SEC SEE SET SEW SHE SHY SIB SIC SIN SIP SIR SIS SIT SIX SKI SKY SLY SOB SOD SON SOP SOT SOW SOY SPA SPY STY SUB SUD SUE SUM SUN SUP TAB TAD TAG TAN TAP TAR TAT TAX TEA TED TEE TEN THE THY TIC TIE TIN TIP TOE TOG TOM TON TOO TOP TOT TOW TOY TRY TUB TUG TUN TWO URN USE VAN VAT VET VEX VIA VIE VIM VOW WAD WAG WAN WAR WAS WAX WAY WEB WED WEE WET WHO WHY WIG WIN WIT WOE WOG WOK WON WOO WOW WRY YAK YAM YAP YAW YEA YES YET YEW YIN YIP YOU YOW ZAP ZED ZEE ZIG ZIP ZIT ZOO ' +
  'ABLE ACID ACNE ACRE AGED AIDE AIMS AIRS AIRY AJAR AKIN ALAS ALLY ALMS ALOE ALSO ALTO AMID AMMO ANEW ANTI APEX ARCH AREA ARMY ARTS ARTY ASHY ATOM AUNT AURA AUTO AVID AWAY AWED AXIS BABY BACK BADE BAGS BAIL BAIT BAKE BALD BALE BALL BALM BAND BANE BANG BANK BARE BARK BARN BARS BASE BASH BASK BASS BATH BATS BAWL BEAD BEAK BEAM BEAN BEAR BEAT BEAU BECK BEDS BEEF BEEN BEEP BEER BEES BEET BELL BELT BEND BENT BERG BERM BEST BETA BETS BIAS BIDE BIDS BIKE BILE BILL BIND BINS BIRD BITE BITS BLAB BLAD BLAH BLAM BLAT BLED BLEW BLIP BLOB BLOC BLOG BLOT BLOW BLUE BLUR BOAR BOAT BOBS BODE BODY BOGS BOIL BOLD BOLE BOLL BOLT BOMB BOND BONE BONG BONY BOOK BOOM BOON BOOR BOOT BORE BORN BOSS BOTH BOUT BOWL BOWS BOXES BOYS BRAD BRAG BRAN BRAS BRAT BRAY BRED BREW BRIE BRIG BRIM BRIN BRIO BRIT BROW BUCK BUDS BUFF BUGS BULB BULK BULL BUMP BUMS BUND BUNG BUNK BUNN BUNS BUNT BUOY BURN BURP BURR BURS BURY BUSH BUSK BUSS BUST BUSY BUTS BUTT BUYS BUZZ BYTE ' +
  'CARE CASE CASH CAST CATS CAVE CELL CENT CHAT CHEF CHEM CHEW CHIN CHIP CHOP CITE CITY CLAD CLAM CLAN CLAP CLAW CLAY CLEF CLIP CLOD CLOG CLOP CLOT CLUB CLUE COAL COAT COAX COBS CODE COED COGS COIL COIN COLD COLE COLT COMA COMB COME CONE CONK CONN CONS COOK COOL COOP COOT COPE COPS COPY CORD CORE CORK CORM CORN CORP COST COSY COTE COTS COUP COVE COWL COWS COZY CRAB CRAG CRAM CRAN CRAP CRAW CREW CRIB CRIM CRIS CROP CROW CRUD CRUX CUBE CUBS CUDS CUED CUES CUFF CULL CULT CUPS CURB CURD CURE CURL CURS CURT CUSP CUSS CUTE CUTS CYAN CYST ' +
  'DABS DACE DADA DADS DAFT DALE DAME DAMP DAMS DANG DANK DARE DARK DARN DART DASH DATA DATE DAUB DAWN DAYS DAZE DEAD DEAF DEAL DEAN DEAR DEBT DECK DEED DEEM DEEP DEER DEFY DEJA DELI DELL DEMO DENS DENT DENY DESK DEWY DIAL DICE DIED DIES DIET DIGS DIKE DILL DIME DIMS DINE DING DINK DINT DIPS DIRE DIRK DIRT DISC DISH DISK DIVE DOCK DOER DOES DOGE DOGS DOJO DOLE DOLL DOLT DOME DONE DONG DOOM DOOR DOPE DOPY DORK DORM DOSE DOTE DOTH DOTS DOUR DOVE DOWN DOZE DRAB DRAG DRAM DRAW DRAY DREW DRIP DROP DRUB DRUG DRUM DUAL DUBS DUCK DUCT DUDE DUDS DUEL DUET DUFF DUKE DULL DULY DUMB DUMP DUNE DUNG DUNK DUNS DUOS DUPE DURA DUSK DUST DUTY DYAD DYED DYER DYES ' +
  'EACH EARL EARN EARS EASE EAST EASY EATS EAVE EBBS ECHO ECRU EDDY EDGE EDGY EDIT EELS EGAD EGGS EGOS EKED EKES ELAN ELKS ELMS ELSE EMIR EMIT EMUS ENDS ENVY EONS EPIC ERAS ERGO ERRS ETCH EURO EVEN EVER EVES EVIL EWER EWES EXAM EXEC EXES EXIT EXPO EYED EYES ' +
  'FACE FACT FADE FADS FAIL FAIN FAIR FAKE FALL FAME FANG FANS FARE FARM FARO FAST FATE FATS FAUN FAUX FAVE FAWN FAZE FEAR FEAT FEED FEEL FEES FEET FELL FELT FEND FERN FEST FETE FEUD FIAT FIBS FIEF FIFE FIGS FILE FILL FILM FILO FILT FIND FINE FINK FINO FINS FIRE FIRM FIRS FISH FIST FITS FIVE FIXE FIZZ FLAB FLAG FLAK FLAM FLAN FLAP FLAT FLAW FLAX FLAY FLEA FLED FLEE FLEW FLEX FLIP FLIT FLOE FLOG FLOP FLOW FLUB FLUE FLUX FOAL FOAM FOBS FOCI FOES FOGS FOGY FOIL FOLD FOLK FOND FONT FOOD FOOL FOOT FORD FORE FORK FORM FORT FOUL FOUR FOWL FOXY FRAT FRAY FREE FRET FRIG FRIT FROG FROM FUEL FULL FUME FUMS FUND FUNK FUNS FURL FURS FURY FUSE FUSS FUZE FUZZ ' +
  'GAIN GAIT GALA GALE GALL GAME GAMS GAMY GANG GAPE GAPS GARB GASH GASP GATE GATS GAUD GAVE GAWK GAWP GAZE GEAR GECK GEEK GEES GELD GELS GELT GEMS GENE GENS GENT GERM GETS GHEE GIBE GIBS GIFT GIGS GILD GILL GILT GIMP GINS GIRD GIRL GIRT GIST GIVE GLAD GLEE GLEN GLIB GLIM GLOB GLOM GLOP GLOW GLUE GLUG GLUM GLUT GNAR GNAT GNAW GNUS GOAD GOAL GOAT GOBS GODS GOER GOES GOLD GOLF GONE GONG GOOD GOOF GOOK GOON GOOP GORE GORM GORY GOSH GOTH GOUT GOWN GRAB GRAD GRAM GRAN GRAT GRAY GREW GREY GRID GRIG GRIM GRIN GRIP GRIT GROG GROK GROT GROW GRUB GRUE GRUM GUAN GUAR GUCK GUDE GUFF GUID GULF GULL GULP GUMS GUNK GUNS GURU GUSH GUST GUTS GUYS GYMS GYPS GYRE GYRI GYRO ' +
  'HACK HADE HADJ HADS HAGS HAHA HAJI HAJJ HAKE HALE HALF HALL HALM HALO HALT HAME HAMS HAND HANG HANK HANT HAPS HARD HARE HARK HARM HARP HART HASH HASP HAST HATE HATH HATS HAUL HAVE HAWK HAWS HAYS HAZE HAZY HEAD HEAL HEAP HEAR HEAT HEBE HECK HEED HEEL HEFT HEIR HELD HELL HELM HELP HEME HEMP HEMS HENS HERB HERD HERE HERO HERS HEWN HEWS HICK HIDE HIED HIES HIGH HIKE HILL HILT HIMS HIND HINS HINT HIPS HIRE HISN HISS HIST HITS HIVE HOAR HOAX HOBS HOCK HODS HOED HOER HOES HOGG HOGS HOLD HOLE HOLK HOLM HOLP HOLS HOLT HOLY HOME HOMO HOMY HONE HONG HONK HONS HOOD HOOF HOOK HOOP HOOT HOPE HOPS HORA HORN HOSE HOST HOTS HOUR HOVE HOWE HOWF HOWK HOWL HOWS HUCK HUED HUES HUFF HUGE HUGS HULA HULK HULL HUMP HUMS HUNG HUNK HUNS HUNT HURL HURT HUSH HUSK HUTS HYMN HYPE HYPO HYPS HYTE ' +
  'IAMB IBEX IBIS ICED ICES ICKY ICON IDEA IDEM IDES IDLE IDLY IDOL IDYL IFFY IGLU IKAT IKON ILIA ILKA ILKS ILLS ILLY IMAM IMID IMMY IMPI IMPS INCH INFO INKS INKY INNS INTO IONS IOTA IRED IRES IRKS IRON ISLE ISMS ITCH ITEM IWAS IXIAIZAR JACK JADE JAGG JAGS JAIL JAKE JAMB JAMS JANE JAPE JARS JATO JAUK JAUP JAWS JAYS JAZZ JEAN JEEP JEER JEES JEEZ JEFE JELL JEON JERK JEST JETE JETS JEUX JEWS JIAO JIBB JIBE JIBS JIFF JIGS JILL JILT JIMP JINK JINN JINS JINX JIRD JIVE JIVY JOBS JOCK JOES JOEY JOGS JOHN JOIN JOKE JOKY JOLE JOLT JOSH JOSS JOTA JOTS JOUK JOWL JOWS JOYS JUDO JUGA JUGS JUJU JUKE JUKU JUMP JUNK JUPE JURA JURY JUST JUTE JUTS ' +
  'KAAS KABS KADI KAES KAFS KAGU KAIF KAIL KAIN KAKA KAKI KALE KAME KAMI KANA KANE KAON KAPA KAPH KARN KART KATA KATS KAVA KAYO KAYS KBAR KEAS KEBS KECK KEDS KEEF KEEK KEEL KEEN KEEP KEET KEFS KEGS KELP KELT KEMP KENO KENS KENT KEPI KEPS KEPT KERB KERF KERN KETO KEYS KHAF KHAN KHAT KHET KHIS KIBE KICK KIDS KIEF KIER KIFS KIKE KILL KILN KILO KILT KINA KIND KINE KING KINK KINO KINS KIPS KIRK KIRN KIRS KISS KIST KITE KITH KITS KIWI KNAP KNAR KNEE KNEW KNIT KNOB KNOP KNOT KNOW KNUR KOAN KOAS KOBS KOEL KOHL KOIS KOJI KOLA KOLO KOND KONK KOOK KOPH KOPS KORA KORE KORS KOSS KOTO KRIS KUDO KUDU KUES KUFI KUNA KUNE KURU KVAS KYAK KYAR KYAT KYES KYTE ' +
  'LABS LACE LACK LACS LACY LADE LADS LADY LAGS LAIC LAID LAIN LAIR LAKE LAKH LAKS LALL LAMA LAMB LAME LAMP LAMS LAND LANE LANG LANK LAPS LARD LARI LARK LARS LASE LASH LASS LAST LATE LATH LATS LAVA LAVE LAWS LAYE LAYS LAZE LAZY LEAD LEAF LEAK LEAL LEAN LEAP LEAR LEAS LECH LEED LEEK LEER LEES LEET LEFT LEGS LEHR LEIS LEKE LEKS LEKU LEND LENO LENS LENT LEPT LESS LEST LETS LEUD LEVA LEVO LEVY LEWD LEYS LIAR LIAS LIBS LICE LICH LICK LIDO LIDS LIED LIEN LIER LIES LIEU LIFE LIFT LIKE LILT LILY LIMA LIMB LIME LIMN LIMO LIMP LIMY LINE LING LINK LINN LINO LINS LINT LINY LION LIPA LIPE LIPS LIRE LIRI LISP LIST LITE LITS LITU LIVE LOAD LOAF LOAM LOAN LOBE LOBI LOBO LOBS LOCA LOCH LOCI LOCK LOCO LODE LOFT LOGE LOGO LOGS LOGY LOID LOIN LOLL LONE LONG LOOK LOOM LOON LOOP LOOR LOOS LOOT LOPE LOPS LORD LORE LORN LORY LOSE LOSS LOST LOTA LOTE LOTH LOTS LOUD LOUP LOUR LOUT LOVE LOWE LOWS LUAU LUBE LUCE LUCK LUDE LUDO LUDS LUES LUFF LUGE LUGS LULL LULU LUMP LUMS LUNA LUNE LUNG LUNK LUNT LUNY LURE LURK LUSH LUST LUTE LUTZ LUXE LWEI LYCH LYES LYNX LYRE LYSE ' +
  'MAAR MABE MACE MACH MACK MACS MADE MADS MAGE MAGI MAGS MAID MAIL MAIM MAIN MAIR MAKE MAKO MALE MALL MALM MALT MAMA MANA MAND MANE MANO MANS MANY MAPS MARA MARC MARE MARK MARL MARS MART MARY MASH MASK MASS MAST MATE MATH MATS MATT MAUD MAUL MAUN MAUT MAWN MAWS MAXI MAYA MAYO MAYS MAZE MAZY MEAD MEAL MEAN MEAT MECK MEDS MEED MEEK MEET MEGA MEGS MELD MELL MELO MELT MEME MEMO MEMS MEND MENO MENU MEOW MERC MERE MERK MERL MESA MESH MESS META METE METH METS MEWL MEWS MEZE MHOS MIBS MICA MICE MICK MICS MIDI MIDS MIEN MIFF MIGG MIGS MIKE MILD MILE MILK MILL MILO MILS MILT MIME MINA MIND MINE MING MINI MINK MINO MINT MINX MIRE MIRI MIRK MIRS MIRY MISE MISO MISS MIST MITE MITT MITY MIXT MOAN MOAS MOAT MOBS MOCK MOCS MODE MODI MODS MOGS MOIL MOJO MOKE MOLA MOLD MOLE MOLL MOLT MOLY MOME MOMI MOMS MONK MONO MONS MONY MOOD MOOL MOON MOOP MOOR MOOS MOOT MOPE MOPS MOPY MORA MORE MORN MORS MORT MOSH MOSK MOSS MOST MOTE MOTH MOTS MOTT MOUE MOVE MOWN MOWS MOXA MOZO MUCH MUCK MUDS MUFF MUGG MUGS MULE MULL MUMM MUMP MUMS MUMU MUNG MUNI MUNS MUON MURA MURE MURK MURR MUSE MUSH MUSK MUSO MUSS MUST MUTE MUTS MUTT MYCS MYNA MYTH ' +
  'NAAN NABE NABS NADA NAFF NAGS NAIF NAIL NAIR NALA NAME NANA NANS NAOI NAOS NAPA NAPE NAPS NARC NARD NARK NARY NAVE NAVY NAYS NEAP NEAR NEAT NEBS NECK NEED NEEM NEEP NEGS NEIF NEMA NENE NEON NERD NERK NESH NEST NETS NETT NEUK NEUM NEVE NEVI NEWS NEWT NEXT NIBS NICE NICK NIDE NIDI NIGH NILL NILS NIMB NIMS NINE NIPA NIPS NISI NITE NITS NIXE NIXY NOAH NOBS NOCK NODE NODI NODS NOEL NOES NOGG NOGS NOIL NOIR NOLE NOLL NOLO NOMA NOME NOMS NONA NONE NONG NOOK NOON NOPE NORI NORK NORM NOSE NOSY NOTA NOTE NOUN NOUP NOUS NOVA NOWL NOWS NOWT NOYS NUBS NUDE NUFF NUGS NUKE NULL NUMB NUNS NURD NURL NURS NUTS NYAS NYED NYES ' +
  'OAFS OAKS OAKY OARS OAST OATH OATS OBAS OBES OBEY OBIA OBIS OBIT OBOE OBOL OCAS ODAS ODDS ODEA ODES ODIC ODOR ODYL OFAY OFFS OGAM OGEE OGLE OGRE OHED OHIA OHMS OILS OILY OINK OKAS OKAY OKEH OKES OKRA OLDS OLDY OLEA OLEO OLES OLIO OLLA OMEN OMER OMIT ONCE ONER ONES ONYX OOHS OOMS OONS OONT OOPS OOSE OOSY OOTS OOZE OOZY OPAL OPED OPEN OPES OPTS OPUS ORAD ORAL ORBS ORBY ORCA ORCS ORDO ORES ORGY ORLE ORRA ORTS ORYX ORZO OSAR OSES OSSA OTIC OTTO OUDS OUPH OURN OURS OUST OUTS OUZO OVAL OVEN OVER OVUM OWED OWES OWLS OWLY OWNS OWSE OXEN OXES OXID OXIM OYER OYES OYEZ ' +
  'PACE PACK PACS PACT PACY PADI PADS PAGE PAID PAIK PAIL PAIN PAIR PALE PALL PALM PALP PALS PALY PAMS PANE PANG PANS PANT PAPA PAPS PARA PARD PARE PARK PARR PARS PART PASE PASH PASS PAST PATE PATH PATS PATY PAVE PAWL PAWN PAWS PAYS PEAG PEAK PEAL PEAN PEAR PEAS PEAT PECH PECK PECS PEDS PEED PEEK PEEL PEEN PEEP PEER PEES PEGS PEHS PEIN PEKE PELA PELE PELF PELL PELT PEND PENE PENI PENK PENS PENT PEON PEPO PEPS PERE PERI PERK PERM PERP PERT PERV PESO PEST PETS PEWS PFFT PFUI PHAT PHEW PHIS PHIZ PHOH PHON PHOT PHUT PIAL PIAN PIAS PICA PICE PICK PICS PIED PIER PIES PIGS PIKA PIKE PIKI PILA PILE PILI PILL PILY PIMA PIMP PINA PINE PING PINK PINS PINT PINY PION PIPE PIPI PIPS PIPY PIRN PISH PISO PISS PITA PITH PITS PITY PIXY PLAN PLAT PLAY PLEA PLEB PLED PLEW PLEX PLIE PLOD PLOP PLOT PLOW PLOY PLUG PLUM PLUS POCK POCO PODS POEM POET POGY POIS POKE POKY POLE POLL POLO POLS POLY POME POMO POMP POMS POND PONE PONG PONS PONY POOD POOF POOH POOK POOL POON POOP POOR POOS POOT POPE POPS PORE PORK PORN PORT POSE POSH POST POSY POTS POUF POUR POUT POWS POXY PRAM PRAO PRAT PRAU PRAY PREE PREM PREP PREX PREY PRIG PRIM PROA PROB PROD PROF PROG PROM PROP PROS PROW PRYS PSIS PSST PTUI PUBS PUCE PUCK PUDS PUFF PUGH PUGS PUJA PUKE PULA PULE PULI PULK PULL PULP PULS PULU PULY PUMA PUMP PUNA PUNG PUNK PUNS PUNT PUNY PUPA PUPS PUPU PURE PURI PURL PURR PURS PUSH PUSS PUTS PUTT PUTZ PYAS PYES PYIC PYIN PYRE PYRO ' +
  'QADI QAID QATS QOPH QUAD QUAG QUAI QUAY QUEP QUEY QUID QUIN QUIP QUIT QUIZ QUOD ' +
  'RACE RACK RACY RADS RAFF RAGA RAGE RAGG RAGS RAIA RAID RAIL RAIN RAIS RAJA RAKE RAKI RAKU RALE RAMI RAMP RAMS RAND RANG RANI RANK RANT RAPE RAPS RAPT RARE RASE RASH RASP RATE RATH RATO RATS RAVE RAWS RAYA RAYS RAZE RAZZ READ REAL REAM REAP REAR REBS RECK RECS REDD REDE REDO REDS REED REEF REEK REEL REES REFS REFT REGS REIF REIN REIS REMS REND RENT REPO REPP REPS RESH REST RETE RETS REVS RHEA RHOS RHUS RIAL RIAS RIBS RICE RICH RICK RIDE RIDS RIFE RIFF RIFS RIFT RIGS RILE RILL RIME RIMS RIMY RIND RINE RING RINK RINS RIOT RIPE RIPS RISE RISK RITE RITZ ROAD ROAM ROAN ROAR ROBE ROBS ROCK RODE RODS ROES ROIL ROLE ROLF ROLL ROMP ROMS ROOD ROOF ROOK ROOM ROOT ROPE ROPY ROSE ROSY ROTA ROTE ROTI ROTL ROTO ROTS ROUE ROUP ROUT ROUX ROVE ROWS RUBE RUBS RUBY RUCK RUDD RUDE RUDS RUED RUER RUES RUFF RUGA RUGS RUIN RULE RULY RUMP RUMS RUNE RUNG RUNS RUNT RURP RURU RUSE RUSH RUSK RUST RUTH RUTS RYAHS RYAS RYES RYKE RYND RYOT ' +
  'SABE SABS SACK SACS SADE SADI SAFE SAGA SAGE SAGO SAGS SAGY SAID SAIL SAIN SAIR SAKE SAKI SALE SALL SALP SALS SALT SAME SAMP SAND SANE SANG SANK SANS SAPS SARD SARI SARK SASH SASS SATE SATI SAUL SAVE SAWN SAWS SAYS SCAB SCAD SCAG SCAM SCAN SCAR SCAT SCOP SCOT SCOW SCRY SCUD SCUM SCUP SCUT SEAL SEAM SEAN SEAR SEAS SEAT SECS SECT SEED SEEK SEEL SEEM SEEN SEEP SEER SEES SEGO SEGS SEIF SEIS SELF SELL SELS SEME SEMI SEND SENE SENT SEPT SERA SERE SERF SERS SETA SETS SETT SEWN SEWS SEXT SEXY SHAD SHAG SHAH SHAM SHAT SHAW SHAY SHEA SHED SHES SHEW SHIM SHIN SHIP SHIV SHMO SHOD SHOE SHOG SHOO SHOP SHOT SHOW SHRI SHUL SHUN SHUT SHWA SIAL SIBB SIBS SICE SICK SICS SIDE SIDH SIFT SIGH SIGN SIJO SIKA SIKE SILD SILK SILL SILO SILT SIMA SIMP SIMS SINE SING SINH SINK SINS SIPE SIPS SIRE SIRI SIRS SITE SITH SITS SIZE SIZY SKAG SKAS SKAT SKEE SKEG SKEP SKEW SKID SKIM SKIN SKIP SKIS SKIT SKUA SLAB SLAG SLAM SLAP SLAT SLAW SLAY SLED SLEW SLID SLIM SLIP SLIT SLOB SLOE SLOG SLOP SLOT SLOW SLUB SLUE SLUG SLUM SLUR SLUT SMEW SMIT SMOG SMUG SMUT SNAG SNAP SNAW SNED SNIB SNIP SNIT SNOB SNOG SNOT SNOW SNUB SNUG SNYE SOAK SOAP SOAR SOBS SOCA SOCK SODA SODS SOFA SOFT SOIL SOJA SOKE SOLA SOLD SOLE SOLI SOLO SOLS SOMA SOME SOMS SONE SONG SONS SOOK SOON SOOT SOPH SOPS SORA SORB SORD SORE SORI SORN SORT SOTH SOTS SOUK SOUL SOUP SOUR SOUS SOUT SOWN SOWS SOYA SOYS SPAE SPAM SPAN SPAR SPAS SPAT SPAY SPAZ SPEC SPED SPEW SPIC SPED SPIN SPIT SPIV SPOT SPRY SPUD SPUE SPUN SPUR SRIS STAB STAG STAR STAT STAW STAY STEM STEP STEW STEY STIR STOA STOB STOP STOT STOW STUB STUD STUM STUN STYE SUBA SUBS SUCH SUCK SUDS SUED SUER SUES SUET SUGH SUIT SULK SULU SUMO SUMP SUMS SUNG SUNK SUNN SUNS SUPE SUPS SUQS SURA SURD SURE SURF SUSS SWAB SWAG SWAM SWAN SWAP SWAT SWAY SWIG SWIM SWOB SWOP SWOT SWUM SYBO SYCE SYKE SYLI SYNC SYNE SYPH ' +
  'TABS TABU TACE TACH TACK TACO TACT TADS TAEL TAGS TAHA TAIL TAIN TAJS TAKE TALA TALC TALE TALI TALK TALL TAME TAMP TAMS TANG TANK TANS TAOS TAPA TAPE TAPS TARE TARN TARO TARP TARS TART TASK TASS TATE TATS TAUS TAUT TAVS TAWS TAXA TAXI TEAK TEAL TEAM TEAR TEAS TEAT TECH TEDS TEDY TEED TEEK TEEL TEEM TEEN TEES TEFF TEGG TEGS TEGU TEHR TEIL TELA TELD TELE TELL TELS TELT TEMP TEND TENS TENT TEPA TERM TERN TEST TETH TETS TEWS TEXT THAE THAN THAT THAW THEE THEM THEN THEW THEY THIN THIO THIR THIS THOU THRO THRU THUD THUG THUS TICK TICS TIDE TIDY TIED TIER TIES TIFF TIFT TIGS TIKE TIKI TILE TILL TILS TILT TIME TINE TING TINS TINT TINY TIPI TIPS TIRE TIRL TIRO TITR TITS TIVY TOAD TOBY TODS TODY TOEA TOED TOES TOFF TOFT TOFU TOGA TOGS TOIL TOIT TOKE TOLA TOLD TOLE TOLL TOLT TOLU TOMB TOME TOMS TONE TONG TONS TONY TOOK TOOL TOOM TOON TOOT TOPE TOPH TOPI TOPO TOPS TORA TORC TORE TORI TORN TORO TORR TORS TORT TORY TOSH TOSS TOST TOTE TOTS TOUK TOUN TOUR TOUT TOWN TOWS TOWY TOYO TOYS TRAD TRAM TRAP TRAY TREE TREF TREK TRES TRET TREW TRIG TRIM TRIO TRIP TROD TROG TROP TROT TROW TROY TRUE TRUG TSAR TSKS TUBA TUBE TUBS TUCK TUFA TUFF TUFT TUGS TUIS TULE TUMP TUNA TUNE TUNG TUNS TUPS TURD TURF TURK TURN TUSH TUSK TUTS TUTU TUZZ TWAE TWAS TWAT TWEE TWIG TWIN TWIT TWOS TYEE TYER TYES TYIN TYKE TYNE TYPE TYPO TYPP TYPY TYRE TYRO TZAR ' +
  'UDON UDOS UGHS UKES ULAN ULNA ULUS ULVA UMBO UMPS UNCI UNCO UNDE UNDO UNDY UNIT UNTO UPAS UPBY UPDO UPGO UPON URBS URDS UREA URGE URNS URPS URSA URUS USED USER USES UTAS UTES UTIS ' +
  'VACS VAGI VAIL VAIN VAIR VALE VAMP VANE VANG VANS VARA VARS VARY VASA VASE VAST VATS VATU VAUS VAVS VAWS VEAL VEEP VEER VEES VEGA VEIL VEIN VELA VELD VENA VEND VENT VERA VERB VERT VERY VEST VETO VETS VEXT VIAE VIAL VIAS VIBE VIBS VICE VIDE VIDS VIED VIER VIES VIEW VIGA VIGS VILE VILL VIMS VINA VINE VINO VINY VIOL VIRE VIRL VISA VISE VITA VITE VIVA VIVE VIVO VIZY VOES VOID VOLE VOLT VOTE VOWS VROW VROU VUGG VUGH VUGS VULN ' +
  'WAAC WABS WACK WADD WADE WADI WADS WADY WAES WAFF WAFT WAGE WAGS WAIF WAIL WAIN WAIR WAIT WAKE WALE WALK WALL WALY WAME WAND WANE WANK WANS WANT WANY WAPS WARD WARE WARK WARM WARN WARP WARS WART WARY WASH WASP WAST WATS WATT WAUK WAUL WAUR WAVE WAVY WAWA WAWE WAWL WAWS WAXY WAYS WEAK WEAL WEAN WEAR WEBS WEDS WEED WEEK WEEL WEEN WEEP WEER WEES WEET WEFT WEIR WEKA WELD WELL WELT WEND WENS WENT WEPT WERE WERT WEST WETS WHAM WHAP WHAT WHEE WHEN WHET WHEW WHEY WHID WHIG WHIM WHIN WHIP WHIR WHIT WHIZ WHOA WHOM WHOP WHOT WHOW WHUP WHYS WICE WICH WICK WIDE WIFE WIGS WILD WILE WILL WILT WILY WIMP WIND WINE WING WINK WINN WINO WINS WINY WIPE WIRE WIRY WISE WISH WISP WISS WIST WITE WITH WITS WIVE WOAD WOCK WOES WOGS WOKE WOKS WOLD WOLF WOMB WONK WONS WONT WOOD WOOF WOOL WOON WOOS WOOT WOPS WORD WORE WORK WORM WORN WORT WOST WOTS WOVE WOWF WOWS WRAN WRAP WREN WRIT WUSS WYCH WYES WYLE WYND WYNN WYNS WYTE ' +
  'XRAY XYST ' +
  'YACK YADS YAFF YAGI YAGS YAHS YAKS YALD YAMS YANG YANK YAPS YARD YARE YARN YAUD YAUP YAWL YAWN YAWP YAWS YAWY YAYS YEAH YEAN YEAR YEAS YECH YELD YELK YELL YELP YENS YEPS YERD YERK YESK YEST YETI YETT YEUK YEWS YIDS YIKE YILL YINS YIPE YIPS YIRD YIRK YIRR YITE YLEM YLKE YOND YONI YONT YOOF YOOP YORE YORK YOUK YOUR YOUS YOWE YOWL YOWS YUAN YUCA YUCH YUCK YUFT YUGA YUGS YUKE YUKO YUKS YULE YUPS YURT YUTZ YWIS ' +
  'ZACK ZAGS ZANY ZAPS ZARF ZEAL ZEAS ZEBU ZEDS ZEES ZEIN ZEKS ZELS ZEPS ZERK ZERO ZEST ZETA ZIGS ZILL ZINC ZINE ZING ZINS ZIPS ZITI ZITS ZIZZ ZOBO ZOBU ZOEA ZOIC ZONA ZONE ZONK ZOOM ZOON ZOOS ZORI ZOUK ZYME'
).split(/\s+/).filter(Boolean);

const DICTIONARY_CACHE: Map<string, DictionaryEntry> = (() => {
  const dict = new Map<string, DictionaryEntry>();

  // 1. Add all Radiography Abbreviations & Terminology first (marked as isRadiography = true)
  RADIOGRAPHY_ABBR_DEFINITIONS.forEach(([rawWord, category, meaning]) => {
    const clean = rawWord.replace(/[^A-Z]/gi, '').toUpperCase();
    if (clean.length >= 2) {
      dict.set(clean, {
        word: clean,
        category,
        meaning,
        isRadiography: true,
      });
    }
  });

  // 2. Merge all 120 curated Word Scramble radiography terms from the curriculum deck
  WORD_SCRAMBLE_ITEMS.forEach((item) => {
    const clean = item.word.replace(/[^A-Z]/gi, '').toUpperCase();
    if (clean.length >= 2) {
      dict.set(clean, {
        word: clean,
        category: item.category,
        meaning: item.explanation || item.clue,
        isRadiography: true,
      });
    }
  });

  // 3. Add crossword connector English words (without overwriting radiographic definitions)
  CROSSWORD_CONNECTORS.forEach((w) => {
    const clean = w.replace(/[^A-Z]/gi, '').toUpperCase();
    if (clean.length >= 2 && !dict.has(clean)) {
      dict.set(clean, {
        word: clean,
        category: 'Crossword Word',
        meaning: 'Valid crossword hook word',
        isRadiography: false,
      });
    }
  });

  return dict;
})();

export function lookupScrabbleWord(rawWord: string): DictionaryEntry | null {
  const clean = String(rawWord || '').replace(/[^A-Z]/gi, '').toUpperCase();
  if (clean.length < 2) return null;
  return DICTIONARY_CACHE.get(clean) || null;
}

export function getRadiographyLexiconEntries(): DictionaryEntry[] {
  const list: DictionaryEntry[] = [];
  DICTIONARY_CACHE.forEach((entry) => {
    if (entry.isRadiography) {
      list.push(entry);
    }
  });
  return list.sort((a, b) => a.word.localeCompare(b.word));
}

export function createEmptyScrabbleBoard(): ScrabbleBoard {
  return Array.from({ length: SCRABBLE_BOARD_SIZE }, () =>
    Array.from({ length: SCRABBLE_BOARD_SIZE }, () => null)
  );
}

export function cloneScrabbleBoard(board: ScrabbleBoard): ScrabbleBoard {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

export function isScrabbleBoardEmpty(board: ScrabbleBoard): boolean {
  for (let r = 0; r < SCRABBLE_BOARD_SIZE; r++) {
    for (let c = 0; c < SCRABBLE_BOARD_SIZE; c++) {
      if (board[r]?.[c]) return false;
    }
  }
  return true;
}

export function createSeededTileBag(seed: string): ScrabbleTile[] {
  const raw: ScrabbleTile[] = [];
  let seq = 1;
  Object.entries(BAG_LETTER_COUNTS).forEach(([letter, count]) => {
    const points = SCRABBLE_LETTER_VALUES[letter] ?? 1;
    for (let i = 0; i < count; i++) {
      raw.push({
        id: `t_${seq}_${letter === '?' ? 'WILD' : letter}`,
        letter,
        points,
      });
      seq += 1;
    }
  });
  return seededShuffle(raw, `scrabble_bag_${seed}`);
}

export function drawScrabbleTiles(
  bag: ScrabbleTile[],
  count: number
): { drawn: ScrabbleTile[]; remainingBag: ScrabbleTile[] } {
  const safeCount = Math.max(0, Math.min(count, bag.length));
  const drawn = bag.slice(0, safeCount).map((t) => ({ ...t }));
  const remainingBag = bag.slice(safeCount).map((t) => ({ ...t }));
  return { drawn, remainingBag };
}

export function swapScrabbleTilesInBag(
  bag: ScrabbleTile[],
  returnedTiles: ScrabbleTile[],
  seed: string
): { newTiles: ScrabbleTile[]; nextBag: ScrabbleTile[] } {
  if (bag.length === 0 || returnedTiles.length === 0) {
    return { newTiles: returnedTiles, nextBag: bag };
  }
  const drawCount = Math.min(returnedTiles.length, bag.length);
  const { drawn, remainingBag } = drawScrabbleTiles(bag, drawCount);
  const cleanReturns = returnedTiles.map((t) => ({
    id: t.id,
    letter: t.letter,
    points: SCRABBLE_LETTER_VALUES[t.letter] ?? t.points,
  }));
  const combined = seededShuffle([...remainingBag, ...cleanReturns], `swap_${seed}_${Date.now()}`);
  return { newTiles: drawn, nextBag: combined };
}

/**
 * Validates tile geometry, connectivity, crossword formation, and calculates
 * Scrabble multipliers + +50% Radiographic Bonus + +50 Full-Rack Bingo Bonus.
 */
export function validateAndScoreScrabbleMove(
  board: ScrabbleBoard,
  placements: ScrabblePlacement[],
  playerUserId?: string
): MoveValidationResult {
  if (!Array.isArray(placements) || placements.length === 0) {
    return { valid: false, error: 'Place at least one tile on the board.', totalPoints: 0, bingoBonus: 0, radBonusPoints: 0, wordsFormed: [] };
  }

  // Duplicate check & bounds check
  const seenKeys = new Set<string>();
  const placedMap = new Map<string, { cell: BoardCellTile; row: number; col: number }>();

  for (const p of placements) {
    if (
      p.row < 0 ||
      p.row >= SCRABBLE_BOARD_SIZE ||
      p.col < 0 ||
      p.col >= SCRABBLE_BOARD_SIZE
    ) {
      return { valid: false, error: 'Tile placed outside board limits.', totalPoints: 0, bingoBonus: 0, radBonusPoints: 0, wordsFormed: [] };
    }
    const key = `${p.row}_${p.col}`;
    if (seenKeys.has(key)) {
      return { valid: false, error: 'Two tiles cannot share the same square.', totalPoints: 0, bingoBonus: 0, radBonusPoints: 0, wordsFormed: [] };
    }
    seenKeys.add(key);

    if (board[p.row]?.[p.col]) {
      return { valid: false, error: 'That square is already occupied.', totalPoints: 0, bingoBonus: 0, radBonusPoints: 0, wordsFormed: [] };
    }

    const rawLetter = p.tile.letter === '?'
      ? String(p.assignedLetter || p.tile.assignedLetter || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 1)
      : String(p.tile.letter || '').toUpperCase();

    if (!rawLetter || !/^[A-Z]$/.test(rawLetter)) {
      return { valid: false, error: 'Choose an A–Z letter for your wildcard (?) tile.', totalPoints: 0, bingoBonus: 0, radBonusPoints: 0, wordsFormed: [] };
    }

    placedMap.set(key, {
      row: p.row,
      col: p.col,
      cell: {
        id: p.tile.id,
        letter: rawLetter,
        points: p.tile.letter === '?' ? 0 : p.tile.points,
        isBlank: p.tile.letter === '?',
        placedByUserId: playerUserId,
      },
    });
  }

  // All tiles must lie in a single row OR a single column
  const uniqueRows = new Set(placements.map((p) => p.row));
  const uniqueCols = new Set(placements.map((p) => p.col));
  const sameRow = uniqueRows.size === 1;
  const sameCol = uniqueCols.size === 1;

  if (!sameRow && !sameCol) {
    return {
      valid: false,
      error: 'Tiles in a move must line up in a single straight row or column.',
      totalPoints: 0,
      bingoBonus: 0,
      radBonusPoints: 0,
      wordsFormed: [],
    };
  }

  const nextBoard = cloneScrabbleBoard(board);
  placedMap.forEach(({ row, col, cell }) => {
    nextBoard[row][col] = cell;
  });

  // Check gap-free continuity between min and max coordinates
  if (sameRow) {
    const r = placements[0].row;
    const cols = placements.map((p) => p.col);
    const minC = Math.min(...cols);
    const maxC = Math.max(...cols);
    for (let c = minC; c <= maxC; c++) {
      if (!nextBoard[r][c]) {
        return {
          valid: false,
          error: 'Tiles cannot leave empty gaps between them.',
          totalPoints: 0,
          bingoBonus: 0,
          radBonusPoints: 0,
          wordsFormed: [],
        };
      }
    }
  } else {
    const c = placements[0].col;
    const rows = placements.map((p) => p.row);
    const minR = Math.min(...rows);
    const maxR = Math.max(...rows);
    for (let r = minR; r <= maxR; r++) {
      if (!nextBoard[r][c]) {
        return {
          valid: false,
          error: 'Tiles cannot leave empty gaps between them.',
          totalPoints: 0,
          bingoBonus: 0,
          radBonusPoints: 0,
          wordsFormed: [],
        };
      }
    }
  }

  const boardWasEmpty = isScrabbleBoardEmpty(board);
  const centerCoord = Math.floor(SCRABBLE_BOARD_SIZE / 2);

  if (boardWasEmpty) {
    if (!placedMap.has(`${centerCoord}_${centerCoord}`)) {
      return {
        valid: false,
        error: 'The opening word must cover the center Star (★) square.',
        totalPoints: 0,
        bingoBonus: 0,
        radBonusPoints: 0,
        wordsFormed: [],
      };
    }
    if (placements.length < 2) {
      return {
        valid: false,
        error: 'The opening word must be at least 2 letters long.',
        totalPoints: 0,
        bingoBonus: 0,
        radBonusPoints: 0,
        wordsFormed: [],
      };
    }
  } else {
    // Must connect orthogonally to at least one existing board tile
    const dirs = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ];
    let touchesExisting = false;
    for (const p of placements) {
      for (const [dr, dc] of dirs) {
        const nr = p.row + dr;
        const nc = p.col + dc;
        if (
          nr >= 0 &&
          nr < SCRABBLE_BOARD_SIZE &&
          nc >= 0 &&
          nc < SCRABBLE_BOARD_SIZE &&
          board[nr][nc] !== null
        ) {
          touchesExisting = true;
          break;
        }
      }
      if (touchesExisting) break;
    }
    if (!touchesExisting) {
      return {
        valid: false,
        error: 'New tiles must connect to existing letters on the board.',
        totalPoints: 0,
        bingoBonus: 0,
        radBonusPoints: 0,
        wordsFormed: [],
      };
    }
  }

  // Helper to collect & score a contiguous word line passing through (startR, startC)
  const extractWord = (
    startR: number,
    startC: number,
    dRow: number,
    dCol: number
  ): { wordKey: string; word: string; basePoints: number } | null => {
    let r = startR;
    let c = startC;
    while (
      r - dRow >= 0 &&
      r - dRow < SCRABBLE_BOARD_SIZE &&
      c - dCol >= 0 &&
      c - dCol < SCRABBLE_BOARD_SIZE &&
      nextBoard[r - dRow][c - dCol] !== null
    ) {
      r -= dRow;
      c -= dCol;
    }

    const originKey = `${dRow}_${dCol}_${r}_${c}`;
    const cells: Array<{ row: number; col: number; tile: BoardCellTile }> = [];
    while (
      r >= 0 &&
      r < SCRABBLE_BOARD_SIZE &&
      c >= 0 &&
      c < SCRABBLE_BOARD_SIZE &&
      nextBoard[r][c] !== null
    ) {
      cells.push({ row: r, col: c, tile: nextBoard[r][c]! });
      r += dRow;
      c += dCol;
    }

    if (cells.length < 2) return null;

    let letterSum = 0;
    let wordMult = 1;
    let wordStr = '';

    cells.forEach(({ row, col, tile }) => {
      wordStr += tile.letter;
      let val = tile.points;
      if (placedMap.has(`${row}_${col}`)) {
        const mult = getCellMultiplier(row, col);
        if (mult === 'DL') val *= 2;
        else if (mult === 'TL') val *= 3;
        else if (mult === 'DW' || mult === 'CENTER') wordMult *= 2;
        else if (mult === 'TW') wordMult *= 3;
      }
      letterSum += val;
    });

    return {
      wordKey: originKey,
      word: wordStr,
      basePoints: letterSum * wordMult,
    };
  };

  const collectedMap = new Map<string, { word: string; basePoints: number }>();

  // Main axis word
  if (sameRow && placements.length >= 2) {
    const main = extractWord(placements[0].row, placements[0].col, 0, 1);
    if (main) collectedMap.set(main.wordKey, { word: main.word, basePoints: main.basePoints });
  } else if (sameCol && placements.length >= 2) {
    const main = extractWord(placements[0].row, placements[0].col, 1, 0);
    if (main) collectedMap.set(main.wordKey, { word: main.word, basePoints: main.basePoints });
  } else if (placements.length === 1) {
    const h = extractWord(placements[0].row, placements[0].col, 0, 1);
    if (h) collectedMap.set(h.wordKey, { word: h.word, basePoints: h.basePoints });
    const v = extractWord(placements[0].row, placements[0].col, 1, 0);
    if (v) collectedMap.set(v.wordKey, { word: v.word, basePoints: v.basePoints });
  }

  // Perpendicular cross-words formed by every newly placed tile
  placements.forEach((p) => {
    const crossH = extractWord(p.row, p.col, 0, 1);
    if (crossH) collectedMap.set(crossH.wordKey, { word: crossH.word, basePoints: crossH.basePoints });
    const crossV = extractWord(p.row, p.col, 1, 0);
    if (crossV) collectedMap.set(crossV.wordKey, { word: crossV.word, basePoints: crossV.basePoints });
  });

  if (collectedMap.size === 0) {
    return {
      valid: false,
      error: 'Form a word or radiographic abbreviation of at least 2 letters.',
      totalPoints: 0,
      bingoBonus: 0,
      radBonusPoints: 0,
      wordsFormed: [],
    };
  }

  const wordsFormed: WordFormedScore[] = [];
  let sumWordPoints = 0;
  let radBonusPoints = 0;

  for (const item of collectedMap.values()) {
    const entry = lookupScrabbleWord(item.word);
    if (!entry) {
      return {
        valid: false,
        error: `"${item.word}" is not in the Radiography or Crossword dictionary.`,
        totalPoints: 0,
        bingoBonus: 0,
        radBonusPoints: 0,
        wordsFormed: [],
      };
    }

    const radBonus = entry.isRadiography ? Math.max(8, Math.round(item.basePoints * 0.5)) : 0;
    const totalForWord = item.basePoints + radBonus;
    radBonusPoints += radBonus;
    sumWordPoints += totalForWord;

    wordsFormed.push({
      word: item.word,
      points: totalForWord,
      isRadiography: entry.isRadiography,
      category: entry.category,
      meaning: entry.meaning,
    });
  }

  const bingoBonus = placements.length >= 7 ? 50 : 0;
  const totalPoints = sumWordPoints + bingoBonus;

  return {
    valid: true,
    totalPoints,
    bingoBonus,
    radBonusPoints,
    wordsFormed,
    nextBoard,
  };
}

export function computeRackPointSum(rack: ScrabbleTile[]): number {
  return rack.reduce((sum, t) => sum + (t.points || 0), 0);
}

/**
 * Standard end-of-game rack adjustment: each player loses points remaining on their rack,
 * and a player who emptied their rack receives the sum of opponents' remaining rack values.
 */
export function computeEndOfGameRackDelta(
  racksByUserId: Record<string, ScrabbleTile[]>
): Record<string, number> {
  const entries = Object.entries(racksByUserId);
  const deltas: Record<string, number> = {};
  let totalUnplayedPoints = 0;
  const emptyPlayerIds: string[] = [];

  entries.forEach(([uid, rack]) => {
    const pts = computeRackPointSum(rack || []);
    if (rack.length === 0) {
      emptyPlayerIds.push(uid);
      deltas[uid] = 0;
    } else {
      deltas[uid] = -pts;
      totalUnplayedPoints += pts;
    }
  });

  if (emptyPlayerIds.length === 1) {
    deltas[emptyPlayerIds[0]] = (deltas[emptyPlayerIds[0]] || 0) + totalUnplayedPoints;
  }

  return deltas;
}

/**
 * Finds a fast, valid, competitive move on the 11x11 Scrabble board using the
 * Computer's 7-tile rack (including wildcard '?' tiles) and the full
 * Radiography + Crossword dictionary.
 */
export function findBestBotScrabbleMove(
  board: ScrabbleBoard,
  botRack: ScrabbleTile[],
  botUserId: string = 'computer_bot'
): ScrabblePlacement[] | null {
  if (!Array.isArray(botRack) || botRack.length === 0) return null;

  const emptyBoard = isScrabbleBoardEmpty(board);
  const center = Math.floor(SCRABBLE_BOARD_SIZE / 2);

  // Inventory rack tiles by uppercase letter
  const rackByLetter = new Map<string, ScrabbleTile[]>();
  const wildcards: ScrabbleTile[] = [];
  for (const t of botRack) {
    const ch = String(t.letter || '').toUpperCase();
    if (ch === '?') {
      wildcards.push(t);
    } else if (/^[A-Z]$/.test(ch)) {
      const list = rackByLetter.get(ch) || [];
      list.push(t);
      rackByLetter.set(ch, list);
    }
  }

  // Gather candidate dictionary entries ordered with Radiography terms first for educational richness
  const entries: DictionaryEntry[] = [];
  DICTIONARY_CACHE.forEach((entry) => {
    if (entry.word.length >= 2 && entry.word.length <= 8) {
      entries.push(entry);
    }
  });
  entries.sort((a, b) => {
    if (a.isRadiography !== b.isRadiography) return a.isRadiography ? -1 : 1;
    return b.word.length - a.word.length;
  });

  // Helper: check if a candidate word can be placed along row/col line starting at (r0, c0)
  let bestPlacements: ScrabblePlacement[] | null = null;
  let bestScore = -1;
  let validationsChecked = 0;
  const MAX_VALIDATIONS = 42;

  const tryPlaceWordOnLine = (
    entry: DictionaryEntry,
    startR: number,
    startC: number,
    dRow: number,
    dCol: number
  ) => {
    const w = entry.word;
    const len = w.length;
    const endR = startR + dRow * (len - 1);
    const endC = startC + dCol * (len - 1);
    if (
      endR < 0 ||
      endR >= SCRABBLE_BOARD_SIZE ||
      endC < 0 ||
      endC >= SCRABBLE_BOARD_SIZE
    ) {
      return;
    }

    // Immediate neighbors before and after word along axis must be empty/out-of-bounds
    const prevR = startR - dRow;
    const prevC = startC - dCol;
    if (prevR >= 0 && prevC >= 0 && board[prevR]?.[prevC]) return;
    const nextR = endR + dRow;
    const nextC = endC + dCol;
    if (
      nextR < SCRABBLE_BOARD_SIZE &&
      nextC < SCRABBLE_BOARD_SIZE &&
      board[nextR]?.[nextC]
    ) {
      return;
    }

    // Build tentative placements matching board tiles & pulling missing letters from rack
    const usedIds = new Set<string>();
    let wildIdx = 0;
    const placements: ScrabblePlacement[] = [];
    let coversCenter = false;
    let overlapsBoard = false;
    let touchesAdjacent = false;

    for (let i = 0; i < len; i++) {
      const r = startR + dRow * i;
      const c = startC + dCol * i;
      const targetChar = w[i];
      const existing = board[r]?.[c];

      if (r === center && c === center) coversCenter = true;

      if (existing) {
        if (existing.letter !== targetChar) return;
        overlapsBoard = true;
      } else {
        // Pull exact letter or wildcard from rack
        const pool = rackByLetter.get(targetChar) || [];
        const available = pool.find((t) => !usedIds.has(t.id));
        if (available) {
          usedIds.add(available.id);
          placements.push({ row: r, col: c, tile: available });
        } else if (wildIdx < wildcards.length) {
          const wild = wildcards[wildIdx++];
          usedIds.add(wild.id);
          placements.push({
            row: r,
            col: c,
            tile: { ...wild, assignedLetter: targetChar },
            assignedLetter: targetChar,
          });
        } else {
          return;
        }

        // Check orthogonal attachment if we haven't already touched the board
        if (!emptyBoard && !overlapsBoard && !touchesAdjacent) {
          if (
            (r > 0 && board[r - 1]?.[c]) ||
            (r + 1 < SCRABBLE_BOARD_SIZE && board[r + 1]?.[c]) ||
            (c > 0 && board[r]?.[c - 1]) ||
            (c + 1 < SCRABBLE_BOARD_SIZE && board[r]?.[c + 1])
          ) {
            touchesAdjacent = true;
          }
        }
      }
    }

    if (placements.length === 0) return;
    if (emptyBoard && (!coversCenter || placements.length < 2)) return;
    if (!emptyBoard && !overlapsBoard && !touchesAdjacent) return;

    validationsChecked += 1;
    const res = validateAndScoreScrabbleMove(board, placements, botUserId);
    if (res.valid && res.totalPoints > bestScore) {
      bestScore = res.totalPoints;
      bestPlacements = placements;
    }
  };

  if (emptyBoard) {
    // Try opening horizontal or vertical plays covering (center, center)
    for (const entry of entries) {
      if (validationsChecked >= MAX_VALIDATIONS) break;
      const len = entry.word.length;
      if (len > botRack.length) continue;
      for (let offset = 0; offset < len; offset++) {
        if (validationsChecked >= MAX_VALIDATIONS) break;
        const startC = center - offset;
        if (startC >= 0 && startC + len <= SCRABBLE_BOARD_SIZE) {
          tryPlaceWordOnLine(entry, center, startC, 0, 1);
        }
      }
    }
    return bestPlacements;
  }

  // Board has existing tiles: precollect occupied coordinates + letters present on board
  const boardLetters = new Set<string>();
  const activeRows = new Set<number>();
  const activeCols = new Set<number>();

  for (let r = 0; r < SCRABBLE_BOARD_SIZE; r++) {
    for (let c = 0; c < SCRABBLE_BOARD_SIZE; c++) {
      const cell = board[r]?.[c];
      if (cell) {
        boardLetters.add(cell.letter);
        for (let d = -1; d <= 1; d++) {
          if (r + d >= 0 && r + d < SCRABBLE_BOARD_SIZE) activeRows.add(r + d);
          if (c + d >= 0 && c + d < SCRABBLE_BOARD_SIZE) activeCols.add(c + d);
        }
      }
    }
  }

  // Filter dictionary to words constructible from rack + up to 2 board letters
  const rackCounts: Record<string, number> = {};
  rackByLetter.forEach((list, ch) => {
    rackCounts[ch] = list.length;
  });

  for (const entry of entries) {
    if (validationsChecked >= MAX_VALIDATIONS) break;
    const w = entry.word;
    let missingFromRack = 0;
    let missingNotOnBoard = 0;
    const usedTemp: Record<string, number> = {};

    for (let i = 0; i < w.length; i++) {
      const ch = w[i];
      const have = (rackCounts[ch] || 0) - (usedTemp[ch] || 0);
      if (have > 0) {
        usedTemp[ch] = (usedTemp[ch] || 0) + 1;
      } else {
        missingFromRack += 1;
        if (!boardLetters.has(ch)) missingNotOnBoard += 1;
      }
    }

    if (missingNotOnBoard > wildcards.length) continue;
    if (missingFromRack > wildcards.length + 3) continue;

    // Horizontal scans on active rows
    for (const r of activeRows) {
      if (validationsChecked >= MAX_VALIDATIONS) break;
      for (let startC = 0; startC <= SCRABBLE_BOARD_SIZE - w.length; startC++) {
        if (validationsChecked >= MAX_VALIDATIONS) break;
        tryPlaceWordOnLine(entry, r, startC, 0, 1);
      }
    }

    // Vertical scans on active columns
    for (const c of activeCols) {
      if (validationsChecked >= MAX_VALIDATIONS) break;
      for (let startR = 0; startR <= SCRABBLE_BOARD_SIZE - w.length; startR++) {
        if (validationsChecked >= MAX_VALIDATIONS) break;
        tryPlaceWordOnLine(entry, startR, c, 1, 0);
      }
    }
  }

  return bestPlacements;
}

export function pickBotTilesToSwap(botRack: ScrabbleTile[], maxCount: number = 3): string[] {
  if (botRack.length === 0 || maxCount <= 0) return [];
  // Prefer swapping high-point consonants or duplicate letters, keeping '?' wildcards & vowels
  const sorted = [...botRack].sort((a, b) => {
    if (a.letter === '?') return 1;
    if (b.letter === '?') return -1;
    const vowels = 'AEIOU';
    const aVowel = vowels.includes(a.letter) ? 1 : 0;
    const bVowel = vowels.includes(b.letter) ? 1 : 0;
    if (aVowel !== bVowel) return aVowel - bVowel;
    return (b.points || 0) - (a.points || 0);
  });
  return sorted.slice(0, Math.min(maxCount, sorted.length)).map((t) => t.id);
}

