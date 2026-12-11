import PatientProfile from '../models/PatientProfile.js';
import MedicalCondition from '../models/MedicalCondition.js';
import Allergy from '../models/Allergy.js';
import Prescription from '../models/Prescription.js';
import Consultation from '../models/Consultation.js';
import LabReport from '../models/LabReport.js';
import MedicalHistory from '../models/MedicalHistory.js';
import HealthMeasurement from '../models/HealthMeasurement.js';
import { callGeminiJSON, callCloudVisionOCR, getGcpStatus } from '../services/gcpService.js';
import { getCloudSqlStatus } from '../services/cloudSqlService.js';

const resolvePatientProfile = async (patientId, user) => {
  if (patientId === 'me' && user.role === 'patient') {
    return PatientProfile.findOne({ user: user._id });
  }
  if (patientId.startsWith('MV-PAT-')) {
    return PatientProfile.findOne({ patientId: patientId.toUpperCase() });
  }
  return PatientProfile.findById(patientId);
};

// @desc    Generate structured clinical summary from patient's documented records (powered by Google Gemini AI with fallback)
// @route   POST /api/ai/summarize-history/:patientId
export const summarizeHistory = async (req, res, next) => {
  try {
    const { patientId } = req.params;
    const patient = await resolvePatientProfile(patientId, req.user);

    if (!patient) {
      return res.status(404).json({ success: false, message: 'Patient not found.' });
    }

    const [conditions, allergies, prescriptions, consultations, history, reports] = await Promise.all([
      MedicalCondition.find({ patient: patient._id }),
      Allergy.find({ patient: patient._id }),
      Prescription.find({ patient: patient._id }),
      Consultation.find({ patient: patient._id, status: 'completed' }).sort({ date: -1 }).limit(5),
      MedicalHistory.findOne({ patient: patient._id }),
      LabReport.find({ patient: patient._id }).sort({ testDate: -1 }).limit(5),
    ]);

    const activeConditionsList = conditions
      .filter((c) => ['Active', 'Under Treatment', 'Chronic'].includes(c.status))
      .map((c) => `${c.conditionName} (${c.status}, diagnosed ${new Date(c.diagnosisDate).getFullYear()})`);

    const allergiesList = allergies.map(
      (a) => `${a.allergyName} (${a.allergyType}, Reaction: ${a.reaction}, Severity: ${a.severity})`
    );

    const activeMeds = [];
    const pastMeds = [];
    prescriptions.forEach((rx) => {
      rx.medicines?.forEach((m) => {
        const item = `${m.name} (${m.dosage}, ${m.frequency}) - prescribed for ${rx.diagnosisName || 'treatment'}`;
        if (m.status === 'Active') activeMeds.push(item);
        else pastMeds.push(item);
      });
    });

    const surgeriesList = (history?.surgeries || []).map(
      (s) => `${s.surgeryName} (${new Date(s.date).getFullYear()}, Outcome: ${s.outcome})`
    );
    const pastDiseasesList = (history?.pastDiseases || []).map((d) => `${d.diseaseName} (${d.outcome})`);

    const recentVisits = consultations.map(
      (c) =>
        `${new Date(c.date).toLocaleDateString()}: ${c.visitType} - Complaint: "${c.chiefComplaint}". Assessment: ${
          c.notes?.assessment || 'Reviewed'
        }`
    );

    const recentTestNames = reports.map(
      (r) =>
        `${r.reportName} (${r.testType}, ${new Date(r.testDate).toLocaleDateString()}): ${
          r.resultSummary || 'Report filed'
        }`
    );

    // Invoke Google Gemini AI for intelligent clinical synthesis
    const geminiResult = await callGeminiJSON({
      systemInstruction:
        'You are a clinical medical documentation summarizer inside MediVault EHR. Strictly synthesize ONLY the documented facts provided—never invent diagnoses, allergies, or medications. Return valid JSON with keys: clinicalImpression (string, 2-3 clear sentences), keyRiskAlerts (array of strings), careContinuityNotes (string).',
      prompt: JSON.stringify({
        patientId: patient.patientId,
        bloodGroup: patient.bloodGroup,
        activeConditions: activeConditionsList,
        pastConditions: pastDiseasesList,
        allergies: allergiesList,
        activeMedications: activeMeds,
        pastMedications: pastMeds.slice(0, 5),
        surgeries: surgeriesList,
        recentConsultations: recentVisits,
        recentReports: recentTestNames,
      }),
    });

    const aiImpression =
      geminiResult.usedGemini && geminiResult.data?.clinicalImpression
        ? geminiResult.data.clinicalImpression
        : `Patient profile holds ${conditions.length} total conditions, ${allergies.length} documented allergies, and ${prescriptions.length} historical prescription records.`;

    const structuredSummary = {
      notice:
        'AI-generated summary based strictly on documented records. Please verify against original clinical records.',
      aiProvider: geminiResult.provider,
      aiModel: geminiResult.model,
      generatedByGemini: geminiResult.usedGemini,
      currentConditions:
        activeConditionsList.length > 0 ? activeConditionsList : ['No active chronic conditions documented.'],
      previousConditions:
        pastDiseasesList.length > 0 ? pastDiseasesList : ['No resolved past diseases documented.'],
      allergies: allergiesList.length > 0 ? allergiesList : ['No known drug or environmental allergies documented.'],
      currentMedications: activeMeds.length > 0 ? activeMeds : ['No active prescription medications.'],
      pastMedications: pastMeds.length > 0 ? pastMeds.slice(0, 5) : ['No past medications on file.'],
      previousSurgeries: surgeriesList.length > 0 ? surgeriesList : ['No surgical history recorded.'],
      recentConsultations:
        recentVisits.length > 0 ? recentVisits : ['No prior consultations recorded on MediVault.'],
      relevantReports:
        recentTestNames.length > 0 ? recentTestNames : ['No diagnostic laboratory reports on file.'],
      clinicalImpression: aiImpression,
      keyRiskAlerts: geminiResult.data?.keyRiskAlerts || [],
      careContinuityNotes: geminiResult.data?.careContinuityNotes || null,
    };

    res.status(200).json({
      success: true,
      data: structuredSummary,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Explain diagnostic lab report in clear patient-accessible terms (powered by Google Gemini AI)
// @route   POST /api/ai/explain-report/:reportId
export const explainReport = async (req, res, next) => {
  try {
    const { reportId } = req.params;

    const query = reportId.startsWith('MV-REP-')
      ? { reportId: reportId.toUpperCase() }
      : { _id: reportId };

    const report = await LabReport.findOne(query);
    if (!report) {
      return res.status(404).json({ success: false, message: 'Report not found.' });
    }

    const geminiResult = await callGeminiJSON({
      systemInstruction:
        'You are a compassionate clinical educator explaining a laboratory report to a patient in plain, reassuring English without diagnosing or changing treatments. Return valid JSON with keys: educationalTerms (array of {term, explanation}) and resultsBreakdown (array of {testName, value, laboratoryRange, status, simpleExplanation}) matching the input metrics.',
      prompt: JSON.stringify({
        reportName: report.reportName,
        testType: report.testType,
        laboratory: report.laboratory,
        originalSummary: report.resultSummary,
        structuredResults: report.structuredResults || [],
      }),
    });

    const fallbackTerms = [
      {
        term: report.testType,
        explanation:
          'Diagnostic test category that measures specific biological indicators in your body to assist your healthcare provider in clinical evaluation.',
      },
      {
        term: 'Reference Range',
        explanation:
          'The span of normal expected values established by the specific laboratory based on healthy populations.',
      },
    ];

    const fallbackResults = (report.structuredResults || []).map((r) => ({
      testName: r.testName,
      value: `${r.value} ${r.unit}`,
      laboratoryRange: r.referenceRange || 'Supplied by laboratory',
      status: r.flag || 'Normal',
      simpleExplanation: `Measured level of ${r.testName}. Status: ${r.flag}. Please consult with your physician to discuss what this indicates in the context of your overall health.`,
    }));

    const educationalTerms =
      geminiResult.usedGemini && Array.isArray(geminiResult.data?.educationalTerms)
        ? geminiResult.data.educationalTerms
        : fallbackTerms;

    const resultsExplanation =
      geminiResult.usedGemini && Array.isArray(geminiResult.data?.resultsBreakdown)
        ? geminiResult.data.resultsBreakdown
        : fallbackResults;

    res.status(200).json({
      success: true,
      data: {
        reportName: report.reportName,
        testType: report.testType,
        laboratory: report.laboratory,
        testDate: report.testDate,
        originalSummary: report.resultSummary,
        aiProvider: geminiResult.provider,
        aiModel: geminiResult.model,
        generatedByGemini: geminiResult.usedGemini,
        educationalTerms,
        resultsBreakdown: resultsExplanation,
        disclaimer:
          'Educational assistance only. This summary does not constitute medical diagnosis, treatment advice, or prescription modification. Only your doctor can interpret laboratory values in relation to your physical symptoms and clinical history.',
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Analyze active medications, proposed medication, and allergies for safety interactions (Google Gemini AI)
// @route   POST /api/ai/check-interactions/:patientId
export const checkInteractions = async (req, res, next) => {
  try {
    const { patientId } = req.params;
    const { proposedMedication } = req.body || {};

    const patient = await resolvePatientProfile(patientId, req.user);
    if (!patient) {
      return res.status(404).json({ success: false, message: 'Patient not found.' });
    }

    const [prescriptions, allergies, conditions] = await Promise.all([
      Prescription.find({ patient: patient._id }),
      Allergy.find({ patient: patient._id }),
      MedicalCondition.find({ patient: patient._id }),
    ]);

    const activeMedicines = [];
    prescriptions.forEach((rx) => {
      rx.medicines?.forEach((m) => {
        if (m.status === 'Active') {
          activeMedicines.push({
            name: m.name,
            dosage: m.dosage,
            frequency: m.frequency,
          });
        }
      });
    });

    const allergyNames = allergies.map((a) => ({
      name: a.allergyName,
      type: a.allergyType,
      severity: a.severity,
      reaction: a.reaction,
    }));

    const conditionNames = conditions
      .filter((c) => ['Active', 'Under Treatment', 'Chronic'].includes(c.status))
      .map((c) => c.conditionName);

    const geminiResult = await callGeminiJSON({
      systemInstruction:
        'You are a clinical pharmacology decision-support assistant. Evaluate documented active medications, optional proposed medication, allergies, and conditions for potential drug-drug, drug-allergy, or drug-condition interactions. Return strictly valid JSON with keys: overallSafetyStatus ("Safe" | "Monitor" | "Caution" | "High Risk"), summary (string), alerts (array of { severity: "High" | "Moderate" | "Low", pair: string, description: string, clinicalRecommendation: string }).',
      prompt: JSON.stringify({
        activeMedicines,
        proposedMedication: proposedMedication || null,
        allergies: allergyNames,
        activeConditions: conditionNames,
      }),
    });

    // Deterministic clinical rule fallback if Gemini API key is absent
    let alerts = [];
    let overallSafetyStatus = 'Safe';
    let summary = 'No major drug-drug or drug-allergy conflicts detected among documented active therapies.';

    if (geminiResult.usedGemini && geminiResult.data) {
      alerts = Array.isArray(geminiResult.data.alerts) ? geminiResult.data.alerts : [];
      overallSafetyStatus = geminiResult.data.overallSafetyStatus || 'Safe';
      summary = geminiResult.data.summary || summary;
    } else {
      const medListLower = [
        ...activeMedicines.map((m) => m.name.toLowerCase()),
        ...(proposedMedication ? [proposedMedication.toLowerCase()] : []),
      ];

      // Check allergy cross-reactivity (e.g., Penicillin + Amoxicillin/Ampicillin)
      allergyNames.forEach((al) => {
        const alLower = al.name.toLowerCase();
        medListLower.forEach((med) => {
          if (
            med.includes(alLower) ||
            (alLower.includes('penicillin') && (med.includes('amoxicillin') || med.includes('ampicillin'))) ||
            (alLower.includes('sulfa') && med.includes('sulfamethoxazole'))
          ) {
            overallSafetyStatus = 'High Risk';
            alerts.push({
              severity: 'High',
              pair: `${med} × ${al.name} Allergy`,
              description: `Potential allergic hypersensitivity cross-reaction with documented ${al.name} allergy (${al.reaction}).`,
              clinicalRecommendation: 'Avoid prescribing beta-lactam/matching agent; select non-cross-reactive alternative.',
            });
          }
        });
      });

      // Common clinical therapy check (e.g., Asthma + non-selective beta blocker or Aspirin)
      const hasAsthma = conditionNames.some((c) => c.toLowerCase().includes('asthma'));
      if (hasAsthma && medListLower.some((m) => m.includes('propranolol') || m.includes('aspirin') || m.includes('ibuprofen'))) {
        overallSafetyStatus = overallSafetyStatus === 'High Risk' ? 'High Risk' : 'Caution';
        alerts.push({
          severity: 'Moderate',
          pair: 'Bronchial Asthma × NSAID / Beta-Blocker',
          description: 'May trigger bronchospasm or exacerbate reactive airway symptoms in asthma patients.',
          clinicalRecommendation: 'Monitor respiratory status closely or evaluate cardioselective alternatives.',
        });
      }

      // ACE inhibitor + Potassium / NSAID check
      const hasAce = medListLower.some((m) => m.includes('lisinopril') || m.includes('enalapril'));
      const hasNsaid = medListLower.some((m) => m.includes('ibuprofen') || m.includes('naproxen') || m.includes('diclofenac'));
      if (hasAce && hasNsaid) {
        overallSafetyStatus = overallSafetyStatus === 'High Risk' ? 'High Risk' : 'Monitor';
        alerts.push({
          severity: 'Moderate',
          pair: 'ACE Inhibitor × NSAID',
          description: 'Concurrent NSAID use can attenuate antihypertensive effect and increase renal strain.',
          clinicalRecommendation: 'Monitor blood pressure and serum creatinine/eGFR.',
        });
      }

      if (alerts.length > 0) {
        summary = `${alerts.length} clinical safety notice(s) flagged based on documented medications, conditions, and allergies.`;
      }
    }

    res.status(200).json({
      success: true,
      data: {
        patientId: patient.patientId,
        checkedMedicationsCount: activeMedicines.length + (proposedMedication ? 1 : 0),
        allergiesCount: allergyNames.length,
        aiProvider: geminiResult.provider,
        aiModel: geminiResult.model,
        generatedByGemini: geminiResult.usedGemini,
        overallSafetyStatus,
        summary,
        alerts,
        disclaimer:
          'Clinical decision-support only. Attending physicians must validate therapeutic safety against full patient pharmacology.',
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Personalized AI Healthcare Assistant for Patients (Automatic English / Hinglish + Vitals Evaluator)
// @route   POST /api/ai/patient-assistant
export const patientCareAssistant = async (req, res, next) => {
  try {
    const { message = '' } = req.body || {};

    const patient = await PatientProfile.findOne({ user: req.user._id }).populate('user', 'name email');
    if (!patient) {
      return res.status(404).json({ success: false, message: 'Patient profile not found.' });
    }

    const [conditions, allergies, prescriptions, latestVitals, reports] = await Promise.all([
      MedicalCondition.find({ patient: patient._id }),
      Allergy.find({ patient: patient._id }),
      Prescription.find({ patient: patient._id, status: 'Active' }),
      HealthMeasurement.find({ patient: patient._id }).sort({ date: -1 }).limit(3),
      LabReport.find({ patient: patient._id }).sort({ testDate: -1 }).limit(3),
    ]);

    const activeConditions = conditions
      .filter((c) => ['Active', 'Under Treatment', 'Chronic', 'Controlled'].includes(c.status))
      .map((c) => `${c.conditionName} (${c.status}, ${c.severity || 'Mild'})`);

    const documentedAllergies = allergies.map((a) => `${a.allergyName} (${a.severity}: ${a.reaction})`);
    const activeMedications = [];
    prescriptions.forEach((rx) => {
      rx.medicines?.forEach((m) => {
        if (m.status === 'Active') {
          activeMedications.push(`${m.name} ${m.dosage} (${m.frequency}, ${m.timing || ''})`);
        }
      });
    });

    const recentVitalsList = latestVitals.map((v) => ({
      date: new Date(v.date).toLocaleDateString(),
      bp: v.systolicBP && v.diastolicBP ? `${v.systolicBP}/${v.diastolicBP} mmHg` : null,
      heartRate: v.heartRate ? `${v.heartRate} bpm` : null,
      weight: v.weight ? `${v.weight} kg` : null,
      bmi: v.bmi || null,
      bloodGlucose: v.bloodGlucose ? `${v.bloodGlucose} mg/dL` : null,
    }));

    const patientName = patient.user?.name || req.user.name || 'Patient';
    const rawMsg = (message || '').trim();
    const q = rawMsg.toLowerCase();

    // Auto-detect Hindi / Hinglish purely from the current question
    const hasDevanagari = /[\u0900-\u097F]/.test(rawMsg);
    const hasHinglishWords =
      /\b(hindi|hinglish|mujhe|mujhko|meri|mera|mere|ham|hum|hume|hamko|aap|aapka|aapki|tum|kya|kay|kaise|kaisa|kaisi|karu|karein|karo|kro|krna|karna|chahiye|chahie|btao|batao|batana|bataye|batayein|samjhao|bolo|baat|hai|hain|ho|hoga|hogi|raha|rahi|rha|rhi|nahi|nhi|na|haan|han|mat|bahut|thoda|bilkul|zyada|jyada|kam|dard|bukhar|khana|khaana|peena|paani|pani|neend|dawai|dawa|bimari|sehat|tabiyat|pet|sar|sir|dil|saans|thakan|chakkar|vajan|motapa|namak|tel|kab|kyon|kyu|kaun|thik|theek|sahi|galat|ye|yeh|wo|woh|toh|acidity|garmi|sardi|khansi|zukham|thanda)\b/i.test(
        q
      );

    const replyLang = hasDevanagari || hasHinglishWords ? 'hinglish' : 'english';

    // If user just opened chat (empty prompt), return clean short welcome without unsolicited suggestions
    if (!rawMsg) {
      return res.status(200).json({
        success: true,
        data: {
          patientId: patient.patientId,
          patientName,
          detectedLanguage: 'english',
          reply: `Hello ${patientName}! Ask me anything about your health, BP, blood sugar, diet, fever, or medicines (in English or Hindi/Hinglish).`,
          disclaimer: 'Educational health guidance only — always consult a qualified doctor for medical decisions.',
        },
      });
    }

    const geminiResult = await callGeminiJSON({
      systemInstruction:
        'You are Medi Vault AI Health Assistant — direct, accurate, and concise. ' +
        `CRITICAL LANGUAGE RULE: The user asked in ${replyLang === 'hinglish' ? 'Hindi/Hinglish' : 'English'}. You MUST reply in ${
          replyLang === 'hinglish'
            ? 'natural Romanized Hinglish (e.g., "Haan, aapka BP 120/70 bilkul normal hai...")'
            : 'clear, direct English'
        }. ` +
        'Answer ONLY what the user asked—do NOT give generic unsolicited advice if their reading is completely normal. ' +
        'If they give a vital reading (like BP 120/70, sugar, temperature, pulse, SpO2), first state clearly whether it is Normal or Abnormal, and ONLY give corrective steps if it is abnormal. ' +
        'Return strictly valid JSON with key: reply (string).',
      prompt: JSON.stringify({
        userQuestion: rawMsg,
        patientProfile: {
          name: patientName,
          patientId: patient.patientId,
          bloodGroup: patient.bloodGroup || 'Not recorded',
          activeConditions,
          documentedAllergies,
          activeMedications,
          recentVitals: recentVitalsList,
          recentReportsCount: reports.length,
        },
      }),
    });

    const hasHTN = activeConditions.some((c) => c.toLowerCase().includes('hypertension'));
    const hasAsthma = activeConditions.some((c) => c.toLowerCase().includes('asthma'));
    const latestBp = recentVitalsList[0]?.bp;

    // 1. Check for explicit numeric vital readings in user's question first!
    const bpMatch = rawMsg.match(/\b(\d{2,3})\s*[/\\-]\s*(\d{2,3})\b/) || (/(bp|pressure)/i.test(q) && rawMsg.match(/\b(\d{2,3})\b/));
    const sugarMatch = /(sugar|glucose|fasting|pp|diabetes)/i.test(q) ? rawMsg.match(/\b(\d{2,3})\b/) : null;
    const tempMatch = /(fever|bukhar|temp|temperature)/i.test(q) ? rawMsg.match(/\b(\d{2,3}(?:\.\d)?)\b/) : null;
    const pulseMatch = /(heart\s*rate|pulse|bpm|dhadkan)/i.test(q) ? rawMsg.match(/\b(\d{2,3})\b/) : null;
    const spo2Match = /(spo2|oxygen)/i.test(q) ? rawMsg.match(/\b(\d{2,3})\b/) : null;

    let smartReply = '';

    if (bpMatch) {
      const sys = Number(bpMatch[1]);
      const dia = bpMatch[2] ? Number(bpMatch[2]) : null;
      const bpLabel = dia ? `${sys}/${dia} mmHg` : `${sys} mmHg`;

      if (sys < 90 || (dia !== null && dia < 60)) {
        smartReply =
          replyLang === 'hinglish'
            ? `Nahi ${patientName}, ${bpLabel} thoda LOW BP hai (normal 90/60 se upar aur 120/80 ke aas-paas hota hai). Kya karein: 1) Agar chakkar ya kamzori lage toh turant baith ya let jayein, 2) Paani, ORS ya nimbu-paani piyein, 3) Lambi bhukhe pet na rahein. Agar lagatar low rahe ya behoshi jaisa lage toh doctor ko dikhayein.`
            : `No ${patientName}, ${bpLabel} is considered LOW blood pressure (below 90/60 mmHg). What to do: sit or lie down if you feel dizzy, drink water or ORS/electrolytes, avoid standing up suddenly, and see a doctor if it stays low or causes fainting.`;
      } else if (sys <= 120 && (dia === null || dia <= 80)) {
        smartReply =
          replyLang === 'hinglish'
            ? `Haan ${patientName}, aapka BP ${bpLabel} bilkul NORMAL aur healthy hai! (Normal adult BP 120/80 mmHg tak hota hai). Aapko kisi dawai ya special badlav ki zaroorat nahi hai — bas apni normal healthy routine aur paani peena jaari rakhein.`
            : `Yes ${patientName}, your blood pressure of ${bpLabel} is completely NORMAL and healthy (normal adult BP is at or below 120/80 mmHg). No special changes are needed—just keep up your regular healthy routine.`;
      } else if (sys <= 129 && (dia === null || dia < 80)) {
        smartReply =
          replyLang === 'hinglish'
            ? `Aapka BP ${bpLabel} normal se halka upar (Elevated / Borderline) hai — abhi khatra nahi hai, par dhyaan rakhna accha hai. Kya karein: khane mein namak thoda kam karein, bahar ka fried/packaged food avoid karein, roz 30 minute walk karein aur kuch din baad dobara check karein.`
            : `Your BP (${bpLabel}) is slightly Elevated (121–129 / <80 mmHg). It's borderline—not dangerous right now, so reduce excess salt/processed foods, walk 30 minutes daily, manage stress, and recheck after a few days.`;
      } else if (sys < 140 && (dia === null || dia < 90)) {
        smartReply =
          replyLang === 'hinglish'
            ? `Nahi ${patientName}, ${bpLabel} thoda HIGH BP (Stage 1) mana jata hai (normal 120/80 hota hai). Kya karein: 1) Namak, achaar, papad aur packaged snacks kam karein, 2) Hari sabziyan, fruits, dal aur oats badhayein, 3) Roz 30 min brisk walk karein aur 7–8 ghante soyein, 4) Subah-shaam BP check karke doctor se checkup karwayein.`
            : `No ${patientName}, ${bpLabel} falls in the Stage 1 HIGH blood pressure range (normal is below 120/80). What to do: cut back on salt and packaged foods, eat potassium-rich fruits/vegetables, walk 30 minutes daily, track morning/evening readings in Health Vitals, and consult your doctor.`;
      } else {
        smartReply =
          replyLang === 'hinglish'
            ? `Nahi ${patientName}, ${bpLabel} HIGH BP hai (140/90 ya usse upar high mana jata hai — isko ignore na karein). Kya karein: 1) 5–10 minute shant baithkar dobara BP check karein, 2) Namak aur tala-bhuna turant kam karein, 3) Aaj hi doctor se checkup karwayein. Agar tez sar dard, seene mein dard ya saans phoolne lage toh turant emergency dikhayein!`
            : `No ${patientName}, ${bpLabel} is HIGH blood pressure (Stage 2, >=140/90 mmHg). Rest quietly for 5–10 minutes and recheck, avoid salt and caffeine right now, and schedule a prompt doctor evaluation. Seek emergency care immediately if you have chest pain, severe headache, or shortness of breath.`;
      }
    } else if (sugarMatch) {
      const val = Number(sugarMatch[1]);
      if (val < 70) {
        smartReply =
          replyLang === 'hinglish'
            ? `Nahi ${patientName}, ${val} mg/dL LOW blood sugar hai (70 se kam low hota hai). Turant 1 chamach chini/glucose paani ya fruit juice lein aur 15 minute baad dobara check karein. Agar chakkar ya paseena aa raha ho toh kisi ko saath rakhein aur doctor ko batayein.`
            : `No ${patientName}, ${val} mg/dL is LOW blood sugar (hypoglycemia, below 70). Take 15g of fast-acting carbs right away (glucose water, juice, or sugar), recheck in 15 minutes, and contact a doctor if it remains low.`;
      } else if (val <= 140) {
        const fastingNote = val > 99
          ? (replyLang === 'hinglish'
              ? `Agar ye khane ke baad (PP) hai toh bilkul NORMAL hai; agar khali pet (fasting) hai toh halka borderline (100–125) mana jata hai — meetha kam rakhein aur subah walk karein.`
              : `If taken after a meal, this is completely NORMAL (<140 mg/dL). If taken fasting, 100–125 mg/dL is mildly borderline—limit sweets/refined carbs and stay active.`)
          : (replyLang === 'hinglish'
              ? `Haan ${patientName}, ${val} mg/dL bilkul NORMAL blood sugar hai! (Fasting normal 70–99 mg/dL hota hai).`
              : `Yes ${patientName}, ${val} mg/dL is completely NORMAL blood sugar (normal fasting is 70–99 mg/dL).`);
        smartReply = fastingNote;
      } else if (val < 200) {
        smartReply =
          replyLang === 'hinglish'
            ? `${patientName}, ${val} mg/dL thoda badha hua (Elevated / Borderline) blood sugar hai. Kya karein: chini, cold drinks, maida aur white rice kam karein, khane ke baad 15 minute walk karein, aur doctor ki salah se Fasting/HbA1c test karwayein.`
            : `${patientName}, ${val} mg/dL is elevated/borderline. Reduce sugary drinks, sweets, and white rice/refined flour, take a 15-minute walk after meals, and ask your doctor about a Fasting & HbA1c test.`;
      } else {
        smartReply =
          replyLang === 'hinglish'
            ? `Nahi ${patientName}, ${val} mg/dL HIGH blood sugar hai. Kya karein: turant meetha aur refined carbs band karein, khoob paani piyein, aur jald se jald doctor ko dikhayein taaki sahi medicines ya diet plan mil sake. Agar tez pyaas, chakkar ya saans mein badbu/bhari-pan ho toh turant hospital jayein.`
            : `No ${patientName}, ${val} mg/dL is HIGH blood sugar. Avoid sweets/carbs right now, hydrate with water, and consult a doctor promptly for evaluation. Seek urgent medical care if you experience vomiting, severe weakness, or confusion.`;
      }
    } else if (tempMatch) {
      const temp = Number(tempMatch[1]);
      if (temp <= 99.5) {
        smartReply =
          replyLang === 'hinglish'
            ? `Haan ${patientName}, ${temp}°F bilkul normal body temperature hai — aapko bukhar nahi hai.`
            : `Yes ${patientName}, ${temp}°F is a normal body temperature—no fever.`;
      } else if (temp < 102) {
        smartReply =
          replyLang === 'hinglish'
            ? `${patientName}, ${temp}°F halka bukhar hai. Kya karein: poora aaram karein, gunguna paani/ORS/soup piyein, aur har 4–6 ghante mein temperature check karein. Bina doctor ke antibiotic na lein; agar 2 din se zyada rahe toh doctor ko dikhayein.`
            : `${patientName}, ${temp}°F is a mild fever. Rest, drink plenty of fluids, and recheck every 4–6 hours. Avoid taking antibiotics without a prescription, and see a doctor if it lasts over 48 hours.`;
      } else {
        smartReply =
          replyLang === 'hinglish'
            ? `Nahi ${patientName}, ${temp}°F TEZ bukhar hai. Kya karein: mathe par saaf gungune/thande paani ki patti rakhein, paani/ORS piyein aur aaj hi doctor se checkup karwayein (khaaskar agar badan dard, ulti ya saans ki dikkat ho).`
            : `No ${patientName}, ${temp}°F is a HIGH fever. Use a cool damp cloth on your forehead, keep drinking fluids, and consult a doctor today—especially if accompanied by severe headache, rash, or shortness of breath.`;
      }
    } else if (pulseMatch) {
      const bpm = Number(pulseMatch[1]);
      if (bpm >= 60 && bpm <= 100) {
        smartReply =
          replyLang === 'hinglish'
            ? `Haan ${patientName}, ${bpm} bpm bilkul NORMAL resting heart rate hai (normal 60–100 bpm hota hai).`
            : `Yes ${patientName}, ${bpm} bpm is a completely NORMAL resting heart rate (normal is 60–100 bpm).`;
      } else if (bpm < 60) {
        smartReply =
          replyLang === 'hinglish'
            ? `${patientName}, ${bpm} bpm normal range (60–100 bpm) se thoda kam hai. Agar aap fit/athlete hain toh normal ho sakta hai, par agar chakkar, thakan ya seene mein bhaari-pan lage toh doctor ko dikhayein.`
            : `${patientName}, ${bpm} bpm is below 60 bpm. This can be normal in well-trained individuals, but consult a doctor if you feel dizzy, faint, or unusually tired.`;
      } else {
        smartReply =
          replyLang === 'hinglish'
            ? `Nahi ${patientName}, ${bpm} bpm normal resting pulse (60–100 bpm) se zyada hai. 5 minute shant baithkar gehri saans lein aur dobara check karein — agar lagatar 100+ rahe ya ghabrahat/seene mein dard ho toh doctor ko dikhayein.`
            : `No ${patientName}, ${bpm} bpm is faster than the normal resting range (60–100 bpm). Rest quietly for 5 minutes and recheck; consult a doctor promptly if it stays elevated or causes chest pain/palpitations.`;
      }
    } else if (spo2Match) {
      const spo2 = Number(spo2Match[1]);
      if (spo2 >= 95) {
        smartReply =
          replyLang === 'hinglish'
            ? `Haan ${patientName}, ${spo2}% bilkul NORMAL oxygen level (SpO2) hai (95%–100% healthy hota hai).`
            : `Yes ${patientName}, ${spo2}% is a completely NORMAL oxygen saturation level (95%–100%).`;
      } else {
        smartReply =
          replyLang === 'hinglish'
            ? `Nahi ${patientName}, ${spo2}% normal (95%+) se KAM oxygen level hai! Seedhe baithkar lambi saans lein aur dobara check karein; agar 94% se kam rahe ya saans lene mein dikkat ho toh turant doctor/hospital jayein.`
            : `No ${patientName}, ${spo2}% is below the normal oxygen range (95%+). Sit upright, recheck, and seek prompt medical care immediately if it remains low or you feel short of breath.`;
      }
    } else if (replyLang === 'hinglish') {
      // Conversational Hinglish topics (no unsolicited spam!)
      if (/(bp|pressure|hypertension|dil|heart)/i.test(q)) {
        const bpText = latestBp ? `Aapka latest recorded BP ${latestBp} hai. ` : '';
        smartReply = `${patientName}, ${bpText}apni exact BP reading batayein (jaise "130/85") toh main bata sakunga ki ye normal hai ya nahi. Generally BP 120/80 ke aas-paas normal hota hai; control ke liye kam namak, hari sabziyan aur roz 30 min walk best hai.`;
      } else if (/(sugar|diabet|glucose|meetha)/i.test(q)) {
        smartReply = `${patientName}, apna blood sugar number batayein (jaise "fasting 110" ya "PP 160") toh main check karke bata sakunga. Generally fasting 70–99 aur khane ke baad 140 se kam normal hota hai.`;
      } else if (/(diet|khana|khaana|food|nutrition|eat|kamzori|weakness)/i.test(q)) {
        smartReply = hasHTN
          ? `${patientName}, aapke BP profile ke hisaab se Low-Sodium DASH Diet best hai: dal, hari sabziyan, salad, fruits, aur oats lein; namak aur fried food kam rakhein.`
          : `${patientName}, balanced Indian thali lein: aadhi plate salad aur hari sabziyan, protein ke liye dal/paneer/eggs/fish, aur whole-grain roti. Roz 2.5–3L paani piyein aur fried/sugary food kam karein.${documentedAllergies.length > 0 ? ` (Dhyaan rahe aapko ${documentedAllergies.join(', ')} se allergy hai!)` : ''}`;
      } else if (/(weight|vajan|motapa|bmi)/i.test(q)) {
        smartReply = `${patientName}, healthy tarike se vajan control karne ke liye meethe drinks aur late-night fried dinner band karein, protein aur salad badhayein, aur roz 30–45 minute brisk walk karein.`;
      } else if (/(exercise|walk|fitness|yoga|workout|asthma)/i.test(q)) {
        smartReply = hasAsthma
          ? `${patientName}, aapke record mein Asthma hai, isliye exercise se 5–10 min pehle halka warm-up karein, inhaler saath rakhein, aur thandi/dhool wali hawa mein heavy workout na karein.`
          : `${patientName}, rozana 30 minute brisk walk aur 15 minute yoga/stretching se BP, sugar, weight aur stress sab behtar rehte hain.`;
      } else if (/(bukhar|fever|cold|cough|khansi|zukham|sardi)/i.test(q)) {
        smartReply = `${patientName}, bukhar/khansi mein poora aaram karein, gunguna paani/soup piyein, aur apna exact temperature batayein. Bina doctor ke antibiotic na lein; 2 din se zyada bukhar rahe toh doctor se milein.`;
      } else if (/(sar|sir|headache|chakkar|migraine)/i.test(q)) {
        smartReply = `${patientName}, sar dard ya chakkar mein paani piyein, screen se rest lein, aur apna BP zaroor check karein. Agar achanak tez dard ho toh doctor ko dikhayein.`;
      } else if (/(pet|stomach|gas|acidity)/i.test(q)) {
        smartReply = `${patientName}, pet dard ya acidity mein halka khana (moong dal khichdi, chhaach, kela) lein, teekha-masala avoid karein aur sone se 2 ghante pehle dinner kar lein.`;
      } else if (/(neend|sleep|stress|tension)/i.test(q)) {
        smartReply = `${patientName}, achi neend ke liye sone se 1 ghanta pehle mobile band karein, shaam ko chai/coffee na lein, aur 10 min deep breathing karein.`;
      } else if (/(allergy|medicine|dawai|dawa|prescription)/i.test(q)) {
        smartReply =
          documentedAllergies.length > 0 || activeMedications.length > 0
            ? `${patientName}, aapke record mein ${activeMedications.length} active dawai (${activeMedications.join(', ') || 'Koi nahi'}) aur ${documentedAllergies.length} allergy (${documentedAllergies.join(', ') || 'Koi nahi'}) darj hain. Medicines time par lein aur kisi bhi doctor ko apna ID (${patient.patientId}) dikhayein.`
            : `${patientName}, abhi aapke profile par koi active dawai ya allergy saved nahi hai. Agar kisi dawai/food se allergy ho toh 'Allergies' mein zaroor save karein.`;
      } else {
        smartReply = `Namaste ${patientName}! Aap apna exact sawaal ya vital reading poochiye — jaise "mera BP 135/85 hai", "sugar 180 hai", "bukhar 101 hai", ya "diet tips" — main seedha aur sahi jawab dunga.`;
      }
    } else {
      // English conversational topics
      if (/(bp|pressure|hypertension|heart)/i.test(q)) {
        const bpText = latestBp ? `Your latest recorded BP is ${latestBp}. ` : '';
        smartReply = `${patientName}, ${bpText}share your exact BP reading (e.g., "130/85") and I'll tell you right away if it's normal or what steps to take. Normal BP is at or below 120/80 mmHg.`;
      } else if (/(sugar|diabet|glucose)/i.test(q)) {
        smartReply = `${patientName}, share your exact blood sugar number (e.g., "fasting 115" or "180 mg/dL") and I'll tell you if it's normal and what steps help.`;
      } else if (/(diet|food|nutrition|eat)/i.test(q)) {
        smartReply = hasHTN
          ? `${patientName}, with Hypertension on file, follow a low-sodium DASH diet (plenty of vegetables, fruits, whole grains, dal/lean proteins, minimal salt) and drink 2.5–3L water daily.`
          : `${patientName}, focus on balanced meals (half plate vegetables/salad, good protein like dal/eggs/paneer/fish, whole grains), 2.5–3L water, and low added sugar.${documentedAllergies.length > 0 ? ` Avoid your documented allergens: ${documentedAllergies.join(', ')}.` : ''}`;
      } else if (/(exercise|walk|fitness|workout|yoga)/i.test(q)) {
        smartReply = hasAsthma
          ? `${patientName}, with Asthma on record, warm up gently for 5–10 minutes before walking or yoga and keep your inhaler accessible.`
          : `${patientName}, aim for 30 minutes of brisk walking daily plus light stretching or strength training 2–3 times/week.`;
      } else if (/(allergy|medicine|drug|prescription)/i.test(q)) {
        smartReply =
          documentedAllergies.length > 0 || activeMedications.length > 0
            ? `${patientName}, your chart has ${activeMedications.length} active medication(s) (${activeMedications.join(', ') || 'None'}) and ${documentedAllergies.length} allergy warning(s) (${documentedAllergies.join(', ') || 'None'}).`
            : `${patientName}, you currently have no active prescriptions or allergies saved. Add any known allergies under 'Allergies' so doctors see them before prescribing.`;
      } else {
        smartReply = `Hi ${patientName}! Ask me directly—for example, share a reading like "my BP is 120/70" or "sugar 190", or ask about diet, fever, sleep, or medicines.`;
      }
    }

    const finalReply =
      geminiResult.usedGemini && geminiResult.data?.reply ? geminiResult.data.reply : smartReply;

    res.status(200).json({
      success: true,
      data: {
        patientId: patient.patientId,
        patientName,
        detectedLanguage: replyLang,
        aiProvider: geminiResult.provider,
        aiModel: geminiResult.model,
        generatedByGemini: geminiResult.usedGemini,
        reply: finalReply,
        disclaimer:
          replyLang === 'hinglish'
            ? 'Sirf educational health guidance — kisi bhi dawai ya ilaaj ke liye doctor se salah lein.'
            : 'Educational health guidance only — always consult a doctor for medical advice.',
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Scan medical report or handwritten prescription via camera/image using Gemini Vision OCR
// @route   POST /api/ai/scan-document
export const scanMedicalDocument = async (req, res, next) => {
  try {
    const { imageBase64, mimeType = 'image/jpeg', fileName = 'scanned-document.jpg' } = req.body;

    if (!imageBase64 || typeof imageBase64 !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Please capture or upload an image/PDF to scan.',
      });
    }

    const base64Match = imageBase64.match(/^data:([^;]+);base64,(.+)$/);
    const detectedMime = base64Match ? base64Match[1] : mimeType;
    const cleanBase64 = base64Match ? base64Match[2] : imageBase64;

    const allowedMimes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowedMimes.includes(detectedMime.toLowerCase())) {
      return res.status(400).json({
        success: false,
        message: 'Supported scan formats: JPG, PNG, WebP, or PDF.',
      });
    }

    const todayIso = new Date().toISOString().split('T')[0];

    const systemInstruction =
      'You are a careful medical document and handwritten prescription OCR assistant for MediVault. ' +
      'Transcribe clearly what is visible in the image (including doctor handwriting on prescriptions or printed lab test tables). ' +
      'Never invent unreadable words — mark unclear handwriting as "[unclear]" rather than guessing. ' +
      'Return valid JSON matching the exact requested keys.';

    const prompt = `Analyze this scanned medical image (${fileName}). Detect if it is a handwritten prescription, printed lab report, discharge summary, or other medical document.

Return JSON with this exact schema:
{
  "documentType": "Handwritten Prescription" | "Lab Report" | "Discharge Summary" | "Other",
  "handwritingDetected": boolean,
  "confidence": "High" | "Medium" | "Low",
  "title": "Short clear title for this record",
  "testType": "Blood test" | "CBC" | "Lipid profile" | "Blood glucose" | "Thyroid" | "Urine test" | "X-ray" | "MRI" | "CT scan" | "Ultrasound" | "ECG" | "Other",
  "doctorOrLabName": "Detected clinic, lab, or doctor name (or empty string)",
  "date": "YYYY-MM-DD if visible, otherwise ${todayIso}",
  "diagnosisDetected": "Detected diagnosis/complaint if visible (or empty string)",
  "transcribedText": "Full line-by-line transcription of handwritten or printed text",
  "extractedMedicines": [
    { "name": "Medicine name", "dosage": "e.g. 500mg / 1 tab", "frequency": "e.g. Twice daily", "duration": "e.g. 5 days", "instructions": "e.g. After food" }
  ],
  "structuredResults": [
    { "testName": "Test parameter", "value": "Result value", "unit": "Unit", "referenceRange": "Printed range if shown", "flag": "Normal" | "High" | "Low" | "Critical" }
  ],
  "summary": "Clear 2-3 sentence summary explaining what was detected, noting that a qualified doctor should confirm handwritten entries."
}`;

    const geminiResult = await callGeminiJSON({
      systemInstruction,
      prompt,
      temperature: 0.1,
      inlineData: {
        mimeType: detectedMime === 'image/jpg' ? 'image/jpeg' : detectedMime,
        data: cleanBase64,
      },
    });

    let aiData = geminiResult.usedGemini && geminiResult.data ? geminiResult.data : null;
    let finalProvider = geminiResult.provider;
    let finalModel = geminiResult.model;
    let usedCloudOcr = geminiResult.usedGemini;

    // Fallback to Google Cloud Vision API (DOCUMENT_TEXT_DETECTION) for handwriting & printed report OCR
    if (!aiData && detectedMime !== 'application/pdf') {
      const visionRes = await callCloudVisionOCR(cleanBase64);
      if (visionRes.usedVision && visionRes.text) {
        const ocrText = visionRes.text;
        const lines = ocrText
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);

        const rxSignal = /(\bRx\b|Tab\.?|Cap\.?|Syr\.?|Inj\.?|mg\b|mcg\b|twice daily|once daily|thrice daily|\bOD\b|\bBD\b|\bTDS\b|\bHS\b|before food|after food)/i.test(
          ocrText
        );
        const labSignal = /(hemoglobin|glucose|cholesterol|thyroid|tsh|platelet|wbc|rbc|cbc|lipid|mg\/dl|g\/dl|u\/l|reference range|pathology|diagnostics|laboratory)/i.test(
          ocrText
        );

        const extractedMedicines = [];
        lines.forEach((line) => {
          if (/(Tab|Cap|Syr|Inj|Drops|Ointment|mg|mcg|ml|daily|\bBD\b|\bOD\b|\bTDS\b)/i.test(line)) {
            const cleanedLine = line.replace(/^\d+[\).\s-]+/, '').trim();
            const parts = cleanedLine.split(/\s+[-–—]\s+/);
            const medName = parts[0] || cleanedLine;
            const detail = parts.slice(1).join(' - ');
            const durMatch = detail.match(/(\d+\s*(?:days?|weeks?|months?))/i);
            extractedMedicines.push({
              name: medName.slice(0, 80),
              dosage: detail ? detail.split(',')[0].trim() : '',
              frequency: /(twice|thrice|once|\bOD\b|\bBD\b|\bTDS\b|daily)/i.test(cleanedLine)
                ? cleanedLine.match(/(twice daily|thrice daily|once daily|\bOD\b|\bBD\b|\bTDS\b)/i)?.[0] || ''
                : '',
              duration: durMatch ? durMatch[1] : '',
              instructions: '',
            });
          }
        });

        const structuredResults = [];
        lines.forEach((line) => {
          const metricMatch = line.match(
            /^([A-Za-z][A-Za-z0-9\s/()-]{2,28})[:\s]+(\d+(?:\.\d+)?)\s*(mg\/dL|g\/dL|%|U\/L|mIU\/L|mmol\/L|\/uL|cells\/mcL)?/i
          );
          if (metricMatch && !rxSignal) {
            structuredResults.push({
              testName: metricMatch[1].trim(),
              value: metricMatch[2].trim(),
              unit: (metricMatch[3] || '').trim(),
              referenceRange: '',
              flag: 'Normal',
            });
          }
        });

        const docOrLabMatch = ocrText.match(/(?:Dr\.?\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?|[A-Z][A-Za-z\s]+(?:Clinic|Hospital|Diagnostics|Lab|Labs|Pathology))/);
        const dateMatch = ocrText.match(/(\d{4}-\d{2}-\d{2}|\d{2}[\/-]\d{2}[\/-]\d{4})/);

        let detectedTestType = 'Other';
        if (/cbc|hemoglobin|platelet/i.test(ocrText)) detectedTestType = 'CBC';
        else if (/lipid|cholesterol|ldl|hdl/i.test(ocrText)) detectedTestType = 'Lipid profile';
        else if (/glucose|hba1c|sugar/i.test(ocrText)) detectedTestType = 'Blood glucose';
        else if (/thyroid|tsh|t3|t4/i.test(ocrText)) detectedTestType = 'Thyroid';
        else if (/urine/i.test(ocrText)) detectedTestType = 'Urine test';
        else if (/x-ray/i.test(ocrText)) detectedTestType = 'X-ray';
        else if (/mri/i.test(ocrText)) detectedTestType = 'MRI';
        else if (/ecg/i.test(ocrText)) detectedTestType = 'ECG';
        else if (labSignal) detectedTestType = 'Blood test';

        const docType = rxSignal && !labSignal ? 'Handwritten Prescription' : labSignal ? 'Lab Report' : 'Other';

        aiData = {
          documentType: docType,
          handwritingDetected: rxSignal,
          confidence: 'High',
          title:
            docType === 'Handwritten Prescription'
              ? `Scanned Prescription${docOrLabMatch ? ` (${docOrLabMatch[0]})` : ''}`
              : `${detectedTestType !== 'Other' ? detectedTestType : 'Diagnostic'} Scan`,
          testType: detectedTestType,
          doctorOrLabName: docOrLabMatch ? docOrLabMatch[0].trim() : '',
          date: dateMatch && /^\d{4}-\d{2}-\d{2}$/.test(dateMatch[1]) ? dateMatch[1] : todayIso,
          diagnosisDetected: '',
          transcribedText: ocrText,
          extractedMedicines: extractedMedicines.slice(0, 12),
          structuredResults: structuredResults.slice(0, 12),
          summary:
            docType === 'Handwritten Prescription'
              ? `Auto-detected handwritten prescription (${extractedMedicines.length} medicine line(s) extracted via Google Cloud Vision OCR). Please confirm details with your doctor or pharmacist.`
              : `Extracted text from scanned medical report via Google Cloud Vision OCR. Please review values before saving.`,
        };
        finalProvider = visionRes.provider;
        finalModel = 'cloud-vision-document-ocr';
        usedCloudOcr = true;
      }
    }

    const scanResult = aiData
      ? {
          documentType: aiData.documentType || 'Other',
          handwritingDetected: Boolean(aiData.handwritingDetected),
          confidence: aiData.confidence || 'Medium',
          title: aiData.title || `Scanned ${aiData.documentType || 'Medical Record'}`,
          testType: aiData.testType || 'Other',
          doctorOrLabName: aiData.doctorOrLabName || '',
          date: /^\d{4}-\d{2}-\d{2}$/.test(aiData.date || '') ? aiData.date : todayIso,
          diagnosisDetected: aiData.diagnosisDetected || '',
          transcribedText: aiData.transcribedText || '',
          extractedMedicines: Array.isArray(aiData.extractedMedicines) ? aiData.extractedMedicines : [],
          structuredResults: Array.isArray(aiData.structuredResults) ? aiData.structuredResults : [],
          summary:
            aiData.summary ||
            'Document scanned cleanly. Please review extracted text and confirm details before saving.',
        }
      : {
          documentType: 'Other',
          handwritingDetected: false,
          confidence: 'Low',
          title: fileName.replace(/\.[^.]+$/, '') || 'Scanned Medical Document',
          testType: 'Other',
          doctorOrLabName: '',
          date: todayIso,
          diagnosisDetected: '',
          transcribedText: '',
          extractedMedicines: [],
          structuredResults: [],
          summary:
            'Cloud OCR is temporarily unavailable. Your scanned photo is attached cleanly — please verify the title and notes before saving.',
        };

    res.status(200).json({
      success: true,
      data: {
        aiProvider: finalProvider,
        aiModel: finalModel,
        generatedByGemini: usedCloudOcr,
        scanResult,
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Return live Google Cloud Platform & Gemini AI integration telemetry
// @route   GET /api/ai/gcp-status
export const getCloudTelemetry = async (req, res, next) => {
  try {
    const gcp = getGcpStatus();
    const cloudSql = await getCloudSqlStatus();
    res.status(200).json({
      success: true,
      data: {
        ...gcp,
        services: {
          ...gcp.services,
          cloudSql: {
            name: 'Google Cloud SQL (MySQL 8.4)',
            configured: cloudSql.connected,
            status: cloudSql.status,
            database: cloudSql.database,
            instance: cloudSql.instance,
            rowCounts: cloudSql.rowCounts,
            lastSyncAt: cloudSql.lastSyncAt,
          },
        },
      },
    });
  } catch (err) {
    next(err);
  }
};
