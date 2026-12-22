"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="hero" role="alert">
      <h1>Something went wrong</h1>
      <p className="muted">The Quran content couldn&apos;t load. Check your connection and try again.</p>
      <button type="button" className="btn btn-primary" onClick={reset}>Try again</button>
    </div>
  );
}
