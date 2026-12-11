import fs from 'fs';
import os from 'os';
import crypto from 'crypto';
import path from 'path';

/**
 * Google Cloud Platform (GCP) & Gemini AI Integration Service
 * Supports:
 *  1. GEMINI_API_KEY (Google AI Studio / GCP API Key)
 *  2. Google Cloud Application Default Credentials (ADC: service_account OR authorized_user from `gcloud auth application-default login`)
 *  3. Google Cloud Run Metadata Server (when deployed on GCP)
 * Uses Node.js built-in fetch and crypto (zero extra runtime dependencies).
 */

let cachedOAuthToken = null;
let cachedOAuthExpiry = 0;
let skipApiKeyBecauseDepleted = false;
let skipVertexUntil = 0;

const getDefaultAdcPath = () => {
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    return process.env.GOOGLE_APPLICATION_CREDENTIALS;
  }
  if (process.platform === 'win32' && process.env.APPDATA) {
    return path.join(process.env.APPDATA, 'gcloud', 'application_default_credentials.json');
  }
  return path.join(os.homedir(), '.config', 'gcloud', 'application_default_credentials.json');
};

const loadGcpCredentials = () => {
  if (process.env.GCP_CLIENT_EMAIL && process.env.GCP_PRIVATE_KEY) {
    return {
      type: 'service_account',
      client_email: process.env.GCP_CLIENT_EMAIL,
      private_key: process.env.GCP_PRIVATE_KEY.replace(/\\n/g, '\n'),
    };
  }

  const adcPath = getDefaultAdcPath();
  if (adcPath && fs.existsSync(adcPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(adcPath, 'utf8'));
      if (parsed.type === 'service_account' && parsed.client_email && parsed.private_key) {
        return parsed;
      }
      if (parsed.type === 'authorized_user' && parsed.client_id && parsed.client_secret && parsed.refresh_token) {
        return parsed;
      }
    } catch (err) {
      console.warn('[GCP] Could not parse GCP credentials file:', err.message);
    }
  }

  return null;
};

const base64UrlEncode = (input) => {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input);
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
};

/**
 * Obtain an OAuth2 access token from Service Account JWT, gcloud ADC authorized_user, or Cloud Run Metadata Server.
 */
export const getGcpAccessToken = async (scope = 'https://www.googleapis.com/auth/cloud-platform') => {
  if (cachedOAuthToken && Date.now() < cachedOAuthExpiry - 60_000) {
    return cachedOAuthToken;
  }

  const creds = loadGcpCredentials();

  // 1. Service Account RS256 JWT Exchange
  if (creds?.type === 'service_account') {
    const now = Math.floor(Date.now() / 1000);
    const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const claimSet = base64UrlEncode(
      JSON.stringify({
        iss: creds.client_email,
        scope,
        aud: 'https://oauth2.googleapis.com/token',
        exp: now + 3600,
        iat: now,
      })
    );

    const signatureInput = `${header}.${claimSet}`;
    const sign = crypto.createSign('RSA-SHA256');
    sign.update(signatureInput);
    sign.end();
    const signature = base64UrlEncode(sign.sign(creds.private_key));
    const jwt = `${signatureInput}.${signature}`;

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: jwt,
      }),
    });

    if (!tokenRes.ok) {
      const errText = await tokenRes.text();
      throw new Error(`GCP Service Account token exchange failed (${tokenRes.status}): ${errText}`);
    }

    const tokenJson = await tokenRes.json();
    cachedOAuthToken = tokenJson.access_token;
    cachedOAuthExpiry = Date.now() + (tokenJson.expires_in || 3600) * 1000;
    return cachedOAuthToken;
  }

  // 2. Application Default Credentials (gcloud auth application-default login)
  if (creds?.type === 'authorized_user') {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: creds.client_id,
        client_secret: creds.client_secret,
        refresh_token: creds.refresh_token,
        grant_type: 'refresh_token',
      }),
    });

    if (!tokenRes.ok) {
      const errText = await tokenRes.text();
      throw new Error(`GCP ADC refresh token exchange failed (${tokenRes.status}): ${errText}`);
    }

    const tokenJson = await tokenRes.json();
    cachedOAuthToken = tokenJson.access_token;
    cachedOAuthExpiry = Date.now() + (tokenJson.expires_in || 3600) * 1000;
    return cachedOAuthToken;
  }

  // 3. Google Cloud Run / GCE Metadata Server
  if (process.env.K_SERVICE) {
    try {
      const metaRes = await fetch(
        'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',
        { headers: { 'Metadata-Flavor': 'Google' } }
      );
      if (metaRes.ok) {
        const metaJson = await metaRes.json();
        cachedOAuthToken = metaJson.access_token;
        cachedOAuthExpiry = Date.now() + (metaJson.expires_in || 3600) * 1000;
        return cachedOAuthToken;
      }
    } catch (err) {
      // ignore metadata lookup failure outside GCP
    }
  }

  return null;
};

/**
 * Call Google Gemini Generative Language API with structured JSON output.
 * Supports GEMINI_API_KEY OR Google Cloud ADC / Cloud Run OAuth2 Bearer token.
 * Gracefully falls back if neither is configured or reachable.
 */
export const callGeminiJSON = async ({
  systemInstruction,
  prompt,
  temperature = 0.2,
  inlineData = null,
}) => {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  const model = (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();
  const projectId = (process.env.GCP_PROJECT_ID || 'medi-vault-2026').trim();

  const hasExplicitApiKey =
    Boolean(apiKey) &&
    apiKey !== 'your_optional_gemini_api_key' &&
    apiKey !== 'YOUR_GEMINI_API_KEY_HERE';

  if (process.env.AI_ENABLED === 'false') {
    return {
      usedGemini: false,
      provider: 'AI Disabled',
      model: 'none',
      reason: 'AI_ENABLED is set to false.',
      data: null,
    };
  }

  const userParts = [{ text: prompt }];
  if (inlineData && inlineData.data && inlineData.mimeType) {
    userParts.push({
      inlineData: {
        mimeType: inlineData.mimeType,
        data: inlineData.data,
      },
    });
  }

  const bodyPayload = {
    systemInstruction: {
      parts: [{ text: systemInstruction }],
    },
    contents: [
      {
        role: 'user',
        parts: userParts,
      },
    ],
    generationConfig: {
      temperature,
      responseMimeType: 'application/json',
    },
  };

  // 1. Try Google Gemini Developer API if API key is present and not depleted (HTTP 402)
  const candidateModels = [...new Set([model, 'gemini-2.5-flash', 'gemini-2.0-flash'])];

  if (hasExplicitApiKey && !skipApiKeyBecauseDepleted) {
    for (const candidateModel of candidateModels) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        candidateModel
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;

      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(bodyPayload),
        });

        if (response.status === 402) {
          console.warn('[Google Gemini] API Key credits depleted (402). Switching to Google Cloud Vertex AI...');
          skipApiKeyBecauseDepleted = true;
          break;
        }

        if (!response.ok) {
          const errorBody = await response.text();
          console.warn(`[Google Gemini] Model ${candidateModel} returned ${response.status}: ${errorBody}`);
          continue;
        }

        const payload = await response.json();
        const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!rawText) continue;

        const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
        return {
          usedGemini: true,
          provider: 'Google Gemini AI (API Key)',
          model: candidateModel,
          data: JSON.parse(cleaned),
        };
      } catch (err) {
        console.warn(`[Google Gemini] Model ${candidateModel} failed:`, err.message);
      }
    }
  }

  // 2. Try Google Cloud Vertex AI (uses GCP Free Trial Credits / ADC / Cloud Run IAM!)
  if (Date.now() > skipVertexUntil) {
    try {
      const accessToken = await getGcpAccessToken();
      if (accessToken) {
        const vertexTargets = [
          { location: 'us-central1', modelName: 'gemini-2.5-flash' },
          { location: 'us-central1', modelName: 'gemini-2.0-flash-001' },
          { location: 'asia-south1', modelName: 'gemini-2.5-flash' },
          { location: 'asia-south1', modelName: 'gemini-2.0-flash-001' },
        ];

        for (const target of vertexTargets) {
          const vertexUrl = `https://${target.location}-aiplatform.googleapis.com/v1/projects/${encodeURIComponent(
            projectId
          )}/locations/${target.location}/publishers/google/models/${target.modelName}:generateContent`;

          try {
            const response = await fetch(vertexUrl, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${accessToken}`,
                'x-goog-user-project': projectId,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(bodyPayload),
            });

            if (!response.ok) {
              const errTxt = await response.text();
              console.warn(`[Vertex AI] ${target.location}/${target.modelName} HTTP ${response.status}: ${errTxt.slice(0, 220)}`);
              if (response.status === 403 && errTxt.includes('aiplatform.googleapis.com')) {
                break; // API not yet enabled on project
              }
              continue;
            }

            const payload = await response.json();
            const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
            if (!rawText) continue;

            const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
            return {
              usedGemini: true,
              provider: `Google Cloud Vertex AI (${target.location})`,
              model: target.modelName,
              data: JSON.parse(cleaned),
            };
          } catch (vErr) {
            console.warn(`[Vertex AI] ${target.modelName} failed:`, vErr.message);
          }
        }
        // Cache unavailability briefly so subsequent chat messages respond instantaneously
        skipVertexUntil = Date.now() + 5 * 60 * 1000;
      }
    } catch (authErr) {
      console.warn('[Vertex AI Auth] Unavailable:', authErr.message);
      skipVertexUntil = Date.now() + 5 * 60 * 1000;
    }
  }

  return {
    usedGemini: false,
    provider: 'MediVault Clinical Intelligence Engine',
    model: 'clinical-rules-v2',
    reason: 'Live cloud LLM unavailable; answered via smart local clinical engine.',
    data: null,
  };
};

/**
 * Call Google Cloud Vision API (DOCUMENT_TEXT_DETECTION) for printed reports & doctor handwriting OCR.
 * Uses GCP OAuth2 Bearer token (ADC / Cloud Run Metadata Server) or GEMINI_API_KEY fallback.
 */
export const callCloudVisionOCR = async (cleanBase64) => {
  const projectId = (process.env.GCP_PROJECT_ID || 'medi-vault-2026').trim();
  const payload = {
    requests: [
      {
        image: { content: cleanBase64 },
        features: [{ type: 'DOCUMENT_TEXT_DETECTION' }],
      },
    ],
  };

  try {
    const accessToken = await getGcpAccessToken();
    if (accessToken) {
      const res = await fetch('https://vision.googleapis.com/v1/images:annotate', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'x-goog-user-project': projectId,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const json = await res.json();
        const annotation = json?.responses?.[0]?.fullTextAnnotation;
        if (annotation?.text) {
          return {
            usedVision: true,
            provider: 'Google Cloud Vision API (DOCUMENT_TEXT_DETECTION)',
            text: annotation.text.trim(),
          };
        }
      } else {
        const errText = await res.text();
        console.warn(`[Cloud Vision] HTTP ${res.status}: ${errText.slice(0, 200)}`);
      }
    }
  } catch (err) {
    console.warn('[Cloud Vision] Failed:', err.message);
  }

  return { usedVision: false, text: '' };
};

/**
 * Upload raw Buffer or string directly to an exact object path in Google Cloud Storage (GCS).
 */
export const uploadBufferToGCS = async (contentBuffer, objectName, mimeType = 'application/json') => {
  const bucket = (process.env.GCS_BUCKET_NAME || '').trim();
  const projectId = (process.env.GCP_PROJECT_ID || 'medi-vault-2026').trim();

  if (!bucket) return { uploadedToGCS: false, reason: 'GCS_BUCKET_NAME not set' };

  try {
    const accessToken = await getGcpAccessToken();
    if (!accessToken) return { uploadedToGCS: false, reason: 'No GCP Auth token' };

    const uploadUrl = `https://storage.googleapis.com/upload/storage/v1/b/${encodeURIComponent(
      bucket
    )}/o?uploadType=media&name=${encodeURIComponent(objectName)}`;

    const res = await fetch(uploadUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'x-goog-user-project': projectId,
        'Content-Type': mimeType,
      },
      body: contentBuffer,
    });

    if (!res.ok) {
      const errText = await res.text();
      return { uploadedToGCS: false, reason: `GCS HTTP ${res.status}: ${errText}` };
    }

    const gcsObj = await res.json();
    return {
      uploadedToGCS: true,
      bucket,
      objectName: gcsObj.name,
      gcsUri: `gs://${bucket}/${gcsObj.name}`,
    };
  } catch (err) {
    return { uploadedToGCS: false, reason: err.message };
  }
};

/**
 * Download and parse a JSON object from private Google Cloud Storage (GCS).
 */
export const downloadJsonFromGCS = async (objectName) => {
  const bucket = (process.env.GCS_BUCKET_NAME || '').trim();
  const projectId = (process.env.GCP_PROJECT_ID || 'medi-vault-2026').trim();

  if (!bucket) return null;

  try {
    const accessToken = await getGcpAccessToken();
    if (!accessToken) return null;

    const url = `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(
      bucket
    )}/o/${encodeURIComponent(objectName)}?alt=media`;

    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'x-goog-user-project': projectId,
      },
    });

    if (!res.ok) return null;
    return await res.json();
  } catch (err) {
    return null;
  }
};

/**
 * Upload a file from local Multer disk path to Google Cloud Storage (GCS).
 * Works with Service Account, gcloud ADC, or Cloud Run Metadata Server.
 */
export const uploadFileToGCS = async (localFilePath, originalName, mimeType, folder = 'records') => {
  const safeName = path.basename(originalName).replace(/[^a-zA-Z0-9._-]/g, '_');
  const objectName = `medivault/${folder}/${Date.now()}-${safeName}`;
  const fileBuffer = fs.readFileSync(localFilePath);
  const res = await uploadBufferToGCS(fileBuffer, objectName, mimeType || 'application/octet-stream');
  if (!res.uploadedToGCS) {
    return {
      uploadedToGCS: false,
      storageProvider: 'Local Encrypted Disk (GCS Fallback)',
      gcsUri: null,
      publicUrl: null,
    };
  }
  return {
    uploadedToGCS: true,
    storageProvider: 'Google Cloud Storage (GCS)',
    bucket: res.bucket,
    objectName: res.objectName,
    gcsUri: res.gcsUri,
    publicUrl: `https://storage.googleapis.com/${res.bucket}/${res.objectName}`,
  };
};

/**
 * Inspect current Google Cloud Platform integration status (safe for client telemetry, exposes NO secrets).
 */
export const getGcpStatus = () => {
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  const hasGeminiKey =
    Boolean(geminiKey) &&
    geminiKey !== 'your_optional_gemini_api_key' &&
    geminiKey !== 'YOUR_GEMINI_API_KEY_HERE';

  const creds = loadGcpCredentials();
  const hasAdc = Boolean(creds);
  const bucket = (process.env.GCS_BUCKET_NAME || '').trim();
  const isCloudRun = Boolean(process.env.K_SERVICE);
  const projectId = creds?.quota_project_id || process.env.GCP_PROJECT_ID || 'medi-vault-2026';

  const geminiConfigured = (hasGeminiKey || hasAdc || isCloudRun) && process.env.AI_ENABLED !== 'false';
  let geminiStatus = 'Standby (Needs GEMINI_API_KEY or GCP ADC)';
  if (hasGeminiKey) {
    geminiStatus = 'Active (Live GEMINI_API_KEY)';
  } else if (hasAdc) {
    geminiStatus = `Active (Google Cloud ADC • ${creds.type})`;
  } else if (isCloudRun) {
    geminiStatus = 'Active (Cloud Run IAM)';
  }

  return {
    platform: 'Google Cloud Platform (GCP)',
    projectId,
    region: process.env.GCP_REGION || 'asia-south1',
    authMethod: hasAdc ? `GCP ADC (${creds.type})` : hasGeminiKey ? 'API Key' : isCloudRun ? 'Cloud Run IAM' : 'Local Fallback',
    services: {
      geminiAI: {
        name: 'Google Gemini Generative AI',
        configured: geminiConfigured,
        status: geminiStatus,
        model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
      },
      cloudStorage: {
        name: 'Google Cloud Storage (GCS)',
        configured: Boolean(bucket && (hasAdc || isCloudRun)),
        status:
          bucket && (hasAdc || isCloudRun)
            ? `Active (Bucket: ${bucket})`
            : 'Local Disk Fallback (Set GCS_BUCKET_NAME)',
        bucket: bucket || null,
      },
      cloudRun: {
        name: 'Google Cloud Run',
        configured: isCloudRun,
        status: isCloudRun
          ? `Running in Cloud Run (${process.env.K_SERVICE})`
          : 'Container Ready (Dockerfile + cloudbuild.yaml)',
        serviceName: process.env.K_SERVICE || null,
      },
    },
  };
};
