import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import GuestRemote from "./pages/GuestRemote";
import HomePage from "./pages/HomePage";
import HostView from "./pages/HostView";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/host" element={<HostView />} />
        <Route path="/join/:code" element={<GuestRemote />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
