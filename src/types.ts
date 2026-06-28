export interface GigLead {
  id: string;
  platform: string; // "X", "Reddit", "Threads", "Instagram", "Facebook", "Quora", "Bluesky", "Mastodon", "LinkedIn", "Personal Blogs"
  author: string;
  avatar?: string;
  content: string;
  summary?: string;
  timestamp: string; // ISO date string
  timestampEAT: string; // EAT formatted time (YYYY-MM-DD HH:MM EAT)
  epochMs: number; // millisecond timestamp for sorting
  originalUrl: string;
  relevanceScore: number; // 0-100%
  category: 'Academic Help' | 'Writing & Ghostwriting' | 'Graphic Design' | 'Virtual Assistant & Admin' | 'Other Remote';
  tags: string[]; // Action tags like "Book Writing", "Logo Design", etc.
  budgetInfo: string; // Extracted budget (e.g. "$50/hr", "$500 flat", or "Not Specified")
  locationInfo: string; // "Remote" or specific locations if mentioned
  isSpam: boolean;
  contactHint?: string; // Direct message details or instructions on how to reach out
}

export interface ScanFilters {
  categories: string[]; // Empty means all
  platforms: string[]; // Empty means all
  recencyHours: number; // 24, 168 (7 days)
  minRelevance: number; // 0-100
  budgetKeyword: string; // Search query for budget
}

export interface ScannerProgress {
  status: 'idle' | 'connecting' | 'fetching' | 'filtering' | 'enriching' | 'completed' | 'error';
  message: string;
  percent: number;
  resultsCount: number;
}
