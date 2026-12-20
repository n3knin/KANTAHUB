import { BrowserRouter, Link, Navigate, Route, Routes, useParams } from "react-router-dom";
import HomePage from "./pages/HomePage";
import HostView from "./pages/HostView";

function ComingSoonPlaceholder({ title, goal }: { title: string; goal: string }) {
  const { code } = useParams();
  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 text-center space-y-4">
      <h1 className="text-2xl font-bold">
        {title} {code ? `(${code})` : ""}
      </h1>
      <p className="text-sm text-zinc-400 max-w-md">
        This screen will be built in <span className="text-fuchsia-400 font-semibold">{goal}</span> with mock data next.
      </p>
      <Link
        to="/"
        className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-sm font-medium transition"
      >
        ← Back to Home
      </Link>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/host" element={<HostView />} />
        <Route
          path="/join/:code"
          element={<ComingSoonPlaceholder title="Guest Mobile Remote" goal="Goal 3.3" />}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
