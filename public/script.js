// KYC Application Script

// Smooth step transitions
function animateStep(stepId) {
  const step = document.getElementById(stepId);
  step.style.opacity = '0';
  setTimeout(() => {
    step.style.opacity = '1';
  }, 100);
}

// Image quality checks
function analyzeImageQuality(file) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      canvas.width = img.width;
      canvas.height = img.height;
      ctx.drawImage(img, 0, 0);

      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imageData.data;

      // Blur check: Calculate variance in pixel differences
      let variance = 0;
      let prevGray = 0;
      for (let i = 0; i < data.length; i += 4) {
        const gray = (data[i] + data[i + 1] + data[i + 2]) / 3;
        if (i > 0) variance += Math.pow(gray - prevGray, 2);
        prevGray = gray;
      }
      variance /= data.length / 4;
      const isBlurry = variance < 50; // Threshold for blur

      // Lighting check: Average brightness
      let brightness = 0;
      for (let i = 0; i < data.length; i += 4) {
        brightness += (data[i] + data[i + 1] + data[i + 2]) / 3;
      }
      brightness /= data.length / 4;
      const isPoorLighting = brightness < 100 || brightness > 200; // Too dark or bright

      // Framing check: Simple heuristic (image aspect ratio and edges)
      const aspectRatio = canvas.width / canvas.height;
      const isPoorFraming = aspectRatio < 1.2 || aspectRatio > 2.5; // Not document-like

      resolve({ isBlurry, isPoorLighting, isPoorFraming });
    };
    img.src = URL.createObjectURL(file);
  });
}

function displayQualityHints(quality, targetId) {
  const hintsDiv = document.getElementById(targetId);
  let hints = [];
  let className = 'quality-good';

  if (quality.isBlurry) {
    hints.push('Image appears blurry—hold steady and ensure good focus.');
    className = 'quality-warning';
  }
  if (quality.isPoorLighting) {
    hints.push('Lighting seems inadequate—use even, bright light without shadows.');
    className = 'quality-warning';
  }
  if (quality.isPoorFraming) {
    hints.push('Document may not be properly framed—center it fully in the frame.');
    className = 'quality-warning';
  }

  if (hints.length === 0) {
    hints.push('Image quality looks good! Proceed to next step.');
  }

  hintsDiv.className = `alert ${className}`;
  hintsDiv.innerHTML = `<strong>Quality Check:</strong><br>${hints.join('<br>')}`;
}


let currentStep = 1;

// Step navigation
function nextStep(step) {
  console.log('nextStep called with step:', step, 'currentStep:', currentStep);
  console.log('Validating step', currentStep);
  if (validateStep(currentStep)) {
    console.log('Validation passed, hiding step', currentStep, 'and showing step', step);
    document.getElementById(`step${currentStep}`).classList.add('d-none');
    document.getElementById(`step${step}`).classList.remove('d-none');
    currentStep = step;
    updateProgress();
    animateStep(`step${step}`);
    if (step === 6) showSummary();
    if (step === 7) performValidation();
    if (step === 5) initializeCamera();
    console.log('Navigation completed successfully');
  } else {
    console.log('Validation failed for step', currentStep);
  }
}

function prevStep(step) {
  document.getElementById(`step${currentStep}`).classList.add('d-none');
  document.getElementById(`step${step}`).classList.remove('d-none');
  currentStep = step;
  updateProgress();
  animateStep(`step${step}`);
  if (currentStep !== 5) stopCamera();
}

function updateProgress() {
  const progress = (currentStep / 7) * 100;
  document.getElementById('progressBar').style.width = `${progress}%`;
  document.getElementById('progressText').textContent = `Step ${currentStep} of 7`;
}

function validateStep(step) {
  if (step === 1) {
    return true;
  } else if (step === 2) {
    const docType = document.getElementById('documentType').value;
    if (!docType) {
      alert('Please select a document type.');
      return false;
    }
  } else if (step === 3) {
    const file = document.getElementById('idDocument').files[0];
    if (!file) {
      alert('Please upload a document.');
      return false;
    }
    if (file.size > 5 * 1024 * 1024) { // 5MB limit
      alert('File too large. Max 5MB.');
      return false;
    }
  } else if (step === 4) {
    const photo = document.getElementById('photograph').files[0];
    if (!photo) {
      alert('Please upload a photograph.');
      return false;
    }
    if (photo.size > 5 * 1024 * 1024) { // 5MB limit
      alert('File too large. Max 5MB.');
      return false;
    }
  } else if (step === 5) {
    const livePhoto = document.getElementById('livePhotoPreview').querySelector('img');
    if (!livePhoto) {
      alert('Please capture a real-time photo.');
      return false;
    }
  }
  return true;
}

// Drag-and-drop for document upload
const documentDropZone = document.getElementById('documentDropZone');
const documentFileInput = document.getElementById('idDocument');

documentDropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  documentDropZone.classList.add('bg-light');
});

documentDropZone.addEventListener('dragleave', () => {
  documentDropZone.classList.remove('bg-light');
});

documentDropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  documentDropZone.classList.remove('bg-light');
  const files = e.dataTransfer.files;
  if (files.length) {
    documentFileInput.files = files;
    previewDocument(files[0]);
  }
});

documentFileInput.addEventListener('change', (e) => {
  if (e.target.files[0]) previewDocument(e.target.files[0]);
});

// Drag-and-drop for photograph upload
const photoDropZone = document.getElementById('photoDropZone');
const photoFileInput = document.getElementById('photograph');

photoDropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  photoDropZone.classList.add('bg-light');
});

photoDropZone.addEventListener('dragleave', () => {
  photoDropZone.classList.remove('bg-light');
});

photoDropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  photoDropZone.classList.remove('bg-light');
  const files = e.dataTransfer.files;
  if (files.length) {
    photoFileInput.files = files;
    previewPhoto(files[0]);
  }
});

photoFileInput.addEventListener('change', (e) => {
  if (e.target.files[0]) previewPhoto(e.target.files[0]);
});



// Show summary in Step 6
function showSummary() {
  const name = document.getElementById('fullName').value;
  const dob = document.getElementById('dob').value;
  const addr = document.getElementById('address').value;
  const docType = document.getElementById('documentType').value;
  const docFile = document.getElementById('idDocument').files[0];
  const photoFile = document.getElementById('photograph').files[0];
  const livePhoto = document.getElementById('livePhotoPreview').querySelector('img');
  document.getElementById('summary').innerHTML = `
    <div class="alert alert-info">
      <strong>Review:</strong><br>
      Name: ${name}<br>
      DOB: ${dob}<br>
      Address: ${addr}<br>
      Document Type: ${docType}<br>
      Document: ${docFile ? docFile.name : 'None'}<br>
      Photograph: ${photoFile ? photoFile.name : 'None'}<br>
      Live Photo: ${livePhoto ? 'Captured' : 'None'}
    </div>
  `;
}

// Preview functions for document and photo
async function previewDocument(file) {
  const preview = document.getElementById('documentPreview');
  preview.innerHTML = `<p>Uploaded: ${file.name}</p>`;
  if (file.type.startsWith('image/')) {
    const img = document.createElement('img');
    img.src = URL.createObjectURL(file);
    img.style.maxWidth = '100%';
    img.style.maxHeight = '200px';
    preview.appendChild(img);

    // Analyze quality
    analyzeImageQuality(file).then((quality) => {
      displayQualityHints(quality, 'documentQualityHints');
    });

    // Classify document
    const formData = new FormData();
    formData.append('idDocument', file);
    try {
      const response = await fetch('/classify-document', {
        method: 'POST',
        body: formData
      });
      const result = await response.json();
      const documentTypeDiv = document.createElement('div');
      documentTypeDiv.className = 'alert alert-info mt-2';
      documentTypeDiv.innerHTML = `<strong>Detected Document Type:</strong> ${result.documentType}`;
      preview.appendChild(documentTypeDiv);


    } catch (error) {
      console.error('Classification error:', error);
    }
  }
}

async function previewPhoto(file) {
  const preview = document.getElementById('photoPreview');
  preview.innerHTML = `<p>Uploaded: ${file.name}</p>`;
  if (file.type.startsWith('image/')) {
    const img = document.createElement('img');
    img.src = URL.createObjectURL(file);
    img.style.maxWidth = '100%';
    img.style.maxHeight = '200px';
    preview.appendChild(img);
  }
}

// Camera functionality
let stream;

async function initializeCamera() {
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: true });
    const video = document.getElementById('liveVideo');
    video.srcObject = stream;
    video.play(); // Start playing the video stream
  } catch (error) {
    alert('Camera access denied or not available. Please check your permissions.');
    console.error('Camera error:', error);
  }
}

function stopCamera() {
  if (stream) {
    stream.getTracks().forEach(track => track.stop());
    stream = null;
  }
}

document.getElementById('captureBtn').addEventListener('click', () => {
  const video = document.getElementById('liveVideo');
  const canvas = document.getElementById('liveCanvas');
  const ctx = canvas.getContext('2d');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  ctx.drawImage(video, 0, 0);

  const img = document.createElement('img');
  img.src = canvas.toDataURL('image/png');
  img.style.maxHeight = '200px';

  const preview = document.getElementById('livePhotoPreview');
  preview.innerHTML = '';
  preview.appendChild(img);

  // Convert to blob and add to form
  canvas.toBlob((blob) => {
    const file = new File([blob], 'live-photo.png', { type: 'image/png' });
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(file);
    document.getElementById('livePhoto').files = dataTransfer.files;
  });
});

// Perform validation in Step 7
async function performValidation() {
  const validationResultsDiv = document.getElementById('validationResults');
  const finalSubmitBtn = document.getElementById('finalSubmitBtn');

  // Show loading state
  validationResultsDiv.innerHTML = '<div class="alert alert-info">Performing validation checks...</div>';
  finalSubmitBtn.disabled = true;

  try {
    const formData = new FormData(document.getElementById('kycForm'));

    const response = await fetch('/validate-kyc', {
      method: 'POST',
      body: formData
    });

    const result = await response.json();

    // Update checkpoints with icons
    const checkpoints = [
      { id: 'icon-dob', valid: result.dobValid },
      { id: 'icon-doc', valid: result.documentClear },
      { id: 'icon-photo', valid: result.faceMatched }
    ];

    checkpoints.forEach(checkpoint => {
      const icon = document.getElementById(checkpoint.id);
      if (checkpoint.valid) {
        icon.className = 'bi bi-check-circle-fill text-success me-2';
      } else {
        icon.className = 'bi bi-x-circle-fill text-danger me-2';
      }
    });

    // Display validation results
    let resultsHtml = '<div class="list-group">';
    let allPassed = true;

    // DOB Validation
    resultsHtml += '<div class="list-group-item d-flex align-items-center">';
    if (result.dobValid) {
      resultsHtml += '<i class="bi bi-check-circle-fill text-success me-3 fs-4"></i>';
    } else {
      resultsHtml += '<i class="bi bi-x-circle-fill text-danger me-3 fs-4"></i>';
      allPassed = false;
    }
    resultsHtml += '<div>';
    resultsHtml += '<strong>Date of Birth & Age Check</strong>';
    if (!result.dobValid) {
      resultsHtml += `<br><small class="text-muted">DOB does not match ID or applicant is not 18 years old</small>`;
    }
    resultsHtml += '</div></div>';

    // Document Clarity
    resultsHtml += '<div class="list-group-item d-flex align-items-center">';
    if (result.documentClear) {
      resultsHtml += '<i class="bi bi-check-circle-fill text-success me-3 fs-4"></i>';
    } else {
      resultsHtml += '<i class="bi bi-x-circle-fill text-danger me-3 fs-4"></i>';
      allPassed = false;
    }
    resultsHtml += '<div>';
    resultsHtml += '<strong>Document Clarity</strong>';
    if (!result.documentClear) {
      resultsHtml += `<br><small class="text-muted">Document is not clear or visible</small>`;
    }
    resultsHtml += '</div></div>';

    // Face Matching
    resultsHtml += '<div class="list-group-item d-flex align-items-center">';
    if (result.faceMatched) {
      resultsHtml += '<i class="bi bi-check-circle-fill text-success me-3 fs-4"></i>';
    } else {
      resultsHtml += '<i class="bi bi-x-circle-fill text-danger me-3 fs-4"></i>';
      allPassed = false;
    }
    resultsHtml += '<div>';
    resultsHtml += '<strong>Photo Matching</strong>';
    if (!result.faceMatched) {
      resultsHtml += `<br><small class="text-muted">Passport photo and live photo do not match (less than 50% similarity)</small>`;
    }
    resultsHtml += '</div></div>';

    resultsHtml += '</div>';

    // Overall result
    if (allPassed) {
      resultsHtml += '<div class="alert alert-success mt-3"><i class="bi bi-check-circle-fill me-2"></i><strong>KYC Verified Successfully!</strong> All validation checks have passed.</div>';
      finalSubmitBtn.disabled = false;
      finalSubmitBtn.textContent = 'Complete KYC';
    } else {
      resultsHtml += '<div class="alert alert-danger mt-3"><i class="bi bi-x-circle-fill me-2"></i><strong>KYC Verification Failed!</strong> Please review the failed checks and try again.</div>';
      finalSubmitBtn.disabled = true;
      finalSubmitBtn.textContent = 'Cannot Complete - Fix Issues';
    }

    validationResultsDiv.innerHTML = resultsHtml;

  } catch (error) {
    console.error('Validation error:', error);
    validationResultsDiv.innerHTML = '<div class="alert alert-danger">Validation failed. Please try again.</div>';
    finalSubmitBtn.disabled = true;
  }
}

// Final submit function
function finalSubmit() {
  const finalSubmitBtn = document.getElementById('finalSubmitBtn');
  if (!finalSubmitBtn.disabled) {
    // Trigger the form submission
    document.getElementById('kycForm').dispatchEvent(new Event('submit'));
  }
}

// Function to go back to home page
function goHome() {
  window.location.href = 'home.html';
}

// Form submission with instant feedback
document.getElementById('kycForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const resultDiv = document.getElementById('result');
  const errorDiv = document.getElementById('error-message');
  const attemptInfo = document.getElementById('attempt-info');
  const currentAttemptSpan = document.getElementById('current-attempt');

  // Show loading state
  resultDiv.innerHTML = '<div class="alert alert-info">Processing your KYC submission...</div>';
  errorDiv.style.display = 'none';

  try {
    console.log('Starting KYC submission...');
    const formData = new FormData(e.target);
    console.log('Form data files:', Array.from(formData.entries()).map(([key, value]) => `${key}: ${value instanceof File ? value.name : value}`));

    const response = await fetch('/submit-kyc', {
      method: 'POST',
      body: formData
    });

    console.log('Response status:', response.status);
    const message = await response.text();
    console.log('Response message:', message);

    if (response.ok) {
      resultDiv.innerHTML = `<div class="alert alert-success" style="padding: 0.5rem 1rem; margin-bottom: 0.5rem; border-radius: 0.375rem; font-size: 0.9rem;">${message}</div>`;
      errorDiv.style.display = 'none';
      attemptInfo.style.display = 'none';

      // Set KYC status in localStorage based on response
      if (message.includes('KYC verified successfully')) {
        localStorage.setItem('kycStatus', 'approved');
      } else if (message.includes('Verification failed')) {
        localStorage.setItem('kycStatus', 'failed');
      }

      // Auto-redirect to home page after 5 seconds for any successful submission
      setTimeout(() => {
        window.location.href = 'home.html';
      }, 5000);
    } else if (response.status === 429) {
      // Max attempts exceeded
      resultDiv.innerHTML = '';
      errorDiv.innerHTML = `<strong>Maximum Attempts Exceeded:</strong> ${message}`;
      errorDiv.style.display = 'block';
      attemptInfo.style.display = 'none';
    } else if (response.status === 409) {
      // Duplicate document
      resultDiv.innerHTML = '';
      errorDiv.innerHTML = `<strong>Duplicate Document:</strong> ${message}`;
      errorDiv.style.display = 'block';
    } else {
      // Other errors
      resultDiv.innerHTML = `<div class="alert alert-warning">${message}</div>`;
      errorDiv.style.display = 'none';
    }

    // Update attempt counter if attempt info is in the message
    const attemptMatch = message.match(/\(Attempt (\d+)\/3\)/);
    if (attemptMatch) {
      currentAttemptSpan.textContent = attemptMatch[1];
      attemptInfo.style.display = 'block';
    }
  } catch (error) {
    console.error('Submission error:', error);
    resultDiv.innerHTML = '<div class="alert alert-danger">Network error. Please try again.</div>';
    errorDiv.style.display = 'none';
  }
});
