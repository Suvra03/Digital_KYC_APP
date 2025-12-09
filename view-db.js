const sqlite3 = require('sqlite3').verbose();

// Open the database
const db = new sqlite3.Database('./kyc.db', (err) => {
  if (err) {
    console.error('Error opening database:', err.message);
    return;
  }
  console.log('Connected to the SQLite database.');
});

// Query to view all submissions
db.all(`SELECT * FROM kyc_submissions`, [], (err, rows) => {
  if (err) {
    console.error('Error querying database:', err.message);
    return;
  }

  console.log('KYC Submissions:');
  if (rows.length === 0) {
    console.log('No submissions found.');
  } else {
    rows.forEach((row, index) => {
      console.log(`\n--- Submission ${index + 1} ---`);
      console.log(`ID: ${row.id}`);
      console.log(`Full Name: ${row.fullName}`);
      console.log(`DOB: ${row.dob}`);
      console.log(`Address: ${row.address}`);
      console.log(`Selected Document Type: ${row.selectedDocumentType}`);
      console.log(`Detected Document Type: ${row.detectedDocumentType}`);
      console.log(`Status: ${row.status}`);
      console.log(`Submitted At: ${row.submittedAt}`);
      console.log(`Document Hash: ${row.documentHash}`);
      console.log(`User Identifier: ${row.userIdentifier}`);
      console.log(`Validation Results: ${row.validationResults}`);
      console.log(`Face Match Score: ${row.faceMatchScore}`);
      console.log(`Authenticity Score: ${row.authenticityScore}`);
      console.log(`Phone Number: ${row.phoneNumber}`);
      console.log(`Document Path: ${row.documentPath}`);
      console.log(`Photograph Path: ${row.photographPath}`);
      console.log(`Live Photo Path: ${row.livePhotoPath}`);
    });
  }

  // Close the database
  db.close((err) => {
    if (err) {
      console.error('Error closing database:', err.message);
    } else {
      console.log('\nDatabase connection closed.');
    }
  });
});
