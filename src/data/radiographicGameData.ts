import {
  EXTRA_WORD_SCRAMBLE_ITEMS,
  EXTRA_MEMORY_MATCH_DECKS,
  EXTRA_TRUE_FALSE_ITEMS,
} from './radiographicGameDataExtra';
import {
  CLINICAL_CASE_ITEMS,
  ClinicalCaseItem,
  ClinicalAvatarKey,
  resolveClinicalCaseDisplay,
  shuffleCaseOptions,
} from './clinicalCaseData';
import {
  RADIOLOGY_UNITS,
  resolveClinicalTriageCardFlow,
  type RadiologyUnit,
  type ResolvedClinicalTriageCardFlow,
  type BodyPartFinding,
} from './clinicalTriageFlowData';

export {
  CLINICAL_CASE_ITEMS,
  resolveClinicalCaseDisplay,
  shuffleCaseOptions,
  RADIOLOGY_UNITS,
  resolveClinicalTriageCardFlow,
};
export type {
  ClinicalCaseItem,
  ClinicalAvatarKey,
  RadiologyUnit,
  ResolvedClinicalTriageCardFlow,
  BodyPartFinding,
};

export type GameLevel = 'easy' | 'medium' | 'difficult';
export type GameMode = 'clinical_case' | 'word_scramble' | 'memory_match' | 'true_false';

export interface WordScrambleItem {
  id: string;
  level: GameLevel;
  category: string;
  word: string; // Uppercase A-Z word
  clue: string;
  explanation: string;
  points: number;
}

export interface MemoryPair {
  id: string;
  left: string; // Term / Structure / Modality
  right: string; // Definition / Association / Pairing
}

export interface MemoryMatchDeck {
  id: string;
  level: GameLevel;
  title: string;
  category: string;
  pairs: MemoryPair[];
  points: number;
}

export interface TrueFalseItem {
  id: string;
  level: GameLevel;
  category: string;
  statement: string;
  isTrue: boolean;
  explanation: string;
  points: number;
}

// Deterministic pseudo-random helper seeded by string
export function seededHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function seededShuffle<T>(arr: T[], seedStr: string): T[] {
  const copy = [...arr];
  let seed = seededHash(seedStr);
  for (let i = copy.length - 1; i > 0; i--) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

// ============================================================================
// GAME 2: WORD SCRAMBLE (120 Curated Radiography Terms — 40 per Tier)
// ============================================================================
const CORE_WORD_SCRAMBLE_ITEMS: WordScrambleItem[] = [
  // EASY (15)
  {
    id: 'ws_e1',
    level: 'easy',
    category: 'Tube Anatomy',
    word: 'ANODE',
    clue: 'Positive tungsten electrode inside an X-ray tube.',
    explanation: 'High-speed electrons strike the rotating anode bevel to emit X-rays.',
    points: 100,
  },
  {
    id: 'ws_e2',
    level: 'easy',
    category: 'Positioning',
    word: 'LATERAL',
    clue: 'Side-to-side radiographic view orthogonal to AP or PA.',
    explanation: 'Always obtain two orthogonal views 90° apart to localize fractures.',
    points: 100,
  },
  {
    id: 'ws_e3',
    level: 'easy',
    category: 'Image Quality',
    word: 'CONTRAST',
    clue: 'Tonal brightness difference between adjacent anatomical densities.',
    explanation: 'Governed primarily by kVp and subject atomic number differences.',
    points: 100,
  },
  {
    id: 'ws_e4',
    level: 'easy',
    category: 'Lower Limb',
    word: 'FIBULA',
    clue: 'Slender non-weight-bearing lateral bone of the lower leg.',
    explanation: 'Terminates distally as the lateral malleolus stabilizing the ankle.',
    points: 100,
  },
  {
    id: 'ws_e5',
    level: 'easy',
    category: 'Upper Limb',
    word: 'HUMERUS',
    clue: 'Single long bone extending from shoulder glenoid to elbow.',
    explanation: 'Includes the greater and lesser tubercles and distal epicondyles.',
    points: 100,
  },
  {
    id: 'ws_e6',
    level: 'easy',
    category: 'Modalities',
    word: 'GANTRY',
    clue: 'Circular doughnut-shaped frame housing CT or PET detectors.',
    explanation: 'Houses the spinning X-ray tube, cooling assembly, and curved detector arc.',
    points: 100,
  },
  {
    id: 'ws_e7',
    level: 'easy',
    category: 'Equipment',
    word: 'CASSETTE',
    clue: 'Rigid protective flat holder enclosing imaging plates or film.',
    explanation: 'Protects CR phosphor plates from light and mechanical bending.',
    points: 100,
  },
  {
    id: 'ws_e8',
    level: 'easy',
    category: 'Positioning',
    word: 'OBLIQUE',
    clue: 'Angled body rotation positioned midway between frontal and profile.',
    explanation: 'Unwraps superimposed structures such as intervertebral foramina or ribs.',
    points: 100,
  },
  {
    id: 'ws_e9',
    level: 'easy',
    category: 'Thorax',
    word: 'STERNUM',
    clue: 'Flat anterior chest midline plate supporting clavicles and ribs.',
    explanation: 'Consists of manubrium, body, and xiphoid process.',
    points: 100,
  },
  {
    id: 'ws_e10',
    level: 'easy',
    category: 'Safety',
    word: 'APRON',
    clue: 'Heavy protective wrap worn by staff during fluoroscopy.',
    explanation: 'Typically provides 0.25–0.5 mm lead-equivalent attenuation.',
    points: 100,
  },
  {
    id: 'ws_e11',
    level: 'easy',
    category: 'Spine',
    word: 'SACRUM',
    clue: 'Wedge-shaped fused triangular base of the spinal column.',
    explanation: 'Articulates laterally with both ilia via the sacroiliac joints.',
    points: 100,
  },
  {
    id: 'ws_e12',
    level: 'easy',
    category: 'Physics',
    word: 'PHOTON',
    clue: 'Massless discrete packet of electromagnetic X-ray energy.',
    explanation: 'Travels at the speed of light and carries energy proportional to frequency.',
    points: 100,
  },
  {
    id: 'ws_e13',
    level: 'easy',
    category: 'Chest Anatomy',
    word: 'HILUM',
    clue: 'Root gateway where bronchi and pulmonary vessels enter each lung.',
    explanation: 'Normally slightly higher on the left side due to the left main bronchus.',
    points: 100,
  },
  {
    id: 'ws_e14',
    level: 'easy',
    category: 'Positioning',
    word: 'LORDOTIC',
    clue: 'Chest projection leaning backward to project clavicles above lung apices.',
    explanation: 'Clears the apical lung zones and assesses right middle lobe collapse.',
    points: 100,
  },
  {
    id: 'ws_e15',
    level: 'easy',
    category: 'Skull',
    word: 'MAXILLA',
    clue: 'Paired upper jaw bone housing paranasal sinuses and upper teeth.',
    explanation: 'Forms the floor of the orbit and major anterior facial buttress.',
    points: 100,
  },

  // MEDIUM (15)
  {
    id: 'ws_m1',
    level: 'medium',
    category: 'Chest Anatomy',
    word: 'CARINA',
    clue: 'Cartilaginous tracheal bifurcation ridge near T4–T5.',
    explanation: 'Key landmark on chest radiographs to check endotracheal tube tip placement.',
    points: 150,
  },
  {
    id: 'ws_m2',
    level: 'medium',
    category: 'Ultrasound',
    word: 'ANECHOIC',
    clue: 'Completely black appearance of pure simple fluid on sonography.',
    explanation: 'Pure urine, bile, or simple cysts lack internal reflectors and appear jet black.',
    points: 150,
  },
  {
    id: 'ws_m3',
    level: 'medium',
    category: 'X-Ray Physics',
    word: 'PENUMBRA',
    clue: 'Fuzzy geometric unsharpness border created by focal spot width.',
    explanation: 'Reduced by choosing a smaller focal spot, longer SID, and minimal OID.',
    points: 150,
  },
  {
    id: 'ws_m4',
    level: 'medium',
    category: 'Contrast',
    word: 'OSMOLALITY',
    clue: 'Particle concentration metric dictating intravenous contrast tolerability.',
    explanation: 'Low-osmolar non-ionic agents sharply cut nausea and vascular discomfort.',
    points: 150,
  },
  {
    id: 'ws_m5',
    level: 'medium',
    category: 'Anatomy',
    word: 'GLENOID',
    clue: 'Shallow pear-shaped scapular socket articulating with the humeral head.',
    explanation: 'Evaluated tangentially on Grashey true AP shoulder views.',
    points: 150,
  },
  {
    id: 'ws_m6',
    level: 'medium',
    category: 'Physics',
    word: 'IONIZATION',
    clue: 'Removal of an orbital electron turning a neutral atom into a charged pair.',
    explanation: 'Separates diagnostic X-rays from non-ionizing MRI and ultrasound waves.',
    points: 150,
  },
  {
    id: 'ws_m7',
    level: 'medium',
    category: 'CT Physics',
    word: 'ARTIFACT',
    clue: 'False visual feature appearing in an image not present in the patient.',
    explanation: 'Includes motion streaks, beam hardening, metallic starburst, and rings.',
    points: 150,
  },
  {
    id: 'ws_m8',
    level: 'medium',
    category: 'Spine Anatomy',
    word: 'PEDICLE',
    clue: 'Short thick cylindrical bridge linking vertebral body to posterior arch.',
    explanation: 'Obliteration ("winking owl sign") can point to lytic spinal metastasis.',
    points: 150,
  },
  {
    id: 'ws_m9',
    level: 'medium',
    category: 'Ultrasound',
    word: 'ECHOGENIC',
    clue: 'Tissue that reflects abundant acoustic waves, appearing bright white.',
    explanation: 'Diaphragm, gallstones, and renal sinus fat appear strongly reflective.',
    points: 150,
  },
  {
    id: 'ws_m10',
    level: 'medium',
    category: 'MRI Physics',
    word: 'GRADIENT',
    clue: 'Auxiliary coil producing gentle magnetic field slopes for slice localization.',
    explanation: 'Responsible for spatial encoding and the loud knocking noise inside MRI.',
    points: 150,
  },
  {
    id: 'ws_m11',
    level: 'medium',
    category: 'Anatomy',
    word: 'MENISCUS',
    clue: 'Fibrocartilage C-shaped shock absorber inside the tibiofemoral joint.',
    explanation: 'Best evaluated non-invasively using proton-density fat-sat knee MRI.',
    points: 150,
  },
  {
    id: 'ws_m12',
    level: 'medium',
    category: 'Fluoroscopy',
    word: 'INTENSIFIER',
    clue: 'Electronic vacuum tube amplifying dim fluoroscopic light images.',
    explanation: 'Older cousin to modern flat-panel dynamic digital fluoroscopy detectors.',
    points: 150,
  },
  {
    id: 'ws_m13',
    level: 'medium',
    category: 'Thorax',
    word: 'PLEURAL',
    clue: 'Thin double-layered serous space around lungs where fluid or air collects.',
    explanation: 'Blunting of costophrenic angles signals fluid accumulation in this space.',
    points: 150,
  },
  {
    id: 'ws_m14',
    level: 'medium',
    category: 'Musculoskeletal',
    word: 'OLECRANON',
    clue: 'Prominent curved proximal hook of the ulna forming the point of the elbow.',
    explanation: 'Best profiled cleanly in a true 90° flexed lateral elbow radiograph.',
    points: 150,
  },
  {
    id: 'ws_m15',
    level: 'medium',
    category: 'MRI Contrast',
    word: 'GADOLINIUM',
    clue: 'Paramagnetic lanthanide ion shortening T1 relaxation for bright MR enhancement.',
    explanation: 'Chelated for renal clearance to highlight tumor blood-brain barrier breakdown.',
    points: 150,
  },

  // DIFFICULT (15)
  {
    id: 'ws_d1',
    level: 'difficult',
    category: 'Image Quality',
    word: 'RADIOLUCENT',
    clue: 'Low-density anatomical region allowing photons through easily, appearing dark.',
    explanation: 'Air-filled lungs and bowel gas appear dark due to minimal photon attenuation.',
    points: 200,
  },
  {
    id: 'ws_d2',
    level: 'difficult',
    category: 'Image Quality',
    word: 'RADIOPAQUE',
    clue: 'High-density metal or cortical bone blocking photons and appearing white.',
    explanation: 'Surgical hardware, contrast media, and calcium strongly attenuate the beam.',
    points: 200,
  },
  {
    id: 'ws_d3',
    level: 'difficult',
    category: 'MRI Physics',
    word: 'PRECESSION',
    clue: 'Spinning gyroscopic wobble of proton axes around B0.',
    explanation: 'Rate scales linearly with static field strength via the gyromagnetic constant.',
    points: 200,
  },
  {
    id: 'ws_d4',
    level: 'difficult',
    category: 'CT Physics',
    word: 'SINOGRAM',
    clue: 'Raw projection intensity plot collected across gantry angles prior to reconstruction.',
    explanation: 'Displays sinusoidal tracks of object attenuation over 360° of CT rotation.',
    points: 200,
  },
  {
    id: 'ws_d5',
    level: 'difficult',
    category: 'X-Ray Detectors',
    word: 'SCINTILLATOR',
    clue: 'Phosphor crystal layer converting incident X-ray photons into visible light.',
    explanation: 'Cesium iodide needle crystals guide light directly down onto photodiode pixels.',
    points: 200,
  },
  {
    id: 'ws_d6',
    level: 'difficult',
    category: 'Radiation Safety',
    word: 'DETERMINISTIC',
    clue: 'Tissue reaction like erythema or cataracts appearing strictly above a threshold dose.',
    explanation: 'Severity escalates directly as accumulated radiation crosses cellular repair limits.',
    points: 200,
  },
  {
    id: 'ws_d7',
    level: 'difficult',
    category: 'Ultrasound',
    word: 'REVERBERATION',
    clue: 'Multiple equally spaced false echoes bouncing back and forth between strong reflectors.',
    explanation: 'Creates classic comet-tail and ring-down artifacts along air interfaces.',
    points: 200,
  },
  {
    id: 'ws_d8',
    level: 'difficult',
    category: 'Pathology',
    word: 'PNEUMOTHORAX',
    clue: 'Accumulation of free gas collapsing lung parenchyma inside the hemithorax.',
    explanation: 'Shows a sharp visceral pleural line devoid of peripheral lung markings.',
    points: 200,
  },
  {
    id: 'ws_d9',
    level: 'difficult',
    category: 'Vascular',
    word: 'SELDINGER',
    clue: 'Safe catheterization technique trading needle to guidewire to sheath over blood vessels.',
    explanation: 'Cornerstone percutaneous access method in modern interventional radiology.',
    points: 200,
  },
  {
    id: 'ws_d10',
    level: 'difficult',
    category: 'MRI Physics',
    word: 'SUSCEPTIBILITY',
    clue: 'Local magnetic field distortion bloom seen around blood products, air, or metal.',
    explanation: 'Gradient echo (T2*) sequences accentuate these dark blooming artifacts.',
    points: 200,
  },
  {
    id: 'ws_d11',
    level: 'difficult',
    category: 'CT Reconstruction',
    word: 'ITERATIVE',
    clue: 'Modern noise-reducing CT reconstruction loop comparing forward projections to data.',
    explanation: 'Preserves low-contrast detectability while cutting CT patient dose substantially.',
    points: 200,
  },
  {
    id: 'ws_d12',
    level: 'difficult',
    category: 'X-Ray Physics',
    word: 'ATTENUATION',
    clue: 'Combined loss of beam intensity via absorption and scattering along its path.',
    explanation: 'Follows exponential decay governed by thickness and linear coefficient mu.',
    points: 200,
  },
  {
    id: 'ws_d13',
    level: 'difficult',
    category: 'Nuclear Medicine',
    word: 'COLLIMATOR',
    clue: 'Heavy lead septum honeycomb placed on a gamma camera to enforce photon direction.',
    explanation: 'Without directional lead channels, gamma cameras could form no spatial image.',
    points: 200,
  },
  {
    id: 'ws_d14',
    level: 'difficult',
    category: 'Anatomy',
    word: 'ACETABULUM',
    clue: 'Deep cup-like pelvic socket joining ilium, ischium, and pubis at the hip.',
    explanation: 'Evaluated with Judet 45° oblique views for anterior/posterior column fractures.',
    points: 200,
  },
  {
    id: 'ws_d15',
    level: 'difficult',
    category: 'Radiobiology',
    word: 'APOPTOSIS',
    clue: 'Programmed self-destruct pathway triggered in severely irradiated lymphocytes.',
    explanation: 'Explains why circulating lymphocytes drop rapidly even after modest exposure.',
    points: 200,
  },
];

export const WORD_SCRAMBLE_ITEMS: WordScrambleItem[] = [
  ...CORE_WORD_SCRAMBLE_ITEMS,
  ...EXTRA_WORD_SCRAMBLE_ITEMS,
];

// ============================================================================
// GAME 3: MEMORY MATCH DECKS (27 Curated Decks — 9 Easy, 9 Medium, 9 Difficult)
// Match Terms <-> Anatomical Structures, Modalities, or Definitions
// ============================================================================
const CORE_MEMORY_MATCH_DECKS: MemoryMatchDeck[] = [
  // EASY (10 pairs = 20 tiles each)
  {
    id: 'mm_e1',
    level: 'easy',
    title: 'Anatomical Landmarks & Levels',
    category: 'Anatomy',
    points: 240,
    pairs: [
      { id: 'p1', left: 'Vertebra Prominens', right: 'C7 Spinous Level' },
      { id: 'p2', left: 'Jugular Notch', right: 'T2–T3 Level' },
      { id: 'p3', left: 'Sternal Angle', right: 'T4–T5 / Carina' },
      { id: 'p4', left: 'Xiphoid Tip', right: 'T9–T10 Level' },
      { id: 'p5', left: 'Iliac Crest', right: 'L4–L5 Disc Space' },
      { id: 'p6', left: 'Symphysis Pubis', right: 'Inferior Pelvic Outlet' },
      { id: 'p7', left: 'Thyroid Cartilage', right: 'C4–C5 Cervical Level' },
      { id: 'p8', left: 'Inferior Scapular Tip', right: 'T7 Thoracic Level' },
      { id: 'p9', left: 'ASIS Prominence', right: 'S1–S2 Pelvic Level' },
      { id: 'p10', left: 'Mastoid Tip', right: 'C1 Atlas Reference' },
    ],
  },
  {
    id: 'mm_e2',
    level: 'easy',
    title: 'Modalities & Physical Signals',
    category: 'Imaging Modalities',
    points: 240,
    pairs: [
      { id: 'p1', left: 'Plain Radiography', right: 'Transmitted X-Ray Photons' },
      { id: 'p2', left: 'MRI', right: 'Protons & Radiofrequency' },
      { id: 'p3', left: 'Sonography', right: 'High-Frequency Acoustic Echoes' },
      { id: 'p4', left: 'CT Scanner', right: 'Rotating Fan Beam & Slices' },
      { id: 'p5', left: 'PET Imaging', right: '511 keV Annihilation Photons' },
      { id: 'p6', left: 'Fluoroscopy', right: 'Real-Time Dynamic X-Ray' },
      { id: 'p7', left: 'Gamma Camera', right: 'Injected Radiotracer Photons' },
      { id: 'p8', left: 'Digital Mammography', right: 'Low-kVp Soft-Tissue Contrast' },
      { id: 'p9', left: 'Doppler Ultrasound', right: 'Frequency Shift From Flowing Blood' },
      { id: 'p10', left: 'DEXA Densitometry', right: 'Dual-Energy Bone Mineral Score' },
    ],
  },
  {
    id: 'mm_e3',
    level: 'easy',
    title: 'Radiation Safety Essentials',
    category: 'Safety',
    points: 240,
    pairs: [
      { id: 'p1', left: 'ALARA Principle', right: 'Minimal Reasonable Dose' },
      { id: 'p2', left: 'Inverse Square Law', right: 'Doubling Distance Quarters Intensity' },
      { id: 'p3', left: '0.5 mm Pb Apron', right: 'Torso Scatter Barrier' },
      { id: 'p4', left: 'Strict Collimation', right: 'Reduces Scatter & Volume Dose' },
      { id: 'p5', left: 'OSL Collar Badge', right: 'Tracks Staff Exposure' },
      { id: 'p6', left: 'Aluminum Filter', right: 'Removes Weak Skin-Dose Photons' },
      { id: 'p7', left: '28-Day Pregnancy Check', right: 'Screens Gestational Risk Before Beam' },
      { id: 'p8', left: 'Minimum Time Rule', right: 'Use Short Exposure & Pulsed Fluoro' },
      { id: 'p9', left: 'Thyroid Shield', right: 'Protects Anterior Neck Gland' },
      { id: 'p10', left: '1-Meter Standback', right: 'Mobile Unit Scatter Safety Zone' },
    ],
  },

  // MEDIUM (12 pairs = 24 tiles each)
  {
    id: 'mm_m1',
    level: 'medium',
    title: 'Classic Projections & Targets',
    category: 'Positioning',
    points: 300,
    pairs: [
      { id: 'p1', left: 'Waters Projection', right: 'Maxillary Sinuses & Orbits' },
      { id: 'p2', left: 'Towne AP Axial', right: 'Occipital Bone & Magnum' },
      { id: 'p3', left: 'Open-Mouth AP', right: 'C1–C2 Odontoid Peg' },
      { id: 'p4', left: 'Ankle Mortise View', right: '15–20° Internal Rotation' },
      { id: 'p5', left: 'Ulnar Deviation', right: 'Scaphoid Waist Fracture' },
      { id: 'p6', left: 'Swimmer’s Lateral', right: 'C7–T1 Junction' },
      { id: 'p7', left: 'Apical Lordotic', right: 'Lung Apices Below Clavicles' },
      { id: 'p8', left: 'Left Lateral Decubitus', right: 'Free Abdominal Air' },
      { id: 'p9', left: 'Scapular Y Oblique', right: 'True Anterior/Posterior Glenohumeral Check' },
      { id: 'p10', left: 'Caldwell PA Axial', right: 'Frontal & Anterior Ethmoid Sinuses' },
      { id: 'p11', left: 'Sunrise Skyline View', right: 'Patellofemoral Joint Space' },
      { id: 'p12', left: 'Plantodorsal Calcaneus', right: '40° Cephalad Axial Heel' },
    ],
  },
  {
    id: 'mm_m2',
    level: 'medium',
    title: 'Contrast Media & Pharmacokinetics',
    category: 'Contrast & Safety',
    points: 300,
    pairs: [
      { id: 'p1', left: 'Barium Sulfate', right: 'Insoluble Oral/Rectal GI Agent' },
      { id: 'p2', left: 'Iodinated Non-Ionic', right: 'Water-Soluble Vascular CT Agent' },
      { id: 'p3', left: 'Gastrografin', right: 'Preferred in Suspected Perforation' },
      { id: 'p4', left: 'Macrocyclic Gadolinium', right: 'Safe Bound T1 MRI Chelate' },
      { id: 'p5', left: 'Microbubble Agent', right: 'Intravascular Ultrasound Contrast' },
      { id: 'p6', left: '18F-FDG Tracer', right: 'Hypermetabolic PET Oncology' },
      { id: 'p7', left: 'Technetium-99m', right: '140 keV Gamma Bone Scan' },
      { id: 'p8', left: 'Epinephrine 1:1000', right: 'First-Line Severe Anaphylaxis' },
      { id: 'p9', left: 'Pre-CT eGFR Review', right: 'Screens Contrast Kidney Injury Risk' },
      { id: 'p10', left: 'Iohexol (Omnipaque)', right: 'Low-Osmolality Monomer Media' },
      { id: 'p11', left: 'Extravasation Care', right: 'Stop Pump, Elevate Limb, Cold/Warm Compress' },
      { id: 'p12', left: 'Metformin Caution', right: 'Hold With Severe AKI After IV Contrast' },
    ],
  },
  {
    id: 'mm_m3',
    level: 'medium',
    title: 'MRI Weighting & Appearances',
    category: 'MRI Physics',
    points: 300,
    pairs: [
      { id: 'p1', left: 'T1-Weighted Fat', right: 'Bright White Signal' },
      { id: 'p2', left: 'T1-Weighted CSF', right: 'Dark Low Signal' },
      { id: 'p3', left: 'T2-Weighted CSF', right: 'Bright White Signal' },
      { id: 'p4', left: 'FLAIR Brain Sequence', right: 'Bright Edema, Dark Ventricles' },
      { id: 'p5', left: 'DWI Acute Stroke', right: 'Bright Restricted Diffusion' },
      { id: 'p6', left: 'Cortical Bone MRI', right: 'Dark Signal Void' },
      { id: 'p7', left: 'STIR Sequence', right: 'Suppresses Marrow Fat Uniformly' },
      { id: 'p8', left: 'T2* Gradient Echo', right: 'Detects Microhemorrhage Bloom' },
      { id: 'p9', left: 'T1 + Gadolinium', right: 'Bright Blood-Brain Barrier Breakdown' },
      { id: 'p10', left: 'Proton Density MSK', right: 'High SNR Meniscal Tear Detail' },
      { id: 'p11', left: 'MRCP Cholangiography', right: 'Heavily T2-Bright Biliary Tree' },
      { id: 'p12', left: 'Subacute Methemoglobin', right: 'Bright Intrinsically on T1' },
    ],
  },

  // DIFFICULT (12 pairs = 24 tiles each)
  {
    id: 'mm_d1',
    level: 'difficult',
    title: 'Imaging Artifacts & Root Causes',
    category: 'Quality & Artifacts',
    points: 360,
    pairs: [
      { id: 'p1', left: 'CT Ring Artifact', right: 'Defective Detector Channel' },
      { id: 'p2', left: 'Beam Hardening', right: 'Low-Energy Photon Loss in Bone' },
      { id: 'p3', left: 'MRI Aliasing', right: 'Anatomy Outside Chosen FOV' },
      { id: 'p4', left: 'Chemical Shift', right: 'Water–Fat Frequency Misregistration' },
      { id: 'p5', left: 'Moiré Grid Lines', right: 'Grid & Pixel Sampling Clash' },
      { id: 'p6', left: 'Acoustic Shadowing', right: 'Dense Gallstone or Calculus' },
      { id: 'p7', left: 'Posterior Enhancement', right: 'Fluid Cyst Low Attenuation' },
      { id: 'p8', left: 'CR Ghost Image', right: 'Incomplete Erasure Cycle' },
      { id: 'p9', left: 'Metal Starburst CT', right: 'Complete Photon Starvation' },
      { id: 'p10', left: 'MRI Zipper Line', right: 'RF Shielding Door Open' },
      { id: 'p11', left: 'Doppler Aliasing', right: 'Velocity Exceeds Nyquist Limit' },
      { id: 'p12', left: 'Partial Volume Blur', right: 'Thick Voxel Averages Air & Bone' },
    ],
  },
  {
    id: 'mm_d2',
    level: 'difficult',
    title: 'CT Hounsfield & Ultrasound Textures',
    category: 'Cross-Sectional',
    points: 360,
    pairs: [
      { id: 'p1', left: 'Distilled Water CT', right: '0 HU Reference' },
      { id: 'p2', left: 'Lung Air / Gas CT', right: '−1000 HU' },
      { id: 'p3', left: 'Adipose Tissue CT', right: '−50 to −100 HU' },
      { id: 'p4', left: 'Acute Hemorrhage CT', right: '+55 to +80 HU' },
      { id: 'p5', left: 'Dense Cortical Bone CT', right: '+400 to +1000+ HU' },
      { id: 'p6', left: 'Simple Cyst Echoes', right: 'Anechoic + Enhancement' },
      { id: 'p7', left: 'Calcified Stone US', right: 'Echogenic + Clean Shadow' },
      { id: 'p8', left: 'Bowel Gas US', right: 'Dirty Reverberation Shadow' },
      { id: 'p9', left: 'PACS Storage Standard', right: 'DICOM Format' },
      { id: 'p10', left: 'Narrow CT Window Width', right: 'High Soft-Tissue Contrast' },
      { id: 'p11', left: 'Clear Unclotted Effusion', right: '0 to +20 HU' },
      { id: 'p12', left: 'Isoechoic Liver Mass', right: 'Matches Surrounding Parenchyma' },
    ],
  },
  {
    id: 'mm_d3',
    level: 'difficult',
    title: 'Physics Quantities & Units',
    category: 'Radiological Physics',
    points: 360,
    pairs: [
      { id: 'p1', left: 'Gray (Gy)', right: '1 Joule / kg Absorbed Dose' },
      { id: 'p2', left: 'Sievert (Sv)', right: 'Weighted Effective Biological Dose' },
      { id: 'p3', left: 'Becquerel (Bq)', right: '1 Nuclear Decay / Second' },
      { id: 'p4', left: 'Tesla (T)', right: 'Static Magnetic Flux Density' },
      { id: 'p5', left: 'Hounsfield Unit (HU)', right: 'Normalized Linear Attenuation' },
      { id: 'p6', left: 'kVp Increase (+15%)', right: 'Doubles Detector Exposure' },
      { id: 'p7', left: '42.58 MHz / Tesla', right: 'Hydrogen Gyromagnetic Ratio' },
      { id: 'p8', left: 'Half-Value Layer', right: '50% Beam Intensity Thickness' },
      { id: 'p9', left: 'W/kg Metric', right: 'RF Thermal SAR Limit' },
      { id: 'p10', left: 'Curie (Ci)', right: '3.7 × 10¹⁰ Decays / Sec' },
      { id: 'p11', left: 'Line-Focus Anode Angle', right: 'Balances Heat Load & Focal Detail' },
      { id: 'p12', left: 'Z³ Photoelectric Rule', right: 'Drives High Bone-Soft Tissue Contrast' },
    ],
  },
];

export const MEMORY_MATCH_DECKS: MemoryMatchDeck[] = [
  ...CORE_MEMORY_MATCH_DECKS,
  ...EXTRA_MEMORY_MATCH_DECKS,
];

// ============================================================================
// GAME 4: TRUE OR FALSE (120 Statements — 40 Easy, 40 Medium, 40 Difficult)
// ============================================================================
const CORE_TRUE_FALSE_ITEMS: TrueFalseItem[] = [
  // EASY (15)
  {
    id: 'tf_e1',
    level: 'easy',
    category: 'Chest Positioning',
    statement: 'A PA upright chest projection reduces apparent heart size compared with an AP portable chest projection.',
    isTrue: true,
    explanation: 'True. Because the heart sits anteriorly, placing the anterior chest against the detector in a PA view minimizes cardiac magnification.',
    points: 80,
  },
  {
    id: 'tf_e2',
    level: 'easy',
    category: 'Safety Physics',
    statement: 'Doubling your distance from a scatter radiation source cuts your exposure rate in half.',
    isTrue: false,
    explanation: 'False. By the Inverse Square Law, doubling distance reduces intensity to one-quarter (25%), not one-half.',
    points: 80,
  },
  {
    id: 'tf_e3',
    level: 'easy',
    category: 'Imaging Physics',
    statement: 'MRI scanners use low-dose ionizing X-rays paired with superconducting magnets to form cross-sectional slices.',
    isTrue: false,
    explanation: 'False. MRI uses non-ionizing magnetic fields and radiofrequency pulses—never ionizing X-rays.',
    points: 80,
  },
  {
    id: 'tf_e4',
    level: 'easy',
    category: 'X-Ray Equipment',
    statement: 'Roughly 99% of electron kinetic energy hitting the tungsten anode converts into heat rather than X-ray photons.',
    isTrue: true,
    explanation: 'True. Over 99% of electron energy becomes thermal energy, which is why rotating anodes and oil cooling are essential.',
    points: 80,
  },
  {
    id: 'tf_e5',
    level: 'easy',
    category: 'Radiation Safety',
    statement: 'Lead shielding aprons are designed to block the direct primary X-ray beam at 120 kVp.',
    isTrue: false,
    explanation: 'False. Standard 0.25–0.5 mm lead aprons protect staff against lower-intensity scatter radiation, never direct primary beams.',
    points: 80,
  },
  {
    id: 'tf_e6',
    level: 'easy',
    category: 'Image Quality',
    statement: 'Increasing collimation reduces the amount of Compton scatter reaching the detector.',
    isTrue: true,
    explanation: 'True. Tight collimation shrinks the irradiated tissue volume, producing far less scatter fog.',
    points: 80,
  },
  {
    id: 'tf_e7',
    level: 'easy',
    category: 'Chest Positioning',
    statement: 'Standard chest radiographs are normally exposed at full forced expiration so the lungs look brighter.',
    isTrue: false,
    explanation: 'False. Chest films are exposed on full second deep inspiration so at least 9–10 posterior ribs are visible and lung fields stay well aerated.',
    points: 80,
  },
  {
    id: 'tf_e8',
    level: 'easy',
    category: 'Ultrasound',
    statement: 'Diagnostic ultrasound requires acoustic gel to eliminate tiny air gaps between the transducer face and skin.',
    isTrue: true,
    explanation: 'True. Even a microscopic air layer reflects nearly 99.9% of ultrasound waves back, preventing tissue penetration.',
    points: 80,
  },
  {
    id: 'tf_e9',
    level: 'easy',
    category: 'Anatomy',
    statement: 'The anatomical snuffbox contains the scaphoid bone just distal to the radial styloid process.',
    isTrue: true,
    explanation: 'True. Point tenderness in the snuffbox warrants dedicated scaphoid series views even when initial wrist films look normal.',
    points: 80,
  },
  {
    id: 'tf_e10',
    level: 'easy',
    category: 'X-Ray Tube',
    statement: 'Inside the X-ray tube, electrons accelerate from the positive anode toward the negative cathode.',
    isTrue: false,
    explanation: 'False. Negatively charged electrons boil off the heated cathode filament and accelerate toward the positive anode target.',
    points: 80,
  },
  {
    id: 'tf_e11',
    level: 'easy',
    category: 'Pediatrics',
    statement: 'Using short exposure times and higher mA helps minimize involuntary motion blur in uncooperative pediatric patients.',
    isTrue: true,
    explanation: 'True. Keeping the same mAs with shorter milliseconds freezes motion without altering total receptor exposure.',
    points: 80,
  },
  {
    id: 'tf_e12',
    level: 'easy',
    category: 'Contrast Media',
    statement: 'Oral barium sulfate is the preferred contrast agent when a bowel perforation is clinically suspected.',
    isTrue: false,
    explanation: 'False. Leaking barium into the peritoneum triggers severe chemical peritonitis; water-soluble iodinated contrast is required instead.',
    points: 80,
  },
  {
    id: 'tf_e13',
    level: 'easy',
    category: 'Digital Detectors',
    statement: 'Placing the part closer to the image receptor increases geometric magnification on the final image.',
    isTrue: false,
    explanation: 'False. Keeping Object-to-Image Distance (OID) as small as possible minimizes magnification and improves sharpness.',
    points: 80,
  },
  {
    id: 'tf_e14',
    level: 'easy',
    category: 'Abdominal Radiography',
    statement: 'A left lateral decubitus abdomen view allows free intraperitoneal air to rise above the liver border.',
    isTrue: true,
    explanation: 'True. With the left side down for 5–10 minutes, free gas floats above the right lateral liver margin.',
    points: 80,
  },
  {
    id: 'tf_e15',
    level: 'easy',
    category: 'Dosimetry',
    statement: 'Occupational radiation dosimeters should be stored beside the X-ray control console window at the end of a shift.',
    isTrue: false,
    explanation: 'False. Dosimeters belong on a control board outside the X-ray room, away from heat, moisture, and stray scatter.',
    points: 80,
  },

  // MEDIUM (15)
  {
    id: 'tf_m1',
    level: 'medium',
    category: 'X-Ray Physics',
    statement: 'Increasing tube voltage by 15% roughly doubles radiographic exposure at the detector.',
    isTrue: true,
    explanation: 'True. According to the 15% Rule, adding 15% kVp produces the same receptor exposure change as doubling mAs.',
    points: 120,
  },
  {
    id: 'tf_m2',
    level: 'medium',
    category: 'Anode Heel Effect',
    statement: 'When radiographing a femur or thoracic spine, the thicker anatomical end should sit under the anode end of the tube.',
    isTrue: false,
    explanation: 'False. The cathode side emits higher photon intensity, so thicker anatomy belongs under the cathode end.',
    points: 120,
  },
  {
    id: 'tf_m3',
    level: 'medium',
    category: 'Grid Physics',
    statement: 'Switching from a non-grid tabletop exposure to an 8:1 grid requires lowering total mAs to avoid overexposure.',
    isTrue: false,
    explanation: 'False. Grids absorb both scatter and some primary photons, so you must multiply mAs by the Bucky factor (~3–4×).',
    points: 120,
  },
  {
    id: 'tf_m4',
    level: 'medium',
    category: 'MRI Safety',
    statement: 'Ferromagnetic items inside an MRI suite only feel a magnetic pull when an imaging scan sequence is actively running.',
    isTrue: false,
    explanation: 'False. Superconducting MRI magnets stay permanently energized 24/7—even when idle or powered down at the console.',
    points: 120,
  },
  {
    id: 'tf_m5',
    level: 'medium',
    category: 'CT Windowing',
    statement: 'Viewing pulmonary parenchyma on CT requires a wide window width around 1500 HU and a negative window level around −600 HU.',
    isTrue: true,
    explanation: 'True. Lung windows balance air-filled alveoli (−800 HU) and fine interstitial vessels simultaneously.',
    points: 120,
  },
  {
    id: 'tf_m6',
    level: 'medium',
    category: 'Ultrasound Artifacts',
    statement: 'Simple fluid-filled cysts typically show dark anechoic centers accompanied by bright posterior acoustic enhancement.',
    isTrue: true,
    explanation: 'True. Fluid attenuates sound far less than adjacent solid parenchyma, making echoes behind the cyst appear brighter.',
    points: 120,
  },
  {
    id: 'tf_m7',
    level: 'medium',
    category: 'Chest Pathology',
    statement: 'On a chest radiograph, loss of the right cardiac silhouette border localizes airspace consolidation to the right middle lobe.',
    isTrue: true,
    explanation: 'True (Silhouette Sign). Because the right middle lobe abuts the right atrium anteriorly, opacity there erases the right heart margin.',
    points: 120,
  },
  {
    id: 'tf_m8',
    level: 'medium',
    category: 'MRI Sequences',
    statement: 'On a true T1-weighted brain MRI, intraventricular cerebrospinal fluid appears bright white.',
    isTrue: false,
    explanation: 'False. CSF has a very long T1 recovery time and therefore appears dark on T1-weighted sequences and bright on T2-weighted ones.',
    points: 120,
  },
  {
    id: 'tf_m9',
    level: 'medium',
    category: 'Contrast Safety',
    statement: 'Before scheduling intravenous iodinated contrast CT in older patients, checking baseline eGFR and creatinine helps protect renal function.',
    isTrue: true,
    explanation: 'True. Evaluating renal clearance flags chronic kidney disease patients who benefit from hydration or alternative exams.',
    points: 120,
  },
  {
    id: 'tf_m10',
    level: 'medium',
    category: 'Radiation Biology',
    statement: 'Fetal exposure risk from ionizing radiation is highest during major organogenesis (weeks 2 to 8–12 of gestation).',
    isTrue: true,
    explanation: 'True. Rapidly dividing embryonic cells during organogenesis are highly vulnerable to congenital radiation injury.',
    points: 120,
  },
  {
    id: 'tf_m11',
    level: 'medium',
    category: 'Digital Detectors',
    statement: 'In digital radiography, setting overly excessive mAs causes the image to turn pitch black immediately like screen-film.',
    isTrue: false,
    explanation: 'False. Automatic rescaling adjusts display brightness masks ("dose creep"), hiding overexposure unless Exposure Index is checked.',
    points: 120,
  },
  {
    id: 'tf_m12',
    level: 'medium',
    category: 'Trauma C-Spine',
    statement: 'Flexion-extension dynamic cervical radiographs must always be performed before clearing acute neck pain in an unconscious trauma patient.',
    isTrue: false,
    explanation: 'False. Active flexion-extension is strictly contraindicated in unconscious or unstable trauma patients; CT is standard.',
    points: 120,
  },
  {
    id: 'tf_m13',
    level: 'medium',
    category: 'CT Physics',
    statement: 'Lowering helical CT pitch from 1.5 down to 0.75 decreases patient radiation dose.',
    isTrue: false,
    explanation: 'False. Decreasing pitch below 1.0 causes beam overlap per table sweep and increases patient radiation dose.',
    points: 120,
  },
  {
    id: 'tf_m14',
    level: 'medium',
    category: 'Mammography',
    statement: 'Molybdenum and rhodium anode targets are selected in mammography because their characteristic rays excel at soft-tissue contrast.',
    isTrue: true,
    explanation: 'True. Low-energy K-characteristic emissions (17.5–22.7 keV) maximize photoelectric contrast in breast tissue.',
    points: 120,
  },
  {
    id: 'tf_m15',
    level: 'medium',
    category: 'Nuclear Medicine',
    statement: 'Radiopharmaceuticals in nuclear medicine make the patient emit gamma photons rather than using an external X-ray tube.',
    isTrue: true,
    explanation: 'True. The radiotracer distributes physiologically inside the patient and emits gamma or annihilation photons detected by the camera.',
    points: 120,
  },

  // DIFFICULT (15)
  {
    id: 'tf_d1',
    level: 'difficult',
    category: 'CT Physics',
    statement: 'A CT Hounsfield number of +65 HU in acute intracranial imaging strongly favors fresh hemorrhage over CSF.',
    isTrue: true,
    explanation: 'True. Acute clotted blood concentrates hemoglobin protein (+55 to +80 HU), looking distinctly hyperdense compared with CSF (0–15 HU).',
    points: 160,
  },
  {
    id: 'tf_d2',
    level: 'difficult',
    category: 'MRI Physics',
    statement: 'In MRI k-space, removing the outermost high-spatial-frequency lines mainly destroys overall image brightness contrast.',
    isTrue: false,
    explanation: 'False. Outer k-space governs fine edge spatial resolution; the center of k-space carries overall contrast and signal strength.',
    points: 160,
  },
  {
    id: 'tf_d3',
    level: 'difficult',
    category: 'Digital Imaging',
    statement: 'Direct-conversion amorphous selenium detectors emit fewer blurring light scatter events than indirect CsI scintillators.',
    isTrue: true,
    explanation: 'True. Amorphous selenium converts X-ray photons straight into electrical charge pairs with zero intermediate visible-light diffusion.',
    points: 160,
  },
  {
    id: 'tf_d4',
    level: 'difficult',
    category: 'X-Ray Physics',
    statement: 'Characteristic X-ray emissions from a tungsten target can be produced even when the tube operates at 50 kVp.',
    isTrue: false,
    explanation: 'False. Tungsten’s K-shell binding energy is 69.5 keV, so tube potential must exceed 69.5 kVp to generate tungsten K-characteristic lines.',
    points: 160,
  },
  {
    id: 'tf_d5',
    level: 'difficult',
    category: 'Ultrasound',
    statement: 'Using a higher-frequency linear transducer boosts spatial resolution while decreasing maximum penetration depth.',
    isTrue: true,
    explanation: 'True. Shorter wavelengths resolve finer superficial anatomy but attenuate much faster in deep tissue.',
    points: 160,
  },
  {
    id: 'tf_d6',
    level: 'difficult',
    category: 'MRI Artifacts',
    statement: 'Chemical shift artifact appears strictly along the phase-encoding direction in spin-echo MRI.',
    isTrue: false,
    explanation: 'False. Classic chemical shift spatial misregistration occurs along the frequency-encoding (readout) axis because frequency encodes position.',
    points: 160,
  },
  {
    id: 'tf_d7',
    level: 'difficult',
    category: 'Radiobiology',
    statement: 'According to the Law of Bergonie and Tribondeau, mature non-dividing neurons are more radiosensitive than intestinal crypt stem cells.',
    isTrue: false,
    explanation: 'False. Rapidly mitotic, undifferentiated cells (stem cells, spermatogonia, crypt cells) exhibit the highest radiosensitivity.',
    points: 160,
  },
  {
    id: 'tf_d8',
    level: 'difficult',
    category: 'Safety Limits',
    statement: 'The annual effective occupational dose limit recommended by ICRP for adult radiation workers is 50 mSv averaged over 5 years without cap.',
    isTrue: false,
    explanation: 'False. ICRP sets 20 mSv/year averaged over 5 consecutive years, never exceeding 50 mSv in any single year.',
    points: 160,
  },
  {
    id: 'tf_d9',
    level: 'difficult',
    category: 'Fluoroscopy',
    statement: 'Pulsed fluoroscopy paired with Last Image Hold substantially lowers cumulative skin dose during long interventional cases.',
    isTrue: true,
    explanation: 'True. Short beam-on pulses plus reviewing frozen last-frame stills avoid continuous unnecessary radiation.',
    points: 160,
  },
  {
    id: 'tf_d10',
    level: 'difficult',
    category: 'CT Artifacts',
    statement: 'A single miscalibrated detector element rotating through 360° produces a sharp circular ring artifact on axial CT images.',
    isTrue: true,
    explanation: 'True. Each faulty detector channel sweeps out a fixed radial circle around the isocenter across every projection.',
    points: 160,
  },
  {
    id: 'tf_d11',
    level: 'difficult',
    category: 'MRI Safety',
    statement: 'Closed-loop conductive skin-to-skin contact (such as crossed ankles or clasped fingers) can create RF thermal burns inside an MRI bore.',
    isTrue: true,
    explanation: 'True. Induced eddy currents concentrate heat at skin-touch bottlenecks and ECG cable loops.',
    points: 160,
  },
  {
    id: 'tf_d12',
    level: 'difficult',
    category: 'Nuclear Medicine',
    statement: 'In PET imaging, two 511 keV annihilation photons travel in nearly identical parallel directions toward one detector.',
    isTrue: false,
    explanation: 'False. Positron-electron annihilation produces two 511 keV photons traveling 180° opposite each other for coincidence detection.',
    points: 160,
  },
  {
    id: 'tf_d13',
    level: 'difficult',
    category: 'Stroke Imaging',
    statement: 'Non-contrast CT head is performed before thrombolysis mainly to rule out acute intracranial hemorrhage.',
    isTrue: true,
    explanation: 'True. Early ischemic infarcts may look subtle on CT, whereas hyperdense acute blood immediately contraindicates tPA.',
    points: 160,
  },
  {
    id: 'tf_d14',
    level: 'difficult',
    category: 'CT Physics',
    statement: 'Bowtie filtration in CT shapes the beam to equalize photon flux across thin peripheral anatomy and thick central torso paths.',
    isTrue: true,
    explanation: 'True. Bowtie filters spare patient periphery skin dose and match detector dynamic range cleanly.',
    points: 160,
  },
  {
    id: 'tf_d15',
    level: 'difficult',
    category: 'Radiation Biology',
    statement: 'Deterministic tissue reactions such as epilation and radiation skin erythema display no threshold dose.',
    isTrue: false,
    explanation: 'False. Deterministic effects ALWAYS require crossing a minimum threshold dose (~2 Gy for transient skin erythema).',
    points: 160,
  },
];

export const TRUE_FALSE_ITEMS: TrueFalseItem[] = [
  ...CORE_TRUE_FALSE_ITEMS,
  ...EXTRA_TRUE_FALSE_ITEMS,
];

// ============================================================================
// CONTEST ENGINE HELPERS (Shared between WebSocket server & Firestore Sync)
// ============================================================================
export const CONTEST_ROUND_COUNT = 10;
export const MAX_CONTEST_QUESTIONS = 40;

export interface ContestQuestionPublic {
  id: string;
  mode: GameMode;
  level: GameLevel;
  category: string;
  prompt: string;
  clue?: string;
  wordLength?: number;
  letterBank?: string[];
  patientName?: string;
  patientAge?: number;
  patientSex?: 'male' | 'female';
  avatarKey?: ClinicalAvatarKey;
  presentation?: string;
  pathologyOptions?: string[];
  modalityOptions?: string[];
  careOptions?: string[];
  points: number;
}

export interface ContestMemoryCardPublic {
  uid: string;
  text: string;
  side: 'left' | 'right';
}

export interface ContestDeckPublic {
  id: string;
  title: string;
  category: string;
  level: GameLevel;
  pairCount: number;
  points: number;
  cards: ContestMemoryCardPublic[];
}

export function generateContestCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

function selectTieredIds<T extends { id: string; level: GameLevel }>(
  allItems: T[],
  level: GameLevel,
  seed: string,
  count: number,
  prefix: string
): string[] {
  const clamped = Math.max(1, Math.min(MAX_CONTEST_QUESTIONS, Math.round(count) || CONTEST_ROUND_COUNT));
  const primary = seededShuffle(
    allItems.filter((q) => q.level === level),
    `${prefix}_primary_${level}_${seed}`
  );
  if (clamped <= primary.length) {
    return primary.slice(0, clamped).map((q) => q.id);
  }
  const rest = seededShuffle(
    allItems.filter((q) => q.level !== level),
    `${prefix}_extra_${level}_${seed}`
  );
  return [...primary, ...rest].slice(0, clamped).map((q) => q.id);
}

export function selectContestPackIds(
  mode: GameMode,
  level: GameLevel,
  seed: string,
  count: number = CONTEST_ROUND_COUNT
): { questionIds: string[]; deckId?: string } {
  if (mode === 'clinical_case') {
    return {
      questionIds: selectTieredIds(CLINICAL_CASE_ITEMS, level, seed, count, 'contest_cc'),
    };
  }
  if (mode === 'word_scramble') {
    return {
      questionIds: selectTieredIds(WORD_SCRAMBLE_ITEMS, level, seed, count, 'contest_ws'),
    };
  }
  if (mode === 'true_false') {
    return {
      questionIds: selectTieredIds(TRUE_FALSE_ITEMS, level, seed, count, 'contest_tf'),
    };
  }
  const decks = seededShuffle(
    MEMORY_MATCH_DECKS.filter((d) => d.level === level),
    `contest_mm_${level}_${seed}`
  );
  const chosen = decks[0] || MEMORY_MATCH_DECKS[0];
  return { questionIds: [chosen.id], deckId: chosen.id };
}

export function buildPublicContestQuestions(
  mode: GameMode,
  questionIds: string[],
  seed: string
): ContestQuestionPublic[] {
  if (mode === 'clinical_case') {
    return questionIds
      .map((id) => CLINICAL_CASE_ITEMS.find((q) => q.id === id))
      .filter((q): q is ClinicalCaseItem => Boolean(q))
      .map((q) => {
        const display = resolveClinicalCaseDisplay(q, `${q.id}_${seed}`);
        return {
          id: q.id,
          mode: 'clinical_case',
          level: q.level,
          category: q.category,
          prompt: q.presentation,
          patientName: display.patientName,
          patientAge: q.patientAge,
          patientSex: q.patientSex,
          avatarKey: q.avatarKey,
          presentation: q.presentation,
          pathologyOptions: display.pathologyOptions,
          modalityOptions: display.modalityOptions,
          careOptions: display.careOptions,
          points: q.points,
        };
      });
  }

  if (mode === 'word_scramble') {
    return questionIds
      .map((id) => WORD_SCRAMBLE_ITEMS.find((q) => q.id === id))
      .filter((q): q is WordScrambleItem => Boolean(q))
      .map((q) => {
        const cleanWord = q.word.toUpperCase().replace(/[^A-Z]/g, '');
        let letters = seededShuffle(cleanWord.split(''), `${q.id}_ws_${seed}`);
        if (letters.join('') === cleanWord && letters.length > 1) {
          letters = [...letters.slice(1), letters[0]];
        }
        return {
          id: q.id,
          mode: 'word_scramble',
          level: q.level,
          category: q.category,
          prompt: q.clue,
          clue: q.clue,
          wordLength: cleanWord.length,
          letterBank: letters,
          points: q.points,
        };
      });
  }

  if (mode === 'true_false') {
    return questionIds
      .map((id) => TRUE_FALSE_ITEMS.find((q) => q.id === id))
      .filter((q): q is TrueFalseItem => Boolean(q))
      .map((q) => ({
        id: q.id,
        mode: 'true_false',
        level: q.level,
        category: q.category,
        prompt: q.statement,
        points: q.points,
      }));
  }

  return [];
}

export function buildPublicContestMemoryDeck(
  deckId: string,
  seed: string
): ContestDeckPublic | null {
  const deck = MEMORY_MATCH_DECKS.find((d) => d.id === deckId) || MEMORY_MATCH_DECKS[0];
  if (!deck) return null;
  const rawCards: ContestMemoryCardPublic[] = [];
  deck.pairs.forEach((pair) => {
    rawCards.push({ uid: `${deck.id}::${pair.id}::L`, side: 'left', text: pair.left });
    rawCards.push({ uid: `${deck.id}::${pair.id}::R`, side: 'right', text: pair.right });
  });
  return {
    id: deck.id,
    title: deck.title,
    category: deck.category,
    level: deck.level,
    pairCount: deck.pairs.length,
    points: deck.points,
    cards: seededShuffle(rawCards, `${deck.id}_contest_${seed}`),
  };
}

export function gradeContestWordAnswer(
  itemId: string,
  guess: string
): { valid: boolean; correct: boolean; targetWord: string; explanation: string; points: number } {
  const cleanGuess = (guess || '').toUpperCase().replace(/[^A-Z]/g, '');
  const item = WORD_SCRAMBLE_ITEMS.find((q) => q.id === itemId);
  if (!item) return { valid: false, correct: false, targetWord: '', explanation: '', points: 0 };
  const cleanTarget = item.word.toUpperCase().replace(/[^A-Z]/g, '');
  const correct = cleanGuess === cleanTarget;
  return {
    valid: true,
    correct,
    targetWord: cleanTarget,
    explanation: item.explanation,
    points: correct ? item.points : 0,
  };
}

export function gradeContestClinicalAnswer(
  itemId: string,
  selection: { pathology: string; modality: string; care: string }
): {
  valid: boolean;
  correct: boolean;
  pathologyCorrect: boolean;
  modalityCorrect: boolean;
  careCorrect: boolean;
  correctPathology: string;
  correctModality: string;
  correctCare: string;
  stepsCorrect: number;
  explanation: string;
  points: number;
} {
  const item = CLINICAL_CASE_ITEMS.find((q) => q.id === itemId);
  if (!item) {
    return {
      valid: false,
      correct: false,
      pathologyCorrect: false,
      modalityCorrect: false,
      careCorrect: false,
      correctPathology: '',
      correctModality: '',
      correctCare: '',
      stepsCorrect: 0,
      explanation: '',
      points: 0,
    };
  }
  const pathologyCorrect = (selection?.pathology || '').trim() === item.correctPathology;
  const modalityCorrect = (selection?.modality || '').trim() === item.correctModality;
  const careCorrect = (selection?.care || '').trim() === item.correctCare;
  const stepsCorrect = [pathologyCorrect, modalityCorrect, careCorrect].filter(Boolean).length;
  const correct = stepsCorrect === 3;
  const points =
    stepsCorrect === 3
      ? item.points
      : stepsCorrect === 2
      ? Math.round(item.points * 0.6)
      : stepsCorrect === 1
      ? Math.round(item.points * 0.25)
      : 0;
  return {
    valid: true,
    correct,
    pathologyCorrect,
    modalityCorrect,
    careCorrect,
    correctPathology: item.correctPathology,
    correctModality: item.correctModality,
    correctCare: item.correctCare,
    stepsCorrect,
    explanation: item.explanation,
    points,
  };
}

export function gradeContestTrueFalseAnswer(
  itemId: string,
  choice: boolean
): { valid: boolean; correct: boolean; expected: boolean; explanation: string; points: number } {
  const item = TRUE_FALSE_ITEMS.find((q) => q.id === itemId);
  if (!item) return { valid: false, correct: false, expected: true, explanation: '', points: 0 };
  const correct = choice === item.isTrue;
  return {
    valid: true,
    correct,
    expected: item.isTrue,
    explanation: item.explanation,
    points: correct ? item.points : 0,
  };
}

export function validateContestMemoryPair(
  deckId: string,
  uidA: string,
  uidB: string
): { valid: boolean; matched: boolean; pairId?: string } {
  const deck = MEMORY_MATCH_DECKS.find((d) => d.id === deckId);
  if (!deck || !uidA || !uidB || uidA === uidB) return { valid: false, matched: false };
  const partsA = uidA.split('::');
  const partsB = uidB.split('::');
  if (partsA.length < 3 || partsB.length < 3) return { valid: false, matched: false };
  if (partsA[0] !== deckId || partsB[0] !== deckId) return { valid: false, matched: false };
  const matched = partsA[1] === partsB[1] && partsA[2] !== partsB[2];
  return { valid: true, matched, pairId: matched ? partsA[1] : undefined };
}

