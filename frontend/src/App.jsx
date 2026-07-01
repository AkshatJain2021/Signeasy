import { useState, useEffect, useRef } from "react";
import "./App.css";

function App() {
  // Form states
  const [file, setFile] = useState(null);
  const [signerName, setSignerName] = useState("");
  const [signerEmail, setSignerEmail] = useState("");
  const [message, setMessage] = useState("Please review and sign this document.");

  // Workflow states
  const [originalId, setOriginalId] = useState(null);
  const [envelopeId, setEnvelopeId] = useState(null);
  const [status, setStatus] = useState(""); // incomplete, complete, recipient_declined, canceled
  const [signerStatus, setSignerStatus] = useState(""); // not_viewed, viewed, finalized, declined
  const [isPolling, setIsPolling] = useState(false);

  // UI States
  const [loading, setLoading] = useState(false);
  const [loadingText, setLoadingText] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [dragActive, setDragActive] = useState(false);

  const fileInputRef = useRef(null);
  const pollTimerRef = useRef(null);

  // Poll status when envelopeId is set
  useEffect(() => {
    if (envelopeId) {
      setIsPolling(true);
      fetchStatus(); // fetch immediately
      pollTimerRef.current = setInterval(fetchStatus, 5000); // check status every 5 seconds
    }

    return () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
      }
    };
  }, [envelopeId]);

  // Fetch status of the envelope from backend proxy
  const fetchStatus = async () => {
    if (!envelopeId) return;

    try {
      const response = await fetch(`/api/envelope/${envelopeId}`);
      if (!response.ok) {
        throw new Error("Failed to fetch envelope status");
      }
      const data = await response.json();
      
      setStatus(data.status);
      
      // Extract signer status
      if (data.recipients && data.recipients.length > 0) {
        setSignerStatus(data.recipients[0].status);
      }

      // If signed/completed, cancel polling
      if (data.status === "complete" || data.status === "recipient_declined" || data.status === "canceled") {
        setIsPolling(false);
        if (pollTimerRef.current) {
          clearInterval(pollTimerRef.current);
        }
      }
    } catch (err) {
      console.error("Status check failed:", err.message);
    }
  };

  // Stop polling and reset workflow
  const handleReset = () => {
    setFile(null);
    setSignerName("");
    setSignerEmail("");
    setMessage("Please review and sign this document.");
    setOriginalId(null);
    setEnvelopeId(null);
    setStatus("");
    setSignerStatus("");
    setError("");
    setSuccess("");
    setIsPolling(false);
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
    }
  };

  // Drag & Drop handlers
  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const droppedFile = e.dataTransfer.files[0];
      if (droppedFile.type === "application/pdf") {
        setFile(droppedFile);
      } else {
        setError("Only PDF files are supported for signing.");
      }
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
    }
  };

  // Main Submit Handler: Upload & Send request
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!file) {
      setError("Please select a PDF document to sign.");
      return;
    }
    if (!signerName.trim() || !signerEmail.trim()) {
      setError("Please provide signer name and email.");
      return;
    }

    setLoading(true);
    
    try {
      // Step 1: Upload Original Document
      setLoadingText("Uploading document to Signeasy...");
      const uploadForm = new FormData();
      uploadForm.append("file", file);
      
      const uploadResponse = await fetch("/api/upload", {
        method: "POST",
        body: uploadForm
      });
      
      if (!uploadResponse.ok) {
        const errData = await uploadResponse.json();
        throw new Error(errData.error || "Failed to upload document");
      }
      
      const uploadData = await uploadResponse.json();
      const uploadedId = uploadData.id;
      setOriginalId(uploadedId);

      // Step 2: Send Envelope Request
      setLoadingText("Creating signature request...");
      const envelopeResponse = await fetch("/api/envelope", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          original_id: uploadedId,
          signer_name: signerName,
          signer_email: signerEmail,
          message: message
        })
      });

      if (!envelopeResponse.ok) {
        const errData = await envelopeResponse.json();
        throw new Error(errData.error || "Failed to create signature request");
      }

      const envelopeData = await envelopeResponse.json();
      setEnvelopeId(envelopeData.id);
      setSuccess("Signature request sent successfully! Checking status...");
    } catch (err) {
      setError(err.message || "An unexpected error occurred during setup.");
    } finally {
      setLoading(false);
      setLoadingText("");
    }
  };

  // Render Status Badge
  const renderStatusBadge = () => {
    let badgeClass = "badge-pending";
    let text = "Pending";

    if (status === "complete") {
      badgeClass = "badge-success";
      text = "Signed & Completed";
    } else if (status === "recipient_declined") {
      badgeClass = "badge-danger";
      text = "Declined by Signer";
    } else if (status === "canceled") {
      badgeClass = "badge-danger";
      text = "Canceled";
    } else if (status === "incomplete") {
      if (signerStatus === "viewed") {
        badgeClass = "badge-info";
        text = "Viewed by Signer";
      } else {
        badgeClass = "badge-warning";
        text = "Sent (Waiting for Signer)";
      }
    }

    return <span className={`status-badge ${badgeClass}`}>{text}</span>;
  };

  return (
    <div className="container">
      <header className="header">
        <h1 className="logo-text">Signeasy <span>eSignature Hub</span></h1>
        <p className="subtitle">Securely request, track, and download signed agreements</p>
      </header>

      <main className="main-content">
        {/* Error and Success notifications */}
        {error && <div className="notification error-message">{error}</div>}
        {success && <div className="notification success-message">{success}</div>}

        <div className="grid">
          {/* Form Side */}
          <div className="card form-card">
            <h2>Start a Signature Request</h2>
            
            <form onSubmit={handleSubmit}>
              {/* File Upload Zone */}
              <div 
                className={`upload-zone ${dragActive ? "active" : ""} ${file ? "has-file" : ""}`}
                onDragEnter={handleDrag}
                onDragLeave={handleDrag}
                onDragOver={handleDrag}
                onDrop={handleDrop}
                onClick={() => !file && fileInputRef.current.click()}
              >
                <input 
                  type="file" 
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  accept="application/pdf"
                  style={{ display: "none" }}
                  disabled={loading || envelopeId}
                />
                
                <div className="upload-icon">📄</div>
                {file ? (
                  <div className="file-info">
                    <p className="file-name">{file.name}</p>
                    <p className="file-size">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                    {!envelopeId && (
                      <button 
                        type="button" 
                        className="btn-text btn-remove" 
                        onClick={(e) => {
                          e.stopPropagation();
                          setFile(null);
                        }}
                      >
                        Change File
                      </button>
                    )}
                  </div>
                ) : (
                  <div>
                    <p className="upload-prompt">Drag and drop your PDF here</p>
                    <p className="upload-subprompt">or click to browse from files (Max 25MB)</p>
                  </div>
                )}
              </div>

              {/* Form Input fields */}
              <div className="form-group">
                <label htmlFor="signerName">Signer Name</label>
                <input 
                  type="text" 
                  id="signerName"
                  value={signerName}
                  onChange={(e) => setSignerName(e.target.value)}
                  placeholder="e.g., Akshat Jain"
                  disabled={loading || envelopeId}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="signerEmail">Signer Email</label>
                <input 
                  type="email" 
                  id="signerEmail"
                  value={signerEmail}
                  onChange={(e) => setSignerEmail(e.target.value)}
                  placeholder="e.g., akshatjain384+1@gmail.com"
                  disabled={loading || envelopeId}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="message">Custom Email Message</label>
                <textarea 
                  id="message"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Provide instructions to the signer..."
                  rows="3"
                  disabled={loading || envelopeId}
                />
              </div>

              {!envelopeId ? (
                <button 
                  type="submit" 
                  className="btn btn-primary btn-block"
                  disabled={loading}
                >
                  {loading ? (
                    <span className="spinner-container">
                      <span className="spinner"></span> {loadingText}
                    </span>
                  ) : (
                    "Send Request via Email"
                  )}
                </button>
              ) : (
                <button 
                  type="button" 
                  className="btn btn-secondary btn-block"
                  onClick={handleReset}
                >
                  Start New Request
                </button>
              )}
            </form>
          </div>

          {/* Stepper / Tracking Side */}
          <div className="card status-card">
            <h2>Request Tracking & Details</h2>
            
            {!envelopeId ? (
              <div className="empty-state">
                <p>Send a signature request to activate real-time status tracking.</p>
              </div>
            ) : (
              <div className="tracking-container">
                <div className="envelope-details">
                  <div className="detail-item">
                    <span className="detail-label">Envelope ID:</span>
                    <span className="detail-value">{envelopeId}</span>
                  </div>
                  <div className="detail-item">
                    <span className="detail-label">Original ID:</span>
                    <span className="detail-value">{originalId}</span>
                  </div>
                  <div className="detail-item">
                    <span className="detail-label">Status:</span>
                    {renderStatusBadge()}
                  </div>
                </div>

                {/* Progress Stepper */}
                <div className="stepper">
                  {/* Step 1: Upload */}
                  <div className="step active">
                    <div className="step-number">✓</div>
                    <div className="step-content">
                      <h3>Document Uploaded</h3>
                      <p>Master document successfully saved to Signeasy</p>
                    </div>
                  </div>

                  {/* Step 2: Sent */}
                  <div className="step active">
                    <div className="step-number">✓</div>
                    <div className="step-content">
                      <h3>Signature Request Sent</h3>
                      <p>Notification email dispatched to <strong>{signerEmail}</strong></p>
                    </div>
                  </div>

                  {/* Step 3: Viewed */}
                  <div className={`step ${signerStatus === "viewed" || status === "complete" ? "active" : ""} ${isPolling && signerStatus !== "viewed" && status !== "complete" ? "polling" : ""}`}>
                    <div className="step-number">
                      {status === "complete" || signerStatus === "viewed" ? "✓" : "3"}
                    </div>
                    <div className="step-content">
                      <h3>Signer Viewed</h3>
                      <p>
                        {signerStatus === "viewed" || status === "complete" 
                          ? "The recipient has opened the signing link" 
                          : "Waiting for recipient to view document..."}
                      </p>
                    </div>
                  </div>

                  {/* Step 4: Signed */}
                  <div className={`step ${status === "complete" ? "completed" : ""} ${status === "recipient_declined" ? "declined" : ""}`}>
                    <div className="step-number">
                      {status === "complete" ? "✓" : status === "recipient_declined" ? "✗" : "4"}
                    </div>
                    <div className="step-content">
                      <h3>Completed Document</h3>
                      <p>
                        {status === "complete" 
                          ? "Signatures applied! Ready to download" 
                          : status === "recipient_declined" 
                          ? "The request was declined by the signer" 
                          : "Waiting for signatures to be completed..."}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="actions-section">
                  {status === "complete" ? (
                    <a 
                      href={`/api/download/${envelopeId}/${originalId}`} 
                      className="btn btn-success btn-block text-center"
                      download
                    >
                      Download Signed PDF
                    </a>
                  ) : (
                    <button 
                      className="btn btn-secondary btn-block" 
                      onClick={fetchStatus}
                      disabled={!isPolling}
                    >
                      {isPolling ? (
                        <span className="polling-indicator-container">
                          <span className="dot-pulse"></span> Polling Status... Refresh Now
                        </span>
                      ) : (
                        "Refresh Status"
                      )}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export default App;
