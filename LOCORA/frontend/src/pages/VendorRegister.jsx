import { useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabaseClient";
import "./VendorRegister.css";

const VENDORS_STORAGE_KEY = "locora-vendors";
const MAX_DOCUMENT_SIZE = 1024 * 1024;
const ACCEPTED_DOCUMENT_TYPES = ["application/pdf", "image/jpeg", "image/png"];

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

function readDocument(file, label) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error(`Unable to read ${label}. Please choose another file.`));
        return;
      }

      resolve({
        name: file.name,
        type: file.type,
        size: file.size,
        content: reader.result,
      });
    };
    reader.onerror = () => reject(new Error(`Unable to read ${label}. Please try again.`));
    reader.readAsDataURL(file);
  });
}

function validateDocument(file, label) {
  if (!file || file.size === 0) {
    throw new Error(`Please upload your ${label.toLowerCase()}.`);
  }
  if (!ACCEPTED_DOCUMENT_TYPES.includes(file.type)) {
    throw new Error(`${label} must be a PDF, JPG, or PNG file.`);
  }
  if (file.size > MAX_DOCUMENT_SIZE) {
    throw new Error(`${label} must be 1 MB or smaller.`);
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
  const [localReviewWarning, setLocalReviewWarning] = useState("");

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

    try {
      validateDocument(businessLicense, "Business license");
      validateDocument(idProof, "ID proof");
      setIsSubmitting(true);

      const [licenseDocument, idDocument] = await Promise.all([
        readDocument(businessLicense, "business license"),
        readDocument(idProof, "ID proof"),
      ]);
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

      if (data.session) {
        const { error: profileError } = await supabase.from("vendors").insert({
          user_id: data.user.id,
          business_name: formData.get("businessName").trim(),
          category: formData.get("category"),
          address: formData.get("address").trim(),
          location: `(${coordinates.longitude},${coordinates.latitude})`,
          status: "PENDING_VERIFICATION",
        });

        if (profileError && profileError.code !== "23505") {
          throw new Error(`Account created, but the vendor profile could not be saved: ${profileError.message}`);
        }

        if (profileError?.code === "23505") {
          const { data: existingProfile, error: lookupError } = await supabase
            .from("vendors")
            .select("user_id")
            .eq("user_id", data.user.id)
            .maybeSingle();

          if (lookupError || !existingProfile) {
            throw new Error(
              lookupError?.message ||
                "Account created, but the vendor profile could not be confirmed."
            );
          }
        }
      }

      const vendor = {
        id: data.user.id,
        userId: data.user.id,
        businessName: formData.get("businessName").trim(),
        category: formData.get("category"),
        address: formData.get("address").trim(),
        location: coordinates,
        documents: {
          businessLicense: licenseDocument,
          idProof: idDocument,
        },
        status: "PENDING_VERIFICATION",
        submittedAt: new Date().toISOString(),
      };

      try {
        const savedVendors = JSON.parse(
          localStorage.getItem(VENDORS_STORAGE_KEY) || "[]"
        );
        if (!Array.isArray(savedVendors)) {
          throw new Error("Saved vendor data is invalid.");
        }

        localStorage.setItem(
          VENDORS_STORAGE_KEY,
          JSON.stringify([...savedVendors, vendor])
        );
      } catch (storageError) {
        const detail = storageError instanceof Error ? ` ${storageError.message}` : "";
        setLocalReviewWarning(
          `Your account and application were saved, but the local admin preview could not be updated.${detail}`
        );
      }

      setSignupNeedsConfirmation(!data.session);
      setSubmitted(true);
    } catch (error) {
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
          <h1>Thank you for applying</h1>
          <p>
            Your application is submitted. Our admin team will verify your
            documents shortly.
          </p>
          {signupNeedsConfirmation && (
            <p>
              Check your email to confirm your account, then sign in to LOCORA.
            </p>
          )}
          {localReviewWarning && (
            <p className="vendor-register-error" role="alert">{localReviewWarning}</p>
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
            Prototype note: files are stored in this browser for the mock review flow.
            Do not upload sensitive production documents.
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
