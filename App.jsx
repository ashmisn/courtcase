import React, { useState, useEffect, useCallback } from 'react';
import { Download, Search, Info, Clock, AlertTriangle, List, Database, CheckCircle } from 'lucide-react';
// ... rest of your code
// Imports modified for local NPM packages:
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, doc, setDoc, collection, query, limit, getDocs } from 'firebase/firestore';


// --- Global Constants and Firebase Setup ---

/* * NOTE: The following Firebase configuration uses the credentials provided 
 * by you from your 'courtcase-87853' project and the logic is fixed 
 * to use Anonymous Sign-in for a secure client-side setup.
 */
const appId = 'courtcase-87853'; // Matches your project ID for Firestore path logic
const firebaseConfig = {
  apiKey: "AIzaSyD_XERV4A7w9qRFsXcRVtyRDGC0Ug2Szoc",
  authDomain: "courtcase-87853.firebaseapp.com",
  projectId: "courtcase-87853",
  storageBucket: "courtcase-87853.firebasestorage.app",
  messagingSenderId: "882482618299",
  appId: "1:882482618299:web:cdd937a77cad00343dae9e",
  measurementId: "G-L6REJ9J270"
};
const __initial_auth_token = undefined; // Forced undefined to ensure we use signInAnonymously

const MOCK_CASE_DATA = {
  caseId: "CS/354/2021",
  parties: {
    petitioner: "M/s. Global Tech Solutions (Adv. Ms. R. Kulkarni)",
    respondent: "Union of India & Anr. (Adv. Mr. A. P. Singh, ASGI)",
  },
  caseDetails: {
    caseName: "Global Tech Solutions v. Union of India",
    caseStatus: "Active - Listed for Final Disposal",
    filingDate: "2021-09-10",
    nextHearingDate: "2025-11-28",
    court: "Delhi High Court (Writ Petition)",
  },
  orders: [
    { date: "2024-09-01", description: "Interim Stay Order granted on disputed tax demand.", isJudgment: false },
    { date: "2023-04-15", description: "Written Submissions Filed by Respondents.", isJudgment: false },
    { date: "2023-01-20", description: "Judgment: Prior case cited and distinguished.", isJudgment: true },
  ],
  causeList: [
    { time: "10:30 AM", caseNumber: "WP(C)/354/2021", status: "New Case Listing" },
    { time: "11:15 AM", caseNumber: "CA(A)/987/2024", status: "For Reply" },
  ],
};

// Custom Card Component with improved styling
const CaseResultCard = ({ title, icon: Icon, children }) => (
  <div className="bg-white p-5 rounded-2xl shadow-xl border border-gray-100 transition duration-300 hover:shadow-2xl hover:border-indigo-200">
    <h3 className="text-lg sm:text-xl font-bold text-indigo-700 mb-3 flex items-center border-b pb-2 border-indigo-100">
      <Icon className="w-5 h-5 mr-2 text-indigo-500" />
      {title}
    </h3>
    {children}
  </div>
);

// Utility function to simulate PDF download (creates a simple text file)
const downloadMockFile = (content, filename, mimeType) => {
  const element = document.createElement("a");
  const file = new Blob([content], { type: mimeType });
  element.href = URL.createObjectURL(file);
  element.download = filename;
  document.body.appendChild(element);
  element.click();
  document.body.removeChild(element);
};

// Utility to convert date string to readable format
const formatDate = (dateString) => {
  const options = { year: 'numeric', month: 'long', day: 'numeric' };
  return new Date(dateString).toLocaleDateString(undefined, options);
};


const App = () => {
  const [db, setDb] = useState(null);
  const [auth, setAuth] = useState(null);
  const [userId, setUserId] = useState(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [form, setForm] = useState({ caseType: 'WP(C)', caseNumber: '354', year: '2021' });
  const [caseData, setCaseData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [recentQueries, setRecentQueries] = useState([]);
  const currentYear = new Date().getFullYear().toString();

  // 1. Firebase Initialization and Authentication
  useEffect(() => {
    let unsubscribe = () => {};
    try {
      // Check for incomplete config (though yours is complete, keeping this check)
      if (Object.keys(firebaseConfig).length === 0 || !firebaseConfig.projectId || firebaseConfig.projectId.includes("YOUR")) {
         console.warn("Firebase config is incomplete/missing. Running in mock persistence mode.");
         setIsAuthReady(true); 
         return;
      }
      
      const app = initializeApp(firebaseConfig);
      const firestore = getFirestore(app);
      const authentication = getAuth(app);

      setDb(firestore);
      setAuth(authentication);

      // FIX: Force Anonymous Sign-in for local client environment
      const initAuth = async () => {
          const user = authentication.currentUser;
          if (user) {
              setUserId(user.uid);
          } else {
              // This client-side method is guaranteed to work if rules are open
              const anonymousUser = await signInAnonymously(authentication);
              setUserId(anonymousUser.user.uid);
          }
          setIsAuthReady(true);
      };

      // Start the auth process and set up listener for state changes
      initAuth();
      unsubscribe = onAuthStateChanged(authentication, (user) => {
         if (user) setUserId(user.uid);
      });

    } catch (e) {
      console.error("Firebase initialization failed:", e);
      setError("Firebase initialization failed. Check your config in src/App.jsx console.");
      setIsAuthReady(true);
    }

    return () => unsubscribe();
  }, []);

  // 2. Fetch Recent Queries
  useEffect(() => {
    // Only fetch if DB is connected, user is authenticated, and not running mock mode
    if (!db || !userId || !isAuthReady || firebaseConfig.projectId.includes("YOUR")) return;

    const fetchRecentQueries = async () => {
      try {
        // Path: /artifacts/{appId}/users/{userId}/case_queries
        const q = query(
          collection(db, 'artifacts', appId, 'users', userId, 'case_queries'),
          limit(5)
        );
        const querySnapshot = await getDocs(q);
        const queries = querySnapshot.docs.map(doc => doc.data());
        // Sort by timestamp descending
        setRecentQueries(queries.sort((a, b) => b.timestamp - a.timestamp));
      } catch (e) {
        console.error("Error fetching recent queries:", e);
      }
    };

    fetchRecentQueries();
  }, [db, userId, isAuthReady]);


  const saveQueryToFirestore = useCallback(async (queryData, resultStatus) => {
    if (!db || !userId || firebaseConfig.projectId.includes("YOUR")) {
      console.log("Persistence skipped: DB not ready or config incomplete.");
      return;
    }

    const docRef = doc(db, 'artifacts', appId, 'users', userId, 'case_queries', crypto.randomUUID());
    try {
      await setDoc(docRef, {
        ...queryData,
        resultStatus: resultStatus,
        timestamp: Date.now(),
        userId: userId,
      });
      
      // Simple refresh of the recent queries list
      if (db && userId) {
          const q = query(collection(db, 'artifacts', appId, 'users', userId, 'case_queries'), limit(5));
          const querySnapshot = await getDocs(q);
          const queries = querySnapshot.docs.map(doc => doc.data());
          setRecentQueries(queries.sort((a, b) => b.timestamp - a.timestamp));
      }
    } catch (e) {
      console.error("Error writing document:", e);
      setError("Failed to save query to database. Check console for details.");
    }
  }, [db, userId]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setForm(prev => ({ ...prev, [name]: value.toUpperCase() }));
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    setCaseData(null);
    setError(null);
    setLoading(true);

    const { caseType, caseNumber, year } = form;

    if (!caseType || !caseNumber || !year) {
      setError("Please fill in all fields (Case Type, Case Number, and Year).");
      setLoading(false);
      return;
    }

    // --- MOCK API CALL SIMULATION ---
    await new Promise(resolve => setTimeout(resolve, 1500)); 

    // Mock case logic uses fixed data.
    const mockCaseNumberMatch = MOCK_CASE_DATA.caseId.match(/\d+/)?.[0];
    const mockYearMatch = MOCK_CASE_DATA.caseId.match(/\d{4}/)?.[0];
    
    // Check if the input matches the mock data trigger (354/2021)
    const isSuccess = caseNumber === mockCaseNumberMatch && year === mockYearMatch;

    if (isSuccess) {
      setCaseData(MOCK_CASE_DATA);
      await saveQueryToFirestore(form, 'SUCCESS');
    } else {
      setError(`Case ${caseType}/${caseNumber}/${year} not found or data is temporarily unavailable. Use WP(C)/354/2021 to see results.`);
      await saveQueryToFirestore(form, 'FAILED');
    }
    
    setLoading(false);
  };

  const handleDownload = (type) => {
    const caseName = MOCK_CASE_DATA.caseDetails.caseName.replace(/[^a-zA-Z0-9]/g, '_');
    if (type === 'JUDGMENT') {
        const judgmentOrders = MOCK_CASE_DATA.orders.filter(o => o.isJudgment);
        const content = judgmentOrders.length > 0 
            ? `Case: ${MOCK_CASE_DATA.caseDetails.caseName}\n\n--- JUDGMENT SUMMARY ---\n\n${judgmentOrders.map(o => `${formatDate(o.date)}: ${o.description}`).join('\n\n')}\n\n\n--- MOCK PDF CONTENT ---`
            : "No final judgment found for this case. This is a mock document.";
        
        downloadMockFile(content, `${caseName}_Judgment.txt`, 'text/plain');
    } else if (type === 'CAUSELIST') {
        const todayCauseList = MOCK_CASE_DATA.causeList.map(item => 
            `${item.time} | ${item.caseNumber} | Status: ${item.status}`
        ).join('\n');
        const content = `Cause List for ${formatDate(new Date().toISOString())}:\n\n${todayCauseList}\n\n\n--- MOCK CAUSE LIST FOR ${MOCK_CASE_DATA.caseDetails.court} ---`;
        downloadMockFile(content, `${caseName}_CauseList_${currentYear}.txt`, 'text/plain');
    }
  };


  return (
    <div className="min-h-screen bg-gray-50 p-4 sm:p-8 font-sans">
      <div className="max-w-4xl mx-auto">
        <header className="text-center mb-8">
          <h1 className="text-3xl sm:text-4xl font-extrabold text-gray-800 tracking-tight flex items-center justify-center">
            <Info className="w-8 h-8 mr-3 text-indigo-600" />
            eCourts Case Lookup
          </h1>
          <p className="text-gray-500 mt-2 text-lg">Search Case Status, Orders, and Judgments (India)</p>
        </header>

        {/* Auth Info & Firestore Status */}
        <div className="mb-6 p-4 bg-white border-l-4 border-indigo-400 text-gray-800 rounded-xl shadow-lg text-sm flex justify-between items-center">
            <div className="flex items-center">
                {isAuthReady && userId ? (
                    <CheckCircle className="w-5 h-5 mr-3 text-green-500 flex-shrink-0" />
                ) : (
                    <Clock className="w-5 h-5 mr-3 text-indigo-500 flex-shrink-0 animate-pulse" />
                )}
                <div>
                    <p className="font-semibold">{isAuthReady && userId ? 'Persistence Ready' : 'Initializing Database Connection...'}</p>
                    <p className="text-xs text-gray-500">
                        User ID: <span className="font-mono text-xs text-indigo-600 p-0.5 rounded">{userId || 'N/A'}</span>
                    </p>
                </div>
            </div>
            <p className="text-xs text-indigo-600 max-w-xs text-right hidden sm:block">
                *This app provides a **simulated search** experience for Indian court cases.
            </p>
        </div>


        {/* Case Search Form */}
        <div className="bg-white p-6 sm:p-8 rounded-2xl shadow-2xl mb-8 border border-indigo-100">
          <form onSubmit={handleSearch} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
            <div className="md:col-span-1">
              <label htmlFor="caseType" className="block text-sm font-medium text-gray-700 mb-1">Case Type</label>
              <input
                type="text"
                name="caseType"
                id="caseType"
                value={form.caseType}
                onChange={handleInputChange}
                className="w-full border-gray-300 rounded-xl shadow-sm focus:border-indigo-500 focus:ring-indigo-500 p-3 bg-gray-50 border transition duration-150"
                placeholder="WP(C)"
                required
              />
            </div>
            <div className="md:col-span-1">
              <label htmlFor="caseNumber" className="block text-sm font-medium text-gray-700 mb-1">Case Number</label>
              <input
                type="text"
                name="caseNumber"
                id="caseNumber"
                value={form.caseNumber}
                onChange={handleInputChange}
                className="w-full border-gray-300 rounded-xl shadow-sm focus:border-indigo-500 focus:ring-indigo-500 p-3 bg-gray-50 border transition duration-150"
                placeholder="354"
                required
              />
            </div>
            <div className="md:col-span-1">
              <label htmlFor="year" className="block text-sm font-medium text-gray-700 mb-1">Year</label>
              <input
                type="text"
                name="year"
                id="year"
                value={form.year}
                onChange={handleInputChange}
                className="w-full border-gray-300 rounded-xl shadow-sm focus:border-indigo-500 focus:ring-indigo-500 p-3 bg-gray-50 border transition duration-150"
                placeholder={currentYear}
                required
                maxLength="4"
              />
            </div>
            <div className="md:col-span-1">
              <button
                type="submit"
                disabled={loading}
                className={`w-full flex justify-center items-center px-4 py-3 border border-transparent rounded-xl shadow-lg text-white font-semibold transition-all duration-300 transform hover:scale-[1.01] ${
                  loading ? 'bg-indigo-400 cursor-not-allowed' : 'bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800'
                }`}
              >
                {loading ? (
                  <svg className="animate-spin h-5 w-5 text-white mr-3" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                ) : (
                  <Search className="w-5 h-5 mr-2" />
                )}
                Search Case
              </button>
            </div>
          </form>
        </div>

        {/* Error Display */}
        {error && (
          <div className="mb-6 p-4 bg-red-50 border-l-4 border-red-500 text-red-800 rounded-xl flex items-start shadow-md">
            <AlertTriangle className="w-5 h-5 mr-3 mt-1 flex-shrink-0 text-red-600" />
            <div>
                <h4 className="font-bold">Search Error:</h4>
                <p className="text-sm">{error}</p>
            </div>
          </div>
        )}

        {/* Case Data Results */}
        {caseData && (
          <div className="space-y-6">
            <div className="bg-green-100 p-6 rounded-2xl border border-green-300 shadow-xl text-center">
                <h2 className="text-2xl font-extrabold text-green-800 mb-1">{caseData.caseDetails.caseName}</h2>
                <p className="text-green-700 font-medium text-lg">
                    Status: <span className="font-bold bg-green-200 px-3 py-1 rounded-full">{caseData.caseDetails.caseStatus}</span>
                </p>
            </div>
            
            {/* Core Details */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <CaseResultCard title="Parties Involved" icon={Info}>
                <div className="space-y-3 text-base text-gray-700">
                  <p><span className="font-semibold text-indigo-600">Petitioner:</span> {caseData.parties.petitioner}</p>
                  <p><span className="font-semibold text-indigo-600">Respondent:</span> {caseData.parties.respondent}</p>
                </div>
              </CaseResultCard>
              
              <CaseResultCard title="Timeline & Court" icon={Clock}>
                <div className="space-y-3 text-base text-gray-700">
                  <p><span className="font-semibold">Filing Date:</span> {formatDate(caseData.caseDetails.filingDate)}</p>
                  <p><span className="font-semibold">Next Hearing:</span> <span className="bg-yellow-100 px-2 py-0.5 rounded-lg text-yellow-800 font-bold">{formatDate(caseData.caseDetails.nextHearingDate)}</span></p>
                  <p><span className="font-semibold">Court:</span> {caseData.caseDetails.court}</p>
                </div>
              </CaseResultCard>
            </div>

            {/* Orders and Cause List */}
            <CaseResultCard title="Orders and Judgments History" icon={List}>
                <ul className="divide-y divide-gray-200">
                    {caseData.orders.map((order, index) => (
                        <li key={index} className="py-3 flex justify-between items-start text-sm hover:bg-gray-50 px-2 -mx-2 rounded transition">
                            <div className="flex-grow pr-4">
                                <div className="flex items-center mb-1">
                                    <span className={`inline-block px-3 py-1 text-xs font-semibold rounded-full mr-3 ${order.isJudgment ? 'bg-indigo-500 text-white' : 'bg-gray-200 text-gray-800'}`}>
                                        {order.isJudgment ? 'Judgment' : 'Order'}
                                    </span>
                                    <span className="font-medium text-gray-900">{formatDate(order.date)}</span>
                                </div>
                                <p className="text-gray-600">{order.description}</p>
                            </div>
                            <button 
                                onClick={() => handleDownload('JUDGMENT')}
                                className="flex items-center text-indigo-600 hover:text-indigo-800 p-2 rounded-full hover:bg-indigo-100 transition duration-150 flex-shrink-0"
                                title="Download Document"
                            >
                                <Download className="w-4 h-4" />
                            </button>
                        </li>
                    ))}
                </ul>
            </CaseResultCard>

            <CaseResultCard title="Daily Cause List Item" icon={List}>
                <ul className="divide-y divide-gray-200">
                    {caseData.causeList.map((item, index) => (
                        <li key={index} className="py-3 text-sm flex justify-between items-center hover:bg-gray-50 px-2 -mx-2 rounded transition">
                            <p className="text-gray-800 font-medium">
                                <span className="font-bold text-indigo-600 mr-3">{item.time}</span>
                                <span className="font-mono text-gray-700">{item.caseNumber}</span>
                            </p>
                            <span className="bg-green-100 text-green-700 px-3 py-0.5 rounded-full font-medium">{item.status}</span>
                        </li>
                    ))}
                </ul>
                <button
                    onClick={() => handleDownload('CAUSELIST')}
                    className="mt-4 w-full flex justify-center items-center px-4 py-3 border border-transparent rounded-xl text-base font-semibold text-white bg-green-600 hover:bg-green-700 transition shadow-md hover:shadow-lg"
                >
                    <Download className="w-5 h-5 mr-2" />
                    Download Full Cause List
                </button>
            </CaseResultCard>
          </div>
        )}
        
        {/* Recent Queries Display */}
        {recentQueries.length > 0 && (
            <div className="mt-12 pt-6 border-t border-gray-200">
                <h3 className="text-xl font-bold text-gray-700 mb-4 flex items-center">
                    <Database className="w-5 h-5 mr-3 text-indigo-500" />
                    Recent Queries (Last 5)
                </h3>
                <div className="space-y-3">
                    {recentQueries.map((q, index) => (
                        <div key={index} className="p-4 bg-white rounded-xl shadow-md border border-gray-100 text-sm flex justify-between items-center transition hover:shadow-lg">
                            <p className="font-mono text-indigo-600 font-semibold">
                                {q.caseType}/{q.caseNumber}/{q.year}
                            </p>
                            <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                                q.resultStatus === 'SUCCESS' ? 'bg-green-200 text-green-800' : 'bg-red-200 text-red-800'
                            }`}>
                                {q.resultStatus}
                            </span>
                        </div>
                    ))}
                </div>
            </div>
        )}
      </div>
    </div>
  );
};

export default App;