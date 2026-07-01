const axios = require("axios");
const dotenv = require("dotenv");
const path = require("path");

dotenv.config({ path: path.join(__dirname, ".env") });

async function check() {
  console.log("=== Fetching Current Envelope Status ===");
  try {
    // 1. Get Token
    const authRes = await axios.post("https://auth.signeasy.com/oauth/token", {
      client_id: process.env.CLIENT_ID,
      client_secret: process.env.CLIENT_SECRET,
      audience: "https://api-ext.signeasy.com/",
      grant_type: "client_credentials",
      scope: "original:create original:read original:update files:read rs:create rs:read rs:update user:read"
    });
    const token = authRes.data.access_token;
    console.log("Token retrieved successfully.");

    // 2. Fetch list of envelopes
    const listRes = await axios.get("https://api.signeasy.com/v3/rs/envelope/", {
      headers: { "Authorization": `Bearer ${token}` }
    });

    console.log(`\nFound ${listRes.data.files?.length || 0} envelopes in list.`);
    const targetEnvelopeId = 103418372;
    const envInList = listRes.data.files?.find(f => f.id === targetEnvelopeId);
    
    if (envInList) {
      console.log("\n--- Envelope Status in LIST ---");
      console.log(JSON.stringify(envInList, null, 2));
    } else {
      console.log(`\nEnvelope ${targetEnvelopeId} NOT found in list. Available IDs:`, listRes.data.files?.map(f => f.id));
    }

    // 3. Try fetching details directly from GET /v3/rs/envelope/{id}
    try {
      const detailRes = await axios.get(`https://api.signeasy.com/v3/rs/envelope/${targetEnvelopeId}`, {
        headers: { "Authorization": `Bearer ${token}` }
      });
      console.log("\n--- Envelope Details from direct GET ---");
      console.log(JSON.stringify(detailRes.data, null, 2));
    } catch (e) {
      console.log(`\nDirect GET for envelope ${targetEnvelopeId} failed with status: ${e.response?.status}. Message:`, e.response?.data);
    }
  } catch (error) {
    console.error("Error checking status:", error.response?.data || error.message);
  }
}

check();
