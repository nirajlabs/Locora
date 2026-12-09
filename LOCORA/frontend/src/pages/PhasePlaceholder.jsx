import { Link } from "react-router-dom";
import "./Login.css";

export default function PhasePlaceholder({ title }) {
  return (
    <main className="phase-placeholder-page">
      <section className="phase-placeholder-card">
        <h1>{title}</h1>
        <p>This page will be implemented in a later phase.</p>
        <Link to="/">Return to LOCORA</Link>
      </section>
    </main>
  );
}
