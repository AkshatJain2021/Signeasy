const axios = require("axios");
const fs = require("fs");
const FormData = require("form-data");
const path = require("path");

const BACKEND_URL = "http://localhost:5001";

async function runTest() {
  console.log("=== Starting Signeasy Backend Proxy End-to-End Test ===");
  
  // 1. Copy a valid local PDF file to test
  const sourcePdfPath = "/Users/akshatjain/Downloads/Akshat.pdf";
  const testFilePath = path.join(__dirname, "test_doc.pdf");
  
  if (!fs.existsSync(sourcePdfPath)) {
    throw new Error(`Test PDF not found at ${sourcePdfPath}`);
  }
  
  fs.copyFileSync(sourcePdfPath, testFilePath);
  console.log(`Copied valid test PDF to: ${testFilePath}`);

  try {
    // 2. Test POST /api/upload
    console.log("\n--- Testing Step 1: Upload ---");
    const form = new FormData();
    form.append("file", fs.createReadStream(testFilePath));
    
    const uploadRes = await axios.post(`${BACKEND_URL}/api/upload`, form, {
      headers: form.getHeaders()
    });
    
    const originalId = uploadRes.data.id;
    console.log(`Upload successful! Original ID: ${originalId}`);

    // 3. Test POST /api/envelope
    console.log("\n--- Testing Step 2: Create Envelope ---");
    const envelopeRes = await axios.post(`${BACKEND_URL}/api/envelope`, {
      original_id: originalId,
      signer_name: "Test Signer",
      signer_email: "akshatjain384+test@gmail.com",
      message: "Testing Signeasy eSignature flow from automated script."
    });

    const envelopeId = envelopeRes.data.id;
    console.log(`Envelope created successfully! Envelope ID: ${envelopeId}`);

    // 4. Test GET /api/envelope/:id
    console.log("\n--- Testing Step 3: Fetch Envelope Status ---");
    const statusRes = await axios.get(`${BACKEND_URL}/api/envelope/${envelopeId}`);
    console.log("Current Envelope Details:", {
      id: statusRes.data.id,
      status: statusRes.data.status,
      recipients: statusRes.data.recipients?.map(r => ({ email: r.email, status: r.status }))
    });

    console.log("\n=== E2E Backend Proxy Test Passed Successfully! ===");
  } catch (error) {
    console.error("\n!!! E2E Test Failed !!!");
    if (error.response) {
      console.error(`Status: ${error.response.status}`);
      console.error("Data:", error.response.data);
    } else {
      console.error(error.message);
    }
  } finally {
    // Clean up dummy file
    if (fs.existsSync(testFilePath)) {
      fs.unlinkSync(testFilePath);
      console.log(`\nCleaned up test file.`);
    }
  }
}

runTest();
