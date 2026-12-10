import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Navbar from "../components/Navbar";
import { useAuth } from "../auth/useAuth";
import { supabase } from "../lib/supabaseClient";
import "./CustomerProfile.css";

const PROFILE_FIELDS =
  "name, phone, address, city, state, postal_code, location";

function normalizeLocation(location) {
  if (typeof location === "string") {
    const match = /^\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)$/.exec(
      location
    );
    if (match) {
      return `(${Number(match[1])},${Number(match[2])})`;
    }
  }

  if (
    location &&
    typeof location.x === "number" &&
    typeof location.y === "number"
  ) {
    return `(${location.x},${location.y})`;
  }

  return null;
}

function formatLocation(location) {
  const normalizedLocation = normalizeLocation(location);
  const match = normalizedLocation
    ? /^\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)$/.exec(
        normalizedLocation
      )
    : null;
  return match
    ? `${Number(match[2]).toFixed(5)}, ${Number(match[1]).toFixed(5)}`
    : "No saved location";
}

function getCurrentPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Geolocation is not supported by this browser."));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve(coords),
      reject,
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  });
}

export default function Profile() {
  const { user } = useAuth();
  const [form, setForm] = useState({
    name: "",
    phone: "",
    address: "",
    city: "",
    state: "",
    postal_code: "",
    location: null,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [profileExists, setProfileExists] = useState(false);
  const [savedForm, setSavedForm] = useState({
    name: "",
    phone: "",
    address: "",
    city: "",
    state: "",
    postal_code: "",
    location: null,
  });
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [isLocating, setIsLocating] = useState(false);

  useEffect(() => {
    let isMounted = true;

    async function loadProfile() {
      if (!user?.id) {
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      setError("");
      try {
        const { data, error: profileError } = await supabase
          .from("customers")
          .select(PROFILE_FIELDS)
          .eq("user_id", user.id)
          .maybeSingle();

        if (profileError) {
          console.error("Failed to fetch customer profile:", profileError);
          throw profileError;
        }
        if (!data) {
          throw new Error("Your customer profile could not be found.");
        }
        if (isMounted) {
          const nextForm = {
            name: data.name || "",
            phone: data.phone || "",
            address: data.address || "",
            city: data.city || "",
            state: data.state || "",
            postal_code: data.postal_code || "",
            location: normalizeLocation(data.location),
          };
          setForm(nextForm);
          setSavedForm(nextForm);
          setProfileExists(true);
        }
      } catch (profileError) {
        if (isMounted) {
          setError(
            profileError instanceof Error
              ? profileError.message
              : "Unable to load your customer profile."
          );
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    loadProfile();
    return () => {
      isMounted = false;
    };
  }, [user?.id]);

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setMessage("");
  }

  function cancelEditing() {
    setForm(savedForm);
    setIsEditing(false);
    setError("");
    setMessage("");
  }

  async function handleSave(event) {
    event.preventDefault();
    setIsSaving(true);
    setError("");
    setMessage("");

    try {
      const updates = {
        name: form.name.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        city: form.city.trim(),
        state: form.state.trim(),
        postal_code: form.postal_code.trim(),
      };
      if (form.location && form.location !== savedForm.location) {
        updates.location = form.location;
      }

      const { data, error: updateError } = await supabase
        .from("customers")
        .update(updates)
        .eq("user_id", user.id)
        .select(PROFILE_FIELDS)
        .single();

      if (updateError) {
        throw updateError;
      }

      const nextForm = {
        name: data.name || "",
        phone: data.phone || "",
        address: data.address || "",
        city: data.city || "",
        state: data.state || "",
        postal_code: data.postal_code || "",
        location: normalizeLocation(data.location),
      };
      setForm(nextForm);
      setSavedForm(nextForm);
      setIsEditing(false);
      setMessage("Your profile has been updated.");
    } catch (updateError) {
      console.error("Failed to update customer profile:", updateError);
      setError(
        updateError instanceof Error
          ? updateError.message
          : "Unable to update your profile."
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function updateCurrentLocation() {
    setIsLocating(true);
    setError("");
    setMessage("");

    try {
      const coords = await getCurrentPosition();
      setForm((current) => ({
        ...current,
        location: `(${coords.longitude},${coords.latitude})`,
      }));
      setMessage("Current location captured. Save Changes to store it.");
    } catch (locationError) {
      setError(
        locationError instanceof Error
          ? locationError.message
          : "Unable to get your current location."
      );
    } finally {
      setIsLocating(false);
    }
  }

  return (
    <main className="customer-profile-page">
      <Navbar />
      <section className="customer-profile-content">
        <Link className="customer-profile-back" to="/customer-home">
          ← Back to shopping
        </Link>
        <header className="customer-profile-heading">
          <p>YOUR ACCOUNT</p>
          <h1>My Profile</h1>
          <span>Keep your contact and delivery details up to date.</span>
        </header>

        {error && <p className="customer-profile-error" role="alert">{error}</p>}
        {message && <p className="customer-profile-success" role="status">{message}</p>}

        {isLoading ? (
          <p className="customer-profile-loading" role="status">Loading your profile...</p>
        ) : profileExists ? (
          <form className="customer-profile-card" onSubmit={handleSave}>
            <div className="customer-profile-card-heading">
              <h2>Customer details</h2>
              {isEditing ? (
                <span className="customer-profile-editing-label">Editing</span>
              ) : (
                <button
                  className="customer-profile-edit"
                  onClick={() => {
                    setError("");
                    setMessage("");
                    setIsEditing(true);
                  }}
                  type="button"
                >
                  Edit Profile
                </button>
              )}
            </div>
            <div className="customer-profile-fields">
              <label>
                Full name
                <input
                  autoComplete="name"
                  disabled={!isEditing || isSaving}
                  name="name"
                  onChange={updateField}
                  required
                  value={form.name}
                />
              </label>
              <label>
                Email
                <input
                  autoComplete="email"
                  disabled
                  readOnly
                  value={user?.email || ""}
                />
                <small>Email is managed by your sign-in account.</small>
              </label>
              <label>
                Phone
                <input
                  autoComplete="tel"
                  disabled={!isEditing || isSaving}
                  name="phone"
                  onChange={updateField}
                  required
                  type="tel"
                  value={form.phone}
                />
              </label>
              <label className="customer-profile-address-field">
                Street address
                <input
                  autoComplete="street-address"
                  disabled={!isEditing || isSaving}
                  name="address"
                  onChange={updateField}
                  value={form.address}
                />
              </label>
              <label>
                City
                <input
                  autoComplete="address-level2"
                  disabled={!isEditing || isSaving}
                  name="city"
                  onChange={updateField}
                  value={form.city}
                />
              </label>
              <label>
                State
                <input
                  autoComplete="address-level1"
                  disabled={!isEditing || isSaving}
                  name="state"
                  onChange={updateField}
                  value={form.state}
                />
              </label>
              <label>
                Postal code
                <input
                  autoComplete="postal-code"
                  disabled={!isEditing || isSaving}
                  name="postal_code"
                  onChange={updateField}
                  value={form.postal_code}
                />
              </label>
            </div>

            <section className="customer-profile-location">
              <div>
                <h2>Saved current location</h2>
                <p>{formatLocation(form.location)}</p>
                <small>
                  Coordinates captured during registration are used to estimate delivery fees.
                </small>
              </div>
              {isEditing && (
                <button
                  disabled={isLocating || isSaving}
                  onClick={updateCurrentLocation}
                  type="button"
                >
                  {isLocating ? "Getting location..." : "Use current location"}
                </button>
              )}
            </section>

            {isEditing && (
              <div className="customer-profile-form-actions">
                <button
                  className="customer-profile-cancel"
                  disabled={isSaving || isLocating}
                  onClick={cancelEditing}
                  type="button"
                >
                  Cancel
                </button>
                <button
                  className="customer-profile-save"
                  disabled={isSaving}
                  type="submit"
                >
                  {isSaving ? "Saving changes..." : "Save Changes"}
                </button>
              </div>
            )}
          </form>
        ) : (
          <p className="customer-profile-loading">
            Your profile details are unavailable. Please contact support if this continues.
          </p>
        )}
      </section>
    </main>
  );
}
