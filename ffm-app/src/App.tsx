import { useState, useEffect } from 'react';
import { Plane, Package, Database, UploadCloud } from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend
} from 'recharts';

function App() {
  const [ffmText, setFfmText] = useState('');
  const [flights, setFlights] = useState<any[]>([]);
  const [selectedFlightId, setSelectedFlightId] = useState<number | null>(null);
  const [consignments, setConsignments] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [autoUpdate, setAutoUpdate] = useState(true);

  // Fetch flights on load
  useEffect(() => {
    fetchFlights();
  }, []);

  // Auto-refresh interval
  useEffect(() => {
    if (!autoUpdate) return;
    
    const interval = setInterval(() => {
      fetchFlights();
      if (selectedFlightId !== null) {
        fetchConsignments(selectedFlightId);
      }
    }, 5000);
    
    return () => clearInterval(interval);
  }, [selectedFlightId, autoUpdate]);

  // Fetch consignments when a flight is selected
  useEffect(() => {
    if (selectedFlightId !== null) {
      fetchConsignments(selectedFlightId);
    }
  }, [selectedFlightId]);

  const fetchFlights = async () => {
    try {
      const res = await fetch('http://localhost:3001/api/flights');
      if (!res.ok) throw new Error('Failed to fetch flights');
      const data = await res.json();
      setFlights(data);
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Error fetching flights');
    }
  };

  const fetchConsignments = async (flightId: number) => {
    try {
      const res = await fetch(`http://localhost:3001/api/consignments?flightId=${flightId}`);
      if (!res.ok) throw new Error('Failed to fetch consignments');
      const data = await res.json();
      setConsignments(data);
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Error fetching consignments');
    }
  };

  const handleUpload = async () => {
    if (!ffmText.trim()) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch('http://localhost:3001/api/ffm', {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: ffmText
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to upload FFM');
      
      setFfmText('');
      await fetchFlights();
      setSelectedFlightId(data.flightId);
    } catch (err: any) {
      console.error(err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const totalWeight = flights.reduce((sum, f) => sum + Number(f.total_weight || 0), 0);
  const totalVolume = flights.reduce((sum, f) => sum + Number(f.total_volume || 0), 0);

  return (
    <div className="min-h-screen p-8">
      <header className="mb-8 flex items-center justify-between bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
            <Plane size={28} />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Cargo Manifest Analyzer</h1>
            <p className="text-gray-500 text-sm">Parse and analyze FFM messages instantly</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-sm font-medium text-gray-700 flex items-center cursor-pointer">
            <input 
              type="checkbox" 
              className="mr-2 h-4 w-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500"
              checked={autoUpdate}
              onChange={(e) => setAutoUpdate(e.target.checked)}
            />
            Live Auto-Update (5s)
          </label>
        </div>
      </header>

      {error && (
        <div className="mb-6 p-4 bg-red-50 text-red-600 rounded-xl border border-red-100">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Upload Section */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex flex-col h-[400px]">
          <div className="flex items-center gap-2 mb-4 text-gray-800 font-semibold">
            <UploadCloud size={20} className="text-blue-500" />
            <h2>Upload FFM Data</h2>
          </div>
          <textarea
            className="flex-1 w-full p-4 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none resize-none font-mono text-sm"
            placeholder="Paste your raw FFM message here..."
            value={ffmText}
            onChange={(e) => setFfmText(e.target.value)}
          />
          <button
            onClick={handleUpload}
            disabled={loading || !ffmText.trim()}
            className="mt-4 w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {loading ? 'Processing...' : 'Analyze Message'}
          </button>
        </div>

        {/* Stats & Charts */}
        <div className="lg:col-span-2 flex flex-col gap-8">
          <div className="grid grid-cols-3 gap-6">
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
              <div className="text-gray-500 text-sm mb-1 font-medium">Total Flights</div>
              <div className="text-3xl font-bold text-gray-900">{flights.length}</div>
            </div>
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
              <div className="text-gray-500 text-sm mb-1 font-medium">Total Weight Processed</div>
              <div className="text-3xl font-bold text-gray-900">{totalWeight.toFixed(2)} kg</div>
            </div>
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
              <div className="text-gray-500 text-sm mb-1 font-medium">Total Volume Processed</div>
              <div className="text-3xl font-bold text-gray-900">{totalVolume.toFixed(2)} MC</div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 h-[264px] flex flex-col">
            <h3 className="text-gray-800 font-semibold mb-4">Weight per Flight</h3>
            <div className="flex-1 min-h-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={flights}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                  <XAxis dataKey="flight_number" axisLine={false} tickLine={false} tick={{fill: '#6b7280'}} />
                  <YAxis axisLine={false} tickLine={false} tick={{fill: '#6b7280'}} />
                  <Tooltip cursor={{fill: '#f3f4f6'}} contentStyle={{borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'}} />
                  <Bar dataKey="total_weight" fill="#3b82f6" radius={[4, 4, 0, 0]} name="Weight (kg)" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {/* Database View */}
      <div className="mt-8 grid grid-cols-1 lg:grid-cols-4 gap-8">
        
        {/* Flights List */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="p-4 border-b border-gray-100 bg-gray-50 flex items-center gap-2">
            <Database size={18} className="text-gray-500" />
            <h3 className="font-semibold text-gray-700">Flight Database</h3>
          </div>
          <div className="divide-y divide-gray-100 max-h-[500px] overflow-y-auto">
            {flights.map(flight => (
              <button
                key={flight.id}
                onClick={() => setSelectedFlightId(flight.id)}
                className={`w-full text-left p-4 hover:bg-blue-50 transition-colors ${selectedFlightId === flight.id ? 'bg-blue-50 border-l-4 border-blue-500' : 'border-l-4 border-transparent'}`}
              >
                <div className="font-bold text-gray-900">{flight.flight_number}</div>
                <div className="text-sm text-gray-500 mt-1">{flight.origin} → {flight.destination}</div>
                <div className="text-xs text-gray-400 mt-2">{new Date(flight.created_at).toLocaleString()}</div>
              </button>
            ))}
            {flights.length === 0 && (
              <div className="p-8 text-center text-gray-500 text-sm">No flights processed yet.</div>
            )}
          </div>
        </div>

        {/* Consignments List */}
        <div className="lg:col-span-3 bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="p-4 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Package size={18} className="text-gray-500" />
              <h3 className="font-semibold text-gray-700">Consignments List</h3>
            </div>
            {selectedFlightId && (
              <span className="text-sm text-blue-600 font-medium bg-blue-100 px-3 py-1 rounded-full">
                {consignments.length} AWBs Found
              </span>
            )}
          </div>
          <div className="p-0 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-white border-b border-gray-100 text-sm text-gray-500">
                  <th className="py-3 px-6 font-medium">AWB</th>
                  <th className="py-3 px-6 font-medium">Route</th>
                  <th className="py-3 px-6 font-medium text-right">Pieces</th>
                  <th className="py-3 px-6 font-medium text-right">Weight</th>
                  <th className="py-3 px-6 font-medium text-right">Volume</th>
                  <th className="py-3 px-6 font-medium">Description</th>
                  <th className="py-3 px-6 font-medium">Handling</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {consignments.map(c => (
                  <tr key={c.id} className="hover:bg-gray-50">
                    <td className="py-3 px-6 font-medium text-gray-900">{c.awb_number}</td>
                    <td className="py-3 px-6 text-gray-600">{c.origin}-{c.destination}</td>
                    <td className="py-3 px-6 text-right text-gray-600">{c.pieces}</td>
                    <td className="py-3 px-6 text-right text-gray-600">{c.weight} kg</td>
                    <td className="py-3 px-6 text-right text-gray-600">{c.volume}</td>
                    <td className="py-3 px-6 text-gray-600 truncate max-w-[200px]" title={c.description}>{c.description}</td>
                    <td className="py-3 px-6">
                      {c.special_handling && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-800">
                          {c.special_handling}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
                {consignments.length === 0 && selectedFlightId && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-gray-500">No consignments found for this flight.</td>
                  </tr>
                )}
                {consignments.length === 0 && !selectedFlightId && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-gray-500">Select a flight to view consignments.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
