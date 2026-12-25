import express from "express";
import crypto from "node:crypto";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { v2 as cloudinary } from "cloudinary";
import slugify from "slugify";

const app = express();
app.disable("x-powered-by");app.use(express.json({limit:"1mb"}));app.use((req,res,next)=>{res.setHeader("X-Content-Type-Options","nosniff");res.setHeader("Referrer-Policy","strict-origin-when-cross-origin");res.setHeader("X-Frame-Options","DENY");next();});
const loginAttempts=new Map();function loginThrottle(req,res,next){const ip=String(req.headers["x-forwarded-for"]||req.socket.remoteAddress||"unknown").split(",")[0].trim(),now=Date.now(),entry=loginAttempts.get(ip);if(entry&&entry.until>now&&entry.count>=8){res.setHeader("Retry-After",String(Math.ceil((entry.until-now)/1000)));return res.status(429).json({error:"Too many sign-in attempts. Try again shortly."});}if(!entry||entry.until<=now)loginAttempts.set(ip,{count:1,until:now+600000});else entry.count++;next();}

let connectionPromise;
async function connectDB() {
  if (mongoose.connection.readyState === 1) return;
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is not configured");
  if (!connectionPromise) {
    connectionPromise = mongoose.connect(process.env.MONGODB_URI, { bufferCommands: false });
  }
  await connectionPromise;
}

const articleSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 180 },
  subtitle: { type: String, default: "", maxlength: 300 },
  slug: { type: String, required: true, unique: true, index: true },
  category: { type: String, required: true, index: true },
  image: { type: String, default: "" },
  imageAlt: { type: String, default: "" },
  content: { type: String, required: true },
  excerpt: { type: String, default: "", maxlength: 320 },
  author: { type: String, default: "DEBLUE Newsroom" },
  status: { type: String, enum: ["draft", "published"], default: "draft", index: true },
  breaking: { type: Boolean, default: false },
  featured: { type: Boolean, default: false },
  seoTitle: { type: String, default: "" },
  seoDescription: { type: String, default: "" },
  publishedAt: { type: Date, default: null, index: true }
}, { timestamps: true });

const Article = mongoose.models.Article || mongoose.model("Article", articleSchema);

function auth(req, res, next) {
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token || !process.env.JWT_SECRET) return res.status(401).json({ error: "Authentication required." });
  try {
    req.admin = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: "Your session has expired. Please sign in again." });
  }
}

function safeArticle(article) {
  const item = article.toObject ? article.toObject() : article;
  return {
    id: item._id?.toString(), title: item.title, subtitle: item.subtitle, slug: item.slug,
    category: item.category, image: item.image, imageAlt: item.imageAlt, content: item.content,
    excerpt: item.excerpt, author: item.author, status: item.status, breaking: item.breaking,
    featured: item.featured, seoTitle: item.seoTitle, seoDescription: item.seoDescription,
    publishedAt: item.publishedAt, createdAt: item.createdAt, updatedAt: item.updatedAt
  };
}


const siteUrl=()=>String(process.env.SITE_URL||"https://deblue-news.vercel.app").replace(/\/+$/ ,"");
app.get("/api/sitemap.xml",async(_req,res)=>{try{await connectDB();const rows=await Article.find({status:"published"}).select("slug updatedAt publishedAt").sort({publishedAt:-1}).limit(50000).lean();const paths=["","/search","/about","/contact","/editorial-policy","/corrections-policy","/privacy"];const fixed=paths.map(p=>`<url><loc>${siteUrl()}${p}</loc></url>`);const dynamic=rows.map(a=>`<url><loc>${siteUrl()}/news/${encodeURIComponent(a.slug)}</loc><lastmod>${new Date(a.updatedAt||a.publishedAt||Date.now()).toISOString()}</lastmod></url>`);res.type("application/xml").send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${fixed.join("")}${dynamic.join("")}</urlset>`);}catch{res.status(500).send("Sitemap temporarily unavailable");}});
app.get("/api/rss.xml",async(_req,res)=>{try{await connectDB();const rows=await Article.find({status:"published"}).sort({publishedAt:-1}).limit(50).lean();const esc=v=>String(v||"").replace(/[<>&]/g,c=>({"<":"&lt;",">":"&gt;","&":"&amp;"}[c]));const items=rows.map(a=>{const u=`${siteUrl()}/news/${encodeURIComponent(a.slug)}`;return `<item><title>${esc(a.title)}</title><link>${u}</link><guid>${u}</guid><description>${esc(a.excerpt||a.subtitle)}</description><pubDate>${new Date(a.publishedAt||a.createdAt).toUTCString()}</pubDate></item>`}).join("");res.type("application/rss+xml").send(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>DEBLUE</title><link>${siteUrl()}</link><description>Independent news. Global perspective.</description>${items}</channel></rss>`);}catch{res.status(500).send("RSS feed temporarily unavailable");}});
app.get("/api/robots.txt",(_req,res)=>res.type("text").send(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/admin\nSitemap: ${siteUrl()}/api/sitemap.xml\n`));

app.get("/api/health", async (_req, res) => {
  try { await connectDB(); res.json({ ok: true, service: "DEBLUE API" }); }
  catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

app.post("/api/auth/login", loginThrottle, async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if(!process.env.ADMIN_EMAIL||(!process.env.ADMIN_PASSWORD&&!process.env.ADMIN_PASSWORD_HASH)||!process.env.JWT_SECRET)return res.status(503).json({error:"Admin environment variables are not configured."});
    const emailOk=String(email||"").trim().toLowerCase()===process.env.ADMIN_EMAIL.toLowerCase();let passOk=false;
    if(process.env.ADMIN_PASSWORD_HASH)passOk=await bcrypt.compare(String(password||""),process.env.ADMIN_PASSWORD_HASH);else{const a=Buffer.from(String(password||"")),b=Buffer.from(process.env.ADMIN_PASSWORD);passOk=a.length===b.length&&crypto.timingSafeEqual(a,b);}
    if(!emailOk||!passOk)return res.status(401).json({error:"Incorrect email or password."});
    const token = jwt.sign({ role: "admin", email: process.env.ADMIN_EMAIL }, process.env.JWT_SECRET, { expiresIn: "12h" });
    res.json({ token, email: process.env.ADMIN_EMAIL });
  } catch (e) { res.status(500).json({ error: "Unable to sign in." }); }
});

app.get("/api/articles", async (req, res) => {
  try {
    await connectDB();
    const limit = Math.min(Math.max(Number(req.query.limit) || 30, 1), 100);
    const filter = { status: "published" };
    if (req.query.category && req.query.category !== "All") filter.category = req.query.category;
    if (req.query.search) {
      const term = String(req.query.search).slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [{ title: { $regex: term, $options: "i" } }, { subtitle: { $regex: term, $options: "i" } }, { excerpt: { $regex: term, $options: "i" } }];
    }
    const articles = await Article.find(filter).sort({ breaking: -1, featured: -1, publishedAt: -1, createdAt: -1 }).limit(limit).lean();
    res.json({ articles: articles.map(safeArticle) });
  } catch (e) { res.status(500).json({ error: "Unable to load articles." }); }
});

app.get("/api/articles/:slug", async (req, res) => {
  try {
    await connectDB();
    const article = await Article.findOne({ slug: req.params.slug, status: "published" });
    if (!article) return res.status(404).json({ error: "Article not found." });
    res.json({ article: safeArticle(article) });
  } catch { res.status(500).json({ error: "Unable to load this article." }); }
});

app.get("/api/admin/articles", auth, async (_req, res) => {
  try {
    await connectDB();
    const articles = await Article.find().sort({ updatedAt: -1 }).limit(200);
    res.json({ articles: articles.map(safeArticle) });
  } catch { res.status(500).json({ error: "Unable to load your articles." }); }
});

app.post("/api/admin/articles", auth, async (req, res) => {
  try {
    await connectDB();
    const data = req.body || {};
    if (!data.title?.trim() || !data.content?.trim() || !data.category) {
      return res.status(400).json({ error: "Headline, category and article body are required." });
    }
    const baseSlug = slugify(data.slug || data.title, { lower: true, strict: true, trim: true }).slice(0, 150) || `story-${Date.now()}`;
    let slug = baseSlug, n = 2;
    while (await Article.exists({ slug, ...(data.id ? { _id: { $ne: data.id } } : {}) })) slug = `${baseSlug}-${n++}`;
    const update = {
      title: data.title.trim(), subtitle: data.subtitle || "", slug, category: data.category,
      image: data.image || "", imageAlt: data.imageAlt || "", content: data.content.trim(),
      excerpt: data.excerpt || "", author: data.author || "DEBLUE Newsroom",
      status: data.status === "published" ? "published" : "draft",
      breaking: Boolean(data.breaking), featured: Boolean(data.featured),
      seoTitle: data.seoTitle || "", seoDescription: data.seoDescription || "",
      publishedAt: data.status === "published" ? (data.publishedAt || new Date()) : null
    };
    let article;
    if (data.id) article = await Article.findByIdAndUpdate(data.id, update, { new: true, runValidators: true });
    if (!article) article = await Article.create(update);
    res.json({ article: safeArticle(article) });
  } catch (e) { res.status(500).json({ error: e.code === 11000 ? "That article URL is already in use." : "Unable to save article." }); }
});

app.delete("/api/admin/articles/:id", auth, async (req, res) => {
  try { await connectDB(); await Article.findByIdAndDelete(req.params.id); res.json({ ok: true }); }
  catch { res.status(500).json({ error: "Unable to delete article." }); }
});

app.post("/api/admin/cloudinary-signature", auth, async (_req, res) => {
  try {
    const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
    if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
      return res.status(503).json({ error: "Cloudinary environment variables are not configured." });
    }
    cloudinary.config({ cloud_name: CLOUDINARY_CLOUD_NAME, api_key: CLOUDINARY_API_KEY, api_secret: CLOUDINARY_API_SECRET });
    const timestamp = Math.round(Date.now() / 1000);
    const signature = cloudinary.utils.api_sign_request({ timestamp, folder: "deblue/articles" }, CLOUDINARY_API_SECRET);
    res.json({ timestamp, signature, cloudName: CLOUDINARY_CLOUD_NAME, apiKey: CLOUDINARY_API_KEY, folder: "deblue/articles" });
  } catch { res.status(500).json({ error: "Could not prepare image upload." }); }
});

export default app;
