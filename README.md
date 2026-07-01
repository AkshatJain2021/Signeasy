# Signeasy eSignature Integration Demo

A React and Express application demonstrating a complete, end-to-end eSignature workflow using the **Signeasy API (v3)**. 

The application allows users to:
1. **Upload** a local PDF document to Signeasy.
2. **Send** a signature request to a recipient via email (Non-Embedded / Email-based Signing).
3. **Track** the status of the signature request in real-time (Uploaded ➜ Sent ➜ Viewed ➜ Completed).
4. **Download** the fully signed PDF once completed.

---

## 🛠️ Tech Stack

* **Frontend:** React, Vite 5, CSS3 (Premium dark-mode glassmorphic interface).
* **Backend Proxy:** Node.js, Express, Axios, Multer (Handles file uploads and dynamic OAuth token retrieval).

---

## 🚀 Setup & Installation

### 1. Prerequisites
Ensure you have **Node.js (v20.14.0 or higher)** and `npm` installed.

### 2. Configure Backend Credentials
1. Navigate to the `backend/` directory:
   ```bash
   cd backend/
   ```
2. Create a `.env` file based on the provided template:
   ```bash
   cp .env.example .env
   ```
3. Open `.env` and fill in your Signeasy Sandbox Application credentials:
   ```env
   PORT=5001
   CLIENT_ID=your_client_id_here
   CLIENT_SECRET=your_client_secret_here
   ```
   *(Ensure you have enabled the required scopes: `original:create`, `original:read`, `original:update`, `files:read`, `rs:create`, `rs:read`, `rs:update`, `user:read` inside your Signeasy Developer Portal.)*

### 3. Run the Servers

#### Start the Backend Proxy:
In one terminal window, navigate to the `backend/` directory and run:
```bash
npm install
npm start
```
*Runs on `http://localhost:5001`*

#### Start the Frontend Web App:
In a separate terminal window, navigate to the `frontend/` directory and run:
```bash
npm install
npm run dev
```
*Runs on `http://localhost:5174` (or `http://localhost:5173` depending on port availability)*

---

## 💡 Design & Architectural Assumptions

1. **Client Credentials Flow:** We implement Signeasy's recommended *Client Credentials Grant Flow* for server-to-server applications. The backend dynamically requests and caches a 30-day access token using the Client ID and Client Secret, removing the need for manual token rotation.
2. **Proxy Architecture:** To prevent CORS blockages when making requests directly to `api.signeasy.com` from the browser, all API requests are routed through a thin local Express proxy.
3. **Strict PDF Verification:** Signeasy's document parser performs content validation. When testing document uploads, a valid, non-corrupt PDF file must be uploaded (plain text files renamed to `.pdf` will trigger a 500 document validation failure).
4. **Polling-Based Tracking:** To keep the demo local, self-contained, and easy to run without requiring public tunneling tools (like ngrok), the UI polls the `/api/envelope/:id` endpoint every 5 seconds to track state changes.

---

## 🏗️ Scope for Future Improvements

* **Webhooks for Real-Time State:** For a production build, polling should be replaced with a webhook listener on the backend. You would register a webhook callback for event types `rs.finalized` and `rs.declined` to trigger instant state updates.
* **Custom Signature Fields:** The current flow sends a document for signature without pre-placed fields. You can specify exact signing coordinate offsets or anchor texts inside the `fields_payload` parameter of the envelope creation endpoint.
* **Multi-Signer Support:** The frontend interface currently takes one recipient. The backend proxy can easily support multiple signers by expanding the `recipients` array in the request body.
