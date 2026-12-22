import Link from "next/link";

export default function NotFound() {
  return (
    <div className="hero">
      <h1>Page not found</h1>
      <p className="muted">That surah, verse or page doesn&apos;t exist.</p>
      <Link className="btn" href="/">Back to the surah list</Link>
    </div>
  );
}
