import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabaseClient";
import "./CustomerRegister.css";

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

export default function CustomerRegister() {
  const navigate = useNavigate();
  const [coordinates, setCoordinates] = useState(null);
  const [locationMessage, setLocationMessage] = useState("");
  const [locationError, setLocationError] = useState("");
  const [isLocating, setIsLocating] = useState(false);
  const [formError, setFormError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [registrationMessage, setRegistrationMessage] = useState("");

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
      setFormError("Get your current location before submitting the form.");
      return;
    }

    const formData = new FormData(event.currentTarget);
    setIsSaving(true);

    try {
      const { data, error } = await supabase.auth.signUp({
        email: formData.get("email").trim(),
        password: formData.get("password"),
        options: {
          data: {
            role: "CUSTOMER",
            name: formData.get("name").trim(),
            phone: formData.get("phone").trim(),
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
        const { error: profileError } = await supabase.from("customers").insert({
          user_id: data.user.id,
          role: "customer",
          name: formData.get("name").trim(),
          phone: formData.get("phone").trim(),
          location: `(${coordinates.longitude},${coordinates.latitude})`,
        });

        if (profileError && profileError.code !== "23505") {
          throw new Error(`Account created, but the customer profile could not be saved: ${profileError.message}`);
        }

        if (profileError?.code === "23505") {
          const { data: existingProfile, error: lookupError } = await supabase
            .from("customers")
            .select("user_id")
            .eq("user_id", data.user.id)
            .maybeSingle();

          if (lookupError || !existingProfile) {
            throw new Error(
              lookupError?.message ||
                "Account created, but the customer profile could not be confirmed."
            );
          }
        }
      }

      if (data.session) {
        navigate("/customer-home", { replace: true });
      } else {
        setRegistrationMessage(
          "Your account was created. Check your email to confirm your address, then sign in."
        );
        setIsSaving(false);
      }
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : "Unable to create your account. Please try again."
      );
      setIsSaving(false);
    }
  }

  if (registrationMessage) {
    return (
      <main className="customer-register-page">
        <section className="customer-register-card" role="status">
          <Link className="customer-register-brand" to="/">LOCORA</Link>
          <p className="customer-register-eyebrow">Check your inbox</p>
          <h1>Confirm your email</h1>
          <p className="customer-register-intro">{registrationMessage}</p>
          <Link className="customer-register-submit customer-register-submit-link" to="/login">
            Go to sign in
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="customer-register-page">
      <form className="customer-register-card" onSubmit={handleSubmit}>
        <Link className="customer-register-brand" to="/">LOCORA</Link>
        <p className="customer-register-eyebrow">Join your local marketplace</p>
        <h1>Create your customer account</h1>
        <p className="customer-register-intro">
          Share a few details and your location to get started.
        </p>

        <div className="customer-register-fields">
          <label>
            Name
            <input name="name" type="text" autoComplete="name" required />
          </label>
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
            Phone
            <input
              name="phone"
              type="tel"
              autoComplete="tel"
              required
              pattern="[+0-9() -]{7,20}"
              title="Enter a valid phone number."
            />
          </label>
        </div>

        <section className="customer-location" aria-labelledby="customer-location-title">
          <div>
            <h2 id="customer-location-title">Current location</h2>
            <p>Allow your browser to share your coordinates.</p>
          </div>
          <button
            className="customer-location-button"
            type="button"
            onClick={getCurrentLocation}
            disabled={isLocating}
          >
            {isLocating ? "Getting location..." : "Get My Location"}
          </button>
          {locationMessage && (
            <p className="customer-location-success" role="status">{locationMessage}</p>
          )}
          {locationError && (
            <p className="customer-register-error" role="alert">{locationError}</p>
          )}
        </section>

        {formError && <p className="customer-register-error" role="alert">{formError}</p>}

        <button className="customer-register-submit" type="submit" disabled={isSaving}>
          {isSaving ? "Saving..." : "Create account"}
        </button>
        <p className="customer-register-login">
          Already registered? <Link to="/login">Sign in</Link>
        </p>
      </form>
    </main>
  );
}
