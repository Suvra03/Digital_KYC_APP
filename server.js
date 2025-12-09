const express = require('express');
const multer = require('multer');
const path = require('path');
const crypto = require('crypto');
const sqlite3 = require('sqlite3').verbose();
const { createWorker } = require('tesseract.js');

const app = express();
const port = 3000;

// Initialize database
const db = new sqlite3.Database('./kyc.db', (err) => {
  if (err) console.error(err.message);
  console.log('Connected to SQLite database.');
});

// Create tables if not exists
db.run(`CREATE TABLE IF NOT EXISTS kyc_submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fullName TEXT,
  dob TEXT,
  address TEXT,
  selectedDocumentType TEXT,
  documentPath TEXT,
  photographPath TEXT,
  livePhotoPath TEXT,
  detectedDocumentType TEXT,
  status TEXT,
  submittedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
  documentHash TEXT,
  userIdentifier TEXT,
  validationResults TEXT,
  faceMatchScore REAL,
  authenticityScore REAL,
  phoneNumber TEXT
)`, (err) => {
  if (err) {
    console.error('Error creating kyc_submissions table:', err.message);
  } else {
    console.log('kyc_submissions table created or already exists.');
  }
});

// Set up file upload storage
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/'); // Save files to uploads folder
  },
  filename: (req, file, cb) => {
    cb(null, Date.now() + path.extname(file.originalname)); // Unique filename
  }
});
const upload = multer({ storage: storage });

// Configure multer for multiple file uploads
const uploadFields = upload.fields([
  { name: 'idDocument', maxCount: 1 },
  { name: 'photograph', maxCount: 1 },
  { name: 'livePhoto', maxCount: 1 }
]);

// Serve static files (HTML, CSS, JS)
app.use(express.static('public'));

// Parse JSON bodies
app.use(express.json());

// Redirect root to login page
app.get('/', (req, res) => {
  res.redirect('/login.html');
});

// Middleware to track response time
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    console.log(`${req.method} ${req.path} took ${duration}ms`);
    if (duration > 20000) { // 20 seconds
      console.warn(`Request ${req.path} exceeded 20 second limit: ${duration}ms`);
    }
  });
  next();
});

// Function to generate document hash
function generateDocumentHash(text) {
  return crypto.createHash('sha256').update(text).digest('hex');
}

// Function to get user identifier (IP-based for demo)
function getUserIdentifier(req) {
  return req.ip || req.connection.remoteAddress || 'unknown';
}

// Function to check and update attempts
function checkAttempts(userIdentifier, step, callback) {
  db.get(`SELECT attemptCount FROM attempts WHERE userIdentifier = ? AND step = ?`, [userIdentifier, step], (err, row) => {
    if (err) return callback(err);

    if (!row) {
      // First attempt
      db.run(`INSERT INTO attempts (userIdentifier, step, attemptCount) VALUES (?, ?, 1)`, [userIdentifier, step], callback);
      return callback(null, 1);
    } else if (row.attemptCount >= 3) {
      // Exceeded attempts
      return callback(null, -1); // -1 indicates exceeded
    } else {
      // Increment attempt
      const newCount = row.attemptCount + 1;
      db.run(`UPDATE attempts SET attemptCount = ?, lastAttempt = CURRENT_TIMESTAMP WHERE userIdentifier = ? AND step = ?`,
        [newCount, userIdentifier, step], (err) => {
          if (err) return callback(err);
          callback(null, newCount);
        });
    }
  });
}

// Function to classify document and extract details based on OCR text
async function classifyDocument(text) {
  const lowerText = text.toLowerCase();
  let documentType = 'Invalid Document';
  let details = {};

  if (lowerText.includes('aadhaar') || lowerText.includes('aadhar') || lowerText.includes('आधार') || lowerText.includes('uid')) {
    documentType = 'Aadhaar Card';
    details = extractAadhaarDetails(text);
  } else if (lowerText.includes('pan') || lowerText.includes('permanent account number') || lowerText.includes('income tax department')) {
    documentType = 'PAN Card';
    details = extractPANDetails(text);
  } else if (lowerText.includes('voter') || lowerText.includes('electoral') || lowerText.includes('photo identity card') || lowerText.includes('मतदाता')) {
    documentType = 'Voter ID';
    details = extractVoterDetails(text);
  } else if (lowerText.includes('driving') || lowerText.includes('license') || lowerText.includes('licence') || lowerText.includes('transport department')) {
    documentType = 'Driving License';
    details = extractDLDetails(text);
  }

  return { documentType, details };
}

// Extract details from Aadhaar text
function extractAadhaarDetails(text) {
  const lines = text.split('\n');
  const details = {};

  for (const line of lines) {
    const lowerLine = line.toLowerCase();
    if (lowerLine.includes('name') && !lowerLine.includes('father')) {
      details.name = line.replace(/.*name\s*:/i, '').trim();
    } else if (lowerLine.includes('dob') || lowerLine.includes('date of birth')) {
      details.dob = line.replace(/.*(?:dob|date of birth)\s*:/i, '').trim();
    } else if (lowerLine.includes('father') || lowerLine.includes('father\'s name')) {
      details.fatherName = line.replace(/.*(?:father|father's name)\s*:/i, '').trim();
    } else if (lowerLine.includes('aadhaar') || lowerLine.includes('aadhar') || lowerLine.includes('आधार')) {
      const match = line.match(/\d{4}\s*\d{4}\s*\d{4}/);
      if (match) details.aadhaarNumber = match[0].replace(/\s/g, '');
    }
  }

  return details;
}

// Extract details from PAN text
function extractPANDetails(text) {
  const lines = text.split('\n');
  const details = {};

  for (const line of lines) {
    const lowerLine = line.toLowerCase();
    if (lowerLine.includes('name')) {
      details.name = line.replace(/.*name\s*:/i, '').trim();
    } else if (lowerLine.includes('father') || lowerLine.includes('father\'s name')) {
      details.fatherName = line.replace(/.*(?:father|father's name)\s*:/i, '').trim();
    } else if (lowerLine.includes('pan')) {
      const match = line.match(/[A-Z]{5}[0-9]{4}[A-Z]{1}/);
      if (match) details.panNumber = match[0];
    }
  }

  return details;
}

// Extract details from Voter ID text
function extractVoterDetails(text) {
  const lines = text.split('\n');
  const details = {};

  for (const line of lines) {
    const lowerLine = line.toLowerCase();
    if (lowerLine.includes('name') && !lowerLine.includes('father')) {
      details.name = line.replace(/.*name\s*:/i, '').trim();
    } else if (lowerLine.includes('father') || lowerLine.includes('father\'s name')) {
      details.fatherName = line.replace(/.*(?:father|father's name)\s*:/i, '').trim();
    } else if (lowerLine.includes('elector') || lowerLine.includes('voter')) {
      const match = line.match(/[A-Z]{3}[0-9]{7}/);
      if (match) details.voterNumber = match[0];
    }
  }

  return details;
}

// Extract details from Driving License text
function extractDLDetails(text) {
  const lines = text.split('\n');
  const details = {};

  for (const line of lines) {
    const lowerLine = line.toLowerCase();
    if (lowerLine.includes('name')) {
      details.name = line.replace(/.*name\s*:/i, '').trim();
    } else if (lowerLine.includes('dob') || lowerLine.includes('date of birth')) {
      details.dob = line.replace(/.*(?:dob|date of birth)\s*:/i, '').trim();
    } else if (lowerLine.includes('father') || lowerLine.includes('father\'s name')) {
      details.fatherName = line.replace(/.*(?:father|father's name)\s*:/i, '').trim();
    } else if (lowerLine.includes('dl') || lowerLine.includes('driving licence')) {
      const match = line.match(/[A-Z]{2}[0-9]{13}/);
      if (match) details.dlNumber = match[0];
    }
  }

  return details;
}

// DOB validation function
function validateDOB(dob) {
  const today = new Date();
  const birthDate = new Date(dob);
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();

  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }

  if (birthDate > today) {
    return { valid: false, reason: 'Date of birth cannot be in the future' };
  }
  if (age < 18) {
    return { valid: false, reason: 'Must be at least 18 years old' };
  }
  if (age > 100) {
    return { valid: false, reason: 'Age cannot exceed 100 years' };
  }
  return { valid: true };
}

// Document authenticity validation
function validateDocumentAuthenticity(extractedDetails, formData) {
  let score = 0;
  const reasons = [];

  // No name or DOB matching required

  return { score, reasons };
}

// Simple string similarity calculation
function calculateStringSimilarity(str1, str2) {
  const longer = str1.length > str2.length ? str1 : str2;
  const shorter = str1.length > str2.length ? str2 : str1;

  if (longer.length === 0) return 1.0;

  const distance = levenshteinDistance(longer, shorter);
  return (longer.length - distance) / longer.length;
}

// Levenshtein distance
function levenshteinDistance(str1, str2) {
  const matrix = [];
  for (let i = 0; i <= str2.length; i++) {
    matrix[i] = [i];
  }
  for (let j = 0; j <= str1.length; j++) {
    matrix[0][j] = j;
  }
  for (let i = 1; i <= str2.length; i++) {
    for (let j = 1; j <= str1.length; j++) {
      if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j] + 1
        );
      }
    }
  }
  return matrix[str2.length][str1.length];
}

// Face matching function (simplified - in real implementation, use proper face recognition)
async function performFaceMatching(photographPath, livePhotoPath) {
  // For demo purposes, simulate face matching with random score
  // In production, use libraries like face-api.js or OpenCV
  const score = Math.random() * 0.5 + 0.5; // Random score between 0.5 and 1.0
  return { score, matched: score > 0.7 };
}

// Validation engine
async function runValidationEngine(formData, extractedDetails, photographPath, livePhotoPath) {
  const results = {
    dobValid: false,
    authenticityScore: 0,
    faceMatchScore: 0,
    overallStatus: 'Failed',
    reasons: []
  };

  // DOB validation
  const dobValidation = validateDOB(formData.dob);
  results.dobValid = dobValidation.valid;
  if (!dobValidation.valid) {
    results.reasons.push(dobValidation.reason);
  }

  // Document authenticity
  const authenticity = validateDocumentAuthenticity(extractedDetails, formData);
  results.authenticityScore = authenticity.score;
  results.reasons.push(...authenticity.reasons);

  // Face matching
  const faceMatch = await performFaceMatching(photographPath, livePhotoPath);
  results.faceMatchScore = faceMatch.score;
  if (!faceMatch.matched) {
    results.reasons.push('Face matching failed');
  }

  // Determine overall status
  if (results.dobValid && results.faceMatchScore >= 0.7) {
    results.overallStatus = 'Approved';
  } else if (results.dobValid && results.faceMatchScore >= 0.5) {
    results.overallStatus = 'Manual Review';
  } else {
    results.overallStatus = 'Rejected';
  }

  return results;
}

// Handle form submission
app.post('/submit-kyc', uploadFields, async (req, res) => {
  const { fullName, dob, address, documentType: selectedDocumentType, phoneNumber } = req.body;
  const files = req.files;
  const userIdentifier = getUserIdentifier(req);

  // Basic validation (simple checks)
  if (!fullName || !dob || !address || !selectedDocumentType || !files.idDocument || !files.photograph || !files.livePhoto) {
    return res.status(400).send('All fields are required, including document, photograph, and live photo uploads.');
  }

  const documentFile = files.idDocument[0];
  const photographFile = files.photograph[0];
  const livePhotoFile = files.livePhoto[0];

  const documentPath = path.join(__dirname, 'uploads', documentFile.filename);
  const photographPath = path.join(__dirname, 'uploads', photographFile.filename);
  const livePhotoPath = path.join(__dirname, 'uploads', livePhotoFile.filename);

  // Perform OCR on document
  let extractedText = '';
  let extractedDetails = {};
  let documentClear = false;
  try {
    const worker = await createWorker('eng');
    const { data: { text } } = await worker.recognize(documentPath);
    await worker.terminate();
    extractedText = text;
    if (text && text.trim().length > 50) { // Check if enough text extracted
      const classification = await classifyDocument(text);
      extractedDetails = classification.details;
      if (classification.documentType !== 'Invalid Document') {
        documentClear = true;
      }
    }
  } catch (error) {
    console.error('OCR error:', error);
  }

  // Run validation
  const formData = { fullName, dob, address };
  const validationResults = await runValidationEngine(formData, extractedDetails, photographPath, livePhotoPath);

  // Determine status
  let status = 'failed';
  if (validationResults.overallStatus === 'Approved' && documentClear) {
    status = 'approved';
  }

  // Prepare validation results for storage
  const validationData = {
    dobValid: validationResults.dobValid,
    documentClear,
    faceMatched: validationResults.faceMatchScore >= 0.5,
    reasons: validationResults.reasons
  };

  const documentHash = generateDocumentHash(fullName + dob + address); // Simple hash for demo
  db.run(`INSERT INTO kyc_submissions (fullName, dob, address, selectedDocumentType, documentPath, photographPath, livePhotoPath, detectedDocumentType, status, documentHash, userIdentifier, validationResults, faceMatchScore, authenticityScore, phoneNumber) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [fullName, dob, address, selectedDocumentType, documentFile.filename, photographFile.filename, livePhotoFile.filename, selectedDocumentType, status, documentHash, userIdentifier, JSON.stringify(validationData), validationResults.faceMatchScore, validationResults.authenticityScore, phoneNumber], function(err) {
      if (err) {
        console.error(err.message);
        return res.status(500).send('Database error.');
      }
      console.log(`KYC submitted with ID: ${this.lastID}, status: ${status}`);
      // Redirect to results page with submission ID
      res.redirect(`/results.html?id=${this.lastID}`);
    });
});

// OCR with retry logic
async function performOCRWithRetry(imagePath, retryCount, callback) {
  const maxRetries = 2;

  try {
    const worker = await createWorker('eng');
    const { data: { text } } = await worker.recognize(imagePath);
    await worker.terminate();

    // Check if OCR extracted meaningful text (basic validation)
    if (text && text.trim().length > 10) {
      callback(text, null);
    } else {
      throw new Error('Insufficient text extracted');
    }
  } catch (error) {
    console.warn(`OCR attempt ${retryCount + 1} failed:`, error.message);

    if (retryCount < maxRetries) {
      // Wait 1 second before retry
      setTimeout(() => {
        performOCRWithRetry(imagePath, retryCount + 1, callback);
      }, 1000);
    } else {
      callback(null, error);
    }
  }
}



// Test OCR endpoint
app.get('/test-ocr', async (req, res) => {
  try {
    const worker = await createWorker('eng');
    const { data: { text } } = await worker.recognize('./uploads/1765135681279.png'); // Use one of the uploaded files
    await worker.terminate();
    res.send(`Extracted text: ${text}`);
  } catch (error) {
    res.send(`OCR error: ${error.message}`);
  }
});

// Endpoint to classify document on upload
app.post('/classify-document', upload.single('idDocument'), async (req, res) => {
  const file = req.file;
  if (!file) {
    return res.status(400).json({ error: 'No file uploaded' });
  }

  let documentType = 'Invalid Document';
  let details = {};
  try {
    const worker = await createWorker('eng');
    const { data: { text } } = await worker.recognize(path.join(__dirname, 'uploads', file.filename));
    await worker.terminate();
    const result = await classifyDocument(text);
    documentType = result.documentType;
    details = result.details;
  } catch (error) {
    console.error('OCR error:', error);
  }

  res.json({ documentType, details });
});

// Validation endpoint for Step 7
app.post('/validate-kyc', uploadFields, async (req, res) => {
  const { fullName, dob, address } = req.body;
  const files = req.files;

  // Basic validation
  if (!fullName || !dob || !address || !files.idDocument || !files.photograph || !files.livePhoto) {
    return res.status(400).json({ error: 'All fields are required' });
  }

  const documentFile = files.idDocument[0];
  const photographFile = files.photograph[0];
  const livePhotoFile = files.livePhoto[0];

  const documentPath = path.join(__dirname, 'uploads', documentFile.filename);
  const photographPath = path.join(__dirname, 'uploads', photographFile.filename);
  const livePhotoPath = path.join(__dirname, 'uploads', livePhotoFile.filename);

  // Perform OCR on document
  let extractedText = '';
  let extractedDetails = {};
  let documentClear = false;
  try {
    const worker = await createWorker('eng');
    const { data: { text } } = await worker.recognize(documentPath);
    await worker.terminate();
    extractedText = text;
    if (text && text.trim().length > 50) { // Check if document is clear
      documentClear = true;
      const classification = await classifyDocument(text);
      extractedDetails = classification.details;
    }
  } catch (error) {
    console.error('OCR error:', error);
  }

  // Run validation
  const formData = { fullName, dob, address };
  const validationResults = await runValidationEngine(formData, extractedDetails, photographPath, livePhotoPath);

  // Debug logging
  console.log('Authenticity score:', validationResults.authenticityScore);
  console.log('Validation reasons:', validationResults.reasons);

  // Prepare response for frontend
  const response = {
    dobValid: validationResults.dobValid,
    documentClear,
    faceMatched: validationResults.faceMatchScore >= 0.7
  };

  res.json(response);
});

// In-memory OTP storage (for demo purposes)
const otpStorage = new Map();

// Send OTP endpoint
app.post('/send-otp', (req, res) => {
  const { phoneNumber } = req.body;

  if (!phoneNumber || phoneNumber.length !== 10) {
    return res.status(400).json({ error: 'Invalid phone number' });
  }

  // Generate a 6-digit OTP
  const otp = Math.floor(100000 + Math.random() * 900000).toString();

  // Store OTP with expiration (5 minutes)
  otpStorage.set(phoneNumber, {
    otp,
    expiresAt: Date.now() + 5 * 60 * 1000
  });

  console.log(`OTP for ${phoneNumber}: ${otp}`); // For demo purposes

  res.json({ message: 'OTP sent successfully' });
});

// Verify OTP endpoint
app.post('/verify-otp', (req, res) => {
  const { phoneNumber, otp } = req.body;

  if (!phoneNumber || !otp) {
    return res.status(400).json({ error: 'Phone number and OTP are required' });
  }

  const storedData = otpStorage.get(phoneNumber);

  if (!storedData) {
    return res.status(400).json({ error: 'OTP not found. Please request a new OTP.' });
  }

  if (Date.now() > storedData.expiresAt) {
    otpStorage.delete(phoneNumber);
    return res.status(400).json({ error: 'OTP has expired. Please request a new OTP.' });
  }

  if (storedData.otp !== otp) {
    return res.status(400).json({ error: 'Invalid OTP' });
  }

  // OTP verified successfully
  otpStorage.delete(phoneNumber); // Clean up used OTP

  res.json({ message: 'OTP verified successfully' });
});

// Endpoint to view all submissions
app.get('/submissions', (req, res) => {
  const { phoneNumber } = req.query;
  let query = `SELECT * FROM kyc_submissions`;
  let params = [];
  if (phoneNumber) {
    query += ` WHERE phoneNumber = ?`;
    params = [phoneNumber];
  }
  db.all(query, params, (err, rows) => {
    if (err) {
      console.error('Error querying database:', err.message);
      return res.status(500).json({ error: 'Database error' });
    }
    res.json(rows);
  });
});

// Endpoint to update KYC status
app.post('/update-status', (req, res) => {
  const { id, status } = req.body;
  if (!id || !status) {
    return res.status(400).json({ error: 'ID and status are required' });
  }
  if (!['approved', 'failed', 'processing', 'not started'].includes(status.toLowerCase())) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  db.run(`UPDATE kyc_submissions SET status = ? WHERE id = ?`, [status.toLowerCase(), id], function(err) {
    if (err) {
      console.error('Error updating status:', err.message);
      return res.status(500).json({ error: 'Database error' });
    }
    if (this.changes === 0) {
      return res.status(404).json({ error: 'Submission not found' });
    }
    res.json({ message: 'Status updated successfully' });
  });
});

// Test endpoints for validation functions (temporary for testing)
app.post('/test-dob', (req, res) => {
  const { dob } = req.body;
  const result = validateDOB(dob);
  res.json(result);
});

app.post('/test-authenticity', (req, res) => {
  const { extractedDetails, formData } = req.body;
  const result = validateDocumentAuthenticity(extractedDetails, formData);
  res.json(result);
});

app.post('/test-face-match', async (req, res) => {
  const { photographPath, livePhotoPath } = req.body;
  const result = await performFaceMatching(photographPath, livePhotoPath);
  res.json(result);
});

app.post('/test-validation-engine', async (req, res) => {
  const { formData, extractedDetails, photographPath, livePhotoPath } = req.body;
  const result = await runValidationEngine(formData, extractedDetails, photographPath, livePhotoPath);
  res.json(result);
});

// Start server
app.listen(port, () => {
  console.log(`Server running at http://localhost:${port}`);
});
