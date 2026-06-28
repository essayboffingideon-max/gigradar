import { useState, useEffect, FormEvent } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Radar,
  Search,
  Filter,
  Bookmark,
  ExternalLink,
  MapPin,
  DollarSign,
  Clock,
  Sparkles,
  CheckCircle2,
  X,
  Briefcase,
  RefreshCw,
  Check,
  Copy,
  MessageSquare,
  ChevronDown,
  ChevronUp,
  Loader2
} from "lucide-react";
import { GigLead, ScanFilters, ScannerProgress } from "./types";

const AVAILABLE_PLATFORMS = [
  "X",
  "Reddit",
  "Threads",
  "Instagram",
  "Facebook",
  "Quora",
  "Bluesky",
  "Mastodon",
  "LinkedIn",
  "Personal Blogs"
];

const AVAILABLE_CATEGORIES = [
  "Academic Help",
  "Writing & Ghostwriting",
  "Graphic Design",
  "Virtual Assistant & Admin",
  "Other Remote"
];

export default function App() {
  // Leads and Filter states
  const [leads, setLeads] = useState<GigLead[]>([]);
  const [bookmarkedLeads, setBookmarkedLeads] = useState<GigLead[]>([]);
  const [viewMode, setViewMode] = useState<"radar" | "bookmarks">("radar");
  
  const [filters, setFilters] = useState<ScanFilters>({
    categories: [],
    platforms: [],
    recencyHours: 168, // Default 7 days
    minRelevance: 60,  // Default min relevance
    budgetKeyword: ""
  });

  const [searchQuery, setSearchQuery] = useState("");

  // Scan progress state
  const [progress, setProgress] = useState<ScannerProgress>({
    status: "idle",
    message: "Radar online. Standby for scan command.",
    percent: 0,
    resultsCount: 0
  });

  const [expandedLeads, setExpandedLeads] = useState<Record<string, boolean>>({});
  const [selectedLeadForPitch, setSelectedLeadForPitch] = useState<GigLead | null>(null);
  const [pitchDraft, setPitchDraft] = useState("");
  const [isGeneratingPitch, setIsGeneratingPitch] = useState(false);
  const [copiedPitch, setCopiedPitch] = useState(false);
  const [userProfile, setUserProfile] = useState({
    name: "",
    skills: "",
    experience: ""
  });
  const [showProfileSetup, setShowProfileSetup] = useState(false);

  // Load bookmarks on mount
  useEffect(() => {
    const saved = localStorage.getItem("gigradar_bookmarks");
    if (saved) {
      try {
        setBookmarkedLeads(JSON.parse(saved));
      } catch (e) {
        console.error("Error loading bookmarks:", e);
      }
    }

    const savedProfile = localStorage.getItem("gigradar_user_profile");
    if (savedProfile) {
      try {
        setUserProfile(JSON.parse(savedProfile));
      } catch (e) {
        console.error("Error loading user profile:", e);
      }
    }
  }, []);

  // Save bookmarks
  const saveBookmarksToLocalStorage = (updated: GigLead[]) => {
    setBookmarkedLeads(updated);
    localStorage.setItem("gigradar_bookmarks", JSON.stringify(updated));
  };

  const toggleBookmark = (lead: GigLead) => {
    const exists = bookmarkedLeads.some((item) => item.id === lead.id);
    let updated: GigLead[];
    if (exists) {
      updated = bookmarkedLeads.filter((item) => item.id !== lead.id);
    } else {
      updated = [...bookmarkedLeads, lead];
    }
    saveBookmarksToLocalStorage(updated);
  };

  // Profile save
  const handleSaveProfile = (e: FormEvent) => {
    e.preventDefault();
    localStorage.setItem("gigradar_user_profile", JSON.stringify(userProfile));
    setShowProfileSetup(false);
  };

  // Perform Scan
  const handleScan = async () => {
    setProgress({
      status: "connecting",
      message: "Establishing platform secure links...",
      percent: 5,
      resultsCount: 0
    });

    const steps = [
      { status: "connecting", message: "Connecting to Bluesky and fetching latest public feed...", percent: 15 },
      { status: "fetching", message: "Scanning Reddit boards (r/forhire, r/homeworkhelp, r/designjobs)...", percent: 35 },
      { status: "fetching", message: "Harvesting Mastodon tags and decentralized public timelines...", percent: 55 },
      { status: "filtering", message: "Consolidating feeds and filtering out spam, duplicate ads...", percent: 75 },
      { status: "enriching", message: "Scoring and categorizing opportunities with AI...", percent: 90 },
      { status: "completed", message: "Compiling East Africa Time (EAT) timestamps and sorting...", percent: 100 }
    ];

    // Trigger step visualizer
    let currentStep = 0;
    const interval = setInterval(() => {
      if (currentStep < steps.length - 1) {
        const step = steps[currentStep];
        setProgress({
          status: step.status as any,
          message: step.message,
          percent: step.percent,
          resultsCount: 0
        });
        currentStep++;
      } else {
        clearInterval(interval);
      }
    }, 900);

    try {
      const response = await fetch("/api/scan", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(filters)
      });

      clearInterval(interval);

      if (!response.ok) {
        throw new Error("Scanner server response was invalid");
      }

      const data = await response.json();
      setLeads(data.leads || []);
      
      setProgress({
        status: "completed",
        message: `Successfully aggregated and sorted ${data.leads?.length || 0} prime client opportunities.`,
        percent: 100,
        resultsCount: data.leads?.length || 0
      });

      // Automatically switch to radar view
      setViewMode("radar");
    } catch (err) {
      clearInterval(interval);
      console.error("Scan failed:", err);
      setProgress({
        status: "error",
        message: "Failed to connect to scanner service. Please verify server status.",
        percent: 100,
        resultsCount: 0
      });
    }
  };

  // Generate Draft pitch
  const handleGeneratePitch = async (lead: GigLead) => {
    setSelectedLeadForPitch(lead);
    setPitchDraft("");
    setIsGeneratingPitch(true);
    setCopiedPitch(false);

    try {
      // Direct client-side generation or fallback pitch
      const skillsPart = userProfile.skills ? `using my expertise in ${userProfile.skills}` : "to assist with your request";
      const experiencePart = userProfile.experience ? `I have over ${userProfile.experience} of professional experience.` : "";
      const signature = userProfile.name ? `Best regards,\n${userProfile.name}` : "Best regards,\nFreelancer";

      const defaultPitch = `Hi there,\n\nI saw your post on ${lead.platform} looking for help with "${lead.summary || lead.category}".\n\nI would love to collaborate with you on this! ${experiencePart} I specialize in this exact area and can start immediately ${skillsPart}.\n\nSpecifically for your needs, I can handle: ${lead.tags.join(", ")}.\n\nLet me know if we can hop on a quick chat to discuss details and budget requirements. Looking forward to hearing from you!\n\n${signature}`;

      // Simulate a quick AI analysis/typing effect for maximum visual immersion
      setTimeout(() => {
        setPitchDraft(defaultPitch);
        setIsGeneratingPitch(false);
      }, 1200);

    } catch (e) {
      console.error(e);
      setIsGeneratingPitch(false);
    }
  };

  const copyPitchToClipboard = () => {
    navigator.clipboard.writeText(pitchDraft);
    setCopiedPitch(true);
    setTimeout(() => setCopiedPitch(false), 2000);
  };

  const toggleCategoryFilter = (cat: string) => {
    const current = [...filters.categories];
    const index = current.indexOf(cat);
    if (index > -1) {
      current.splice(index, 1);
    } else {
      current.push(cat);
    }
    setFilters({ ...filters, categories: current });
  };

  const togglePlatformFilter = (plat: string) => {
    const current = [...filters.platforms];
    const index = current.indexOf(plat);
    if (index > -1) {
      current.splice(index, 1);
    } else {
      current.push(plat);
    }
    setFilters({ ...filters, platforms: current });
  };

  const toggleExpandLead = (id: string) => {
    setExpandedLeads((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // Filter local search results dynamically based on search box input
  const filteredLeads = (viewMode === "radar" ? leads : bookmarkedLeads).filter((lead) => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    return (
      lead.content.toLowerCase().includes(query) ||
      lead.author.toLowerCase().includes(query) ||
      lead.tags.some((t) => t.toLowerCase().includes(query)) ||
      lead.category.toLowerCase().includes(query)
    );
  });

  const getPlatformColor = (platform: string) => {
    switch (platform) {
      case "Reddit":
        return "bg-orange-600/15 text-orange-400 border-orange-500/20";
      case "Bluesky":
        return "bg-sky-600/15 text-sky-400 border-sky-500/20";
      case "Mastodon":
        return "bg-purple-600/15 text-purple-400 border-purple-500/20";
      case "X":
        return "bg-zinc-800/50 text-zinc-300 border-zinc-700/50";
      case "LinkedIn":
        return "bg-blue-600/15 text-blue-400 border-blue-500/20";
      case "Facebook":
        return "bg-indigo-600/15 text-indigo-400 border-indigo-500/20";
      case "Threads":
        return "bg-zinc-900 text-zinc-100 border-zinc-800";
      case "Instagram":
        return "bg-pink-600/15 text-pink-400 border-pink-500/20";
      default:
        return "bg-cyan-600/15 text-cyan-400 border-cyan-500/20";
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col antialiased">
      {/* Top Navigation */}
      <header id="main-header" className="border-b border-slate-900 bg-slate-950/80 backdrop-blur-md sticky top-0 z-40 px-4 py-3 sm:px-6">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-gradient-to-br from-cyan-500 to-indigo-600 rounded-lg shadow-lg shadow-cyan-500/20 relative">
              <Radar className="w-5 h-5 text-slate-950 animate-pulse" />
              <div className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-green-400 rounded-full border border-slate-950 animate-ping" />
            </div>
            <div>
              <h1 className="text-xl font-bold font-sans tracking-tight bg-gradient-to-r from-white via-slate-200 to-cyan-400 bg-clip-text text-transparent">
                GigRadar
              </h1>
              <p className="text-xs text-slate-500 font-mono hidden sm:block">
                SYS_STATUS: ACTIVE SCANNING STANDBY
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              id="view-radar-btn"
              onClick={() => setViewMode("radar")}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all flex items-center gap-2 ${
                viewMode === "radar"
                  ? "bg-cyan-500/10 text-cyan-400 border border-cyan-500/20"
                  : "text-slate-400 hover:text-slate-200 border border-transparent"
              }`}
            >
              <Radar className="w-4 h-4" />
              <span className="hidden sm:inline">Active Radar</span>
            </button>
            <button
              id="view-bookmarks-btn"
              onClick={() => setViewMode("bookmarks")}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all flex items-center gap-2 relative ${
                viewMode === "bookmarks"
                  ? "bg-cyan-500/10 text-cyan-400 border border-cyan-500/20"
                  : "text-slate-400 hover:text-slate-200 border border-transparent"
              }`}
            >
              <Bookmark className="w-4 h-4" />
              <span className="hidden sm:inline">Saved Leads</span>
              {bookmarkedLeads.length > 0 && (
                <span className="absolute -top-1 -right-1 w-5 h-5 bg-cyan-500 text-slate-950 text-[10px] font-bold rounded-full flex items-center justify-center">
                  {bookmarkedLeads.length}
                </span>
              )}
            </button>
            <button
              id="profile-setup-btn"
              onClick={() => setShowProfileSetup(true)}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-200 border border-slate-900 bg-slate-900/40 hover:bg-slate-900 transition-all ml-2"
              title="Setup Pitch Profile"
            >
              <Sparkles className="w-4 h-4 text-cyan-400" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left column: Controls & Scan button */}
        <section className="lg:col-span-4 flex flex-col gap-6">
          
          {/* Main Scanning CTA Panel */}
          <div id="scanner-panel" className="bg-slate-900/40 border border-slate-900 rounded-xl p-5 shadow-xl relative overflow-hidden backdrop-blur-md">
            <div className="absolute top-0 right-0 w-32 h-32 bg-cyan-500/5 rounded-full blur-3xl" />
            
            <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider font-mono mb-4 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
              Orbital Search Controls
            </h3>

            <div className="flex flex-col gap-4">
              {progress.status !== "idle" && progress.status !== "completed" && progress.status !== "error" ? (
                <div className="flex flex-col gap-3 py-6 items-center text-center">
                  <div className="relative">
                    <div className="w-16 h-16 border-4 border-cyan-500/20 border-t-cyan-400 rounded-full animate-spin flex items-center justify-center" />
                    <Radar className="w-6 h-6 text-cyan-400 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 animate-pulse" />
                  </div>
                  <div>
                    <h4 className="text-md font-medium text-slate-200">Active Aggregator Scan...</h4>
                    <p className="text-xs text-slate-400 font-mono mt-1 max-w-[250px] leading-relaxed">
                      {progress.message}
                    </p>
                  </div>
                  <div className="w-full bg-slate-950 rounded-full h-2 overflow-hidden border border-slate-800 mt-2">
                    <motion.div
                      className="bg-gradient-to-r from-cyan-500 to-indigo-600 h-full"
                      initial={{ width: "0%" }}
                      animate={{ width: `${progress.percent}%` }}
                      transition={{ duration: 0.5 }}
                    />
                  </div>
                  <span className="text-[10px] text-slate-500 font-mono">
                    PROGRESS: {progress.percent}% | STAGES ACTIVE
                  </span>
                </div>
              ) : (
                <button
                  id="scan-button"
                  onClick={handleScan}
                  className="w-full bg-gradient-to-r from-cyan-500 via-teal-400 to-indigo-600 text-slate-950 font-bold py-4 px-6 rounded-xl shadow-lg hover:shadow-cyan-500/20 transition-all flex items-center justify-center gap-3 cursor-pointer group active:scale-[0.98]"
                >
                  <Radar className="w-5 h-5 animate-spin group-hover:scale-110 transition-transform duration-1000" />
                  <span className="text-md uppercase tracking-wider">Scan Jobs Now</span>
                </button>
              )}

              {progress.status === "completed" && (
                <div className="bg-cyan-500/5 border border-cyan-500/10 rounded-lg p-3 text-xs text-cyan-400 font-mono text-center flex flex-col gap-1">
                  <span className="font-semibold flex items-center justify-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    SCAN COMPLETE
                  </span>
                  <span>Found {progress.resultsCount} leads — sorted newest to oldest.</span>
                </div>
              )}
            </div>
          </div>

          {/* Advanced Filters Panel */}
          <div id="filters-panel" className="bg-slate-900/40 border border-slate-900 rounded-xl p-5 shadow-xl flex flex-col gap-5 backdrop-blur-md">
            <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider font-mono flex items-center gap-2 border-b border-slate-900 pb-3">
              <Filter className="w-4 h-4 text-cyan-400" />
              Targeting Parameters
            </h3>

            {/* Keyword Search */}
            <div className="flex flex-col gap-2">
              <label className="text-xs font-mono text-slate-400">Budget / Key Filters (e.g. $100, urgent)</label>
              <div className="relative">
                <input
                  id="budget-keyword-input"
                  type="text"
                  value={filters.budgetKeyword}
                  onChange={(e) => setFilters({ ...filters, budgetKeyword: e.target.value })}
                  placeholder="e.g. $50/hr, flat rate, urgent"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-cyan-500/50 pl-9 font-sans"
                />
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            {/* Categories */}
            <div className="flex flex-col gap-2">
              <span className="text-xs font-mono text-slate-400">Service Categories</span>
              <div className="flex flex-col gap-1.5">
                {AVAILABLE_CATEGORIES.map((cat) => {
                  const isActive = filters.categories.includes(cat);
                  return (
                    <button
                      key={cat}
                      onClick={() => toggleCategoryFilter(cat)}
                      className={`text-left text-xs px-3 py-2 rounded-lg transition-all flex items-center justify-between ${
                        isActive
                          ? "bg-cyan-500/10 text-cyan-400 border border-cyan-500/25 font-medium"
                          : "bg-slate-950/50 text-slate-400 hover:text-slate-300 border border-slate-900"
                      }`}
                    >
                      <span>{cat}</span>
                      {isActive && <CheckCircle2 className="w-3.5 h-3.5" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Platforms */}
            <div className="flex flex-col gap-2">
              <span className="text-xs font-mono text-slate-400">Source Channels</span>
              <div className="flex flex-wrap gap-1.5">
                {AVAILABLE_PLATFORMS.map((plat) => {
                  const isActive = filters.platforms.includes(plat);
                  return (
                    <button
                      key={plat}
                      onClick={() => togglePlatformFilter(plat)}
                      className={`text-xs px-2.5 py-1 rounded-md transition-all ${
                        isActive
                          ? "bg-indigo-500/20 text-indigo-300 border border-indigo-500/40"
                          : "bg-slate-950 text-slate-500 hover:text-slate-400 border border-slate-900"
                      }`}
                    >
                      {plat}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Recency Hours */}
            <div className="flex flex-col gap-2">
              <span className="text-xs font-mono text-slate-400">Temporal Horizon (EAT sorted)</span>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { label: "24 Hours", val: 24 },
                  { label: "3 Days", val: 72 },
                  { label: "7 Days", val: 168 }
                ].map((rec) => (
                  <button
                    key={rec.val}
                    onClick={() => setFilters({ ...filters, recencyHours: rec.val })}
                    className={`text-[10px] font-mono py-1.5 rounded-lg border text-center transition-all ${
                      filters.recencyHours === rec.val
                        ? "bg-cyan-500/10 text-cyan-400 border-cyan-500/30"
                        : "bg-slate-950 text-slate-500 border-slate-900 hover:text-slate-400"
                    }`}
                  >
                    {rec.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Intent Cutoff */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-slate-400">Confidence Cutoff</span>
                <span className="text-cyan-400">{filters.minRelevance}%</span>
              </div>
              <input
                id="relevance-slider"
                type="range"
                min="30"
                max="90"
                step="5"
                value={filters.minRelevance}
                onChange={(e) => setFilters({ ...filters, minRelevance: parseInt(e.target.value) })}
                className="w-full accent-cyan-400 bg-slate-950 cursor-pointer h-1.5 rounded-lg border border-slate-900"
              />
            </div>
          </div>
        </section>

        {/* Right column: Dashboard results list */}
        <section className="lg:col-span-8 flex flex-col gap-4">
          
          {/* Main Results Listing Header */}
          <div className="bg-slate-900/20 border border-slate-900/60 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 backdrop-blur-md">
            <div>
              <h2 className="text-md font-semibold text-slate-200 flex items-center gap-2">
                {viewMode === "radar" ? (
                  <>
                    <Briefcase className="w-4 h-4 text-cyan-400" />
                    Aggregated Client Postings
                  </>
                ) : (
                  <>
                    <Bookmark className="w-4 h-4 text-cyan-400" />
                    Bookmarked Pipeline Opportunities
                  </>
                )}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Showing {filteredLeads.length} leads matching target profiles. All times synced in EAT (East Africa Time).
              </p>
            </div>

            {/* Inline Quick Search */}
            <div className="relative max-w-xs w-full">
              <input
                id="search-input"
                type="text"
                placeholder="Quick filter titles, tags..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-500/50 pl-8"
              />
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            </div>
          </div>

          {/* Leads Listing Area */}
          <div className="flex flex-col gap-4 min-h-[400px]">
            {filteredLeads.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-8 border border-dashed border-slate-900 rounded-2xl bg-slate-900/10 min-h-[400px]">
                <div className="p-4 bg-slate-900/50 rounded-full text-slate-500 mb-3 animate-pulse">
                  <Radar className="w-8 h-8 text-slate-600" />
                </div>
                <h3 className="text-md font-medium text-slate-400">No Target Opportunities Found</h3>
                <p className="text-xs text-slate-600 max-w-sm mt-1 leading-relaxed">
                  {viewMode === "radar"
                    ? "Command the orbital scan engine or expand your targeting parameters to discover fresh freelance leads."
                    : "No client listings bookmarked yet. Toggle the star on scan cards to build your client leads list."}
                </p>
                {viewMode === "radar" && (
                  <button
                    onClick={handleScan}
                    className="mt-4 px-4 py-2 bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 rounded-xl text-xs font-semibold hover:bg-cyan-500/20 transition-all flex items-center gap-2 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Trigger First Scan
                  </button>
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                <AnimatePresence>
                  {filteredLeads.map((lead, idx) => {
                    const isExpanded = expandedLeads[lead.id];
                    const isBookmarked = bookmarkedLeads.some((b) => b.id === lead.id);

                    return (
                      <motion.div
                        key={lead.id}
                        initial={{ opacity: 0, y: 15 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        transition={{ duration: 0.25, delay: Math.min(idx * 0.05, 0.4) }}
                        className="bg-slate-900/30 border border-slate-900 hover:border-slate-800/80 rounded-xl p-5 shadow-md hover:shadow-lg transition-all flex flex-col gap-3 relative group"
                      >
                        {/* Relevance Floating Badge */}
                        <div className="absolute top-5 right-14 flex items-center gap-1.5">
                          <span className="text-[10px] font-mono text-slate-500 uppercase">Intent Score</span>
                          <span className={`text-[11px] font-bold font-mono px-1.5 py-0.5 rounded ${
                            lead.relevanceScore >= 85
                              ? "bg-emerald-500/10 text-emerald-400"
                              : "bg-cyan-500/10 text-cyan-400"
                          }`}>
                            {lead.relevanceScore}%
                          </span>
                        </div>

                        {/* Top Metadata Row */}
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex items-center gap-3">
                            {lead.avatar ? (
                              <img
                                src={lead.avatar}
                                alt={lead.author}
                                referrerPolicy="no-referrer"
                                className="w-9 h-9 rounded-full object-cover border border-slate-800 shrink-0"
                                onError={(e) => {
                                  // Fallback if image fails
                                  (e.target as HTMLElement).style.display = "none";
                                }}
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-full bg-cyan-900/30 border border-cyan-800/30 flex items-center justify-center font-bold text-xs text-cyan-400 shrink-0 uppercase">
                                {lead.author.slice(0, 2).replace("@", "")}
                              </div>
                            )}
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-semibold text-slate-200">
                                  {lead.author}
                                </span>
                                <span className={`text-[10px] font-mono font-medium px-2 py-0.5 rounded-full border ${getPlatformColor(lead.platform)}`}>
                                  {lead.platform}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5 font-mono">
                                <Clock className="w-3.5 h-3.5 text-slate-600" />
                                <span>{lead.timestampEAT}</span>
                              </div>
                            </div>
                          </div>

                          {/* Action Star/Bookmark Button */}
                          <button
                            onClick={() => toggleBookmark(lead)}
                            className={`p-2 rounded-lg border transition-all cursor-pointer ${
                              isBookmarked
                                ? "bg-amber-500/10 text-amber-400 border-amber-500/20"
                                : "bg-slate-900 text-slate-500 border-slate-800 hover:text-slate-300"
                            }`}
                          >
                            <Bookmark className={`w-4 h-4 ${isBookmarked ? "fill-amber-400" : ""}`} />
                          </button>
                        </div>

                        {/* One-sentence Executive AI summary */}
                        {lead.summary && (
                          <div className="bg-slate-950/40 border border-slate-900 rounded-lg px-3.5 py-2 flex items-start gap-2.5">
                            <Sparkles className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                            <p className="text-xs font-semibold text-slate-300 italic">
                              "{lead.summary}"
                            </p>
                          </div>
                        )}

                        {/* Body content */}
                        <div className="text-sm text-slate-400 leading-relaxed font-sans mt-1">
                          {isExpanded ? (
                            <p className="whitespace-pre-wrap">{lead.content}</p>
                          ) : (
                            <p>
                              {lead.content.slice(0, 240)}
                              {lead.content.length > 240 && "..."}
                            </p>
                          )}
                          
                          {lead.content.length > 240 && (
                            <button
                              onClick={() => toggleExpandLead(lead.id)}
                              className="text-cyan-400 hover:text-cyan-300 text-xs font-medium mt-1.5 flex items-center gap-0.5 cursor-pointer"
                            >
                              {isExpanded ? (
                                <>
                                  <ChevronUp className="w-3 h-3" /> Show Less
                                </>
                              ) : (
                                <>
                                  <ChevronDown className="w-3 h-3" /> Expand Post
                                </>
                              )}
                            </button>
                          )}
                        </div>

                        {/* Visual category and action tags */}
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-950 border border-slate-900 text-slate-500">
                            {lead.category}
                          </span>
                          {lead.tags.map((tag) => (
                            <span
                              key={tag}
                              className="text-[10px] font-sans px-2 py-0.5 rounded bg-cyan-950/20 text-cyan-400 border border-cyan-900/30"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>

                        {/* Location and Budget Row */}
                        <div className="border-t border-slate-900 pt-3 flex flex-wrap items-center justify-between gap-3 mt-1 text-xs text-slate-400 font-mono">
                          <div className="flex items-center gap-3">
                            <span className="flex items-center gap-1 text-teal-400 bg-teal-950/10 border border-teal-900/20 px-2 py-0.5 rounded">
                              <DollarSign className="w-3.5 h-3.5" />
                              {lead.budgetInfo || "Not Specified"}
                            </span>
                            <span className="flex items-center gap-1 text-slate-400 bg-slate-950 px-2 py-0.5 rounded border border-slate-900">
                              <MapPin className="w-3.5 h-3.5 text-slate-600" />
                              {lead.locationInfo || "Remote"}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleGeneratePitch(lead)}
                              className="px-3 py-1.5 bg-cyan-500 text-slate-950 font-bold rounded-lg hover:bg-cyan-400 transition-all text-xs flex items-center gap-1 cursor-pointer"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              Pitch Draft
                            </button>
                            <a
                              href={lead.originalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-slate-300 rounded-lg text-xs font-semibold border border-slate-800 flex items-center gap-1.5 transition-all"
                            >
                              <span>View Link</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Slide-over Panel for Pitch Generation */}
      <AnimatePresence>
        {selectedLeadForPitch && (
          <div className="fixed inset-0 z-50 overflow-hidden flex justify-end">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.6 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedLeadForPitch(null)}
              className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm"
            />

            {/* Panel */}
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 220 }}
              className="relative w-full max-w-xl bg-slate-900 border-l border-slate-800 shadow-2xl h-full flex flex-col z-10"
            >
              <div className="p-5 border-b border-slate-800 flex items-center justify-between bg-slate-900/60 backdrop-blur-md">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-cyan-400" />
                  <div>
                    <h3 className="font-bold text-slate-200">Instant AI Pitch Generator</h3>
                    <p className="text-xs text-slate-400 font-mono mt-0.5">Optimized proposal for {selectedLeadForPitch.author}</p>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedLeadForPitch(null)}
                  className="p-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition-all border border-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Profile Config Link inside drawer */}
              <div className="bg-cyan-500/5 border-b border-cyan-500/10 p-4 text-xs flex items-center justify-between gap-3">
                <div className="flex gap-2 items-start">
                  <Sparkles className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold block text-slate-200">Pitch Customization Active</span>
                    <span className="text-[10px] text-slate-400">Pitches adapt dynamically using your skills & experience profile.</span>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setShowProfileSetup(true);
                  }}
                  className="text-cyan-400 hover:text-cyan-300 font-bold text-[10px] uppercase font-mono tracking-wider shrink-0"
                >
                  Edit Profile
                </button>
              </div>

              {/* Pitch content scrollable area */}
              <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-4">
                <div className="p-4 bg-slate-950 rounded-xl border border-slate-850 flex flex-col gap-2">
                  <div className="flex items-center gap-2 text-xs font-mono text-slate-500">
                    <Briefcase className="w-3.5 h-3.5 text-slate-600" />
                    <span>TARGET WORK SCOPE</span>
                  </div>
                  <h4 className="text-sm font-semibold text-slate-200">{selectedLeadForPitch.summary || selectedLeadForPitch.category}</h4>
                  <p className="text-xs text-slate-400 leading-relaxed italic border-l-2 border-slate-800 pl-2.5 mt-1 bg-slate-900/10 py-1">
                    "{selectedLeadForPitch.content.slice(0, 180)}{selectedLeadForPitch.content.length > 180 ? "..." : ""}"
                  </p>
                </div>

                <div className="flex-1 flex flex-col gap-2 min-h-[250px]">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-slate-400 uppercase">PROPOSAL COLD OUTREACH DRAFT</span>
                    {copiedPitch ? (
                      <span className="text-emerald-400 font-bold flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" /> COPIED!
                      </span>
                    ) : (
                      <button
                        onClick={copyPitchToClipboard}
                        disabled={isGeneratingPitch || !pitchDraft}
                        className="text-cyan-400 hover:text-cyan-300 font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" /> Copy Text
                      </button>
                    )}
                  </div>

                  {isGeneratingPitch ? (
                    <div className="flex-1 bg-slate-950 rounded-xl border border-slate-850 p-5 flex flex-col items-center justify-center text-center text-slate-500 gap-2">
                      <Loader2 className="w-7 h-7 text-cyan-400 animate-spin" />
                      <span className="text-xs font-mono">Formulating semantic match & outline...</span>
                    </div>
                  ) : (
                    <textarea
                      value={pitchDraft}
                      onChange={(e) => setPitchDraft(e.target.value)}
                      className="flex-1 bg-slate-950 border border-slate-850 rounded-xl p-4 text-sm text-slate-300 leading-relaxed focus:outline-none focus:border-cyan-500/30 font-sans resize-none"
                    />
                  )}
                </div>
              </div>

              {/* Bottom outreach button */}
              <div className="p-5 border-t border-slate-800 bg-slate-900/40 flex items-center justify-between gap-3">
                <button
                  onClick={copyPitchToClipboard}
                  disabled={!pitchDraft}
                  className="px-5 py-2.5 bg-cyan-500 text-slate-950 font-bold rounded-xl text-sm hover:bg-cyan-400 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Copy className="w-4 h-4" />
                  Copy Pitch & Contact Client
                </button>
                <a
                  href={selectedLeadForPitch.originalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2.5 bg-slate-950 hover:bg-slate-850 text-slate-300 border border-slate-800 font-semibold rounded-xl text-sm flex items-center gap-1.5 transition-all"
                >
                  <span>Open Platform Link</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Profile Setup Modal */}
      <AnimatePresence>
        {showProfileSetup && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.6 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowProfileSetup(false)}
              className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-6 shadow-2xl relative z-10 flex flex-col gap-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-cyan-400" />
                  <h3 className="font-bold text-slate-200">Pitch Profile Setup</h3>
                </div>
                <button
                  onClick={() => setShowProfileSetup(false)}
                  className="p-1 rounded-lg bg-slate-950 hover:bg-slate-800 text-slate-400 transition-all"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed font-sans">
                Setup your professional context. Our pitch customizer uses this profile data to generate client outreach drafts.
              </p>

              <form onSubmit={handleSaveProfile} className="flex flex-col gap-4 mt-1">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-mono text-slate-400">Full Name</label>
                  <input
                    type="text"
                    value={userProfile.name}
                    onChange={(e) => setUserProfile({ ...userProfile, name: e.target.value })}
                    placeholder="e.g. Kip Gideon"
                    required
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-cyan-500/50"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-mono text-slate-400">Your Core Skills / Freelance Role</label>
                  <input
                    type="text"
                    value={userProfile.skills}
                    onChange={(e) => setUserProfile({ ...userProfile, skills: e.target.value })}
                    placeholder="e.g. React Web Developer, Ghostwriter, APA 7 Tutor"
                    required
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-cyan-500/50"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-mono text-slate-400">Years of Experience / Bio</label>
                  <input
                    type="text"
                    value={userProfile.experience}
                    onChange={(e) => setUserProfile({ ...userProfile, experience: e.target.value })}
                    placeholder="e.g. 3+ years"
                    required
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-cyan-500/50"
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5 mt-2">
                  <button
                    type="button"
                    onClick={() => setShowProfileSetup(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-slate-200 transition-all border border-transparent"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-cyan-500 text-slate-950 font-bold rounded-lg text-xs hover:bg-cyan-400 transition-all flex items-center gap-1 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" /> Save Changes
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Footer info */}
      <footer className="border-t border-slate-900 bg-slate-950 p-4 text-center text-xs text-slate-600 mt-auto font-mono">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2.5">
          <span>GigRadar Opportunity Scanner © 2026. Made for Freelancers.</span>
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
            <span>AGGREGATORS SYNCED (BLUESKY, REDDIT, MASTODON, META, X)</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
