import { Outlet, useLocation } from "react-router-dom";
import { ExamBriefsNavbar } from "@/components/exambriefs/ExamBriefsNavbar";
import { ExamBriefsFooter } from "@/components/exambriefs/ExamBriefsFooter";
import { ExamBriefsMobileBar } from "@/components/exambriefs/ExamBriefsMobileBar";

export default function ExamBriefsLayout() {
  const location = useLocation();

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 overflow-x-hidden">
      <ExamBriefsNavbar />
      <main className="flex-1 pb-20 lg:pb-0" key={location.pathname}>
        <Outlet />
      </main>
      <ExamBriefsFooter />
      <ExamBriefsMobileBar />
    </div>
  );
}
