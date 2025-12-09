Digital KYC App - Usage Instructions

This is a Digital Know Your Customer (KYC) application built with Node.js, Express, SQLite, and Tesseract.js for OCR-based document verification.

Prerequisites:
- Node.js (version 14 or higher)
- npm (comes with Node.js)
- A web browser

Installation Steps:
1. Ensure Node.js and npm are installed on your system.
2. Navigate to the project directory in your terminal.
3. Run 'npm install' to install all dependencies.

Running the Application:
1. After installation, run 'npm start' or 'node server.js' to start the server.
2. Open your web browser and go to http://localhost:3000
3. You will be redirected to the login page.

Using the App:
1. Login: Enter your phone number and verify with OTP (OTP is logged in the console for demo purposes).
2. Home Page: View KYC status and guidelines.
3. Start KYC: Begin the 7-step verification process:
   - Step 1: Enter personal details (name, DOB, address)
   - Step 2: Select document type (Aadhaar, PAN, Voter ID, etc.)
   - Step 3: Upload or scan the selected document
   - Step 4: Upload a passport-size photograph
   - Step 5: Capture a live photo for verification
   - Step 6: Review details and submit
   - Step 7: View validation results

Features:
- OCR-based document recognition and data extraction
- Face matching between uploaded and live photos
- DOB and age validation
- Document authenticity checks
- Attempt tracking (3 attempts per step)
- Response time monitoring

Database:
- Uses SQLite (kyc.db)
- Tables: kyc_submissions, attempts
- View submissions: Run 'node view-db.js'
- Fix database schema: Run 'node fix-db.js'

File Structure:
- server.js: Main application server
- public/: Frontend files (HTML, CSS, JS)
- uploads/: Uploaded documents and photos
- kyc.db: SQLite database
- package.json: Dependencies and scripts

Troubleshooting:
- If OCR fails, ensure good image quality
- Check console for error messages
- Database issues: Run fix-db.js

Note: This is a demo application. In production, implement proper OTP sending, secure storage, and additional security measures.
