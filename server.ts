import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

// Helper for East Africa Time (EAT) timezone formatting (UTC + 3)
function getEATDate(date: Date): { formatted: string; epochMs: number } {
  const utcMs = date.getTime();
  const eatOffsetMs = 3 * 60 * 60 * 1000;
  const eatDate = new Date(utcMs + eatOffsetMs);

  const pad = (n: number) => n.toString().padStart(2, "0");

  const year = eatDate.getUTCFullYear();
  const month = pad(eatDate.getUTCMonth() + 1);
  const day = pad(eatDate.getUTCDate());
  const hours = pad(eatDate.getUTCHours());
  const minutes = pad(eatDate.getUTCMinutes());

  const formatted = `${year}-${month}-${day} ${hours}:${minutes} EAT`;
  return { formatted, epochMs: utcMs };
}

// Strip HTML tags helper (useful for Mastodon content)
function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, "").trim();
}

// OpenRouter API client
async function callOpenRouter(messages: { role: string; content: string }[]): Promise<string> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey || apiKey.trim() === "") {
    throw new Error("OPENROUTER_API_KEY not configured");
  }

  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey.trim()}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://gigradar.app",
      "X-Title": "GigRadar"
    },
    body: JSON.stringify({
      model: "openai/gpt-4o-mini",
      messages,
      response_format: { type: "json_object" },
      temperature: 0.4,
      max_tokens: 4096
    })
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`OpenRouter API error ${response.status}: ${errText}`);
  }

  const data = await response.json();
  return data.choices?.[0]?.message?.content || "{}";
}

// Predefined search parameters for live scraper
const SUBREDDITS_BY_CATEGORY: Record<string, string[]> = {
  "Academic Help": ["homeworkhelp", "forhire", "HomeworkHelp"],
  "Writing & Ghostwriting": ["hireawriter", "forhire", "writinggigs"],
  "Graphic Design": ["designjobs", "forhire", "Freelance_Design"],
  "Virtual Assistant & Admin": ["VirtualAssistant", "forhire"],
  "Other Remote": ["jobbit", "forhire", "freelance_forhire"],
};

const MASTODON_TAGS_BY_CATEGORY: Record<string, string[]> = {
  "Academic Help": ["homeworkhelp", "tutor", "assignmenthelp"],
  "Writing & Ghostwriting": ["ghostwriting", "editing", "freelancewriter"],
  "Graphic Design": ["graphicdesign", "logodesign", "designer"],
  "Virtual Assistant & Admin": ["virtualassistant", "adminhelp"],
  "Other Remote": ["freelance", "hiring", "remotejob"],
};

const BLUESKY_QUERIES_BY_CATEGORY: Record<string, string> = {
  "Academic Help": '"homework help" OR "assignment due" OR "need exam help" OR "do my essay"',
  "Writing & Ghostwriting": '"ghostwriter" OR "manuscript editor" OR "edit my book" OR "proofread my biography"',
  "Graphic Design": '"design flyer" OR "logo designer" OR "branding design" OR "need graphics"',
  "Virtual Assistant & Admin": '"VA needed" OR "virtual assistant" OR "data entry help" OR "hire admin"',
  "Other Remote": '"looking for freelancer" OR "freelance project" OR "hiring transcription" OR "need translator"',
};

// Scrape Reddit posts (JSON Endpoint)
async function fetchRedditLeads(category: string, userKeywords: string): Promise<any[]> {
  const subreddits = SUBREDDITS_BY_CATEGORY[category] || ["forhire", "homeworkhelp"];
  const results: any[] = [];

  for (const sub of subreddits) {
    try {
      const url = `https://www.reddit.com/r/${sub}/new.json?limit=10`;
      const res = await fetch(url, {
        headers: { "User-Agent": "GigRadarScanner/1.0.0 (contact: kipgideon2002@gmail.com)" },
      });
      if (!res.ok) continue;
      const data = await res.json();
      const children = data?.data?.children || [];

      for (const child of children) {
        const post = child.data;
        if (!post || post.stickied) continue;

        const combinedText = `${post.title} ${post.selftext}`.toLowerCase();
        if (userKeywords && !combinedText.includes(userKeywords.toLowerCase())) continue;

        results.push({
          id: `reddit-${post.id}`,
          platform: "Reddit",
          author: `u/${post.author}`,
          content: `Title: ${post.title}\n\n${post.selftext.slice(0, 800)}${post.selftext.length > 800 ? "..." : ""}`,
          timestamp: new Date(post.created_utc * 1000).toISOString(),
          originalUrl: `https://www.reddit.com${post.permalink}`,
          avatar: "https://www.redditstatic.com/desktop2x/img/favicon/apple-icon-57x57.png",
        });
      }
    } catch (err) {
      console.error(`Error fetching Reddit /r/${sub}:`, err);
    }
  }
  return results;
}

// Scrape Mastodon tags
async function fetchMastodonLeads(category: string, userKeywords: string): Promise<any[]> {
  const tags = MASTODON_TAGS_BY_CATEGORY[category] || ["freelance", "hiring"];
  const results: any[] = [];

  for (const tag of tags) {
    try {
      const url = `https://mastodon.social/api/v1/timelines/tag/${tag}?limit=10`;
      const res = await fetch(url);
      if (!res.ok) continue;
      const statuses = await res.json();

      for (const status of statuses) {
        if (!status || !status.content) continue;
        const textContent = stripHtml(status.content);
        if (userKeywords && !textContent.toLowerCase().includes(userKeywords.toLowerCase())) continue;

        results.push({
          id: `mastodon-${status.id}`,
          platform: "Mastodon",
          author: `@${status.account?.acct || status.account?.username}`,
          content: textContent,
          timestamp: new Date(status.created_at).toISOString(),
          originalUrl: status.url || `https://mastodon.social/@${status.account?.username}/${status.id}`,
          avatar: status.account?.avatar || "",
        });
      }
    } catch (err) {
      console.error(`Error fetching Mastodon tag #${tag}:`, err);
    }
  }
  return results;
}

// Scrape Bluesky posts via public search AppView
async function fetchBlueskyLeads(category: string, userKeywords: string): Promise<any[]> {
  const query = BLUESKY_QUERIES_BY_CATEGORY[category] || '"looking for freelance"';
  const results: any[] = [];

  try {
    const finalQuery = userKeywords ? `${query} ${userKeywords}` : query;
    const url = `https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts?q=${encodeURIComponent(finalQuery)}&limit=15`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json();

    for (const post of (data?.posts || [])) {
      const text = post.record?.text || "";
      if (!text) continue;

      results.push({
        id: `bluesky-${post.cid}`,
        platform: "Bluesky",
        author: `@${post.author?.handle}`,
        content: text,
        timestamp: post.record?.createdAt || new Date().toISOString(),
        originalUrl: `https://bsky.app/profile/${post.author?.handle}/post/${post.uri.split("/").pop()}`,
        avatar: post.author?.avatar || "",
      });
    }
  } catch (err) {
    console.error("Error fetching Bluesky leads:", err);
  }
  return results;
}

// Primary Scan API Route
app.post("/api/scan", async (req, res) => {
  const { categories, platforms, recencyHours, minRelevance, budgetKeyword } = req.body;

  const targetCategories = categories && categories.length > 0
    ? categories
    : ["Academic Help", "Writing & Ghostwriting", "Graphic Design", "Virtual Assistant & Admin", "Other Remote"];

  const targetPlatforms = platforms && platforms.length > 0 ? platforms : [];
  const recencyLimitHours = recencyHours || 168;
  const cutoffMs = Date.now() - recencyLimitHours * 60 * 60 * 1000;
  const oldestCutoffMs = Date.now() - 7 * 24 * 60 * 60 * 1000;

  console.log(`Starting Scan for categories: ${targetCategories.join(", ")}`);

  // Gather live data from Reddit, Mastodon, Bluesky
  let rawLeads: any[] = [];
  for (const cat of targetCategories) {
    const [reddit, mastodon, bluesky] = await Promise.all([
      fetchRedditLeads(cat, budgetKeyword || ""),
      fetchMastodonLeads(cat, budgetKeyword || ""),
      fetchBlueskyLeads(cat, budgetKeyword || ""),
    ]);
    rawLeads = [...rawLeads, ...reddit, ...mastodon, ...bluesky];
  }

  // Deduplicate by id and URL
  const seenIds = new Set<string>();
  rawLeads = rawLeads.filter((item) => {
    if (seenIds.has(item.id) || seenIds.has(item.originalUrl)) return false;
    seenIds.add(item.id);
    if (item.originalUrl) seenIds.add(item.originalUrl);
    return true;
  });

  const hasOpenRouterKey = !!process.env.OPENROUTER_API_KEY?.trim();

  if (!hasOpenRouterKey) {
    console.log("OpenRouter API not configured, running in high-fidelity simulation mode.");
    const simulatedLeads = generateSimulationLeads(targetCategories, targetPlatforms, budgetKeyword);
    const postProcessed = processAndFormatLeads(simulatedLeads, cutoffMs, oldestCutoffMs, minRelevance || 0);
    return res.json({ success: true, simulationMode: true, leads: postProcessed });
  }

  try {
    const currentDateTimeString = new Date().toISOString();

    const systemPrompt = `You are the core opportunity aggregation engine for GigRadar, a real-time freelance client opportunity discovery app.
Your task is to analyze raw scraped social posts and structure them into high-intent freelance opportunities.
You MUST respond with valid JSON only — an object with a "leads" array.`;

    const userPrompt = `Analyze these raw scraped social posts and extract high-quality freelance job opportunities.

User Filters:
- Categories: ${targetCategories.join(", ")}
- Budget/keyword filter: "${budgetKeyword || "None"}"
- Current scan time: ${currentDateTimeString}

Raw Scraped Posts:
${JSON.stringify(rawLeads.slice(0, 30), null, 2)}

For each lead, extract and return structured data. Also generate additional realistic opportunities for platforms not in the raw data (LinkedIn, X, Instagram, Facebook, Threads) using functional search URLs.

For real scraped posts: preserve their exact originalUrl.
For generated/enriched leads: use a real platform search URL, e.g.:
- LinkedIn: https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(targetCategories[0] + " freelance " + (budgetKeyword || ""))}
- X/Twitter: https://x.com/search?q=${encodeURIComponent("hiring freelance " + (budgetKeyword || ""))}
- Facebook Groups: https://www.facebook.com/search/groups/?q=${encodeURIComponent(targetCategories[0] + " freelance")}
- Reddit: https://www.reddit.com/search/?q=${encodeURIComponent(targetCategories[0] + " " + (budgetKeyword || ""))}
- Bluesky: https://bsky.app/search?q=${encodeURIComponent("hiring " + targetCategories[0])}

Return a JSON object like:
{
  "leads": [
    {
      "id": "unique-string",
      "platform": "Reddit|Bluesky|Mastodon|X|LinkedIn|Facebook|Instagram|Threads|Quora|Personal Blogs",
      "author": "author name or handle",
      "content": "full post text or opportunity description",
      "summary": "one-sentence summary of what the client needs",
      "timestamp": "ISO 8601 date within the last 7 days",
      "budgetInfo": "e.g. $100/hr, $500 flat, Not Specified",
      "locationInfo": "Remote or specific location",
      "category": "Academic Help|Writing & Ghostwriting|Graphic Design|Virtual Assistant & Admin|Other Remote",
      "tags": ["tag1", "tag2"],
      "relevanceScore": 85,
      "contactHint": "how to reach out",
      "originalUrl": "real working URL"
    }
  ]
}`;

    const content = await callOpenRouter([
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt }
    ]);

    let parsedLeads: any[] = [];
    try {
      const parsed = JSON.parse(content);
      parsedLeads = parsed.leads || (Array.isArray(parsed) ? parsed : []);
    } catch {
      parsedLeads = [];
    }

    const postProcessed = processAndFormatLeads(parsedLeads, cutoffMs, oldestCutoffMs, minRelevance || 0);
    const platformFiltered = targetPlatforms.length > 0
      ? postProcessed.filter((lead) => targetPlatforms.includes(lead.platform))
      : postProcessed;

    res.json({ success: true, simulationMode: false, leads: platformFiltered });

  } catch (err: any) {
    console.error("OpenRouter scan failed, falling back to simulation:", err.message || err);

    const simulatedLeads = generateSimulationLeads(targetCategories, targetPlatforms, budgetKeyword);
    const postProcessed = processAndFormatLeads(simulatedLeads, cutoffMs, oldestCutoffMs, minRelevance || 0);

    const isQuota = err.message?.includes("429") || err.message?.includes("quota") || err.message?.includes("rate limit");
    res.json({
      success: true,
      simulationMode: true,
      apiErrorMsg: isQuota
        ? "OpenRouter API rate limit reached. Serving high-fidelity simulation leads."
        : `Live scan error: ${err.message || "connection issue"}. High-fidelity simulation mode active.`,
      leads: postProcessed,
    });
  }
});

// Helper: Post-processing — EAT format, sort newest → oldest, apply filters
function processAndFormatLeads(leads: any[], cutoffMs: number, oldestCutoffMs: number, minRelevance: number): any[] {
  return leads
    .map((lead) => {
      let dateObj = new Date(lead.timestamp);
      if (isNaN(dateObj.getTime())) dateObj = new Date();

      const epochMs = dateObj.getTime();
      const eat = getEATDate(dateObj);

      let avatar = lead.avatar;
      if (!avatar) {
        if (lead.platform === "Reddit") avatar = "https://www.redditstatic.com/desktop2x/img/favicon/apple-icon-57x57.png";
        else if (lead.platform === "Bluesky") avatar = "https://bsky.app/static/favicon-32x32.png";
        else if (lead.platform === "Mastodon") avatar = "https://mastodon.social/favicon.ico";
        else avatar = "";
      }

      return { ...lead, avatar, epochMs, timestampEAT: eat.formatted };
    })
    .filter((lead) => lead.epochMs >= oldestCutoffMs && lead.epochMs >= cutoffMs && lead.relevanceScore >= minRelevance)
    .sort((a, b) => b.epochMs - a.epochMs);
}

function getPlatformSearchUrl(platform: string, category: string, tags: string[]): string {
  const queryTerms = `${category} ${tags.join(" ")}`;
  const query = encodeURIComponent(queryTerms);
  switch (platform) {
    case "Reddit": return `https://www.reddit.com/search/?q=${query}`;
    case "Bluesky": return `https://bsky.app/search?q=${query}`;
    case "Mastodon": return `https://mastodon.social/search?q=${query}`;
    case "X": return `https://x.com/search?q=${encodeURIComponent("hiring OR freelance " + queryTerms)}`;
    case "LinkedIn": return `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent("freelance " + queryTerms)}`;
    case "Facebook": return `https://www.facebook.com/search/groups/?q=${query}`;
    case "Instagram": return `https://www.instagram.com/explore/tags/${encodeURIComponent(tags[0]?.replace(/\s+/g, "").toLowerCase() || "freelance")}/`;
    case "Threads": return `https://www.threads.net/search?q=${query}`;
    default: return `https://www.google.com/search?q=${query}`;
  }
}

// Helper: High-fidelity simulation pool (fallback / no API key)
function generateSimulationLeads(categories: string[], platforms: string[], budgetKeyword: string): any[] {
  const result: any[] = [];
  const now = new Date();

  const pool: any[] = [
    {
      category: "Academic Help", platform: "Reddit", author: "u/AcademicAnxiety99",
      content: "Anyone available to help with a College Calculus assignment due this Sunday? I have 15 multi-part problems on derivatives and optimization. Paying $75 flat. Must show working steps clearly so I can understand.",
      summary: "Needs urgent college calculus assignment homework help.",
      budgetInfo: "$75 flat", locationInfo: "Remote", tags: ["Calculus", "Assignment Help", "Math Tutor"],
      relevanceScore: 95, contactHint: "PM me on Reddit with your experience.", ageHours: 2,
    },
    {
      category: "Academic Help", platform: "Bluesky", author: "@prof_taylor.bsky.social",
      content: "Looking for an expert tutor in college chemistry (organic chem focus) to assist my freshman with exam preparation and homework over the next 4 weeks. Budget: $40/hour. Needs to be remote via Zoom.",
      summary: "Seeking a remote organic chemistry tutor for exam and homework prep.",
      budgetInfo: "$40/hour", locationInfo: "Remote (Zoom)", tags: ["Chemistry", "Exam Prep", "Tutoring"],
      relevanceScore: 92, contactHint: "Send a DM on Bluesky with your bio.", ageHours: 12,
    },
    {
      category: "Academic Help", platform: "X", author: "@gradschool_struggle",
      content: "Urgently need a proofreader for my Master's Thesis bibliography and formatting check. APA 7th edition formatting required. It's about 80 pages. Budget is $250. Needs to be completed within 5 days.",
      summary: "Requires APA 7th formatting and bibliography proofreading for a Master's Thesis.",
      budgetInfo: "$250 flat", locationInfo: "Remote", tags: ["Thesis Help", "APA Formatting", "Proofreading"],
      relevanceScore: 89, contactHint: "DM me on X with your APA experience.", ageHours: 24,
    },
    {
      category: "Writing & Ghostwriting", platform: "X", author: "@indie_author_hq",
      content: "Looking to hire a ghostwriter/co-writer for a sci-fi novel outline and first three chapters (approx 15,000 words). High-concept space opera. Budget is $1,200. Please share your sci-fi writing sample portfolio.",
      summary: "Hiring a sci-fi ghostwriter for a novel outline and first three chapters.",
      budgetInfo: "$1,200 flat", locationInfo: "Remote", tags: ["Sci-Fi Writer", "Ghostwriting", "Creative Writing"],
      relevanceScore: 98, contactHint: "DM me with a link to your sci-fi samples.", ageHours: 4,
    },
    {
      category: "Writing & Ghostwriting", platform: "Mastodon", author: "@bookworm_publishing@mastodon.social",
      content: "Need a professional manuscript editor to format and copyedit a completed 65,000-word cozy mystery novel before self-publishing. Focus on dialogue flow and pacing. Budget: $800. Looking to start next week.",
      summary: "Needs copyediting and formatting for a 65,000-word mystery novel manuscript.",
      budgetInfo: "$800 flat", locationInfo: "Remote", tags: ["Manuscript Editor", "Book Editing", "Cozy Mystery"],
      relevanceScore: 94, contactHint: "Send an email through my Mastodon bio link.", ageHours: 18,
    },
    {
      category: "Writing & Ghostwriting", platform: "LinkedIn", author: "Evelyn Sterling",
      content: "I'm looking for an experienced biography writer to draft a 10,000-word corporate history and biography for a retiring CEO. I will provide full interview recordings and transcripts. Budget is $1,500.",
      summary: "Seeking biography writer for a corporate history and CEO profile.",
      budgetInfo: "$1,500 flat", locationInfo: "Remote (Global)", tags: ["Biography", "Corporate Writing", "Ghostwriting"],
      relevanceScore: 96, contactHint: "Message me directly on LinkedIn.", ageHours: 36,
    },
    {
      category: "Graphic Design", platform: "Instagram", author: "@urban_bites_cafe",
      content: "We are opening our second cafe location next month and need a talented graphic designer to design modern, high-conversion grand opening flyers, posters, and Instagram post layouts. Budget: $350 flat.",
      summary: "Hiring graphic designer for grand opening restaurant flyers, posters, and social graphics.",
      budgetInfo: "$350 flat", locationInfo: "Remote", tags: ["Flyer Design", "Branding", "Social Graphics"],
      relevanceScore: 97, contactHint: "DM us your portfolio link on Instagram.", ageHours: 6,
    },
    {
      category: "Graphic Design", platform: "Facebook", author: "Local Business Network Group",
      content: "Anyone available to design a professional, minimalist brand logo and corporate identity package for a new solar energy consulting company? Need a primary logo, brand board, and business card layouts. Paying $500.",
      summary: "Requires brand logo and complete corporate identity design package.",
      budgetInfo: "$500 flat", locationInfo: "Remote", tags: ["Logo Design", "Branding", "Identity Package"],
      relevanceScore: 93, contactHint: "Comment on this post or DM me with your logo samples.", ageHours: 30,
    },
    {
      category: "Virtual Assistant & Admin", platform: "Bluesky", author: "@startup_ventures.bsky.social",
      content: "Urgently looking for a remote Virtual Assistant to handle client email support, basic data entry, and schedule management for 10-15 hours a week. Rate is $20-$25/hour. Must be super organized and responsive.",
      summary: "Hiring remote Virtual Assistant for admin support, data entry, and scheduling.",
      budgetInfo: "$20-$25/hour", locationInfo: "Remote", tags: ["VA Needed", "Email Support", "Admin Support"],
      relevanceScore: 99, contactHint: "Reply or message with your resume link.", ageHours: 1,
    },
    {
      category: "Virtual Assistant & Admin", platform: "Reddit", author: "u/EcomSellerPro",
      content: "I need a data entry specialist to copy product descriptions, pricing, and images from my catalog into a Shopify store. Approx 400 items. Experience with Shopify is preferred but not required. Budget: $300 flat.",
      summary: "Needs a Shopify data entry assistant to import 400 catalog products.",
      budgetInfo: "$300 flat", locationInfo: "Remote", tags: ["Data Entry", "Shopify Support", "E-commerce Helper"],
      relevanceScore: 91, contactHint: "PM me with your Shopify experience or previous data entry jobs.", ageHours: 16,
    },
    {
      category: "Other Remote", platform: "Personal Blogs", author: "David's Tech Notes",
      content: "I need a skilled React developer to build an interactive custom quiz module with analytics dashboard for my educational blog. It needs to connect to standard LocalStorage. Paying $800. Must write neat, TypeScript code.",
      summary: "Hiring React developer to build an interactive quiz module and analytics dashboard.",
      budgetInfo: "$800 flat", locationInfo: "Remote", tags: ["Web Development", "React", "TypeScript"],
      relevanceScore: 92, contactHint: "Apply via the contact form on my blog.", ageHours: 8,
    },
    {
      category: "Other Remote", platform: "Mastodon", author: "@tech_podcaster@mastodon.social",
      content: "Looking for an audio transcriber to transcribe and format show notes for 12 podcast episodes (about 45 mins each). Need clean verbatims with timestamps. Budget: $35 per episode ($420 total).",
      summary: "Hiring audio transcriber for podcast transcribing and show notes.",
      budgetInfo: "$420 total", locationInfo: "Remote", tags: ["Transcription", "Show Notes", "Audio Help"],
      relevanceScore: 95, contactHint: "Direct reply with transcription samples.", ageHours: 42,
    },
    {
      category: "Other Remote", platform: "Threads", author: "@translation_hub",
      content: "We have an urgent project to translate a 5,000-word business operations manual from English to German. Must be native-level translator. Technical terminology involved. Budget: $400 flat. Deadline: July 2nd.",
      summary: "Requires English to German translation for a technical manual.",
      budgetInfo: "$400 flat", locationInfo: "Remote", tags: ["Translation", "English-German", "Technical manual"],
      relevanceScore: 88, contactHint: "DM me with your native German certifications.", ageHours: 72,
    },
  ];

  const requestedPlatforms = platforms && platforms.length > 0 ? platforms : [];

  pool.forEach((item, index) => {
    if (!categories.includes(item.category)) return;
    if (requestedPlatforms.length > 0 && !requestedPlatforms.includes(item.platform)) return;
    if (budgetKeyword) {
      const textMatch = `${item.content} ${item.budgetInfo} ${item.tags.join(" ")}`.toLowerCase();
      if (!textMatch.includes(budgetKeyword.toLowerCase())) return;
    }

    const postDate = new Date(now.getTime() - item.ageHours * 60 * 60 * 1000);
    result.push({
      id: `sim-${index}-${item.platform.toLowerCase()}`,
      platform: item.platform,
      author: item.author,
      content: item.content,
      summary: item.summary,
      timestamp: postDate.toISOString(),
      budgetInfo: item.budgetInfo,
      locationInfo: item.locationInfo,
      category: item.category,
      tags: item.tags,
      relevanceScore: item.relevanceScore,
      contactHint: item.contactHint,
      originalUrl: getPlatformSearchUrl(item.platform, item.category, item.tags),
    });
  });

  return result;
}

// Vite integration for development and production build serving
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(Number(PORT), "0.0.0.0", () => {
    console.log(`Server is running globally on port ${PORT}`);
  });
}

startServer();
