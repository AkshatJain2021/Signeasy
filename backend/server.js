const express = require("express");
const cors = require("cors");
const multer = require("multer");
const axios = require("axios");
const FormData = require("form-data");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 5001;

// Cache the token in memory
let cachedAccessToken = process.env.SIGNEASY_ACCESS_TOKEN;
let tokenExpiryTime = 0; // Epoch time when token expires

// Function to retrieve active access token (fetches new one using Client Credentials if expired/missing)
const getAccessToken = async () => {
  const now = Math.floor(Date.now() / 1000);
  
  // If we have client credentials and either no token or token is close to expiry (within 1 hour)
  if (process.env.CLIENT_ID && process.env.CLIENT_SECRET && (!cachedAccessToken || tokenExpiryTime - now < 3600)) {
    try {
      console.log("Fetching a new access token via Client Credentials flow...");
      const response = await axios.post("https://auth.signeasy.com/oauth/token", {
        client_id: process.env.CLIENT_ID,
        client_secret: process.env.CLIENT_SECRET,
        audience: "https://api-ext.signeasy.com/",
        grant_type: "client_credentials",
        scope: "original:create original:read original:update files:read rs:create rs:read rs:update user:read"
      }, {
        headers: { "Content-Type": "application/json" }
      });

      if (response.data.access_token) {
        cachedAccessToken = response.data.access_token;
        // Access tokens expire in 30 days (2592000 seconds)
        const expiresIn = response.data.expires_in || 2592000;
        tokenExpiryTime = now + expiresIn;
        console.log(`Successfully retrieved new token. Expires in: ${expiresIn}s`);
      }
    } catch (error) {
      console.error("Failed to automatically retrieve token:", error.response?.data || error.message);
      // Fallback to static token from .env if dynamic fetch fails
      if (process.env.SIGNEASY_ACCESS_TOKEN) {
        console.log("Falling back to static token from .env");
        cachedAccessToken = process.env.SIGNEASY_ACCESS_TOKEN;
      } else {
        throw new Error("No valid access token available and client credentials auth failed.");
      }
    }
  }
  
  return cachedAccessToken;
};

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Multer configuration for memory storage (holds files in memory as buffers)
const upload = multer({ storage: multer.memoryStorage() });

// Helper to get headers for Signeasy API
const getSigneasyHeaders = async (extraHeaders = {}) => {
  const token = await getAccessToken();
  return {
    "Authorization": `Bearer ${token}`,
    ...extraHeaders
  };
};

// 1. Upload Original Document
app.post("/api/upload", upload.single("file"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No file uploaded" });
  }

  try {
    const form = new FormData();
    // Forward the file buffer, specifying filename and content-type
    form.append("file", req.file.buffer, {
      filename: req.file.originalname,
      contentType: req.file.mimetype,
    });
    form.append("name", req.file.originalname);
    form.append("rename_if_exists", "true");

    console.log(`Forwarding file ${req.file.originalname} to Signeasy API...`);

    const response = await axios.post("https://api.signeasy.com/v3/original/", form, {
      headers: await getSigneasyHeaders(form.getHeaders())
    });

    console.log("Upload response from Signeasy:", response.data);
    res.json(response.data);
  } catch (error) {
    console.error("Upload Error:", error.response?.data || error.message);
    res.status(error.response?.status || 500).json(error.response?.data || { error: error.message });
  }
});

// 2. Create and Send Envelope (Signature Request)
app.post("/api/envelope", async (req, res) => {
  const { original_id, signer_name, signer_email, message } = req.body;

  if (!original_id || !signer_name || !signer_email) {
    return res.status(400).json({ error: "Missing required fields (original_id, signer_name, signer_email)" });
  }

  try {
    const payload = {
      embedded_signing: false,
      is_ordered: true,
      message: message || "Please review and sign this document.",
      sources: [
        {
          source_id: 1,
          id: parseInt(original_id),
          type: "original"
        }
      ],
      recipients: [
        {
          recipient_id: 1,
          email: signer_email,
          first_name: signer_name,
          order_id: 1
        }
      ]
    };

    console.log("Sending envelope payload to Signeasy API:", JSON.stringify(payload));

    const response = await axios.post("https://api.signeasy.com/v3/rs/envelope/", payload, {
      headers: await getSigneasyHeaders({ "Content-Type": "application/json" })
    });

    console.log("Envelope created successfully:", response.data);
    res.json(response.data);
  } catch (error) {
    console.error("Envelope Creation Error:", error.response?.data || error.message);
    res.status(error.response?.status || 500).json(error.response?.data || { error: error.message });
  }
});

// 3. Get Envelope Status
app.get("/api/envelope/:id", async (req, res) => {
  const envelopeId = parseInt(req.params.id);

  try {
    console.log(`Fetching envelope details directly for ID: ${envelopeId}`);
    
    const response = await axios.get(`https://api.signeasy.com/v3/rs/envelope/${envelopeId}`, {
      headers: await getSigneasyHeaders()
    });

    res.json(response.data);
  } catch (error) {
    console.error("Fetch Envelope Error:", error.response?.data || error.message);
    res.status(error.response?.status || 500).json(error.response?.data || { error: error.message });
  }
});

// 4. Download Signed Document
app.get("/api/download/:id/:source_id", async (req, res) => {
  const { id, source_id } = req.params;

  try {
    const downloadUrl = `https://api.signeasy.com/v3/rs/envelope/signed/${id}/${source_id}/download`;
    console.log(`Downloading signed document from: ${downloadUrl}`);

    const response = await axios.get(downloadUrl, {
      headers: await getSigneasyHeaders(),
      responseType: "stream"
    });

    // Set the headers to force browser to treat it as a PDF attachment download
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="signed_document_${id}.pdf"`);

    response.data.pipe(res);
  } catch (error) {
    console.error("Download Error:", error.response?.data || error.message);
    // If it's a stream, we can't easily read error.response.data as JSON directly without a conversion
    res.status(500).json({ error: "Failed to download signed document. Check if the document is fully completed." });
  }
});

app.listen(PORT, () => {
  console.log(`Signeasy backend proxy running on port ${PORT}`);
});
