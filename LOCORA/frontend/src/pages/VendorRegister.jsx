import { useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabaseClient";
import {
  validateVendorDocument,
  removeVendorDocuments,
  uploadVendorDocument,
} from "../lib/vendorDocuments";
import "./VendorRegister.css";

function getGeolocationError(error) {
  switch (error.code) {
    case error.PERMISSION_DENIED:
      return "Location access was denied. Allow location access in your browser and try again.";
    case error.POSITION_UNAVAILABLE:
      return "Your location could not be determined. Try again in a place with a clearer signal.";
    case error.TIMEOUT:
      return "The location request timed out. Please try again.";
    default:
      return "Unable to get your location. Please try again.";
  }
}

export default function VendorRegister() {
  const [coordinates, setCoordinates] = useState(null);
  const [locationMessage, setLocationMessage] = useState("");
  const [locationError, setLocationError] = useState("");
  const [isLocating, setIsLocating] = useState(false);
  const [formError, setFormError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [signupNeedsConfirmation, setSignupNeedsConfirmation] = useState(false);
  const [uploadWarning, setUploadWarning] = useState("");

  function getCurrentLocation() {
    setLocationError("");
    setLocationMessage("");
    setCoordinates(null);

    if (!navigator.geolocation) {
      setLocationError("Geolocation is not supported by this browser.");
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const location = {
          latitude: coords.latitude,
          longitude: coords.longitude,
        };
        setCoordinates(location);
        setLocationMessage(
          `Location found: ${location.latitude.toFixed(6)}, ${location.longitude.toFixed(6)}`
        );
        setIsLocating(false);
      },
      (error) => {
        setLocationError(getGeolocationError(error));
        setIsLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");

    if (!coordinates) {
      setFormError("Get your business location before submitting the application.");
      return;
    }

    const formData = new FormData(event.currentTarget);
    const businessLicense = formData.get("businessLicense");
    const idProof = formData.get("idProof");
    const uploadedPaths = [];

    try {
      validateVendorDocument(businessLicense, "Business license");
      validateVendorDocument(idProof, "ID proof");
      setIsSubmitting(true);

      const { data, error } = await supabase.auth.signUp({
        email: formData.get("email").trim(),
        password: formData.get("password"),
        options: {
          data: {
            role: "VENDOR",
            business_name: formData.get("businessName").trim(),
            category: formData.get("category"),
            address: formData.get("address").trim(),
            latitude: coordinates.latitude,
            longitude: coordinates.longitude,
          },
        },
      });

      if (error) {
        throw error;
      }
      if (!data.user) {
        throw new Error("Supabase did not return a user after registration.");
      }

      if (!data.session) {
        setSignupNeedsConfirmation(true);
        setUploadWarning(
          "Your account needs email confirmation before the verification documents can be uploaded. After confirming, sign in and upload them from your vendor dashboard."
        );
        setSubmitted(true);
        return;
      }

      const licenseUpload = await uploadVendorDocument(
        data.user.id,
        businessLicense,
        "business-license"
      );
      uploadedPaths.push(licenseUpload.path);

      const idProofUpload = await uploadVendorDocument(
        data.user.id,
        idProof,
        "id-proof"
      );
      uploadedPaths.push(idProofUpload.path);

      const { error: profileError } = await supabase.from("vendors").upsert(
        {
          user_id: data.user.id,
          business_name: formData.get("businessName").trim(),
          category: formData.get("category"),
          address: formData.get("address").trim(),
          location: `(${coordinates.longitude},${coordinates.latitude})`,
          document_url: licenseUpload.url,
          id_document_url: idProofUpload.url,
          status: "PENDING_VERIFICATION",
        },
        { onConflict: "user_id" }
      );

      if (profileError) {
        throw new Error(
          `Documents uploaded, but the vendor profile could not be saved: ${profileError.message}`
        );
      }

      uploadedPaths.length = 0;
      setSignupNeedsConfirmation(false);
      setSubmitted(true);
    } catch (error) {
      if (uploadedPaths.length > 0) {
        try {
          await removeVendorDocuments(uploadedPaths);
        } catch (cleanupError) {
          console.error("Unable to clean up uploaded verification files:", cleanupError);
        }
      }
      setFormError(
        error instanceof Error
          ? error.message
          : "Unable to submit your application. Please try again."
      );
      setIsSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <main className="vendor-register-page">
        <section className="vendor-register-card vendor-submit-success" role="status">
          <span className="vendor-success-mark" aria-hidden="true">✓</span>
          <p className="vendor-register-eyebrow">Application received</p>
          <h1>{signupNeedsConfirmation ? "Confirm your email" : "Thank you for applying"}</h1>
          {signupNeedsConfirmation ? (
            <>
              <p>
                Check your email to confirm your account, then sign in to LOCORA.
              </p>
              <p className="vendor-register-error" role="alert">
                {uploadWarning}
              </p>
            </>
          ) : (
            <p>
              Your application and verification documents were submitted. Our admin team
              will review them shortly.
            </p>
          )}
          <Link className="vendor-register-home-link" to="/">Return to LOCORA</Link>
        </section>
      </main>
    );
  }

  return (
    <main className="vendor-register-page">
      <form className="vendor-register-card" onSubmit={handleSubmit}>
        <Link className="vendor-register-brand" to="/">LOCORA</Link>
        <p className="vendor-register-eyebrow">Partner with your local marketplace</p>
        <h1>Vendor application</h1>
        <p className="vendor-register-intro">
          Submit your business details and verification documents for review.
        </p>

        <div className="vendor-register-fields">
          <label>
            Email
            <input name="email" type="email" autoComplete="email" required />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
            />
          </label>
          <label>
            Business name
            <input name="businessName" type="text" autoComplete="organization" required />
          </label>
          <label>
            Category
            <select name="category" defaultValue="" required>
              <option value="" disabled>Select a category</option>
              <option value="Restaurant">Restaurant</option>
              <option value="Retail">Retail</option>
              <option value="Service">Service</option>
              <option value="Other">Other</option>
            </select>
          </label>
          <label>
            Business address
            <textarea name="address" rows="3" autoComplete="street-address" required />
          </label>
        </div>

        <section className="vendor-location" aria-labelledby="vendor-location-title">
          <div>
            <h2 id="vendor-location-title">Business location</h2>
            <p>Use your browser to get the business coordinates.</p>
          </div>
          <button
            className="vendor-location-button"
            type="button"
            onClick={getCurrentLocation}
            disabled={isLocating}
          >
            {isLocating ? "Getting location..." : "Get My Location"}
          </button>
          {locationMessage && (
            <p className="vendor-location-success" role="status">{locationMessage}</p>
          )}
          {locationError && (
            <p className="vendor-register-error" role="alert">{locationError}</p>
          )}
        </section>

        <fieldset className="vendor-documents">
          <legend>Verification documents</legend>
          <p>Upload a PDF, JPG, or PNG file up to 1 MB for each document.</p>
          <p className="vendor-document-notice">
            Documents are stored in a public bucket. Anyone with a document URL may
            access the file; do not upload sensitive production identity documents.
          </p>
          <label>
            Business license
            <input
              name="businessLicense"
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              required
            />
          </label>
          <label>
            ID proof
            <input
              name="idProof"
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              required
            />
          </label>
        </fieldset>

        {formError && <p className="vendor-register-error" role="alert">{formError}</p>}

        <button className="vendor-register-submit" type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Submitting application..." : "Submit for verification"}
        </button>
        <p className="vendor-register-login">
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      </form>
    </main>
  );
}
