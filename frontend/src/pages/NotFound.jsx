import { Link } from "react-router-dom";

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-page text-center px-4">
      <div className="font-semibold text-5xl text-dark mb-3">404</div>
      <p className="text-muted mb-5">This page doesn't exist.</p>
      <Link to="/" className="text-brand font-medium text-sm">
        Return home
      </Link>
    </div>
  );
}
