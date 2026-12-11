import { ClinicalCaseItem, shuffleCaseOptions } from './clinicalCaseData';

export type RadiologyUnit =
  | 'Ultrasound'
  | 'MRI'
  | 'Plain X-Ray'
  | 'Special Studies'
  | 'CT';

export const RADIOLOGY_UNITS: {
  id: RadiologyUnit;
  label: string;
  shortDesc: string;
}[] = [
  { id: 'Plain X-Ray', label: 'Plain X-Ray', shortDesc: 'Chest, bone, trauma & general radiographs' },
  { id: 'Ultrasound', label: 'Ultrasound', shortDesc: 'Obstetric, pelvic, abdominal & Doppler scans' },
  { id: 'CT', label: 'CT', shortDesc: 'Rapid cross-sectional brain, chest & body scans' },
  { id: 'MRI', label: 'MRI', shortDesc: 'Soft-tissue, spine, joint & neuro imaging' },
  { id: 'Special Studies', label: 'Special Studies', shortDesc: 'HSG, fluoroscopy, mammography & contrast exams' },
];

export interface BodyPartFinding {
  bodyPart: string;
  finding: string;
}

export interface ClinicalTriageFlowItem {
  caseId: string;
  correctUnit: RadiologyUnit;
  unitReason: string;
  bodyPartOptions: string[];
  correctBodyPart: string;
  bodyPartReason: string;
  imagingFindings: BodyPartFinding[];
  diagnosisOptions: [string, string, string]; // Exactly 3 confusing plausible options
  correctDiagnosis: string;
  diagnosisReason: string;
  nextStepOptions: string[];
  correctNextStep: string;
  nextStepReason: string;
}

export const CLINICAL_TRIAGE_FLOW_MAP: Record<string, ClinicalTriageFlowItem> = {
  // =========================================================================
  // EASY CASES (cc_e1 .. cc_e15)
  // =========================================================================
  cc_e1: {
    caseId: 'cc_e1',
    correctUnit: 'Plain X-Ray',
    unitReason: 'An erect PA Chest X-Ray is the standard first-line imaging test for chronic cough and suspected TB.',
    bodyPartOptions: ['Chest (Lungs & Hilum)', 'Abdomen & Pelvis', 'Cervical & Thoracic Spine', 'Paranasal Sinuses'],
    correctBodyPart: 'Chest (Lungs & Hilum)',
    bodyPartReason: 'Chronic productive cough with weight loss and night sweats directs imaging to the chest.',
    imagingFindings: [
      { bodyPart: 'Right Upper Lung Zone', finding: 'Patchy apical consolidation with a thick-walled air-filled cavity.' },
      { bodyPart: 'Hila & Mediastinum', finding: 'Mild right hilar lymph node enlargement; heart size is normal.' },
      { bodyPart: 'Pleural Spaces', finding: 'Costophrenic angles are clear with no large effusion or pneumothorax.' },
    ],
    diagnosisOptions: [
      'Pulmonary Tuberculosis (PTB)',
      'Community-Acquired Lobar Pneumonia',
      'Bronchiectasis / Chronic Bronchitis',
    ],
    correctDiagnosis: 'Pulmonary Tuberculosis (PTB)',
    diagnosisReason: 'Upper-lobe cavitation with 4 weeks of cough, night sweats, and weight loss strongly points to Pulmonary TB.',
    nextStepOptions: [
      'Refer to Lab (Sputum GeneXpert / AFB) & TB Clinic',
      'Refer to Gynaecology',
      'Refer for Urgent Brain CT',
      'Discharge with Paracetamol Only',
    ],
    correctNextStep: 'Refer to Lab (Sputum GeneXpert / AFB) & TB Clinic',
    nextStepReason: 'Microbiological sputum confirmation (GeneXpert/AFB) and infection control begin immediate TB care.',
  },

  cc_e2: {
    caseId: 'cc_e2',
    correctUnit: 'Plain X-Ray',
    unitReason: 'Dedicated 4-view wrist and scaphoid plain radiographs are the primary exam after a fall on an outstretched hand.',
    bodyPartOptions: ['Right Wrist & Scaphoid', 'Right Shoulder & Clavicle', 'Right Elbow Joint', 'Right Hand Fingers Only'],
    correctBodyPart: 'Right Wrist & Scaphoid',
    bodyPartReason: 'Anatomical snuffbox swelling localizes directly to the carpal scaphoid at the wrist.',
    imagingFindings: [
      { bodyPart: 'Carpal Scaphoid Waist', finding: 'Fine transverse lucent fracture line across the scaphoid waist on ulnar-deviation view.' },
      { bodyPart: 'Distal Radius & Ulna', finding: 'Intact cortical margins with no Colles angulation.' },
      { bodyPart: 'Surrounding Soft Tissues', finding: 'Localized swelling over the radial snuffbox with obliterated fat stripe.' },
    ],
    diagnosisOptions: [
      'Acute Scaphoid Waist Fracture',
      'Distal Radius (Colles) Fracture',
      'Radial Styloid Avulsion Sprain',
    ],
    correctDiagnosis: 'Acute Scaphoid Waist Fracture',
    diagnosisReason: 'A transverse lucency through the scaphoid waist with snuffbox tenderness confirms a scaphoid fracture.',
    nextStepOptions: [
      'Refer to Orthopaedics for Thumb Spica Cast',
      'Refer to Lab for Blood Culture',
      'Refer for Chest CT',
      'Advise Heavy Wrist Exercises Today',
    ],
    correctNextStep: 'Refer to Orthopaedics for Thumb Spica Cast',
    nextStepReason: 'Scaphoid fractures need prompt thumb spica immobilization to prevent avascular necrosis and non-union.',
  },

  cc_e3: {
    caseId: 'cc_e3',
    correctUnit: 'Ultrasound',
    unitReason: 'Ultrasound uses zero ionizing radiation, making it the safest first-line unit for a pregnant patient.',
    bodyPartOptions: ['Right Lower Abdomen & Gravid Uterus', 'Thorax & Lungs', 'Lumbar Spine', 'Upper Neck & Thyroid'],
    correctBodyPart: 'Right Lower Abdomen & Gravid Uterus',
    bodyPartReason: 'Right iliac fossa pain in pregnancy requires evaluating the appendix alongside fetal well-being.',
    imagingFindings: [
      { bodyPart: 'Right Iliac Fossa (Appendix)', finding: 'Blind-ending, non-compressible tubular structure measuring 9 mm with thickened wall and surrounding fluid.' },
      { bodyPart: 'Gravid Uterus', finding: 'Single live 16-week intrauterine gestation with normal cardiac activity.' },
      { bodyPart: 'Right Ovary & Adnexa', finding: 'Normal ovarian size with preserved Doppler blood flow.' },
    ],
    diagnosisOptions: [
      'Acute Appendicitis in Pregnancy',
      'Right Ovarian Cyst Torsion',
      'Ureteric Stone (Right Renal Colic)',
    ],
    correctDiagnosis: 'Acute Appendicitis in Pregnancy',
    diagnosisReason: 'A dilated (>6 mm), non-compressible appendix with normal ovarian flow confirms acute appendicitis.',
    nextStepOptions: [
      'Urgent Surgical & Obstetric Referral',
      'Refer for Pelvic X-Ray',
      'Send Home for 2 Weeks Observation',
      'Book Routine Mammogram',
    ],
    correctNextStep: 'Urgent Surgical & Obstetric Referral',
    nextStepReason: 'Appendicitis in pregnancy requires urgent joint surgical and obstetric management to avoid perforation.',
  },

  cc_e4: {
    caseId: 'cc_e4',
    correctUnit: 'Ultrasound',
    unitReason: 'Transabdominal pelvic ultrasound is the gold-standard first exam for uterine masses and heavy menstrual bleeding.',
    bodyPartOptions: ['Pelvis (Uterus, Ovaries & Bladder)', 'Upper Abdomen (Liver & Spleen)', 'Lumbar Spine', 'Chest & Mediastinum'],
    correctBodyPart: 'Pelvis (Uterus, Ovaries & Bladder)',
    bodyPartReason: 'Heavy menstrual bleeding and midline lower pelvic fullness localize to the uterus and adnexa.',
    imagingFindings: [
      { bodyPart: 'Uterine Body (Myometrium)', finding: 'Enlarged bulky uterus containing multiple well-defined hypoechoic intramural masses with posterior shadowing.' },
      { bodyPart: 'Endometrial Cavity', finding: 'Slightly distorted by a 4.5 cm submucous fibroid; no gestational sac seen.' },
      { bodyPart: 'Both Ovaries', finding: 'Normal size and echotexture with no complex adnexal mass.' },
    ],
    diagnosisOptions: [
      'Multiple Uterine Fibroids (Leiomyomata)',
      'Diffuse Uterine Adenomyosis',
      'Endometrial Hyperplasia / Polyp',
    ],
    correctDiagnosis: 'Multiple Uterine Fibroids (Leiomyomata)',
    diagnosisReason: 'Discrete hypoechoic whorled myometrial masses with shadowing are classic for uterine fibroids.',
    nextStepOptions: [
      'Refer to Gynaecology & Lab (Full Blood Count / Hb)',
      'Refer for Urgent Head CT',
      'Refer to Orthopaedics',
      'Book Chest Physiotherapy',
    ],
    correctNextStep: 'Refer to Gynaecology & Lab (Full Blood Count / Hb)',
    nextStepReason: 'Gynaecological follow-up manages symptomatic fibroids while checking haemoglobin for anaemia from heavy bleeding.',
  },

  cc_e5: {
    caseId: 'cc_e5',
    correctUnit: 'Plain X-Ray',
    unitReason: 'An erect PA chest and supine abdominal plain X-ray rapidly detect free intraperitoneal air in acute peritonitis.',
    bodyPartOptions: ['Erect Chest (Subdiaphragm) & Abdomen', 'Pelvic Hip Joints', 'Cervical Spine', 'Upper Limb'],
    correctBodyPart: 'Erect Chest (Subdiaphragm) & Abdomen',
    bodyPartReason: 'Free gas from a perforated stomach or bowel rises right beneath the diaphragm on an erect chest radiograph.',
    imagingFindings: [
      { bodyPart: 'Subdiaphragmatic Space', finding: 'Crisp crescent of free dark air trapped beneath the right hemidiaphragm.' },
      { bodyPart: 'Central Abdomen', finding: 'Mildly distended bowel loops with Rigler double-wall outline.' },
      { bodyPart: 'Lung Fields', finding: 'Clear lung bases with no lobar consolidation.' },
    ],
    diagnosisOptions: [
      'Pneumoperitoneum (Perforated Viscus)',
      'Simple Small Bowel Obstruction',
      'Acute Cholecystitis with Gas-Filled Colon',
    ],
    correctDiagnosis: 'Pneumoperitoneum (Perforated Viscus)',
    diagnosisReason: 'Free crescentic air under the right diaphragm confirms bowel or peptic ulcer perforation.',
    nextStepOptions: [
      'Emergency Surgical Referral (Keep NPO & IV Fluids)',
      'Schedule Oral Barium Meal Tomorrow',
      'Refer to Gynaecology',
      'Give Painkillers and Discharge Home',
    ],
    correctNextStep: 'Emergency Surgical Referral (Keep NPO & IV Fluids)',
    nextStepReason: 'Perforated viscus is a life-threatening surgical emergency requiring immediate resuscitation and laparotomy.',
  },

  cc_e6: {
    caseId: 'cc_e6',
    correctUnit: 'Plain X-Ray',
    unitReason: 'AP, Mortise, and Lateral ankle plain X-rays are the immediate standard exam for ankle trauma with inability to bear weight.',
    bodyPartOptions: ['Ankle Joint (Distal Tibia, Fibula & Talus)', 'Knee Joint & Patella', 'Hip & Proximal Femur', 'Lumbar Spine'],
    correctBodyPart: 'Ankle Joint (Distal Tibia, Fibula & Talus)',
    bodyPartReason: 'Swelling over the outer ankle bone and inability to walk require dedicated 3-view ankle views.',
    imagingFindings: [
      { bodyPart: 'Distal Fibula (Lateral Malleolus)', finding: 'Oblique cortical break at the level of the ankle syndesmosis (Weber B).' },
      { bodyPart: 'Ankle Mortise & Talus', finding: 'Joint space remains congruent without medial widening.' },
      { bodyPart: 'Lateral Soft Tissues', finding: 'Marked soft-tissue swelling overlying the lateral malleolus.' },
    ],
    diagnosisOptions: [
      'Lateral Malleolus (Weber B) Ankle Fracture',
      'Severe Lateral Ligament Sprain Only',
      'Fifth Metatarsal Base (Jones) Fracture',
    ],
    correctDiagnosis: 'Lateral Malleolus (Weber B) Ankle Fracture',
    diagnosisReason: 'A clear oblique cortical break through the distal fibula at the joint line confirms a Weber B fracture.',
    nextStepOptions: [
      'Refer to Orthopaedics for Backslab / Cast',
      'Refer to Lab for Sputum Test',
      'Refer for Urgent Brain MRI',
      'Allow Full Football Training Tomorrow',
    ],
    correctNextStep: 'Refer to Orthopaedics for Backslab / Cast',
    nextStepReason: 'Ankle fractures need orthopaedic stabilization, elevation, and non-weight-bearing follow-up.',
  },

  cc_e7: {
    caseId: 'cc_e7',
    correctUnit: 'Ultrasound',
    unitReason: 'Venous compression and colour Doppler ultrasound is the first-line non-invasive test for suspected leg clots.',
    bodyPartOptions: ['Right Lower Limb Deep Veins (Femoral & Popliteal)', 'Right Ankle Bones', 'Pelvic Uterus & Ovaries', 'Thoracic Lungs'],
    correctBodyPart: 'Right Lower Limb Deep Veins (Femoral & Popliteal)',
    bodyPartReason: 'One-sided painful swollen calf after long travel requires evaluating the deep leg veins.',
    imagingFindings: [
      { bodyPart: 'Right Popliteal & Femoral Vein', finding: 'Vein lumen fails to compress under probe pressure and contains echogenic intraluminal clot.' },
      { bodyPart: 'Colour Doppler Flow', finding: 'Absent spontaneous venous blood flow around the obstructed popliteal segment.' },
      { bodyPart: 'Calf Soft Tissues', finding: 'Mild subcutaneous oedema with no ruptured Baker cyst.' },
    ],
    diagnosisOptions: [
      'Deep Vein Thrombosis (DVT)',
      'Ruptured Baker Cyst',
      'Acute Calf Cellulitis / Lymphoedema',
    ],
    correctDiagnosis: 'Deep Vein Thrombosis (DVT)',
    diagnosisReason: 'A non-compressible deep vein with intraluminal echogenic thrombus and absent Doppler flow confirms DVT.',
    nextStepOptions: [
      'Urgent Medical Referral for Anticoagulation & D-Dimer Lab',
      'Advise Vigorous Deep Calf Massage',
      'Refer for Plain Ankle X-Ray',
      'Discharge Without Treatment',
    ],
    correctNextStep: 'Urgent Medical Referral for Anticoagulation & D-Dimer Lab',
    nextStepReason: 'Prompt anticoagulation prevents the leg clot from migrating to the lungs as a fatal pulmonary embolism.',
  },

  cc_e8: {
    caseId: 'cc_e8',
    correctUnit: 'Plain X-Ray',
    unitReason: 'An upright PA Chest X-Ray quickly identifies pleural air and lung collapse after blunt chest trauma.',
    bodyPartOptions: ['Chest (Both Lungs & Pleura)', 'Abdomen & Pelvis', 'Cervical Spine', 'Right Shoulder Only'],
    correctBodyPart: 'Chest (Both Lungs & Pleura)',
    bodyPartReason: 'Sharp right chest pain and diminished right breath sounds require immediate thoracic imaging.',
    imagingFindings: [
      { bodyPart: 'Right Hemithorax', finding: 'Distinct thin white visceral pleural line with absent lung markings peripherally.' },
      { bodyPart: 'Mediastinum & Trachea', finding: 'Central trachea with no tension shift toward the left.' },
      { bodyPart: 'Left Lung & Ribs', finding: 'Left lung well expanded; undisplaced right 6th lateral rib fracture noted.' },
    ],
    diagnosisOptions: [
      'Right-Sided Traumatic Pneumothorax',
      'Large Right Pleural Effusion / Haemothorax',
      'Right Middle Lobe Consolidation',
    ],
    correctDiagnosis: 'Right-Sided Traumatic Pneumothorax',
    diagnosisReason: 'A visible visceral pleural line with jet-black air and zero peripheral lung markings confirms pneumothorax.',
    nextStepOptions: [
      'Urgent Trauma / Surgical Referral (Oxygen & Chest Tube Evaluation)',
      'Refer for Routine Ultrasound Next Week',
      'Refer to Gynaecology',
      'Send Home With Cough Syrup',
    ],
    correctNextStep: 'Urgent Trauma / Surgical Referral (Oxygen & Chest Tube Evaluation)',
    nextStepReason: 'Traumatic pneumothorax requires supplemental oxygen, close monitoring, and chest tube decompression.',
  },

  cc_e9: {
    caseId: 'cc_e9',
    correctUnit: 'Ultrasound',
    unitReason: 'Abdominopelvic ultrasound safely measures prostate size, kidneys, and pre-/post-void residual bladder volume.',
    bodyPartOptions: ['Kidneys, Urinary Bladder & Prostate', 'Chest & Heart', 'Lumbar Spine', 'Liver & Gallbladder Only'],
    correctBodyPart: 'Kidneys, Urinary Bladder & Prostate',
    bodyPartReason: 'Nocturia and weak urinary stream in an older man point directly to bladder outlet obstruction and the prostate.',
    imagingFindings: [
      { bodyPart: 'Prostate Gland', finding: 'Smoothly enlarged prostate gland (68 mL) indenting the inferior bladder floor.' },
      { bodyPart: 'Urinary Bladder', finding: 'Trabeculated thickened bladder wall with high post-void residual volume (210 mL).' },
      { bodyPart: 'Both Kidneys', finding: 'Mild bilateral pelvicalyceal fullness without obstructing stones.' },
    ],
    diagnosisOptions: [
      'Benign Prostatic Hyperplasia (BPH) With Retention',
      'Bladder Calculus (Stone) Obstruction',
      'Acute Cystitis / Bladder Tumour',
    ],
    correctDiagnosis: 'Benign Prostatic Hyperplasia (BPH) With Retention',
    diagnosisReason: 'Smooth global prostate enlargement with trabeculated bladder and high post-void residual confirms BPH.',
    nextStepOptions: [
      'Refer to Urology & Lab (PSA + Renal Function)',
      'Refer to Orthopaedics',
      'Refer for Immediate Brain CT',
      'Tell Patient to Stop Drinking All Water',
    ],
    correctNextStep: 'Refer to Urology & Lab (PSA + Renal Function)',
    nextStepReason: 'Urology evaluation with PSA and kidney blood tests guides safe medical or surgical relief of bladder outlet obstruction.',
  },

  cc_e10: {
    caseId: 'cc_e10',
    correctUnit: 'Ultrasound',
    unitReason: 'Right upper quadrant abdominal ultrasound is the most sensitive first-line imaging test for gallstones.',
    bodyPartOptions: ['Right Upper Abdomen (Gallbladder & Biliary Tree)', 'Pelvis & Ovaries', 'Chest & Right Shoulder', 'Lower Spine'],
    correctBodyPart: 'Right Upper Abdomen (Gallbladder & Biliary Tree)',
    bodyPartReason: 'Post-meal crampy right upper belly pain radiating to the shoulder blade is classic biliary colic.',
    imagingFindings: [
      { bodyPart: 'Gallbladder Lumen', finding: 'Multiple mobile bright echogenic foci casting crisp posterior acoustic shadows.' },
      { bodyPart: 'Gallbladder Wall', finding: 'Normal 2 mm wall thickness with no pericholecystic fluid.' },
      { bodyPart: 'Common Bile Duct & Liver', finding: 'Normal 4 mm common bile duct; homogeneous liver echotexture.' },
    ],
    diagnosisOptions: [
      'Uncomplicated Gallstones (Cholelithiasis)',
      'Acute Calculous Cholecystitis',
      'Peptic Ulcer / Acute Pancreatitis',
    ],
    correctDiagnosis: 'Uncomplicated Gallstones (Cholelithiasis)',
    diagnosisReason: 'Mobile shadowing stones with a thin normal wall and no fluid indicate biliary colic from cholelithiasis.',
    nextStepOptions: [
      'Refer to General Surgery & Low-Fat Diet Counseling',
      'Refer to Gynaecology',
      'Refer for Urgent Lumbar MRI',
      'Perform Emergency Chest Drain',
    ],
    correctNextStep: 'Refer to General Surgery & Low-Fat Diet Counseling',
    nextStepReason: 'General surgery plans elective laparoscopic cholecystectomy while fatty-meal avoidance eases attacks.',
  },

  cc_e11: {
    caseId: 'cc_e11',
    correctUnit: 'Plain X-Ray',
    unitReason: 'AP pelvis and horizontal-beam lateral hip plain X-rays are the fast standard check for an elderly hip fracture.',
    bodyPartOptions: ['Pelvis & Right Hip Joint', 'Right Ankle & Foot', 'Lumbar Spine Only', 'Right Knee Only'],
    correctBodyPart: 'Pelvis & Right Hip Joint',
    bodyPartReason: 'A shortened, externally rotated leg after a bathroom fall localizes directly to the proximal femur and hip.',
    imagingFindings: [
      { bodyPart: 'Right Femoral Neck', finding: 'Displaced subcapital fracture breaking Shenton line with upward shaft migration.' },
      { bodyPart: 'Left Hip & Pelvic Ring', finding: 'Intact left hip joint and symmetric pubic rami.' },
      { bodyPart: 'Bone Density', finding: 'Generalized osteopenia typical of elderly bone.' },
    ],
    diagnosisOptions: [
      'Displaced Fracture of Right Neck of Femur',
      'Posterior Hip Dislocation',
      'Severe Hip Osteoarthritis Flare',
    ],
    correctDiagnosis: 'Displaced Fracture of Right Neck of Femur',
    diagnosisReason: 'Disruption of Shenton line with a cortical break across the femoral neck confirms a broken hip.',
    nextStepOptions: [
      'Urgent Orthopaedic Referral (Pain Control & Surgical Fixation)',
      'Encourage Patient to Walk Home Slowly',
      'Refer to Lab for Sputum Test',
      'Refer for Head Ultrasound',
    ],
    correctNextStep: 'Urgent Orthopaedic Referral (Pain Control & Surgical Fixation)',
    nextStepReason: 'Prompt orthopaedic surgery (hemiarthroplasty/fixation) restores mobility and prevents deadly bedrest clots.',
  },

  cc_e12: {
    caseId: 'cc_e12',
    correctUnit: 'Plain X-Ray',
    unitReason: 'AP and Scapular Y lateral shoulder plain radiographs confirm dislocation direction and rule out accompanying fractures.',
    bodyPartOptions: ['Right Shoulder Joint & Scapula', 'Right Wrist & Hand', 'Cervical Spine', 'Chest & Sternum'],
    correctBodyPart: 'Right Shoulder Joint & Scapula',
    bodyPartReason: 'Squared-off shoulder contour after a fall onto an outstretched arm points directly to the glenohumeral joint.',
    imagingFindings: [
      { bodyPart: 'Right Glenohumeral Joint', finding: 'Humeral head displaced anteriorly and inferiorly beneath the coracoid process.' },
      { bodyPart: 'Scapular Y View', finding: 'Empty glenoid fossa with humeral head sitting anterior to the Y centre.' },
      { bodyPart: 'Humeral Neck & Clavicle', finding: 'No displaced surgical neck or clavicle fracture seen.' },
    ],
    diagnosisOptions: [
      'Anterior Glenohumeral Shoulder Dislocation',
      'Posterior Shoulder Dislocation',
      'Acromioclavicular (AC) Joint Separation',
    ],
    correctDiagnosis: 'Anterior Glenohumeral Shoulder Dislocation',
    diagnosisReason: 'Subcoracoid displacement of the humeral head on AP and Scapular Y views confirms anterior dislocation.',
    nextStepOptions: [
      'Urgent Emergency / Orthopaedic Reduction & Post-Reduction X-Ray',
      'Refer for Pelvic Ultrasound',
      'Refer to ENT Clinic',
      'Leave Unreduced for 2 Weeks',
    ],
    correctNextStep: 'Urgent Emergency / Orthopaedic Reduction & Post-Reduction X-Ray',
    nextStepReason: 'Prompt neurovascular check, safe closed reduction, sling support, and a confirmation X-ray protect the joint.',
  },

  cc_e13: {
    caseId: 'cc_e13',
    correctUnit: 'Plain X-Ray',
    unitReason: 'Erect PA and left lateral decubitus chest X-rays rapidly confirm and layer out free pleural fluid.',
    bodyPartOptions: ['Chest (Left Lung & Pleural Space)', 'Abdomen & Liver', 'Left Shoulder Joint', 'Neck Soft Tissues'],
    correctBodyPart: 'Chest (Left Lung & Pleural Space)',
    bodyPartReason: 'Shortness of breath with dull left-sided chest percussion requires thoracic imaging.',
    imagingFindings: [
      { bodyPart: 'Left Pleural Space', finding: 'Dense homogeneous opacification blunting the left costophrenic angle with an upward curving meniscus.' },
      { bodyPart: 'Left Decubitus Film', finding: 'Fluid layers freely (>1.5 cm thick) along the dependent left chest wall.' },
      { bodyPart: 'Right Lung & Heart', finding: 'Right lung clear; mild rightward mediastinal shift.' },
    ],
    diagnosisOptions: [
      'Left Pleural Effusion',
      'Left Lower Lobe Consolidation (Pneumonia)',
      'Left Lung Collapse (Atelectasis)',
    ],
    correctDiagnosis: 'Left Pleural Effusion',
    diagnosisReason: 'A classic curving meniscus that layers freely on left lateral decubitus confirms free pleural effusion.',
    nextStepOptions: [
      'Refer to Medicine for Ultrasound-Guided Thoracentesis & Fluid Lab',
      'Refer for Knee MRI',
      'Refer to Gynaecology',
      'Discharge Without Follow-Up',
    ],
    correctNextStep: 'Refer to Medicine for Ultrasound-Guided Thoracentesis & Fluid Lab',
    nextStepReason: 'Sampling pleural fluid for lab microscopy/TB testing identifies the underlying cause and relieves breathlessness.',
  },

  cc_e14: {
    caseId: 'cc_e14',
    correctUnit: 'Plain X-Ray',
    unitReason: 'A soft-tissue lateral neck radiograph is the quick first exam for a swallowed fishbone without messy barium.',
    bodyPartOptions: ['Soft-Tissue Neck (Pharynx & Upper Oesophagus)', 'Abdomen & Pelvis', 'Chest Heart Silhouette', 'Skull & Sinuses'],
    correctBodyPart: 'Soft-Tissue Neck (Pharynx & Upper Oesophagus)',
    bodyPartReason: 'Sharp throat pricking and painful swallowing point to the hypopharynx or cervical oesophagus.',
    imagingFindings: [
      { bodyPart: 'Prevertebral Soft Tissues (C5–C6)', finding: 'Linear faint calcific opacity lodged anterior to C6 with localized soft-tissue thickening.' },
      { bodyPart: 'Tracheal Air Column', finding: 'Airway remains patent without focal narrowing.' },
      { bodyPart: 'Cervical Vertebrae', finding: 'Normal bone alignment with no subcutaneous surgical emphysema.' },
    ],
    diagnosisOptions: [
      'Impacted Oesophageal Fishbone (Foreign Body)',
      'Calcified Thyroid / Cricoid Cartilage Variant',
      'Retropharyngeal Abscess Without Foreign Body',
    ],
    correctDiagnosis: 'Impacted Oesophageal Fishbone (Foreign Body)',
    diagnosisReason: 'A linear calcific opacity at C6 paired with prevertebral swelling and post-meal pain confirms an impacted fishbone.',
    nextStepOptions: [
      'Refer to ENT Urgently (Keep NPO for Endoscopic Removal)',
      'Give Thick Barium Swallow First',
      'Tell Patient to Swallow Large Bread Bolus',
      'Refer to Orthopaedics',
    ],
    correctNextStep: 'Refer to ENT Urgently (Keep NPO for Endoscopic Removal)',
    nextStepReason: 'ENT specialists remove impacted bones safely under direct visualization while fasting avoids aspiration.',
  },

  cc_e15: {
    caseId: 'cc_e15',
    correctUnit: 'Plain X-Ray',
    unitReason: 'Orbital screening plain X-ray MUST be performed first to clear metallic eye splinters before any MRI entry.',
    bodyPartOptions: ['Orbits (Eyes) — Pre-MRI Metal Screen', 'Lumbar Spine Only', 'Chest Lungs', 'Both Knees'],
    correctBodyPart: 'Orbits (Eyes) — Pre-MRI Metal Screen',
    bodyPartReason: 'A welder with past eye spark injury must have both orbits cleared before entering the MRI magnet.',
    imagingFindings: [
      { bodyPart: 'Right Orbit', finding: 'Tiny 2 mm high-density metallic foreign body visible within the anterior ocular globe.' },
      { bodyPart: 'Left Orbit', finding: 'Clear with no radiopaque metallic fragment.' },
      { bodyPart: 'Facial Bones', finding: 'Intact orbital rims and clear maxillary sinuses.' },
    ],
    diagnosisOptions: [
      'Retained Metallic Intraocular Foreign Body (MRI Contraindicated)',
      'Benign Calcified Lens Cataract',
      'Normal Orbital Film Safe for 3T MRI',
    ],
    correctDiagnosis: 'Retained Metallic Intraocular Foreign Body (MRI Contraindicated)',
    diagnosisReason: 'A metallic intraocular fragment is an absolute contraindication to MRI due to blinding magnetic torque.',
    nextStepOptions: [
      'CANCEL MRI Immediately — Refer to Ophthalmology & Consider Lumbar CT',
      'Proceed Straight Into 3T MRI Magnet',
      'Give Eye Drops and Scan MRI Anyway',
      'Refer to Gynaecology',
    ],
    correctNextStep: 'CANCEL MRI Immediately — Refer to Ophthalmology & Consider Lumbar CT',
    nextStepReason: 'Cancelling the MRI prevents permanent blindness; ophthalmology evaluates the fragment while CT can assess the spine.',
  },

  // =========================================================================
  // MEDIUM CASES (cc_m1 .. cc_m15)
  // =========================================================================
  cc_m1: {
    caseId: 'cc_m1',
    correctUnit: 'CT',
    unitReason: 'Urgent non-contrast Brain CT is the fastest frontline test to distinguish brain bleed from clot stroke.',
    bodyPartOptions: ['Brain (Non-Contrast Head)', 'Cervical Spine Only', 'Chest & Heart', 'Abdomen & Kidneys'],
    correctBodyPart: 'Brain (Non-Contrast Head)',
    bodyPartReason: 'Sudden slurred speech, facial droop, and left arm weakness localize to an acute right cerebral event.',
    imagingFindings: [
      { bodyPart: 'Right Basal Ganglia & Internal Capsule', finding: 'Well-defined hyperdense (bright white) acute parenchymal blood collection measuring 3.5 cm.' },
      { bodyPart: 'Midline Structures', finding: 'Mild 4 mm leftward shift of the septum pellucidum.' },
      { bodyPart: 'Ventricles & Skull', finding: 'No intraventricular extension and no skull fracture.' },
    ],
    diagnosisOptions: [
      'Acute Hypertensive Intracerebral Haemorrhage',
      'Acute Ischaemic (Clot) Stroke',
      'Calcified Brain Tumour / Meningioma',
    ],
    correctDiagnosis: 'Acute Hypertensive Intracerebral Haemorrhage',
    diagnosisReason: 'Bright white hyperdense blood in the basal ganglia in a hypertensive patient confirms haemorrhagic stroke.',
    nextStepOptions: [
      'Urgent Stroke / Neurosurgery Referral (Strict BP Control — NO Clot-Busters)',
      'Give Immediate Aspirin & Thrombolysis (Clot-Buster)',
      'Refer to Orthopaedics',
      'Send Home With Bedrest',
    ],
    correctNextStep: 'Urgent Stroke / Neurosurgery Referral (Strict BP Control — NO Clot-Busters)',
    nextStepReason: 'Giving blood thinners to a brain bleed is fatal; urgent stroke care and blood pressure control save brain tissue.',
  },

  cc_m2: {
    caseId: 'cc_m2',
    correctUnit: 'Ultrasound',
    unitReason: 'Urgent pelvic/transvaginal ultrasound rapidly detects ectopic pregnancy and internal bleeding with zero radiation.',
    bodyPartOptions: ['Pelvis (Uterus, Adnexa & Pouch of Douglas)', 'Upper Chest', 'Brain & Pituitary', 'Lumbar Spine'],
    correctBodyPart: 'Pelvis (Uterus, Adnexa & Pouch of Douglas)',
    bodyPartReason: 'Positive pregnancy test, missed period, fainting, and one-sided lower belly pain demand urgent pelvic imaging.',
    imagingFindings: [
      { bodyPart: 'Uterine Cavity', finding: 'Empty endometrial cavity with thickened decidual stripe; no intrauterine gestational sac.' },
      { bodyPart: 'Right Adnexa', finding: 'Complex extra-ovarian ring-like mass with peripheral "ring of fire" Doppler flow.' },
      { bodyPart: 'Pouch of Douglas & Morison Pouch', finding: 'Moderate echogenic free fluid indicating internal pelvic haemorrhage.' },
    ],
    diagnosisOptions: [
      'Ruptured Right Ectopic Pregnancy',
      'Threatened Intrauterine Miscarriage',
      'Haemorrhagic Corpus Luteum Cyst',
    ],
    correctDiagnosis: 'Ruptured Right Ectopic Pregnancy',
    diagnosisReason: 'An empty uterus with a positive pregnancy test, adnexal mass, and echogenic free blood confirms ruptured ectopic pregnancy.',
    nextStepOptions: [
      'Emergency Gynaecology / Theatre Referral (IV Access & Crossmatch Blood)',
      'Reassure and Book Routine Antenatal Clinic in 4 Weeks',
      'Refer for Pelvic X-Ray',
      'Discharge With Oral Analgesics',
    ],
    correctNextStep: 'Emergency Gynaecology / Theatre Referral (IV Access & Crossmatch Blood)',
    nextStepReason: 'Ruptured ectopic pregnancy can cause rapid fatal haemorrhage and requires emergency gynaecological surgery.',
  },

  cc_m3: {
    caseId: 'cc_m3',
    correctUnit: 'MRI',
    unitReason: 'Hip MRI is the most sensitive exam for early sickle cell avascular necrosis (AVN) before femoral head collapse.',
    bodyPartOptions: ['Both Hips & Proximal Femora', 'Lumbar Spine Only', 'Chest Lungs', 'Right Ankle'],
    correctBodyPart: 'Both Hips & Proximal Femora',
    bodyPartReason: 'Sickle cell hip AVN frequently affects both sides, so imaging both hips catches silent early disease on the opposite side.',
    imagingFindings: [
      { bodyPart: 'Right Femoral Head', finding: 'Subchondral serpentine "double-line" sign on T2 with marrow oedema and early flattening.' },
      { bodyPart: 'Left Femoral Head', finding: 'Small early focal subchondral signal change without collapse.' },
      { bodyPart: 'Hip Joint Space', finding: 'Small reactive joint effusion; acetabular cartilage preserved.' },
    ],
    diagnosisOptions: [
      'Sickle Cell Avascular Necrosis (AVN) of Femoral Head',
      'Septic Hip Arthritis',
      'Transient Synovitis of Hip',
    ],
    correctDiagnosis: 'Sickle Cell Avascular Necrosis (AVN) of Femoral Head',
    diagnosisReason: 'The classic subchondral double-line sign in a sickle cell warrior confirms femoral head AVN.',
    nextStepOptions: [
      'Refer to Orthopaedics & Haematology (Off-Loading & Sickle Cell Care)',
      'Refer to ENT Clinic',
      'Advise High-Impact Running Daily',
      'Refer for Barium Swallow',
    ],
    correctNextStep: 'Refer to Orthopaedics & Haematology (Off-Loading & Sickle Cell Care)',
    nextStepReason: 'Early orthopaedic joint-preservation planning and haematology optimization protect the hip from full collapse.',
  },

  cc_m4: {
    caseId: 'cc_m4',
    correctUnit: 'CT',
    unitReason: 'This adverse contrast crisis occurs directly inside the CT unit, where immediate scan cessation and resuscitation apply.',
    bodyPartOptions: ['Airway, Breathing & Circulation (Halt Abdominal CT)', 'Pelvic Ovaries', 'Left Wrist', 'Sinuses'],
    correctBodyPart: 'Airway, Breathing & Circulation (Halt Abdominal CT)',
    bodyPartReason: 'Hoarse voice and noisy wheezing signal airway compromise — stabilizing ABCs immediately overrides finishing the CT.',
    imagingFindings: [
      { bodyPart: 'IV Contrast Injection Site & Airway', finding: 'CT scan halted immediately; visible facial hives, hoarse voice, and inspiratory wheeze.' },
      { bodyPart: 'Vital Signs Monitor', finding: 'Dropping oxygen saturation (91%) and rising pulse (126 bpm).' },
      { bodyPart: 'Scout Topogram', finding: 'No further radiation delivered while emergency kit is activated.' },
    ],
    diagnosisOptions: [
      'Severe Contrast Anaphylaxis (Airway Emergency)',
      'Mild Physiological Contrast Warmth Flush',
      'Vasovagal Fainting Episode',
    ],
    correctDiagnosis: 'Severe Contrast Anaphylaxis (Airway Emergency)',
    diagnosisReason: 'Urticaria combined with hoarseness and bronchospasm minutes after IV dye defines severe anaphylaxis.',
    nextStepOptions: [
      'Call Emergency Team, Give High-Flow O2 & IM Adrenaline (Epinephrine)',
      'Finish Pumping Remaining IV Contrast Quickly',
      'Offer Cold Water and Wait 30 Minutes',
      'Move Patient Straight to MRI Room',
    ],
    correctNextStep: 'Call Emergency Team, Give High-Flow O2 & IM Adrenaline (Epinephrine)',
    nextStepReason: 'Intramuscular adrenaline, oxygen, and immediate resuscitation prevent fatal laryngeal airway closure.',
  },

  cc_m5: {
    caseId: 'cc_m5',
    correctUnit: 'Plain X-Ray',
    unitReason: 'Supine and erect abdominal plain X-rays are the fast first-line study to confirm bowel obstruction and volvulus.',
    bodyPartOptions: ['Abdomen (Supine & Erect Views)', 'Thoracic Spine', 'Pelvis & Hip Joints', 'Upper Neck'],
    correctBodyPart: 'Abdomen (Supine & Erect Views)',
    bodyPartReason: 'Five days of obstipation, vomiting, and ballooned belly localize straight to the abdominal bowel loops.',
    imagingFindings: [
      { bodyPart: 'Large Bowel (Sigmoid Colon)', finding: 'Massively dilated inverted U-shaped ("coffee bean") loop rising from the pelvis toward the diaphragm.' },
      { bodyPart: 'Erect Fluid Levels', finding: 'Multiple stepped air-fluid levels within distended colon.' },
      { bodyPart: 'Rectum & Subdiaphragm', finding: 'Absent gas in the rectum; no free subdiaphragmatic air yet.' },
    ],
    diagnosisOptions: [
      'Sigmoid Volvulus (Large Bowel Obstruction)',
      'Paralytic Ileus (Functional Slowing)',
      'Toxic Megacolon from Ulcerative Colitis',
    ],
    correctDiagnosis: 'Sigmoid Volvulus (Large Bowel Obstruction)',
    diagnosisReason: 'A massive coffee-bean loop pointing out of the pelvis with absent rectal gas is classic sigmoid volvulus.',
    nextStepOptions: [
      'Urgent Surgical Referral (Decompression / CT Staging — NO Oral Barium)',
      'Schedule Oral Barium Meal Tomorrow',
      'Send Home With Oral Laxatives',
      'Refer to Dermatology',
    ],
    correctNextStep: 'Urgent Surgical Referral (Decompression / CT Staging — NO Oral Barium)',
    nextStepReason: 'Twisted bowel loses its blood supply rapidly; urgent surgical/endoscopic decompression prevents gangrene.',
  },

  cc_m6: {
    caseId: 'cc_m6',
    correctUnit: 'Special Studies',
    unitReason: 'Hysterosalpingography (HSG) is a fluoroscopic contrast Special Study designed specifically to map uterine shape and fallopian tube patency.',
    bodyPartOptions: ['Uterine Cavity & Both Fallopian Tubes', 'Kidneys & Ureters', 'Lumbar Spine', 'Chest & Lungs'],
    correctBodyPart: 'Uterine Cavity & Both Fallopian Tubes',
    bodyPartReason: 'Primary infertility tubal patency checks target the endometrial cavity and both fallopian tubes.',
    imagingFindings: [
      { bodyPart: 'Uterine Cavity', finding: 'Normal smooth triangular contour with no filling defects or uterine septum.' },
      { bodyPart: 'Right Fallopian Tube', finding: 'Fills smoothly to the fimbrial end with free contrast spill into the peritoneum.' },
      { bodyPart: 'Left Fallopian Tube', finding: 'Dilated distal ampullary segment (hydrosalpinx) with no free peritoneal spill.' },
    ],
    diagnosisOptions: [
      'Left Distal Tubal Blockage (Hydrosalpinx)',
      'Bilateral Normal Patent Fallopian Tubes',
      'Congenital Bicornuate Uterus',
    ],
    correctDiagnosis: 'Left Distal Tubal Blockage (Hydrosalpinx)',
    diagnosisReason: 'Distal tubal ballooning without contrast spill on the left side confirms left hydrosalpinx.',
    nextStepOptions: [
      'Refer to Gynaecology / Fertility Clinic With HSG Report',
      'Refer to Orthopaedics',
      'Refer for Urgent Head CT',
      'Repeat HSG Immediately Tomorrow',
    ],
    correctNextStep: 'Refer to Gynaecology / Fertility Clinic With HSG Report',
    nextStepReason: 'The gynaecologist uses HSG patency findings to guide fertility treatment, antibiotics, or tubal surgery.',
  },

  cc_m7: {
    caseId: 'cc_m7',
    correctUnit: 'Plain X-Ray',
    unitReason: 'Full-length AP and lateral tibia-fibula plain radiographs including both joints are mandatory for shin trauma.',
    bodyPartOptions: ['Full Tibia & Fibula (Including Knee & Ankle Joints)', 'Mid-Shin Only (Excluding Joints)', 'Pelvis & Hip', 'Foot Toes Only'],
    correctBodyPart: 'Full Tibia & Fibula (Including Knee & Ankle Joints)',
    bodyPartReason: 'Long bone radiography must always include both the proximal knee and distal ankle joints to catch associated injuries.',
    imagingFindings: [
      { bodyPart: 'Mid-Shaft Tibia', finding: 'Displaced oblique fracture with mild anterior angulation.' },
      { bodyPart: 'Proximal & Mid Fibula', finding: 'Associated spiral fracture of the mid-fibular shaft.' },
      { bodyPart: 'Knee & Ankle Joints', finding: 'Both joint spaces are congruent with no intra-articular fracture extension.' },
    ],
    diagnosisOptions: [
      'Displaced Tibia & Fibula Shaft Fracture',
      'Isolated Fibular Stress Fracture',
      'Tibial Plateau Intra-Articular Fracture',
    ],
    correctDiagnosis: 'Displaced Tibia & Fibula Shaft Fracture',
    diagnosisReason: 'Complete cortical breaks across both mid-shaft bones with intact knee and ankle joints confirm a tib-fib shaft fracture.',
    nextStepOptions: [
      'Urgent Orthopaedic Referral (Check Foot Pulses & Splint)',
      'Ask Patient to Walk to Pharmacy',
      'Refer to Gynaecology',
      'Book Routine Ultrasound Next Month',
    ],
    correctNextStep: 'Urgent Orthopaedic Referral (Check Foot Pulses & Splint)',
    nextStepReason: 'Displaced leg fractures risk compartment syndrome and neurovascular harm, requiring urgent orthopaedic stabilization.',
  },

  cc_m8: {
    caseId: 'cc_m8',
    correctUnit: 'CT',
    unitReason: 'Trauma Cervical Spine CT (C1–T1) is the gold-standard exam for drowsy high-impact highway crash patients in a neck collar.',
    bodyPartOptions: ['Cervical Spine (Base of Skull C1 through T1)', 'Lumbar Spine Only', 'Chest Lungs Only', 'Right Shoulder'],
    correctBodyPart: 'Cervical Spine (Base of Skull C1 through T1)',
    bodyPartReason: 'The entire cervical column down to the C7–T1 junction must be cleared before removing spinal precautions.',
    imagingFindings: [
      { bodyPart: 'C2 Vertebra (Odontoid Process)', finding: 'Transverse fracture across the base of the odontoid peg (Type II) with 3 mm posterior shift.' },
      { bodyPart: 'Prevertebral Soft Tissue', finding: 'Diffuse prevertebral haematoma thickening anterior to C1–C4.' },
      { bodyPart: 'C3–T1 Alignment', finding: 'Intact posterior vertebral line and preserved C7–T1 alignment.' },
    ],
    diagnosisOptions: [
      'Unstable Type II Odontoid (C2) Fracture',
      'Simple Cervical Muscle Spasm / Whiplash',
      'Old Degenerative Cervical Spondylosis',
    ],
    correctDiagnosis: 'Unstable Type II Odontoid (C2) Fracture',
    diagnosisReason: 'A transverse break at the base of the C2 peg with prevertebral swelling defines an unstable odontoid fracture.',
    nextStepOptions: [
      'Keep Collar Strictly ON — Urgent Neurosurgery / Spine Referral & Spine MRI',
      'Remove Neck Collar & Do Bending Flexion X-Rays',
      'Sit Patient Straight Up for Walking Test',
      'Discharge With Neck Balm',
    ],
    correctNextStep: 'Keep Collar Strictly ON — Urgent Neurosurgery / Spine Referral & Spine MRI',
    nextStepReason: 'Maintaining rigid immobilization while alerting spine surgery prevents catastrophic high spinal cord injury.',
  },

  cc_m9: {
    caseId: 'cc_m9',
    correctUnit: 'CT',
    unitReason: 'Low-dose non-contrast CT KUB is the most accurate exam for localizing ureteric stones without IV contrast masking them.',
    bodyPartOptions: ['Kidneys, Ureters & Bladder (CT KUB)', 'Chest & Lungs', 'Brain & Sinuses', 'Thoracic Spine'],
    correctBodyPart: 'Kidneys, Ureters & Bladder (CT KUB)',
    bodyPartReason: 'Loin-to-groin colic with haematuria traces the exact path of the urinary tract from kidney to bladder.',
    imagingFindings: [
      { bodyPart: 'Left Distal Ureter (VUJ)', finding: 'Bright 7 mm calcific stone impacted at the left vesicoureteric junction.' },
      { bodyPart: 'Left Kidney', finding: 'Moderate left hydronephrosis with mild perinephric fat stranding.' },
      { bodyPart: 'Right Kidney & Bladder', finding: 'Normal right urinary tract; no bladder mass.' },
    ],
    diagnosisOptions: [
      'Obstructing Left Ureteric Stone (Urolithiasis)',
      'Pelvic Phlebolith (Benign Vein Calcification)',
      'Acute Left Pyelonephritis Without Obstruction',
    ],
    correctDiagnosis: 'Obstructing Left Ureteric Stone (Urolithiasis)',
    diagnosisReason: 'A 7 mm VUJ calculus causing upstream left hydronephrosis and fat stranding confirms an obstructing ureteric stone.',
    nextStepOptions: [
      'Refer to Urology & Lab (Urinalysis + Creatinine/eGFR)',
      'Refer to Orthopaedics',
      'Give High-Dose IV Contrast CT Repeat Now',
      'Refer to Gynaecology',
    ],
    correctNextStep: 'Refer to Urology & Lab (Urinalysis + Creatinine/eGFR)',
    nextStepReason: 'A 7 mm obstructing stone needs urology assessment (stent/lithotripsy) plus renal function and infection screening.',
  },

  cc_m10: {
    caseId: 'cc_m10',
    correctUnit: 'Plain X-Ray',
    unitReason: 'An upright/semi-sitting Chest X-Ray immediately assesses lung fluid overload and heart size without lying the patient flat.',
    bodyPartOptions: ['Chest (Heart Silhouette & Both Lungs)', 'Supine Abdomen', 'Lumbar Spine', 'Lower Legs'],
    correctBodyPart: 'Chest (Heart Silhouette & Both Lungs)',
    bodyPartReason: 'Orthopnoea, frothy cough, and wet lung crackles require immediate thoracic evaluation.',
    imagingFindings: [
      { bodyPart: 'Heart & Mediastinum', finding: 'Enlarged cardiac silhouette (cardiothoracic ratio > 0.60).' },
      { bodyPart: 'Perihilar Lung Fields', finding: 'Bilateral fluffy "bat-wing" alveolar shadowing with upper-lobe vessel prominence.' },
      { bodyPart: 'Lung Bases & Pleura', finding: 'Fine horizontal Kerley B septal lines and small bilateral pleural effusions.' },
    ],
    diagnosisOptions: [
      'Acute Cardiogenic Pulmonary Oedema',
      'Bilateral Bacterial Pneumonia',
      'Pulmonary Tuberculosis (Miliary TB)',
    ],
    correctDiagnosis: 'Acute Cardiogenic Pulmonary Oedema',
    diagnosisReason: 'Cardiomegaly, bat-wing perihilar oedema, Kerley B lines, and bilateral effusions confirm acute heart failure fluid overload.',
    nextStepOptions: [
      'Urgent Medical / Cardiology Care (Keep Upright, O2 & IV Diuretics)',
      'Lay Patient Completely Flat Without Pillows',
      'Refer for Outpatient Knee Ultrasound',
      'Give 2 Litres Rapid IV Saline',
    ],
    correctNextStep: 'Urgent Medical / Cardiology Care (Keep Upright, O2 & IV Diuretics)',
    nextStepReason: 'Upright posture, oxygen, and rapid diuresis clear alveolar fluid before respiratory arrest occurs.',
  },

  cc_m11: {
    caseId: 'cc_m11',
    correctUnit: 'Special Studies',
    unitReason: 'Diagnostic Mammography (a dedicated Special Study) is the primary test for a firm breast lump in a 50-year-old woman.',
    bodyPartOptions: ['Both Breasts & Axillary Tails (CC & MLO)', 'Chest Lungs Only', 'Cervical Spine', 'Abdomen & Liver'],
    correctBodyPart: 'Both Breasts & Axillary Tails (CC & MLO)',
    bodyPartReason: 'Bilateral mammograms evaluate the palpable right mass, axillary nodes, and screen the opposite breast simultaneously.',
    imagingFindings: [
      { bodyPart: 'Right Upper Outer Quadrant', finding: 'Irregular high-density spiculated mass (2.2 cm) with clustered fine pleomorphic microcalcifications.' },
      { bodyPart: 'Overlying Skin & Axilla', finding: 'Mild skin retraction adjacent to mass; one rounded right axillary lymph node.' },
      { bodyPart: 'Left Breast', finding: 'Normal fibroglandular tissue with no suspicious lesion.' },
    ],
    diagnosisOptions: [
      'Suspicious Breast Malignancy (BI-RADS 5)',
      'Simple Benign Breast Cyst',
      'Well-Circumscribed Fibroadenoma',
    ],
    correctDiagnosis: 'Suspicious Breast Malignancy (BI-RADS 5)',
    diagnosisReason: 'A spiculated mass with pleomorphic microcalcifications and skin retraction carries high suspicion for breast carcinoma.',
    nextStepOptions: [
      'Refer for Targeted Breast Ultrasound, Core Biopsy (Lab) & Breast Surgery',
      'Reassure and Review in 5 Years',
      'Refer to Orthopaedics',
      'Book Routine Chest X-Ray Only',
    ],
    correctNextStep: 'Refer for Targeted Breast Ultrasound, Core Biopsy (Lab) & Breast Surgery',
    nextStepReason: 'Triple assessment (imaging + tissue histopathology biopsy + surgical consult) confirms diagnosis and launches timely therapy.',
  },

  cc_m12: {
    caseId: 'cc_m12',
    correctUnit: 'Plain X-Ray',
    unitReason: 'A bedside mobile AP Chest X-Ray safely verifies ICU line and tube tips without transporting an unstable patient.',
    bodyPartOptions: ['Chest (Central Line Tip, Trachea & Lungs)', 'Pelvis & Hips', 'Skull & Face', 'Right Hand'],
    correctBodyPart: 'Chest (Central Line Tip, Trachea & Lungs)',
    bodyPartReason: 'Confirming line placement and ruling out iatrogenic pneumothorax requires a full chest radiograph.',
    imagingFindings: [
      { bodyPart: 'Right Internal Jugular Central Line', finding: 'Catheter tip curves unexpectedly upward into the right subclavian vein instead of the SVC.' },
      { bodyPart: 'Right Lung Apex', finding: 'Small apical pleural line indicating a mild post-procedure right pneumothorax.' },
      { bodyPart: 'Endotracheal Tube & Left Lung', finding: 'ET tube sits safely 3.5 cm above the carina; left lung clear.' },
    ],
    diagnosisOptions: [
      'Malpositioned Central Line With Small Right Pneumothorax',
      'Satisfactory SVC Line Position With Normal Lungs',
      'Right Main Bronchus ET Tube Intubation',
    ],
    correctDiagnosis: 'Malpositioned Central Line With Small Right Pneumothorax',
    diagnosisReason: 'The line tip is deflected into the subclavian vein with a new apical pneumothorax.',
    nextStepOptions: [
      'Alert ICU Doctor Immediately (Hold Line Use & Reposition / Monitor Air)',
      'Start Infusing Strong Vasopressors Through Line Immediately',
      'Leave Report Unchecked Until Next Morning',
      'Wheel Unstable Patient to Outpatient Clinic',
    ],
    correctNextStep: 'Alert ICU Doctor Immediately (Hold Line Use & Reposition / Monitor Air)',
    nextStepReason: 'Immediate verbal alert prevents dangerous drug infusion into a malpositioned vein and monitors the pneumothorax.',
  },

  cc_m13: {
    caseId: 'cc_m13',
    correctUnit: 'Ultrasound',
    unitReason: 'With severe kidney impairment (eGFR 26), non-nephrotoxic Ultrasound (or radiologist-cleared non-contrast scan) avoids iodinated contrast harm.',
    bodyPartOptions: ['Abdomen & Both Kidneys (Contrast-Free Evaluation)', 'Chest Lungs Only', 'Cervical Spine', 'Both Hands'],
    correctBodyPart: 'Abdomen & Both Kidneys (Contrast-Free Evaluation)',
    bodyPartReason: 'A diabetic patient with eGFR 26 needing abdominal evaluation requires renal-safe abdominal and kidney imaging first.',
    imagingFindings: [
      { bodyPart: 'Both Kidneys', finding: 'Slightly small echogenic kidneys with reduced cortical thickness indicating chronic kidney disease; no hydronephrosis.' },
      { bodyPart: 'Liver & Gallbladder', finding: 'Mild fatty liver echogenicity; no focal abscess or dilated bile ducts.' },
      { bodyPart: 'Contrast Safety Review', finding: 'Iodinated IV contrast withheld because eGFR is below 30 mL/min.' },
    ],
    diagnosisOptions: [
      'Chronic Renal Parenchymal Disease (High Contrast Nephropathy Risk)',
      'Acute Bilateral Obstructive Hydronephrosis',
      'Normal Healthy Kidneys Safe for Full Contrast CT',
    ],
    correctDiagnosis: 'Chronic Renal Parenchymal Disease (High Contrast Nephropathy Risk)',
    diagnosisReason: 'Small echogenic kidneys with eGFR 26 indicate chronic renal disease where iodinated contrast and Metformin carry severe risks.',
    nextStepOptions: [
      'Refer to Physician / Nephrology & Lab (Hold Metformin & Review Hydration)',
      'Proceed With Full-Dose IV Contrast CT Immediately',
      'Tell Patient to Double Metformin Tablets Tonight',
      'Refer to Orthopaedics',
    ],
    correctNextStep: 'Refer to Physician / Nephrology & Lab (Hold Metformin & Review Hydration)',
    nextStepReason: 'Medical review protects residual kidney function and prevents Metformin-associated lactic acidosis.',
  },

  cc_m14: {
    caseId: 'cc_m14',
    correctUnit: 'MRI',
    unitReason: 'Knee MRI is the definitive exam for ligament and meniscal cartilage tears once plain X-rays show normal bones.',
    bodyPartOptions: ['Injured Knee Joint (Ligaments & Menisci)', 'Lumbar Spine', 'Pelvis & Hips', 'Ankle Joint'],
    correctBodyPart: 'Injured Knee Joint (Ligaments & Menisci)',
    bodyPartReason: 'Clicking, locking, and giving way after a sports twist localize to the internal knee soft tissues.',
    imagingFindings: [
      { bodyPart: 'Anterior Cruciate Ligament (ACL)', finding: 'Complete discontinuity of ACL fibres with bright fluid gap and tibial bone bruise.' },
      { bodyPart: 'Medial Meniscus', finding: 'Oblique linear tear extending to the inferior articular surface of the posterior horn.' },
      { bodyPart: 'Joint Space & Bones', finding: 'Moderate joint haemarthrosis; no displaced tibial or femoral fracture.' },
    ],
    diagnosisOptions: [
      'Complete ACL Rupture With Medial Meniscal Tear',
      'Isolated Patellar Tendinitis (Jumper Knee)',
      'Simple Knee Osteoarthritis',
    ],
    correctDiagnosis: 'Complete ACL Rupture With Medial Meniscal Tear',
    diagnosisReason: 'Disrupted ACL fibres with bone bruising and a posterior horn meniscal tear explain the locking and instability.',
    nextStepOptions: [
      'Refer to Orthopaedics / Sports Medicine & Physiotherapy',
      'Refer to Gynaecology',
      'Refer for Urgent Brain CT',
      'Advise Competitive Sprinting Tomorrow',
    ],
    correctNextStep: 'Refer to Orthopaedics / Sports Medicine & Physiotherapy',
    nextStepReason: 'Orthopaedic sports specialists plan knee bracing, rehabilitation, or arthroscopic ligament/meniscal repair.',
  },

  cc_m15: {
    caseId: 'cc_m15',
    correctUnit: 'Plain X-Ray',
    unitReason: 'AP and lateral neck-to-abdomen plain radiographs immediately localize a swallowed metallic object and distinguish coins from dangerous batteries.',
    bodyPartOptions: ['Neck, Chest & Upper Abdomen (Nose to Bottom)', 'Brain & Skull Only', 'Lower Limbs', 'Lumbar Spine Only'],
    correctBodyPart: 'Neck, Chest & Upper Abdomen (Nose to Bottom)',
    bodyPartReason: 'Swallowed foreign bodies can lodge anywhere from pharynx to stomach, requiring full upper tract coverage.',
    imagingFindings: [
      { bodyPart: 'Upper Oesophagus (AP View)', finding: 'Round metallic disc showing a distinct concentric "double-ring / halo" edge.' },
      { bodyPart: 'Lateral Neck / Chest View', finding: 'Object lies posterior to the trachea with a clear "step-off" rim profile.' },
      { bodyPart: 'Lungs & Stomach', finding: 'Lungs clear; no second metallic object in the stomach.' },
    ],
    diagnosisOptions: [
      'Impacted Oesophageal Button Battery (Burn Emergency)',
      'Simple Smooth Metal Coin in Oesophagus',
      'Tracheal Airway Foreign Body',
    ],
    correctDiagnosis: 'Impacted Oesophageal Button Battery (Burn Emergency)',
    diagnosisReason: 'The concentric double-ring halo on AP and step-off edge on lateral confirm a button battery, not a plain coin.',
    nextStepOptions: [
      'Emergency Paediatric Surgery / ENT Referral (Remove Within 2 Hours — Keep NPO)',
      'Send Child Home to Pass It in Stool Next Week',
      'Feed Thick Bread to Push It Down',
      'Book Outpatient MRI Next Month',
    ],
    correctNextStep: 'Emergency Paediatric Surgery / ENT Referral (Remove Within 2 Hours — Keep NPO)',
    nextStepReason: 'Oesophageal button batteries cause alkaline tissue burns and perforation within 2 hours, demanding emergency endoscopy.',
  },

  // =========================================================================
  // DIFFICULT CASES (cc_d1 .. cc_d15)
  // =========================================================================
  cc_d1: {
    caseId: 'cc_d1',
    correctUnit: 'CT',
    unitReason: 'Immediate non-contrast Brain CT is mandatory for rapid neurological crash and blown pupil after head trauma.',
    bodyPartOptions: ['Brain & Skull Vault (Non-Contrast Head)', 'Chest & Ribs', 'Abdomen', 'Pelvis'],
    correctBodyPart: 'Brain & Skull Vault (Non-Contrast Head)',
    bodyPartReason: 'A lucid interval followed by drowsiness and an unequal pupil signals expanding intracranial haematoma.',
    imagingFindings: [
      { bodyPart: 'Right Temporal Extra-Axial Space', finding: 'Bright white biconvex (lens-shaped) blood collection bounded by cranial sutures.' },
      { bodyPart: 'Brain Parenchyma & Midline', finding: 'Significant 9 mm leftward midline shift with early right uncal compression.' },
      { bodyPart: 'Right Temporal Bone', finding: 'Linear non-depressed temporal skull fracture crossing the middle meningeal groove.' },
    ],
    diagnosisOptions: [
      'Acute Epidural Haematoma (EDH) With Herniation',
      'Acute Subdural Haematoma (SDH)',
      'Subarachnoid Haemorrhage (SAH)',
    ],
    correctDiagnosis: 'Acute Epidural Haematoma (EDH) With Herniation',
    diagnosisReason: 'A biconvex lens-shaped bleed beneath a temporal fracture after a lucid interval is classic arterial EDH.',
    nextStepOptions: [
      'Emergency Neurosurgery Referral for Immediate Craniotomy Evacuation',
      'Perform Lumbar Puncture First',
      'Observe in Outpatient Waiting Area',
      'Book Routine Brain MRI Next Week',
    ],
    correctNextStep: 'Emergency Neurosurgery Referral for Immediate Craniotomy Evacuation',
    nextStepReason: 'Rapid arterial brain compression is fatal within hours unless neurosurgery evacuates the clot urgently.',
  },

  cc_d2: {
    caseId: 'cc_d2',
    correctUnit: 'MRI',
    unitReason: 'Emergency Lumbosacral Spine MRI is the only definitive exam to visualize spinal cord and cauda equina nerve compression.',
    bodyPartOptions: ['Lumbosacral Spine (L1–Sacrum)', 'Cervical Spine Only', 'Pelvic Ovaries', 'Both Knees'],
    correctBodyPart: 'Lumbosacral Spine (L1–Sacrum)',
    bodyPartReason: 'Bilateral leg weakness, saddle numbness, and urinary retention localize directly to the cauda equina nerve roots.',
    imagingFindings: [
      { bodyPart: 'L4–L5 Intervertebral Disc', finding: 'Massive central posterior disc extrusion filling over 80% of the spinal canal.' },
      { bodyPart: 'Cauda Equina Nerve Roots', finding: 'Severe crowding and effacement of CSF around the descending nerve bundle.' },
      { bodyPart: 'Vertebral Bodies', finding: 'Normal alignment with no bony destruction or vertebral collapse.' },
    ],
    diagnosisOptions: [
      'Acute Cauda Equina Syndrome (Massive Disc Herniation)',
      'Lumbar Spinal Stenosis (Mild Chronic)',
      'Spinal Tuberculosis (Pott Disease)',
    ],
    correctDiagnosis: 'Acute Cauda Equina Syndrome (Massive Disc Herniation)',
    diagnosisReason: 'A massive central L4–L5 disc extrusion compressing the cauda equina matches saddle anaesthesia and urinary retention.',
    nextStepOptions: [
      'Emergency Spine / Neurosurgery Referral for Urgent Decompression',
      'Start Routine Physiotherapy for 6 Weeks',
      'Refer to Gynaecology',
      'Discharge With Muscle Relaxants',
    ],
    correctNextStep: 'Emergency Spine / Neurosurgery Referral for Urgent Decompression',
    nextStepReason: 'Surgical decompression within 24–48 hours is critical to prevent permanent paralysis and permanent bladder loss.',
  },

  cc_d3: {
    caseId: 'cc_d3',
    correctUnit: 'MRI',
    unitReason: 'Thoracolumbar Spine MRI best demonstrates vertebral infection, disc destruction, and paraspinal cold abscesses compressing the cord.',
    bodyPartOptions: ['Thoracolumbar Spine (T6–L3)', 'Cervical Neck Soft Tissues', 'Pelvis & Hips', 'Both Shoulders'],
    correctBodyPart: 'Thoracolumbar Spine (T6–L3)',
    bodyPartReason: 'Mid-back gibbus deformity with leg tingling localizes to the lower thoracic/upper lumbar spine.',
    imagingFindings: [
      { bodyPart: 'T10–T11 Vertebral Bodies & Disc', finding: 'Anterior wedging and destruction of two adjacent vertebrae with narrowed disc space.' },
      { bodyPart: 'Paraspinal & Epidural Space', finding: 'Smooth rim-enhancing cold abscess tracking beneath the anterior longitudinal ligament into the canal.' },
      { bodyPart: 'Spinal Cord', finding: 'Focal cord compression with mild T2 hyperintense oedema.' },
    ],
    diagnosisOptions: [
      'Spinal Tuberculosis (Pott Disease)',
      'Metastatic Spinal Tumour (Spares Disc)',
      'Simple Osteoporotic Compression Fracture',
    ],
    correctDiagnosis: 'Spinal Tuberculosis (Pott Disease)',
    diagnosisReason: 'Adjacent vertebral wedging, disc involvement, and subligamentous paraspinal abscess with gibbus confirm Pott disease.',
    nextStepOptions: [
      'Refer to Spine Surgery, TB Clinic & Lab (Chest X-Ray + Biopsy/GeneXpert)',
      'Perform Vigorous Chiropractic Back Manipulation',
      'Discharge With Pain Balm Only',
      'Refer to ENT Clinic',
    ],
    correctNextStep: 'Refer to Spine Surgery, TB Clinic & Lab (Chest X-Ray + Biopsy/GeneXpert)',
    nextStepReason: 'Multi-drug anti-TB therapy and spine stabilization protect the spinal cord from irreversible paraplegia.',
  },

  cc_d4: {
    caseId: 'cc_d4',
    correctUnit: 'Plain X-Ray',
    unitReason: 'After emergency bedside decompression stabilizes the patient, a portable Chest X-Ray confirms lung re-expansion and tube position.',
    bodyPartOptions: ['Chest (Airway, Mediastinum & Right Pleura — Post-Decompression)', 'Abdomen & Pelvis', 'Brain & Skull', 'Lumbar Spine'],
    correctBodyPart: 'Chest (Airway, Mediastinum & Right Pleura — Post-Decompression)',
    bodyPartReason: 'Stabbed chest with bulging neck veins, shock, and deviated trachea is a life-threatening thoracic emergency.',
    imagingFindings: [
      { bodyPart: 'Clinical Emergency Priority', finding: 'Immediate bedside needle decompression performed FIRST by trauma doctor before imaging.' },
      { bodyPart: 'Right Hemithorax (Post-Tube Film)', finding: 'Intercostal chest drain well sited; right lung re-expanding with small residual apical rim.' },
      { bodyPart: 'Mediastinum & Trachea', finding: 'Trachea and heart have returned cleanly to the midline.' },
    ],
    diagnosisOptions: [
      'Right Tension Pneumothorax (Decompressed)',
      'Simple Uncomplicated Pneumothorax',
      'Massive Haemothorax Without Air',
    ],
    correctDiagnosis: 'Right Tension Pneumothorax (Decompressed)',
    diagnosisReason: 'Shock, distended neck veins, and contralateral tracheal deviation define tension pneumothorax.',
    nextStepOptions: [
      'Urgent Trauma / Cardiothoracic Admission (Underwater Seal Drain & O2)',
      'Delay Resuscitation Next Time for Standing PA Film First',
      'Send Patient to Outpatient Physiotherapy',
      'Remove Chest Tube Immediately in X-Ray Room',
    ],
    correctNextStep: 'Urgent Trauma / Cardiothoracic Admission (Underwater Seal Drain & O2)',
    nextStepReason: 'Continuous underwater seal drainage, oxygen, and trauma monitoring safeguard against re-collapse or hidden bleeding.',
  },

  cc_d5: {
    caseId: 'cc_d5',
    correctUnit: 'Ultrasound',
    unitReason: 'Gentle transabdominal obstetric ultrasound safely maps placental location in late-pregnancy bleeding without disturbing the cervix.',
    bodyPartOptions: ['Gravid Uterus, Placenta & Internal Cervical Os', 'Upper Liver & Gallbladder', 'Thoracic Lungs', 'Lumbar Spine'],
    correctBodyPart: 'Gravid Uterus, Placenta & Internal Cervical Os',
    bodyPartReason: 'Painless bright red third-trimester bleeding demands immediate visualization of the placenta relative to the cervix.',
    imagingFindings: [
      { bodyPart: 'Placental Location', finding: 'Low-lying posterior placenta completely covering the internal cervical os.' },
      { bodyPart: 'Retroplacental Space', finding: 'No large retroplacental blood clot (abruption) seen.' },
      { bodyPart: 'Foetus (32 Weeks)', finding: 'Single live foetus in breech lie with normal cardiac activity.' },
    ],
    diagnosisOptions: [
      'Complete Placenta Previa',
      'Placental Abruption (Premature Separation)',
      'Cervical Polyp Bleeding',
    ],
    correctDiagnosis: 'Complete Placenta Previa',
    diagnosisReason: 'Placental tissue completely overlying the internal cervical os with painless bleeding confirms complete placenta previa.',
    nextStepOptions: [
      'Urgent Obstetrics Referral (NO Digital Vaginal Exam — Plan Safe Delivery)',
      'Perform Deep Digital Vaginal Examination Now',
      'Refer for Pelvic X-Ray',
      'Discharge Home Without Obstetric Review',
    ],
    correctNextStep: 'Urgent Obstetrics Referral (NO Digital Vaginal Exam — Plan Safe Delivery)',
    nextStepReason: 'Obstetric monitoring, blood readiness, and planned Caesarean delivery avoid catastrophic haemorrhage.',
  },

  cc_d6: {
    caseId: 'cc_d6',
    correctUnit: 'CT',
    unitReason: 'CT Pulmonary Angiography (CTPA) with timed IV contrast is the diagnostic gold standard for acute pulmonary embolism.',
    bodyPartOptions: ['Chest & Pulmonary Arteries (CTPA)', 'Brain & Circle of Willis', 'Abdomen & Pelvis', 'Cervical Spine'],
    correctBodyPart: 'Chest & Pulmonary Arteries (CTPA)',
    bodyPartReason: 'Post-C-section sudden dyspnoea, tachycardia, and pleuritic chest pain strongly indicate lung arterial clots.',
    imagingFindings: [
      { bodyPart: 'Main & Right Pulmonary Arteries', finding: 'Large dark intraluminal filling defect straddling the main bifurcation ("saddle embolus").' },
      { bodyPart: 'Right Heart Ventricle', finding: 'Dilated right ventricle with straightening of the interventricular septum (RV strain).' },
      { bodyPart: 'Lung Parenchyma', finding: 'Small wedge-shaped peripheral infarct in the right lower lobe.' },
    ],
    diagnosisOptions: [
      'Acute Pulmonary Embolism (PE) With RV Strain',
      'Post-Operative Lobar Pneumonia',
      'Left-Sided Heart Failure Oedema',
    ],
    correctDiagnosis: 'Acute Pulmonary Embolism (PE) With RV Strain',
    diagnosisReason: 'Intraluminal filling defects within the contrast-filled pulmonary arteries directly confirm acute pulmonary embolism.',
    nextStepOptions: [
      'Emergency Medicine / ICU Referral (Anticoagulation & Thrombolysis Review)',
      'Refer to Orthopaedics',
      'Schedule Routine Outpatient Check in 2 Weeks',
      'Stop All Blood Thinners Permanently',
    ],
    correctNextStep: 'Emergency Medicine / ICU Referral (Anticoagulation & Thrombolysis Review)',
    nextStepReason: 'PE with right ventricular strain carries high sudden-death risk and requires immediate anticoagulation and close ICU care.',
  },

  cc_d7: {
    caseId: 'cc_d7',
    correctUnit: 'Plain X-Ray',
    unitReason: 'Only AFTER airway doctors are beside the child in upright posture is a portable lateral neck X-ray taken if diagnosis stays uncertain.',
    bodyPartOptions: ['Soft-Tissue Lateral Neck (Upright With Airway Team)', 'Supine Abdomen', 'Pelvis & Hips', 'Lumbar Spine'],
    correctBodyPart: 'Soft-Tissue Lateral Neck (Upright With Airway Team)',
    bodyPartReason: 'Tripod leaning, drooling, fever, and stridor localize directly to the supraglottic airway in the neck.',
    imagingFindings: [
      { bodyPart: 'Epiglottis & Aryepiglottic Folds', finding: 'Markedly swollen rounded epiglottis creating the classic "thumbprint sign".' },
      { bodyPart: 'Vallecula & Airway', finding: 'Obliterated vallecula with severely narrowed supraglottic airway.' },
      { bodyPart: 'Subglottic Trachea', finding: 'Normal subglottic calibre (no croup steeple narrowing).' },
    ],
    diagnosisOptions: [
      'Acute Epiglottitis (Supraglottic Airway Emergency)',
      'Viral Croup (Laryngotracheobronchitis)',
      'Retropharyngeal Lymphadenitis',
    ],
    correctDiagnosis: 'Acute Epiglottitis (Supraglottic Airway Emergency)',
    diagnosisReason: 'A thumbprint-swollen epiglottis with tripod posture and drooling confirms acute epiglottitis.',
    nextStepOptions: [
      'Emergency ENT / Anaesthesia Airway Protection (Keep Upright & Calm + IV Antibiotics)',
      'Force Child Flat Supine for Extra Views',
      'Examine Throat With Tongue Depressor Alone',
      'Send Home With Steam Inhalation',
    ],
    correctNextStep: 'Emergency ENT / Anaesthesia Airway Protection (Keep Upright & Calm + IV Antibiotics)',
    nextStepReason: 'Controlled airway intubation in theatre and IV antibiotics prevent sudden total airway occlusion.',
  },

  cc_d8: {
    caseId: 'cc_d8',
    correctUnit: 'CT',
    unitReason: 'Power-injector contrast extravasation is a CT-suite procedural emergency requiring immediate pump halt and limb assessment.',
    bodyPartOptions: ['Injected Elbow / Forearm Soft Tissues & Pulses', 'Brain Parenchyma', 'Chest Lungs', 'Pelvis'],
    correctBodyPart: 'Injected Elbow / Forearm Soft Tissues & Pulses',
    bodyPartReason: 'Sudden burning pain and swelling around the elbow cannula require immediate inspection of the forearm skin and pulses.',
    imagingFindings: [
      { bodyPart: 'Antecubital Fossa / Forearm', finding: 'Tense 7 cm subcutaneous swelling with pale overlying skin after ~55 mL contrast leak.' },
      { bodyPart: 'Distal Neurovascular Check', finding: 'Radial pulse palpable but weak; patient notes tingling in fingers.' },
      { bodyPart: 'CT Injector Status', finding: 'Power injection halted instantly and estimated leaked volume documented.' },
    ],
    diagnosisOptions: [
      'Large-Volume Contrast Extravasation (Compartment Risk)',
      'Normal High-Flow Venous Contrast Flush',
      'Superficial Skin Bruising Only',
    ],
    correctDiagnosis: 'Large-Volume Contrast Extravasation (Compartment Risk)',
    diagnosisReason: 'Tense painful swelling >50 mL with finger tingling signals serious tissue extravasation risking compartment syndrome.',
    nextStepOptions: [
      'Elevate Arm, Mark Border & Urgent Doctor / Plastic Surgery Review',
      'Massage Swelling Hard & Resume Power Injection',
      'Wrap Elastic Bandage Tightly Around Forearm',
      'Discharge Immediately Without Documentation',
    ],
    correctNextStep: 'Elevate Arm, Mark Border & Urgent Doctor / Plastic Surgery Review',
    nextStepReason: 'Prompt surgical evaluation, limb elevation, and serial neurovascular checks prevent skin necrosis or compartment syndrome.',
  },

  cc_d9: {
    caseId: 'cc_d9',
    correctUnit: 'MRI',
    unitReason: 'A Non-Contrast Liver MRI (diffusion & T1/T2 sequences) safely evaluates the liver in dialysis patients without risky gadolinium.',
    bodyPartOptions: ['Liver & Upper Abdomen (Non-Contrast MRI Protocol)', 'Both Ankles', 'Cervical Spine', 'Chest Ribs'],
    correctBodyPart: 'Liver & Upper Abdomen (Non-Contrast MRI Protocol)',
    bodyPartReason: 'Evaluating the liver safely in end-stage kidney failure (eGFR 9) relies on gadolinium-free MRI sequences.',
    imagingFindings: [
      { bodyPart: 'Liver Segments (Non-Contrast T2 / DWI)', finding: 'Single well-defined 2.4 cm bright T2 lesion showing classic benign cyst/haemangioma features.' },
      { bodyPart: 'Biliary Tree & Portal Vein', finding: 'Normal bile ducts and patent portal flow without requiring IV gadolinium.' },
      { bodyPart: 'Renal Safety Protocol', finding: 'Standard linear gadolinium withheld due to eGFR 9 (NSF prevention).' },
    ],
    diagnosisOptions: [
      'Benign Hepatic Lesion Safely Assessed Without Gadolinium (NSF Risk Avoided)',
      'Safe Candidate for Double-Dose Linear Gadolinium',
      'Acute Gallbladder Empyema',
    ],
    correctDiagnosis: 'Benign Hepatic Lesion Safely Assessed Without Gadolinium (NSF Risk Avoided)',
    diagnosisReason: 'Non-contrast MRI characterizes the benign liver lesion while preventing fatal Nephrogenic Systemic Fibrosis (NSF).',
    nextStepOptions: [
      'Send Non-Contrast Report to Radiologist & Nephrology Team',
      'Inject Full Linear Gadolinium Dose Anyway',
      'Switch Immediately to High-Dose Iodine CT Contrast',
      'Refer to Orthopaedics',
    ],
    correctNextStep: 'Send Non-Contrast Report to Radiologist & Nephrology Team',
    nextStepReason: 'Coordinating with radiology and nephrology ensures safe follow-up for dialysis patients.',
  },

  cc_d10: {
    caseId: 'cc_d10',
    correctUnit: 'Plain X-Ray',
    unitReason: 'Adding a second orthogonal plain view (Scapular Y or Axial Shoulder X-Ray) immediately exposes posterior dislocations hidden on AP.',
    bodyPartOptions: ['Right Shoulder (AP + Scapular Y / Axial Views)', 'Right Elbow Joint', 'Cervical Spine', 'Chest Ribs'],
    correctBodyPart: 'Right Shoulder (AP + Scapular Y / Axial Views)',
    bodyPartReason: 'An internally locked arm after seizure or electric shock mandates orthogonal two-view shoulder imaging.',
    imagingFindings: [
      { bodyPart: 'AP Shoulder View', finding: 'Symmetric rounded "lightbulb sign" of the internally rotated humeral head with widened joint rim.' },
      { bodyPart: 'Scapular Y / Axial View', finding: 'Humeral head displaced cleanly posterior to the glenoid fossa.' },
      { bodyPart: 'Humeral Head Anterior Margin', finding: 'Small impaction crease (reverse Hill-Sachs lesion) noted.' },
    ],
    diagnosisOptions: [
      'Posterior Shoulder Dislocation',
      'Anterior Shoulder Dislocation',
      'Normal Shoulder With Muscle Stiffness',
    ],
    correctDiagnosis: 'Posterior Shoulder Dislocation',
    diagnosisReason: 'The lightbulb sign on AP confirmed by posterior displacement on Scapular Y view proves posterior dislocation.',
    nextStepOptions: [
      'Urgent Orthopaedic Referral for Closed Reduction & Follow-Up CT/Review',
      'Discharge Patient Because Front AP Looked Nearly Normal',
      'Force Arm Outward Violently in X-Ray Room',
      'Refer to Gynaecology',
    ],
    correctNextStep: 'Urgent Orthopaedic Referral for Closed Reduction & Follow-Up CT/Review',
    nextStepReason: 'Early orthopaedic reduction under analgesia prevents chronic locked dislocation and humeral head damage.',
  },

  cc_d11: {
    caseId: 'cc_d11',
    correctUnit: 'Plain X-Ray',
    unitReason: 'AP and lateral tibia-fibula plain radiographs are the standard first exam for chronic discharging bone infection.',
    bodyPartOptions: ['Tibia & Fibula (Affected Shin & Adjacent Joints)', 'Chest Lungs', 'Pelvis & Hips', 'Skull'],
    correctBodyPart: 'Tibia & Fibula (Affected Shin & Adjacent Joints)',
    bodyPartReason: 'Months of throbbing shin pain with a pus-draining sinus directly target the underlying tibial shaft.',
    imagingFindings: [
      { bodyPart: 'Tibial Diaphysis (Medullary Cavity)', finding: 'Dense dead bone fragment (sequestrum) surrounded by thick irregular reactive new bone (involucrum).' },
      { bodyPart: 'Anterior Tibial Cortex', finding: 'Cortical tunnel (cloaca) tracking outward toward the draining skin sinus.' },
      { bodyPart: 'Adjacent Soft Tissues', finding: 'Localized soft-tissue swelling around the wound tract.' },
    ],
    diagnosisOptions: [
      'Chronic Osteomyelitis With Sequestrum',
      'Healing Simple Tibial Stress Fracture',
      'Primary Bone Sarcoma (Osteosarcoma)',
    ],
    correctDiagnosis: 'Chronic Osteomyelitis With Sequestrum',
    diagnosisReason: 'A sequestrum encased by involucrum with a cloaca and draining sinus is diagnostic of chronic osteomyelitis.',
    nextStepOptions: [
      'Refer to Orthopaedics, Lab (Pus Culture/ESR) & Consider MRI Mapping',
      'Apply Warm Herbal Poultice and Discharge',
      'Refer to Gynaecology',
      'Skip Infection-Control Cleaning of Detector',
    ],
    correctNextStep: 'Refer to Orthopaedics, Lab (Pus Culture/ESR) & Consider MRI Mapping',
    nextStepReason: 'Orthopaedic surgical debridement (sequestrectomy) plus culture-guided antibiotics clear chronic bone infection.',
  },

  cc_d12: {
    caseId: 'cc_d12',
    correctUnit: 'MRI',
    unitReason: 'Thermal radiofrequency (RF) loop burns are an MRI-specific safety hazard managed inside the MRI unit before starting sequences.',
    bodyPartOptions: ['Patient Skin Contact Points & MRI Cables (Pre-Scan Check)', 'Chest Lungs Only', 'Abdominal Liver', 'Dental Jaw'],
    correctBodyPart: 'Patient Skin Contact Points & MRI Cables (Pre-Scan Check)',
    bodyPartReason: 'Touching bare thighs, clasped hands, and coiled wires create dangerous conductive heating loops inside the 3T bore.',
    imagingFindings: [
      { bodyPart: 'Thighs & Clasped Hands', finding: 'Bare skin-to-skin contact forming closed conductive RF loops.' },
      { bodyPart: 'Lower Calf Monitor Wires', finding: 'Coiled cable resting directly against bare skin inside the magnet bore.' },
      { bodyPart: 'Safety Intervention', finding: 'Scan paused before RF transmit; foam pads placed and MRI-safe cables straightened.' },
    ],
    diagnosisOptions: [
      'High Risk of MRI RF Thermal Skin Burn (Prevented)',
      'Normal Safe High-Field MRI Positioning',
      'Allergic Reaction to Foam Padding',
    ],
    correctDiagnosis: 'High Risk of MRI RF Thermal Skin Burn (Prevented)',
    diagnosisReason: 'Skin-to-skin loops and coiled cables concentrate RF currents and cause rapid third-degree MRI burns.',
    nextStepOptions: [
      'Pad Touching Skin, Straighten MRI-Safe Cables, Give Squeeze Ball & Proceed Safely',
      'Start High-SAR Sequence Immediately Without Repositioning',
      'Place Wet Towel Over Coiled Wires',
      'Cancel All Future Medical Care',
    ],
    correctNextStep: 'Pad Touching Skin, Straighten MRI-Safe Cables, Give Squeeze Ball & Proceed Safely',
    nextStepReason: 'Foam insulation, uncrossed limbs, straight MRI-conditional cables, and a patient alert ball make scanning safe.',
  },

  cc_d13: {
    caseId: 'cc_d13',
    correctUnit: 'Plain X-Ray',
    unitReason: 'A left lateral decubitus horizontal-beam abdominal X-ray safely detects free air when a sick typhoid patient cannot stand.',
    bodyPartOptions: ['Abdomen (Left Lateral Decubitus Horizontal Beam)', 'Standing Erect Chest (Unsupported)', 'Cervical Spine', 'Both Knees'],
    correctBodyPart: 'Abdomen (Left Lateral Decubitus Horizontal Beam)',
    bodyPartReason: 'Lying left-side-down for 10 minutes lets free gas float neatly above the smooth right liver border.',
    imagingFindings: [
      { bodyPart: 'Right Lateral Liver Edge (Non-Dependent Side)', finding: 'Sharp dark band of free air collecting cleanly between the liver surface and abdominal wall.' },
      { bodyPart: 'Bowel Loops', finding: 'Double-wall (Rigler) sign visible on initial supine view with mild ileus.' },
      { bodyPart: 'Patient Stability', finding: 'Patient remained safely recumbent without fainting or hypotension.' },
    ],
    diagnosisOptions: [
      'Typhoid Ileal Perforation (Pneumoperitoneum)',
      'Simple Constipation With Trapped Colonic Gas',
      'Uncomplicated Viral Gastroenteritis',
    ],
    correctDiagnosis: 'Typhoid Ileal Perforation (Pneumoperitoneum)',
    diagnosisReason: 'Free gas layering over the right liver border on left lateral decubitus confirms typhoid bowel perforation.',
    nextStepOptions: [
      'Emergency Surgical Referral (IV Fluids, Antibiotics & Laparotomy)',
      'Order Oral Barium Enema Study',
      'Force Weak Patient to Stand for Repeat X-Ray',
      'Discharge With Oral Rehydration Only',
    ],
    correctNextStep: 'Emergency Surgical Referral (IV Fluids, Antibiotics & Laparotomy)',
    nextStepReason: 'Typhoid perforation demands urgent surgical repair, peritoneal washout, and broad-spectrum IV antibiotics.',
  },

  cc_d14: {
    caseId: 'cc_d14',
    correctUnit: 'Ultrasound',
    unitReason: 'Immediate Scrotal Colour Doppler Ultrasound is the fastest, radiation-free exam to check testicular blood supply.',
    bodyPartOptions: ['Both Testes & Spermatic Cords (Scrotal Doppler)', 'Pelvic Bones', 'Lumbar Spine', 'Chest & Heart'],
    correctBodyPart: 'Both Testes & Spermatic Cords (Scrotal Doppler)',
    bodyPartReason: 'Sudden severe testicular pain waking a young man from sleep requires urgent bilateral Doppler comparison.',
    imagingFindings: [
      { bodyPart: 'Affected Testis (Colour & Spectral Doppler)', finding: 'Enlarged swollen testis with COMPLETELY ABSENT internal arterial and venous blood flow.' },
      { bodyPart: 'Spermatic Cord', finding: 'Coiled "whirlpool sign" just superior to the affected testis.' },
      { bodyPart: 'Contralateral Testis', finding: 'Normal size, echotexture, and brisk internal Doppler perfusion.' },
    ],
    diagnosisOptions: [
      'Acute Testicular Torsion (6-Hour Salvage Window)',
      'Acute Epididymo-Orchitis (Increased Flow)',
      'Simple Hydrocele With Normal Flow',
    ],
    correctDiagnosis: 'Acute Testicular Torsion (6-Hour Salvage Window)',
    diagnosisReason: 'Absent intratesticular Doppler flow with a twisted spermatic cord whirlpool confirms acute torsion (infection shows high flow).',
    nextStepOptions: [
      'Emergency Urology / Surgical Referral for Immediate Detorsion Theatre',
      'Prescribe Antibiotics and Review in 1 Week',
      'Refer for Pelvic X-Ray',
      'Apply Ice Pack and Send Home',
    ],
    correctNextStep: 'Emergency Urology / Surgical Referral for Immediate Detorsion Theatre',
    nextStepReason: 'Surgical detorsion and orchidopexy within 6 hours maximize the chance of saving the testis.',
  },

  cc_d15: {
    caseId: 'cc_d15',
    correctUnit: 'CT',
    unitReason: 'Urgent Non-Contrast Brain CT (followed by CT Angiogram) is the immediate first exam for thunderclap headache.',
    bodyPartOptions: ['Brain & Basal Cisterns (Non-Contrast Head)', 'Paranasal Sinuses Only', 'Cervical Soft Tissues', 'Chest Lungs'],
    correctBodyPart: 'Brain & Basal Cisterns (Non-Contrast Head)',
    bodyPartReason: 'Sudden explosive worst-ever headache with stiff neck and photophobia demands urgent evaluation for subarachnoid blood.',
    imagingFindings: [
      { bodyPart: 'Basal Cisterns & Sylvian Fissures', finding: 'Bright white "star-shaped" hyperdense blood filling the suprasellar cistern and bilateral Sylvian fissures.' },
      { bodyPart: 'Ventricular System', finding: 'Mild enlargement of the temporal horns suggesting early acute hydrocephalus.' },
      { bodyPart: 'Brain Parenchyma', finding: 'No large focal intraparenchymal haematoma or skull fracture.' },
    ],
    diagnosisOptions: [
      'Acute Subarachnoid Haemorrhage (Ruptured Aneurysm)',
      'Acute Bacterial Meningitis',
      'Severe Classic Migraine Aura',
    ],
    correctDiagnosis: 'Acute Subarachnoid Haemorrhage (Ruptured Aneurysm)',
    diagnosisReason: 'Hyperdense star-shaped blood filling the basal cisterns on non-contrast CT confirms acute subarachnoid haemorrhage.',
    nextStepOptions: [
      'Emergency Neurosurgery Referral & CT Angiogram (Find Aneurysm)',
      'Give Migraine Tablets and Discharge Home',
      'Refer to Ophthalmology for Glasses',
      'Book Routine Skull X-Ray Tomorrow',
    ],
    correctNextStep: 'Emergency Neurosurgery Referral & CT Angiogram (Find Aneurysm)',
    nextStepReason: 'CT angiography locates the ruptured cerebral aneurysm so neurosurgery can coil or clip it before fatal re-bleeding.',
  },
};

export interface ResolvedClinicalTriageCardFlow {
  caseId: string;
  patientName: string;
  patientAge: number;
  patientSex: 'male' | 'female';
  avatarKey: ClinicalCaseItem['avatarKey'];
  category: string;
  presentation: string;
  points: number;
  explanation: string;
  // Step 1: Radiology Unit
  correctUnit: RadiologyUnit;
  unitReason: string;
  // Step 2: Body Part(s) of Interest
  bodyPartOptions: string[];
  correctBodyPart: string;
  bodyPartReason: string;
  // Step 3: Imaging Findings Card
  imagingFindings: BodyPartFinding[];
  // Step 4: Possible Diagnosis (exact 3 confusing options)
  diagnosisOptions: string[];
  correctDiagnosis: string;
  diagnosisReason: string;
  // Step 5: Clinical Next Step
  nextStepOptions: string[];
  correctNextStep: string;
  nextStepReason: string;
}

export function resolveClinicalTriageCardFlow(
  item: ClinicalCaseItem,
  seedStr: string
): ResolvedClinicalTriageCardFlow {
  const flow = CLINICAL_TRIAGE_FLOW_MAP[item.id];
  const nameIdx = item.nameVariants.length
    ? Math.abs(
        seedStr.split('').reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) | 0, 7)
      ) % item.nameVariants.length
    : 0;
  const patientName = item.nameVariants[nameIdx] || item.patientName;

  if (!flow) {
    // Safe fallback if a future case is added without an explicit map entry
    const diagPool = item.pathologyOptions.slice(0, 3);
    return {
      caseId: item.id,
      patientName,
      patientAge: item.patientAge,
      patientSex: item.patientSex,
      avatarKey: item.avatarKey,
      category: item.category,
      presentation: item.presentation,
      points: item.points,
      explanation: item.explanation,
      correctUnit: 'Plain X-Ray',
      unitReason: item.explanation,
      bodyPartOptions: shuffleCaseOptions(item.modalityOptions, `${item.id}_bp_${seedStr}`),
      correctBodyPart: item.correctModality,
      bodyPartReason: item.explanation,
      imagingFindings: [
        { bodyPart: item.correctModality, finding: item.explanation },
      ],
      diagnosisOptions: shuffleCaseOptions(diagPool, `${item.id}_dx_${seedStr}`),
      correctDiagnosis: item.correctPathology,
      diagnosisReason: item.explanation,
      nextStepOptions: shuffleCaseOptions(item.careOptions, `${item.id}_ns_${seedStr}`),
      correctNextStep: item.correctCare,
      nextStepReason: item.explanation,
    };
  }

  return {
    caseId: item.id,
    patientName,
    patientAge: item.patientAge,
    patientSex: item.patientSex,
    avatarKey: item.avatarKey,
    category: item.category,
    presentation: item.presentation,
    points: item.points,
    explanation: item.explanation,
    correctUnit: flow.correctUnit,
    unitReason: flow.unitReason,
    bodyPartOptions: shuffleCaseOptions(flow.bodyPartOptions, `${item.id}_bp_${seedStr}`),
    correctBodyPart: flow.correctBodyPart,
    bodyPartReason: flow.bodyPartReason,
    imagingFindings: flow.imagingFindings,
    diagnosisOptions: shuffleCaseOptions([...flow.diagnosisOptions], `${item.id}_dx_${seedStr}`),
    correctDiagnosis: flow.correctDiagnosis,
    diagnosisReason: flow.diagnosisReason,
    nextStepOptions: shuffleCaseOptions(flow.nextStepOptions, `${item.id}_ns_${seedStr}`),
    correctNextStep: flow.correctNextStep,
    nextStepReason: flow.nextStepReason,
  };
}
