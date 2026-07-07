import { useState, useEffect } from "react";
import { Calendar } from "lucide-react";

export default function RealTimeClock() {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="text-right font-mono border-r border-slate-200 pr-4">
      <div className="flex items-center text-xs text-slate-500 font-sans font-semibold justify-end gap-1">
        <Calendar className="w-3.5 h-3.5 text-indigo-600" />
        {time.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
      </div>
      <div className="text-sm font-bold text-slate-900">
        {time.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })} MYT
      </div>
    </div>
  );
}
