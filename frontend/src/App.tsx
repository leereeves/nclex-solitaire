import { Routes, Route } from "react-router-dom";
import AppShell from "@/components/AppShell";
import Vocabulary from "@/pages/Vocabulary";
import Stats from "@/pages/Stats";
import Rules from "@/pages/Rules";

// One <Route> per page in src/pages; BrowserRouter already wraps this in main.tsx.
// The Play board is rendered persistently by AppShell (so games survive navigation); "/" renders nothing extra.
export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={null} />
        <Route path="/vocabulary" element={<Vocabulary />} />
        <Route path="/stats" element={<Stats />} />
        <Route path="/how-to-play" element={<Rules />} />
        <Route path="*" element={null} />
      </Route>
    </Routes>
  );
}
