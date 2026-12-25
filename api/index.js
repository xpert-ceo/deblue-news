import express from "express";
import crypto from "node:crypto";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { v2 as cloudinary } from "cloudinary";
import slugify from "slugify";

const app = express();

app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "DENY");
  next();
});

const loginAttempts = new Map();

function loginThrottle(req, res, next) {
  const ip = String(
    req.headers["x-forwarded-for"] ||
    req.socket.remoteAddress ||
    "unknown"
  ).split(",")[0].trim();

  const now = Date.now();
  const entry = loginAttempts.get(ip);

  if (entry && entry.until > now && entry.count >= 8) {
    res.setHeader(
      "Retry-After",
      String(Math.ceil((entry.until - now) / 1000))
    );

    return res.status(429).json({
      error: "Too many sign-in attempts. Try again shortly."
    });
  }

  if (!entry || entry.until <= now) {
    loginAttempts.set(ip, {
      count: 1,
      until: now + 600000
    });
  } else {
    entry.count++;
  }

  next();
}

/* =========================================
   MONGODB CONNECTION
========================================= */

let connectionPromise = null;

mongoose.connection.on("disconnected", () => {
  connectionPromise = null;
});

async function connectDB() {
  const state = mongoose.connection.readyState;

  // Already connected
  if (state === 1) {
    return;
  }

  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is not configured.");
  }

  // A connection is already being established
  if (state === 2 && connectionPromise) {
    await connectionPromise;
    return;
  }

  // Create a fresh connection when disconnected
  connectionPromise = mongoose.connect(
    process.env.MONGODB_URI,
    {
      bufferCommands: false,
      serverSelectionTimeoutMS: 10000,
      connectTimeoutMS: 10000,
      maxPoolSize: 5
    }
  );

  try {
    await connectionPromise;
  } catch (error) {
    connectionPromise = null;

    console.error(
      "[DEBLUE MongoDB] Connection failed:",
      error?.name,
      error?.message
    );

    throw error;
  }
}

/* =========================================
   ARTICLE MODEL
========================================= */

const articleSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 180
  },

  subtitle: {
    type: String,
    default: "",
    maxlength: 300
  },

  slug: {
    type: String,
    required: true,
    unique: true,
    index: true
  },

  category: {
    type: String,
    required: true,
    index: true
  },

  image: {
    type: String,
    default: ""
  },

  imageAlt: {
    type: String,
    default: ""
  },

  content: {
    type: String,
    required: true
  },

  excerpt: {
    type: String,
    default: "",
    maxlength: 320
  },

  author: {
    type: String,
    default: "DEBLUE Newsroom"
  },

  status: {
    type: String,
    enum: ["draft", "published"],
    default: "draft",
    index: true
  },

  breaking: {
    type: Boolean,
    default: false
  },

  featured: {
    type: Boolean,
    default: false
  },

  seoTitle: {
    type: String,
    default: ""
  },

  seoDescription: {
    type: String,
    default: ""
  },

  publishedAt: {
    type: Date,
    default: null,
    index: true
  }

}, {
  timestamps: true
});

const Article =
  mongoose.models.Article ||
  mongoose.model("Article", articleSchema);

/* =========================================
   AUTHENTICATION
========================================= */

function auth(req, res, next) {
  const token = (req.headers.authorization || "")
    .replace(/^Bearer\s+/i, "");

  if (!token || !process.env.JWT_SECRET) {
    return res.status(401).json({
      error: "Authentication required."
    });
  }

  try {
    req.admin = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({
      error: "Your session has expired. Please sign in again."
    });
  }
}

/* =========================================
   ARTICLE RESPONSE FORMAT
========================================= */

function safeArticle(article) {
  const item = article.toObject
    ? article.toObject()
    : article;

  return {
    id: item._id?.toString(),
    title: item.title,
    subtitle: item.subtitle,
    slug: item.slug,
    category: item.category,
    image: item.image,
    imageAlt: item.imageAlt,
    content: item.content,
    excerpt: item.excerpt,
    author: item.author,
    status: item.status,
    breaking: item.breaking,
    featured: item.featured,
    seoTitle: item.seoTitle,
    seoDescription: item.seoDescription,
    publishedAt: item.publishedAt,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt
  };
}

/* =========================================
   SEO CONFIGURATION
========================================= */

const siteUrl = () =>
  String(
    process.env.SITE_URL ||
    "https://deblue-news.vercel.app"
  ).replace(/\/+$/, "");

/* =========================================
   SITEMAP
========================================= */

app.get("/api/sitemap.xml", async (_req, res) => {
  try {
    await connectDB();

    const rows = await Article.find({
      status: "published"
    })
      .select("slug updatedAt publishedAt")
      .sort({ publishedAt: -1 })
      .limit(50000)
      .lean();

    const paths = [
      "",
      "/search",
      "/about",
      "/contact",
      "/editorial-policy",
      "/corrections-policy",
      "/privacy"
    ];

    const fixed = paths.map(path =>
      `<url><loc>${siteUrl()}${path}</loc></url>`
    );

    const dynamic = rows.map(article => `
      <url>
        <loc>${siteUrl()}/news/${encodeURIComponent(article.slug)}</loc>
        <lastmod>${new Date(
          article.updatedAt ||
          article.publishedAt ||
          Date.now()
        ).toISOString()}</lastmod>
      </url>
    `);

    res.type("application/xml").send(
      `<?xml version="1.0" encoding="UTF-8"?>
      <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
      ${fixed.join("")}
      ${dynamic.join("")}
      </urlset>`
    );

  } catch (error) {
    console.error("[DEBLUE Sitemap]", error);
    res.status(500).send("Sitemap temporarily unavailable");
  }
});

/* =========================================
   RSS FEED
========================================= */

app.get("/api/rss.xml", async (_req, res) => {
  try {
    await connectDB();

    const rows = await Article.find({
      status: "published"
    })
      .sort({ publishedAt: -1 })
      .limit(50)
      .lean();

    const esc = value =>
      String(value || "").replace(/[<>&]/g, char => ({
        "<": "&lt;",
        ">": "&gt;",
        "&": "&amp;"
      }[char]));

    const items = rows.map(article => {
      const url =
        `${siteUrl()}/news/${encodeURIComponent(article.slug)}`;

      return `
        <item>
          <title>${esc(article.title)}</title>
          <link>${url}</link>
          <guid>${url}</guid>
          <description>${esc(
            article.excerpt || article.subtitle
          )}</description>
          <pubDate>${new Date(
            article.publishedAt || article.createdAt
          ).toUTCString()}</pubDate>
        </item>
      `;
    }).join("");

    res.type("application/rss+xml").send(
      `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0">
        <channel>
          <title>DEBLUE</title>
          <link>${siteUrl()}</link>
          <description>Independent news. Global perspective.</description>
          ${items}
        </channel>
      </rss>`
    );

  } catch (error) {
    console.error("[DEBLUE RSS]", error);
    res.status(500).send("RSS feed temporarily unavailable");
  }
});

/* =========================================
   ROBOTS.TXT
========================================= */

app.get("/api/robots.txt", (_req, res) => {
  res.type("text").send(
    `User-agent: *
Allow: /
Disallow: /admin
Disallow: /api/admin
Sitemap: ${siteUrl()}/api/sitemap.xml
`
  );
});

/* =========================================
   HEALTH CHECK
========================================= */

app.get("/api/health", async (_req, res) => {
  try {
    await connectDB();

    res.json({
      ok: true,
      service: "DEBLUE API"
    });

  } catch (error) {
    console.error("[DEBLUE Health]", error);

    res.status(500).json({
      ok: false,
      error: error.message
    });
  }
});

/* =========================================
   ADMIN LOGIN
========================================= */

app.post("/api/auth/login", loginThrottle, async (req, res) => {
  try {
    const { email, password } = req.body || {};

    if (
      !process.env.ADMIN_EMAIL ||
      (
        !process.env.ADMIN_PASSWORD &&
        !process.env.ADMIN_PASSWORD_HASH
      ) ||
      !process.env.JWT_SECRET
    ) {
      return res.status(503).json({
        error: "Admin environment variables are not configured."
      });
    }

    const emailOk =
      String(email || "").trim().toLowerCase() ===
      process.env.ADMIN_EMAIL.toLowerCase();

    let passOk = false;

    if (process.env.ADMIN_PASSWORD_HASH) {
      passOk = await bcrypt.compare(
        String(password || ""),
        process.env.ADMIN_PASSWORD_HASH
      );
    } else {
      const a = Buffer.from(String(password || ""));
      const b = Buffer.from(process.env.ADMIN_PASSWORD);

      passOk =
        a.length === b.length &&
        crypto.timingSafeEqual(a, b);
    }

    if (!emailOk || !passOk) {
      return res.status(401).json({
        error: "Incorrect email or password."
      });
    }

    const token = jwt.sign(
      {
        role: "admin",
        email: process.env.ADMIN_EMAIL
      },
      process.env.JWT_SECRET,
      {
        expiresIn: "12h"
      }
    );

    res.json({
      token,
      email: process.env.ADMIN_EMAIL
    });

  } catch (error) {
    console.error("[DEBLUE Login]", error);

    res.status(500).json({
      error: "Unable to sign in."
    });
  }
});

/* =========================================
   PUBLIC ARTICLES
========================================= */

app.get("/api/articles", async (req, res) => {
  try {
    await connectDB();

    const limit = Math.min(
      Math.max(Number(req.query.limit) || 30, 1),
      100
    );

    const filter = {
      status: "published"
    };

    if (req.query.category && req.query.category !== "All") {
      filter.category = req.query.category;
    }

    if (req.query.search) {
      const term = String(req.query.search)
        .slice(0, 100)
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      filter.$or = [
        { title: { $regex: term, $options: "i" } },
        { subtitle: { $regex: term, $options: "i" } },
        { excerpt: { $regex: term, $options: "i" } }
      ];
    }

    const articles = await Article.find(filter)
      .sort({
        breaking: -1,
        featured: -1,
        publishedAt: -1,
        createdAt: -1
      })
      .limit(limit)
      .lean();

    res.json({
      articles: articles.map(safeArticle)
    });

  } catch (error) {
    console.error("[DEBLUE Public Articles]", error);

    res.status(500).json({
      error: "Unable to load articles."
    });
  }
});

app.get("/api/articles/:slug", async (req, res) => {
  try {
    await connectDB();

    const article = await Article.findOne({
      slug: req.params.slug,
      status: "published"
    });

    if (!article) {
      return res.status(404).json({
        error: "Article not found."
      });
    }

    res.json({
      article: safeArticle(article)
    });

  } catch (error) {
    console.error("[DEBLUE Single Article]", error);

    res.status(500).json({
      error: "Unable to load this article."
    });
  }
});

/* =========================================
   ADMIN ARTICLE LIST
========================================= */

app.get("/api/admin/articles", auth, async (_req, res) => {
  try {
    await connectDB();

    const articles = await Article.find()
      .sort({ updatedAt: -1 })
      .limit(200);

    res.json({
      articles: articles.map(safeArticle)
    });

  } catch (error) {
    console.error("[DEBLUE Admin Articles]", error);

    res.status(500).json({
      error: "Unable to load your articles."
    });
  }
});

/* =========================================
   CREATE / UPDATE ARTICLE
========================================= */

app.post("/api/admin/articles", auth, async (req, res) => {
  try {
    await connectDB();

    const data = req.body || {};

    if (
      !data.title?.trim() ||
      !data.content?.trim() ||
      !data.category
    ) {
      return res.status(400).json({
        error: "Headline, category and article body are required."
      });
    }

    const baseSlug =
      slugify(data.slug || data.title, {
        lower: true,
        strict: true,
        trim: true
      }).slice(0, 150) || `story-${Date.now()}`;

    let slug = baseSlug;
    let n = 2;

    while (
      await Article.exists({
        slug,
        ...(data.id
          ? { _id: { $ne: data.id } }
          : {})
      })
    ) {
      slug = `${baseSlug}-${n++}`;
    }

    const update = {
      title: data.title.trim(),
      subtitle: data.subtitle || "",
      slug,
      category: data.category,
      image: data.image || "",
      imageAlt: data.imageAlt || "",
      content: data.content.trim(),
      excerpt: data.excerpt || "",
      author: data.author || "DEBLUE Newsroom",

      status:
        data.status === "published"
          ? "published"
          : "draft",

      breaking: Boolean(data.breaking),
      featured: Boolean(data.featured),

      seoTitle: data.seoTitle || "",
      seoDescription: data.seoDescription || "",

      publishedAt:
        data.status === "published"
          ? (data.publishedAt || new Date())
          : null
    };

    let article;

    if (data.id) {
      article = await Article.findByIdAndUpdate(
        data.id,
        update,
        {
          new: true,
          runValidators: true
        }
      );

      if (!article) {
        return res.status(404).json({
          error: "The article you are trying to update was not found."
        });
      }

    } else {
      article = await Article.create(update);
    }

    res.json({
      article: safeArticle(article)
    });

  } catch (error) {
    console.error(
      "[DEBLUE API] Article save failed:",
      error?.name,
      error?.message,
      error?.code
    );

    const message =
      error?.code === 11000
        ? "That article URL is already in use."
        : error?.name === "ValidationError"
          ? "Some article fields are invalid."
          : "Unable to save article. Check the server logs.";

    res.status(500).json({
      error: message
    });
  }
});

/* =========================================
   DELETE ARTICLE
========================================= */

app.delete("/api/admin/articles/:id", auth, async (req, res) => {
  try {
    await connectDB();

    await Article.findByIdAndDelete(req.params.id);

    res.json({
      ok: true
    });

  } catch (error) {
    console.error("[DEBLUE Delete Article]", error);

    res.status(500).json({
      error: "Unable to delete article."
    });
  }
});

/* =========================================
   CLOUDINARY IMAGE UPLOAD
========================================= */

app.post(
  "/api/admin/cloudinary-signature",
  auth,
  async (_req, res) => {
    try {
      const {
        CLOUDINARY_CLOUD_NAME,
        CLOUDINARY_API_KEY,
        CLOUDINARY_API_SECRET
      } = process.env;

      if (
        !CLOUDINARY_CLOUD_NAME ||
        !CLOUDINARY_API_KEY ||
        !CLOUDINARY_API_SECRET
      ) {
        return res.status(503).json({
          error: "Cloudinary environment variables are not configured."
        });
      }

      cloudinary.config({
        cloud_name: CLOUDINARY_CLOUD_NAME,
        api_key: CLOUDINARY_API_KEY,
        api_secret: CLOUDINARY_API_SECRET
      });

      const timestamp = Math.round(Date.now() / 1000);

      const signature = cloudinary.utils.api_sign_request(
        {
          timestamp,
          folder: "deblue/articles"
        },
        CLOUDINARY_API_SECRET
      );

      res.json({
        timestamp,
        signature,
        cloudName: CLOUDINARY_CLOUD_NAME,
        apiKey: CLOUDINARY_API_KEY,
        folder: "deblue/articles"
      });

    } catch (error) {
      console.error("[DEBLUE Cloudinary]", error);

      res.status(500).json({
        error: "Could not prepare image upload."
      });
    }
  }
);

export default app;
