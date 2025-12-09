const sqlite3 = require('sqlite3').verbose();

// Open the database
const db = new sqlite3.Database('./kyc.db', (err) => {
  if (err) {
    console.error('Error opening database:', err.message);
    return;
  }
  console.log('Connected to the SQLite database.');
});

// Check current schema
db.all(`PRAGMA table_info(kyc_submissions)`, [], (err, rows) => {
  if (err) {
    console.error('Error getting table info:', err.message);
    return;
  }

  console.log('Current kyc_submissions table schema:');
  rows.forEach(row => {
    console.log(`${row.name}: ${row.type}`);
  });

  // Check if documentHash column exists
  const hasDocumentHash = rows.some(row => row.name === 'documentHash');
  const hasUserIdentifier = rows.some(row => row.name === 'userIdentifier');
  const hasValidationResults = rows.some(row => row.name === 'validationResults');
  const hasFaceMatchScore = rows.some(row => row.name === 'faceMatchScore');
  const hasAuthenticityScore = rows.some(row => row.name === 'authenticityScore');
  const hasPhoneNumber = rows.some(row => row.name === 'phoneNumber');

  if (!hasDocumentHash || !hasUserIdentifier || !hasValidationResults || !hasFaceMatchScore || !hasAuthenticityScore || !hasPhoneNumber) {
    console.log('Missing columns detected. Recreating table...');

    // Drop and recreate table with correct schema
    db.serialize(() => {
      db.run(`DROP TABLE IF EXISTS kyc_submissions`, (err) => {
        if (err) {
          console.error('Error dropping table:', err.message);
          return;
        }
        console.log('Dropped old table.');
      });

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
          console.error('Error creating table:', err.message);
          return;
        }
        console.log('Created new table with correct schema.');
      });

      // Close the database
      db.close((err) => {
        if (err) {
          console.error('Error closing database:', err.message);
        } else {
          console.log('Database connection closed.');
        }
      });
    });
  } else {
    console.log('Table schema is correct.');
    // Close the database
    db.close((err) => {
      if (err) {
        console.error('Error closing database:', err.message);
      } else {
        console.log('Database connection closed.');
      }
    });
  }
});
